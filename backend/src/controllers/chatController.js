import { MENSAJE_SIN_REGISTROS } from "./historialController.js";
import { MENSAJE_SIN_RESULTADOS } from "./trayectoController.js";
import { listarSedes } from "../models/sede.js";
import {
  buscarPerfilConductor,
  buscarTrayectosDisponibles,
  listarTrayectosDeConductor,
} from "../models/trayecto.js";
import {
  INTENCIONES,
  describirFecha,
  interpretarMensaje,
  normalizar,
  sumarDias,
} from "../services/interpreteChat.js";
import { validarMensajeChat } from "../validation/chat.js";
import {
  RUTA_PERFIL_VEHICULO,
  cuposPermitidos,
  fechaEnColombia,
  momentoEnColombia,
  verificarConductorHabilitado,
} from "../validation/trayecto.js";

// Asistente Rodi (chatbot por reglas): POST /api/chat con { mensaje }.
// Responde { respuesta: { intencion, texto, opciones, enlace, trayectos } }.
// El usuario se toma de la sesión (req.usuario); Rodi solo consulta datos, no crea ni modifica nada.

export const MAXIMO_TRAYECTOS_EN_CHAT = 5;

const RUTA_BUSCAR = "/trayectos/buscar";
const RUTA_PUBLICAR = "/trayectos/publicar";
const RUTA_HISTORIAL = "/historial";
const RUTA_CANCELAR_RESERVA = "/reservas/cancelar";
const RUTA_EDITAR = "/trayectos/editar";

export const OPCIONES_MENU = [
  { etiqueta: "Buscar trayecto", mensaje: "Quiero buscar un trayecto" },
  { etiqueta: "Publicar trayecto", mensaje: "Quiero publicar un trayecto" },
  { etiqueta: "Mi perfil de conductor", mensaje: "¿Estoy habilitado como conductor?" },
  { etiqueta: "Mi historial", mensaje: "Ver mi historial" },
];

const OPCION_BUSCAR = { etiqueta: "Buscar trayecto", mensaje: "Quiero buscar un trayecto" };

export async function responderMensaje(req, res) {
  const validacion = validarMensajeChat(req.body);
  if (!validacion.ok) {
    return res.status(400).json({ mensaje: validacion.mensaje, errores: validacion.errores });
  }

  try {
    const { mensaje } = validacion.datos;
    const hoy = fechaEnColombia();
    const intencionInicial = interpretarMensaje(mensaje, { hoy }).intencion;
    // Las sedes solo se consultan si el mensaje puede ser una búsqueda.
    const puedeSerBusqueda =
      intencionInicial === INTENCIONES.BUSCAR || intencionInicial === INTENCIONES.DESCONOCIDA;
    const sedes = puedeSerBusqueda ? await listarSedes() : [];
    const interpretacion = interpretarMensaje(mensaje, { sedes, hoy });

    const respuesta = await construirRespuesta({
      mensaje,
      interpretacion,
      usuario: req.usuario,
      sedes,
      hoy,
    });
    return res.status(200).json({ respuesta: { intencion: interpretacion.intencion, ...respuesta } });
  } catch (error) {
    console.error("Error en el asistente Rodi:", error);
    return res.status(500).json({ mensaje: "Rodi no pudo responder en este momento. Intenta de nuevo." });
  }
}

