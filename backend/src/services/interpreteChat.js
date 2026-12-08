// Intérprete del asistente Rodi (chatbot por reglas).
// Funciones puras: reciben el texto del usuario y devuelven la intención y los datos que contiene
// (sede, fecha y hora). No consultan la base de datos; las sedes llegan como parámetro.

export const INTENCIONES = {
  SALUDO: "saludo",
  AYUDA: "ayuda",
  AGRADECIMIENTO: "agradecimiento",
  BUSCAR: "buscar_trayecto",
  RESERVAR: "reservar_cupo",
  CANCELAR_RESERVA: "cancelar_reserva",
  PUBLICAR: "publicar_trayecto",
  EDITAR_TRAYECTO: "editar_trayecto",
  HABILITACION: "habilitacion_conductor",
  REGISTRO: "registro_cuenta",
  WHATSAPP: "contacto_whatsapp",
  HISTORIAL: "historial",
  APORTE: "aporte",
  DESCONOCIDA: "desconocida",
};

// Minúsculas, sin tildes y con espacios simples, para comparar sin importar cómo escriba el usuario.
export function normalizar(texto) {
  return String(texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[¿?¡!.,;]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Reglas en orden de prioridad: la primera que coincide define la intención.
// El orden importa: «cancelar reserva» antes que «reservar», y «reservar» antes que «buscar».
const REGLAS = [
  { intencion: INTENCIONES.CANCELAR_RESERVA, patrones: [/cancel\w* (mi |la |una )?reserva/, /ya no (voy|viajo|puedo ir)/, /liberar (mi |el )?cupo/] },
  { intencion: INTENCIONES.EDITAR_TRAYECTO, patrones: [/(editar|cambiar|modificar|cancelar|eliminar|borrar) (la hora de )?(mi |el |un )?(trayecto|viaje)/] },
  { intencion: INTENCIONES.RESERVAR, patrones: [/reserv/, /apart\w* (un |el |mi )?cupo/, /separ\w* (un |el |mi )?cupo/] },
  { intencion: INTENCIONES.WHATSAPP, patrones: [/whats ?app/, /(escrib|contact|habl|llam)\w* (le |con |a |al )?(el )?(conductor|pasajero)/, /numero del? (conductor|pasajero)/, /quienes van en mi carro/] },
  { intencion: INTENCIONES.HABILITACION, patrones: [/habilitad/, /habilitar/, /licencia/, /(registrar|registro de|agregar|actualizar) (mi |el )?(vehiculo|carro|moto|placa)/, /\bplaca\b/] },
  { intencion: INTENCIONES.PUBLICAR, patrones: [/\bpublic/, /ofrecer (mis )?cupos/, /poner \d* ?cupos/, /llevar (a )?(pasajeros|gente|companeros)/, /soy conductor/] },
  { intencion: INTENCIONES.REGISTRO, patrones: [/verifica/, /registr/, /contrasena/, /\bclave\b/, /no me deja (entrar|ingresar)/, /(iniciar|inicio de) sesion/, /gmail|hotmail|outlook/, /\benlace\b/, /\bcorreo\b/] },
  { intencion: INTENCIONES.HISTORIAL, patrones: [/historial/, /mis (viajes|trayectos|reservas)/, /cuantos (viajes|trayectos)/] },
  { intencion: INTENCIONES.APORTE, patrones: [/cuanto (cuesta|vale|cobran|pago)/, /\bprecio\b/, /\baporte\b/, /\btarifa\b/] },
  { intencion: INTENCIONES.BUSCAR, patrones: [/busc/, /alguien (va|sale|viaja)/, /\bcupos?\b/, /trayectos?/, /\bviajes?\b/, /\b(va|van|voy|vamos) (para|a|al|hacia)\b/, /como llego/, /\bir (a|para|hacia)\b/, /\bllevan?\b/] },
  { intencion: INTENCIONES.AGRADECIMIENTO, patrones: [/^(gracias|muchas gracias|listo|ok|vale|dale|chao|adios)\b/] },
  { intencion: INTENCIONES.AYUDA, patrones: [/ayuda/, /que (puedes|sabes) hacer/, /\bmenu\b/, /opciones/] },
  { intencion: INTENCIONES.SALUDO, patrones: [/^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que mas|quiubo)\b/] },
];

export function detectarIntencion(texto) {
  const limpio = normalizar(texto);
  if (!limpio) return INTENCIONES.DESCONOCIDA;
  for (const regla of REGLAS) {
    if (regla.patrones.some((patron) => patron.test(limpio))) {
      return regla.intencion;
    }
  }
  return INTENCIONES.DESCONOCIDA;
}

// Palabras con que la comunidad nombra cada sede. Se comparan contra el nombre oficial
// de la tabla sedes, así que una sede nueva se reconoce por su nombre aunque no tenga alias.
const ALIAS_SEDES = [
  { alias: ["electronica", "telecomunicaciones", "fiet"], fragmento: "electronica" },
  { alias: ["civil"], fragmento: "civil" },
  { alias: ["salud", "medicina", "enfermeria", "hospital", "san jose"], fragmento: "salud" },
  { alias: ["humanas", "sociales"], fragmento: "humanas" },
  { alias: ["norte", "santander", "quilichao"], fragmento: "norte" },
  { alias: ["artes", "santo domingo"], fragmento: "artes" },
  { alias: ["agropecuarias", "agrarias", "agro", "las guacas"], fragmento: "agropecuarias" },
];

const PALABRAS_GENERICAS = new Set([
  "facultad", "de", "del", "la", "las", "los", "el", "y", "e", "ciencias", "ingenieria", "sede",
  "cauca", "universidad",
]);

// Devuelve { sede } si el texto nombra una sola sede, { candidatas } si es ambiguo
// (por ejemplo «Tulcán», donde hay dos facultades) o null si no nombra ninguna.
export function extraerSede(texto, sedes = []) {
  const limpio = ` ${normalizar(texto)} `;
  const encontradas = new Map();

  for (const sede of sedes) {
    const nombre = normalizar(sede.nombre);
    if (limpio.includes(` ${nombre} `)) {
      return { sede };
    }
    const palabras = nombre.split(" ").filter((p) => p.length > 3 && !PALABRAS_GENERICAS.has(p));
    if (palabras.some((p) => limpio.includes(` ${p} `))) {
      encontradas.set(sede.id, sede);
    }
  }

  for (const { alias, fragmento } of ALIAS_SEDES) {
    if (alias.some((a) => limpio.includes(` ${a} `))) {
      const sede = sedes.find((s) => normalizar(s.nombre).includes(fragmento));
      if (sede) encontradas.set(sede.id, sede);
    }
  }

  if (encontradas.size === 0 && limpio.includes(" tulcan ")) {
    const enTulcan = sedes.filter((s) => normalizar(s.direccion).includes("tulcan"));
    if (enTulcan.length === 1) return { sede: enTulcan[0] };
    if (enTulcan.length > 1) return { candidatas: enTulcan };
  }

  if (encontradas.size === 1) return { sede: [...encontradas.values()][0] };
  if (encontradas.size > 1) return { candidatas: [...encontradas.values()] };
  return null;
}

const DIAS_SEMANA = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

// hoy es la fecha de Colombia 'AAAA-MM-DD'. Si el texto no nombra un día, la búsqueda es para hoy.
export function extraerFecha(texto, hoy) {
  const limpio = normalizar(texto);

  const iso = limpio.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[0];

  const corta = limpio.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
  if (corta) {
    const anio = corta[3] ?? hoy.slice(0, 4);
    return `${anio}-${corta[2].padStart(2, "0")}-${corta[1].padStart(2, "0")}`;
  }

  if (/pasado manana/.test(limpio)) return sumarDias(hoy, 2);
  // «mañana» es el día siguiente, salvo en «en la mañana», «por la mañana» o «de la mañana».
  if (/(^| )manana\b/.test(limpio.replace(/\b(la|esta) manana\b/g, ""))) return sumarDias(hoy, 1);
  if (/\bhoy\b/.test(limpio)) return hoy;

  const dia = DIAS_SEMANA.findIndex((d) => new RegExp(`\\b${d}\\b`).test(limpio));
  if (dia >= 0) {
    const actual = new Date(`${hoy}T12:00:00Z`).getUTCDay();
    return sumarDias(hoy, (dia - actual + 7) % 7);
  }

  return hoy;
}

// Devuelve la hora 'HH:MM' que menciona el texto, o null. «A las 7» se entiende 7:00 de la mañana;
// de 1 a 5 sin «am» se entiende de la tarde, porque no hay clases a esa hora de la madrugada.
export function extraerHora(texto) {
  const limpio = normalizar(texto);
  const tarde = /(de la (tarde|noche)|\bpm\b|p m\b)/.test(limpio);
  const madrugada = /(de la manana|\bam\b|a m\b)/.test(limpio);

  const coincidencia =
    limpio.match(/\b(\d{1,2}):(\d{2})\b/) ??
    limpio.match(/\b(?:a las|a la|las|desde las|tipo|como a las|antes de las)\s+(\d{1,2})(?:\s*y\s*(media|cuarto))?\b/) ??
    limpio.match(/\b(\d{1,2})\s*(?:am|pm|a m|p m)\b/) ??
    limpio.match(/\b(\d{1,2})(?:\s*y\s*(media|cuarto))?\s+de la (?:manana|tarde|noche)\b/);

  if (!coincidencia) {
    if (/\b(en|por) la tarde\b/.test(limpio)) return "12:00";
    if (/\b(en|por) la noche\b/.test(limpio)) return "18:00";
    return null;
  }

  let horas = Number(coincidencia[1]);
  let minutos = 0;
  if (/^\d{2}$/.test(coincidencia[2] ?? "")) minutos = Number(coincidencia[2]);
  if (coincidencia[2] === "media") minutos = 30;
  if (coincidencia[2] === "cuarto") minutos = 15;
  if (horas > 23 || minutos > 59) return null;

  if (tarde && horas < 12) horas += 12;
  else if (!madrugada && horas >= 1 && horas <= 5) horas += 12;
  else if (madrugada && horas === 12) horas = 0;

  return `${String(horas).padStart(2, "0")}:${String(minutos).padStart(2, "0")}`;
}

// Hora desde la que se buscan salidas: quien dice «a las 7» necesita llegar a esa hora,
// así que se buscan trayectos que salgan desde una hora antes. «Desde las 7» se respeta tal cual.
export function horaDesdeParaBusqueda(texto, hora) {
  if (!hora) return "00:00";
  // «En la tarde» o «desde las 7» ya indican desde cuándo buscar.
  if (!/\d/.test(texto) || /\bdesde\b/.test(normalizar(texto))) return hora;
  const [h, m] = hora.split(":").map(Number);
  const total = Math.max(0, h * 60 + m - 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function sumarDias(fecha, dias) {
  const base = new Date(`${fecha}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + dias);
  return base.toISOString().slice(0, 10);
}

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// «hoy», «mañana» o «el lunes 23 de noviembre», para que Rodi hable como una persona.
export function describirFecha(fecha, hoy) {
  if (fecha === hoy) return "hoy";
  if (fecha === sumarDias(hoy, 1)) return "mañana";
  const dia = new Date(`${fecha}T12:00:00Z`);
  const nombreDia = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][dia.getUTCDay()];
  return `el ${nombreDia} ${dia.getUTCDate()} de ${MESES.at(dia.getUTCMonth())}`;
}

export function interpretarMensaje(texto, { sedes = [], hoy }) {
  const hora = extraerHora(texto);
  const sede = extraerSede(texto, sedes);
  let intencion = detectarIntencion(texto);
  // Un mensaje que no encaja en ninguna regla pero nombra una sede («voy a la FIET») es una búsqueda.
  if (intencion === INTENCIONES.DESCONOCIDA && sede) intencion = INTENCIONES.BUSCAR;
  return {
    intencion,
    sede,
    fecha: extraerFecha(texto, hoy),
    hora,
    horaDesde: horaDesdeParaBusqueda(texto, hora),
  };
}