async function construirRespuesta({ mensaje, interpretacion, usuario, sedes, hoy }) {
  switch (interpretacion.intencion) {
    case INTENCIONES.SALUDO:
      return saludo(usuario);
    case INTENCIONES.AYUDA:
      return respuesta(
        "Puedo buscar trayectos hacia tu sede, revisar si tu perfil de conductor está habilitado, contarte cómo publicar un trayecto y mostrarte tu historial. Escríbeme, por ejemplo: «¿Alguien va para Salud mañana a las 7?».",
        { opciones: OPCIONES_MENU },
      );
    case INTENCIONES.AGRADECIMIENTO:
      return respuesta("Con gusto. Aquí estoy si necesitas algo más para llegar a la U.", {
        opciones: OPCIONES_MENU,
      });
    case INTENCIONES.BUSCAR:
      return buscar({ mensaje, interpretacion, sedes, hoy });
    case INTENCIONES.PUBLICAR:
      return publicar(usuario);
    case INTENCIONES.HABILITACION:
      return habilitacion(usuario);
    case INTENCIONES.HISTORIAL:
      return historial(usuario, hoy);
    case INTENCIONES.REGISTRO:
      return registro(mensaje);
    case INTENCIONES.APORTE:
      return respuesta(
        "El aporte sugerido lo define cada conductor cuando publica su trayecto, para compartir los gastos del viaje. Lo ves en cada resultado de búsqueda.",
        { opciones: [OPCION_BUSCAR] },
      );
    // E04-HU07: Rodi explica cómo reservar; la reserva se confirma en /trayectos/reservar.
    case INTENCIONES.RESERVAR:
      return respuesta(
        "Para reservar, busca un trayecto hacia tu sede, haz clic en «Ver y reservar» y luego en «Confirmar reserva». Si quieres, dime a qué sede vas y a qué hora.",
        { opciones: [OPCION_BUSCAR], enlace: { etiqueta: "Ir a Buscar trayecto", ruta: RUTA_BUSCAR } },
      );
    // E04-HU08: la reserva se cancela en /reservas/cancelar, antes de que inicie el viaje.
    case INTENCIONES.CANCELAR_RESERVA:
      return respuesta(
        "Puedes cancelar una reserva antes de que empiece el viaje. Elige la reserva, haz clic en «Cancelar reserva» y confirma. El cupo queda libre y avisamos al conductor por correo.",
        { enlace: { etiqueta: "Cancelar una reserva", ruta: RUTA_CANCELAR_RESERVA } },
      );
    // E02-HU05: el conductor edita o cancela sus trayectos vigentes en /trayectos/editar.
    case INTENCIONES.EDITAR_TRAYECTO:
      return respuesta(
        "Puedes cambiar la fecha, la hora o los cupos de un trayecto que aún no sale, o cancelarlo. Si tiene reservas, te pedimos confirmar y avisamos a los pasajeros por correo.",
        { enlace: { etiqueta: "Editar o cancelar trayecto", ruta: RUTA_EDITAR } },
      );
    // E05-HU10 y E05-HU11: el contacto por WhatsApp se abre desde el historial.
    case INTENCIONES.WHATSAPP:
      return respuesta(
        "En tu historial, el pasajero tiene el botón «Contactar al conductor» y el conductor el botón «Contactar pasajeros». Se abre WhatsApp y RideU no guarda la conversación.",
        { enlace: { etiqueta: "Ir a mi historial", ruta: RUTA_HISTORIAL } },
      );
    default:
      return respuesta(
        "No te entendí bien. Puedo ayudarte a buscar un trayecto, revisar tu perfil de conductor o ver tu historial. ¿Qué necesitas?",
        { opciones: OPCIONES_MENU },
      );
  }
}

function respuesta(texto, { opciones = [], enlace = null, trayectos = [] } = {}) {
  return { texto, opciones, enlace, trayectos };
}

function saludo(usuario) {
  const primerNombre = usuario?.nombre?.split(" ")[0];
  const inicio = primerNombre ? `Hola, ${primerNombre}. Soy Rodi` : "Hola, soy Rodi";
  return respuesta(
    `${inicio}, el asistente de RideU. Te ayudo a conseguir cupo hacia tu sede, publicar tu trayecto o resolver dudas de tu cuenta. ¿Qué necesitas?`,
    { opciones: OPCIONES_MENU },
  );
}

function contar(cantidad, palabra) {
  return `${cantidad} ${palabra}${cantidad === 1 ? "" : "s"}`;
}

function nombreCorto(sede) {
  return sede.nombre.replace(/^Facultad de /, "");
}

// Mensaje que envía un botón de sede: repite la fecha y la hora para no perderlas.
function mensajeBusqueda(sede, fecha, hora) {
  return `Trayectos a ${sede.nombre} el ${fecha}${hora ? ` a las ${hora}` : ""}`;
}

// E03-HU06: búsqueda de trayectos con cupos hacia una sede, en una fecha y desde una hora.
async function buscar({ mensaje, interpretacion, sedes, hoy }) {
  const { sede, fecha, hora, horaDesde } = interpretacion;
  const cuando = describirFecha(fecha, hoy);

  if (fecha < hoy) {
    return respuesta("Solo puedo buscar trayectos de hoy en adelante. ¿Para qué día lo necesitas?", {
      opciones: [
        { etiqueta: "Hoy", mensaje: "Quiero buscar un trayecto para hoy" },
        { etiqueta: "Mañana", mensaje: "Quiero buscar un trayecto para mañana" },
      ],
    });
  }

  if (!sede) {
    return respuesta(`¿A qué sede vas ${cuando}?`, {
      opciones: sedes.map((s) => ({ etiqueta: nombreCorto(s), mensaje: mensajeBusqueda(s, fecha, hora) })),
    });
  }

  if (sede.candidatas) {
    return respuesta("En ese sector hay varias facultades. ¿A cuál vas?", {
      opciones: sede.candidatas.map((s) => ({
        etiqueta: nombreCorto(s),
        mensaje: mensajeBusqueda(s, fecha, hora),
      })),
    });
  }

  const destino = sede.sede;
  const trayectos = await buscarTrayectosDisponibles({
    sedeDestinoId: destino.id,
    fecha,
    horaDesde,
    ahoraColombia: momentoEnColombia(),
  });
  const desde = hora ? ` desde las ${horaDesde}` : "";

  if (trayectos.length === 0) {
    const opciones = [];
    if (hora) {
      opciones.push({ etiqueta: "Todo el día", mensaje: mensajeBusqueda(destino, fecha, null) });
    }
    opciones.push({
      etiqueta: "Al día siguiente",
      mensaje: mensajeBusqueda(destino, sumarDias(fecha, 1), hora),
    });
    opciones.push({ etiqueta: "Otra sede", mensaje: `Quiero buscar un trayecto el ${fecha}` });
    return respuesta(
      `${MENSAJE_SIN_RESULTADOS} hacia ${destino.nombre} ${cuando}${desde}. ¿Probamos otra opción?`,
      { opciones },
    );
  }

  const cantidad = contar(trayectos.length, "trayecto");
  const extra =
    trayectos.length > MAXIMO_TRAYECTOS_EN_CHAT
      ? ` Te muestro los primeros ${MAXIMO_TRAYECTOS_EN_CHAT}; el resto está en Buscar trayecto.`
      : "";
  const pedirReserva = /reserv/.test(normalizar(mensaje))
    ? " Para reservar, abre el trayecto en Buscar trayecto y haz clic en «Ver y reservar»."
    : "";

  return respuesta(
    `Encontré ${cantidad} con cupos hacia ${destino.nombre} ${cuando}${desde}.${extra}${pedirReserva}`,
    {
      trayectos: trayectos.slice(0, MAXIMO_TRAYECTOS_EN_CHAT).map((t) => ({
        id: t.id,
        fecha: t.fecha,
        hora: t.hora,
        origen: t.origen,
        sedeDestino: t.sede_destino,
        cuposDisponibles: t.cupos_disponibles,
        aporteSugerido: t.aporte_sugerido,
        conductor: t.conductor_nombre,
      })),
      enlace: { etiqueta: "Ver en Buscar trayecto", ruta: RUTA_BUSCAR },
    },
  );
}

// E02-HU04: Rodi orienta la publicación; el trayecto se publica en la pantalla /trayectos/publicar.
async function publicar(usuario) {
  const perfil = await buscarPerfilConductor(usuario.id);
  const habilitacion = verificarConductorHabilitado(perfil);
  if (!habilitacion.ok) {
    return respuesta(habilitacion.mensaje, {
      enlace: { etiqueta: "Registrar vehículo y licencia", ruta: RUTA_PERFIL_VEHICULO },
    });
  }
  const maximo = cuposPermitidos(perfil.capacidad_pasajeros);
  return respuesta(
    `Tu perfil de conductor está habilitado. Para publicar indica origen, sede de destino, fecha, hora, cupos (máximo ${maximo} con tu vehículo) y aporte sugerido.`,
    { enlace: { etiqueta: "Publicar trayecto", ruta: RUTA_PUBLICAR } },
  );
}

// E02-HU03: estado del perfil de conductor (vehículo y licencia vigente).
async function habilitacion(usuario) {
  const perfil = await buscarPerfilConductor(usuario.id);
  const resultado = verificarConductorHabilitado(perfil);
  if (!resultado.ok) {
    return respuesta(
      `${resultado.mensaje} Necesitas la placa, marca, modelo, color y capacidad de tu vehículo, y la categoría y fecha de vencimiento de tu licencia.`,
      { enlace: { etiqueta: "Registrar vehículo y licencia", ruta: RUTA_PERFIL_VEHICULO } },
    );
  }
  return respuesta(
    `Estás habilitado como conductor con tu ${perfil.marca} ${perfil.modelo} de placa ${perfil.placa}, para ${perfil.capacidad_pasajeros} pasajeros. Tu licencia vence el ${perfil.licencia_vencimiento}.`,
    { enlace: { etiqueta: "Publicar trayecto", ruta: RUTA_PUBLICAR } },
  );
}

// E04-HU09: resumen del historial de trayectos publicados por el usuario.
async function historial(usuario, hoy) {
  const trayectos = await listarTrayectosDeConductor({
    conductorId: usuario.id,
    ahoraColombia: momentoEnColombia(),
  });
  const enlace = { etiqueta: "Ir a mi historial", ruta: RUTA_HISTORIAL };
  if (trayectos.length === 0) {
    return respuesta(MENSAJE_SIN_REGISTROS, { enlace, opciones: [OPCION_BUSCAR] });
  }

  const pendientes = trayectos.filter((t) => t.estado_historial === "Pendiente");
  const completados = trayectos.length - pendientes.length;
  let texto = `Has publicado ${contar(trayectos.length, "trayecto")}: ${contar(pendientes.length, "pendiente")} y ${contar(completados, "completado")}.`;
  // La lista viene del más reciente al más antiguo: el próximo pendiente es el último de la lista.
  const proximo = pendientes.at(-1);
  if (proximo) {
    texto += ` El próximo sale ${describirFecha(proximo.fecha, hoy)} a las ${proximo.hora} hacia ${proximo.sede_destino}.`;
  }
  return respuesta(texto, { enlace });
}

// E01-HU01 y E01-HU02: dudas de registro, verificación e inicio de sesión.
function registro(mensaje) {
  const limpio = normalizar(mensaje);
  if (/contrasena|\bclave\b/.test(limpio)) {
    return respuesta(
      "Tu contraseña debe tener entre 8 y 72 caracteres. RideU todavía no permite recuperarla desde la app; si la olvidaste, pide ayuda al equipo de RideU.",
      { opciones: OPCIONES_MENU },
    );
  }
  if (/gmail|hotmail|outlook|\bcorreo\b/.test(limpio) && !/verifica|enlace/.test(limpio)) {
    return respuesta(
      "RideU es solo para la comunidad Unicauca: te registras con tu correo @unicauca.edu.co. Si escribes solo tu usuario, RideU completa el dominio.",
      { opciones: OPCIONES_MENU },
    );
  }
  return respuesta(
    "Al registrarte, RideU envía un enlace de verificación a tu correo institucional. Ábrelo antes de 24 horas para pasar tu cuenta a «Verificada» y poder iniciar sesión. Si el enlace expiró, pide ayuda al equipo de RideU.",
    { opciones: OPCIONES_MENU },
  );
}
