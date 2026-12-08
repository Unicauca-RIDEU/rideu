import { describe, test, expect, jest, beforeEach } from "@jest/globals";
import { SALIDA } from "../helpers/database.js";
import request from "supertest";

const buscarUsuarioPorSesion = jest.fn();
const listarSedes = jest.fn();
const buscarPerfilConductor = jest.fn();
const buscarTrayectosDisponibles = jest.fn();
const listarTrayectosDeConductor = jest.fn();

jest.unstable_mockModule("../../src/config/database.js", () => ({
  pool: { query: jest.fn(), connect: jest.fn() },
  SALIDA,
}));

jest.unstable_mockModule("../../src/models/sesion.js", () => ({
  eliminarSesion: jest.fn(),
  crearSesion: jest.fn(),
  buscarUsuarioPorSesion,
}));

jest.unstable_mockModule("../../src/models/sede.js", () => ({
  listarSedes,
  buscarSedePorId: jest.fn(),
}));

jest.unstable_mockModule("../../src/models/trayecto.js", () => ({
  ESTADO_DISPONIBLE: "Disponible",
  ESTADO_CANCELADO: "Cancelado",
  buscarPerfilConductor,
  buscarTrayectosDisponibles,
  listarTrayectosProximos: jest.fn(),
  crearTrayecto: jest.fn(),
  existeTrayectoEnHorario: jest.fn(),
  listarTrayectosDeConductor,
  listarTrayectosEditables: jest.fn(),
  buscarTrayectoParaEdicion: jest.fn(),
  actualizarTrayecto: jest.fn(),
  cancelarTrayecto: jest.fn(),
}));

const { createApp } = await import("../../src/app.js");
const { fechaEnColombia } = await import("../../src/validation/trayecto.js");
const { sumarDias } = await import("../../src/services/interpreteChat.js");

const usuarioSesion = {
  id: "11111111-1111-4111-8111-111111111111",
  nombre: "Valentina Muñoz",
  correo: "valentina.munoz@unicauca.edu.co",
  estado: "Habilitado",
};

const SESION = { Authorization: "Bearer token-valido" };

const SEDES = [
  { id: 1, nombre: "Facultad de Ingeniería Electrónica y Telecomunicaciones", direccion: "Calle 5 No. 4-70, sector Tulcán", ciudad: "Popayán" },
  { id: 2, nombre: "Facultad de Ingeniería Civil", direccion: "Carrera 2 con Calle 15N, sector Tulcán", ciudad: "Popayán" },
  { id: 3, nombre: "Facultad de Ciencias de la Salud", direccion: "Hospital Universitario San José, Popayán", ciudad: "Popayán" },
];

const trayectoEncontrado = (id, hora) => ({
  id,
  fecha: "2030-05-21",
  hora,
  origen: "Bello Horizonte",
  sede_destino_id: 3,
  sede_destino: "Facultad de Ciencias de la Salud",
  cupos: 3,
  cupos_disponibles: 2,
  cupos_reservados: 1,
  aporte_sugerido: 2500,
  estado: "Disponible",
  conductor_nombre: "Andrés Ruiz",
});

const perfilHabilitado = {
  id: usuarioSesion.id,
  nombre: usuarioSesion.nombre,
  estado: "Habilitado",
  vehiculo_id: "v1",
  placa: "ABC123",
  marca: "Renault",
  modelo: "Logan",
  color: "Gris",
  capacidad_pasajeros: 3,
  licencia_categoria: "B1",
  licencia_vencimiento: "2099-12-31",
};

function enviar(app, mensaje) {
  return request(app).post("/api/chat").set(SESION).send({ mensaje });
}

// Asistente Rodi: POST /api/chat.
describe("rutas /api/chat (Supertest)", () => {
  let app;

  beforeEach(() => {
    app = createApp();
    for (const simulada of [
      buscarUsuarioPorSesion,
      listarSedes,
      buscarPerfilConductor,
      buscarTrayectosDisponibles,
      listarTrayectosDeConductor,
    ]) {
      simulada.mockReset();
    }
    buscarUsuarioPorSesion.mockImplementation(async (token) =>
      token === "token-valido" ? usuarioSesion : null,
    );
    listarSedes.mockResolvedValue(SEDES);
  });

  test("debería exigir sesión iniciada para hablar con Rodi", async () => {
    const res = await request(app).post("/api/chat").send({ mensaje: "hola" });

    expect(res.status).toBe(401);
  });

  test("debería rechazar un mensaje vacío", async () => {
    const res = await enviar(app, "   ");

    expect(res.status).toBe(400);
    expect(res.body.mensaje).toBe("Escribe un mensaje para Rodi.");
  });

  test("debería saludar con el nombre del usuario de la sesión y ofrecer el menú", async () => {
    const res = await enviar(app, "Hola");

    expect(res.status).toBe(200);
    expect(res.body.respuesta.intencion).toBe("saludo");
    expect(res.body.respuesta.texto).toMatch(/^Hola, Valentina\. Soy Rodi/);
    expect(res.body.respuesta.opciones).toHaveLength(4);
    expect(listarSedes).not.toHaveBeenCalled();
  });

  test("debería buscar trayectos con la sede, la fecha y la hora del mensaje", async () => {
    buscarTrayectosDisponibles.mockResolvedValueOnce([
      trayectoEncontrado("t1", "06:20"),
      trayectoEncontrado("t2", "06:40"),
    ]);

    const res = await enviar(app, "¿Alguien va para Salud mañana a las 7?");

    expect(res.status).toBe(200);
    const filtros = buscarTrayectosDisponibles.mock.calls[0][0];
    expect(filtros.sedeDestinoId).toBe(3);
    expect(filtros.fecha).toBe(sumarDias(fechaEnColombia(), 1));
    expect(filtros.horaDesde).toBe("06:00");
    expect(filtros.ahoraColombia).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    expect(res.body.respuesta.texto).toBe(
      "Encontré 2 trayectos con cupos hacia Facultad de Ciencias de la Salud mañana desde las 06:00.",
    );
    expect(res.body.respuesta.trayectos[0]).toEqual({
      id: "t1",
      fecha: "2030-05-21",
      hora: "06:20",
      origen: "Bello Horizonte",
      sedeDestino: "Facultad de Ciencias de la Salud",
      cuposDisponibles: 2,
      aporteSugerido: 2500,
      conductor: "Andrés Ruiz",
    });
    expect(res.body.respuesta.enlace).toEqual({ etiqueta: "Ver en Buscar trayecto", ruta: "/trayectos/buscar" });
  });

  test("debería mostrar como máximo 5 trayectos en el chat", async () => {
    buscarTrayectosDisponibles.mockResolvedValueOnce(
      ["06:00", "06:10", "06:20", "06:30", "06:40", "06:50"].map((h, i) => trayectoEncontrado(`t${i}`, h)),
    );

    const res = await enviar(app, "busco cupo para salud");

    expect(res.body.respuesta.trayectos).toHaveLength(5);
    expect(res.body.respuesta.texto).toContain("Te muestro los primeros 5");
  });

  test("debería preguntar la sede si el mensaje no la nombra", async () => {
    const res = await enviar(app, "Quiero buscar un trayecto");

    expect(res.body.respuesta.texto).toBe("¿A qué sede vas hoy?");
    expect(res.body.respuesta.opciones.map((o) => o.etiqueta)).toEqual([
      "Ingeniería Electrónica y Telecomunicaciones",
      "Ingeniería Civil",
      "Ciencias de la Salud",
    ]);
    expect(res.body.respuesta.opciones[2].mensaje).toBe(
      `Trayectos a Facultad de Ciencias de la Salud el ${fechaEnColombia()}`,
    );
    expect(buscarTrayectosDisponibles).not.toHaveBeenCalled();
  });

  test("debería pedir que elija la facultad si el sector tiene varias", async () => {
    const res = await enviar(app, "alguien va para Tulcán a las 7");

    expect(res.body.respuesta.texto).toBe("En ese sector hay varias facultades. ¿A cuál vas?");
    expect(res.body.respuesta.opciones).toHaveLength(2);
    expect(res.body.respuesta.opciones[1].mensaje).toMatch(/^Trayectos a Facultad de Ingeniería Civil el .* a las 07:00$/);
  });

  test("debería responder «No hay resultados disponibles» y proponer otras opciones", async () => {
    buscarTrayectosDisponibles.mockResolvedValueOnce([]);

    const res = await enviar(app, "busco cupo para salud a las 7");

    expect(res.body.respuesta.texto).toMatch(/^No hay resultados disponibles hacia Facultad de Ciencias de la Salud hoy desde las 06:00/);
    expect(res.body.respuesta.opciones.map((o) => o.etiqueta)).toEqual(["Todo el día", "Al día siguiente", "Otra sede"]);
    expect(res.body.respuesta.trayectos).toEqual([]);
  });

  test("debería rechazar una búsqueda con fecha pasada", async () => {
    const res = await enviar(app, "trayectos a salud el 2020-01-01");

    expect(res.body.respuesta.texto).toBe("Solo puedo buscar trayectos de hoy en adelante. ¿Para qué día lo necesitas?");
    expect(buscarTrayectosDisponibles).not.toHaveBeenCalled();
  });

  test("debería explicar cómo reservar y llevar a Buscar trayecto", async () => {
    const res = await enviar(app, "quiero reservar en el carro de las 6:30");

    expect(res.body.respuesta.intencion).toBe("reservar_cupo");
    expect(res.body.respuesta.texto).toMatch(/^Para reservar, busca un trayecto/);
    expect(res.body.respuesta.enlace).toEqual({ etiqueta: "Ir a Buscar trayecto", ruta: "/trayectos/buscar" });
  });

  test("debería explicar cómo cancelar una reserva y llevar a /reservas/cancelar", async () => {
    const res = await enviar(app, "quiero cancelar mi reserva");

    expect(res.body.respuesta.intencion).toBe("cancelar_reserva");
    expect(res.body.respuesta.texto).toContain("antes de que empiece el viaje");
    expect(res.body.respuesta.enlace.ruta).toBe("/reservas/cancelar");
  });

  test("debería llevar a editar o cancelar trayecto al conductor que lo pide", async () => {
    const res = await enviar(app, "necesito editar mi trayecto");

    expect(res.body.respuesta.intencion).toBe("editar_trayecto");
    expect(res.body.respuesta.enlace.ruta).toBe("/trayectos/editar");
  });

  test("debería explicar dónde está el contacto por WhatsApp", async () => {
    const res = await enviar(app, "cómo le escribo al conductor por whatsapp");

    expect(res.body.respuesta.intencion).toBe("contacto_whatsapp");
    expect(res.body.respuesta.texto).toContain("Contactar al conductor");
    expect(res.body.respuesta.enlace.ruta).toBe("/historial");
  });

  test("debería llevar a publicar a un conductor habilitado, con su máximo de cupos", async () => {
    buscarPerfilConductor.mockResolvedValueOnce(perfilHabilitado);

    const res = await enviar(app, "cómo publico un viaje");

    expect(buscarPerfilConductor).toHaveBeenCalledWith(usuarioSesion.id);
    expect(res.body.respuesta.texto).toContain("máximo 3 con tu vehículo");
    expect(res.body.respuesta.enlace).toEqual({ etiqueta: "Publicar trayecto", ruta: "/trayectos/publicar" });
  });

  test("debería llevar al registro de vehículo a quien no está habilitado", async () => {
    buscarPerfilConductor.mockResolvedValueOnce({ ...perfilHabilitado, estado: "Verificada", vehiculo_id: null });

    const res = await enviar(app, "quiero poner 3 cupos");

    expect(res.body.respuesta.texto).toBe(
      "Registra tu vehículo y una licencia vigente para habilitar tu perfil de conductor y poder publicar.",
    );
    expect(res.body.respuesta.enlace.ruta).toBe("/perfil/vehiculo");
  });

  test("debería describir el vehículo y la licencia de un conductor habilitado", async () => {
    buscarPerfilConductor.mockResolvedValueOnce(perfilHabilitado);

    const res = await enviar(app, "¿Estoy habilitado como conductor?");

    expect(res.body.respuesta.texto).toBe(
      "Estás habilitado como conductor con tu Renault Logan de placa ABC123, para 3 pasajeros. Tu licencia vence el 2099-12-31.",
    );
  });

  test("debería explicar que la licencia vencida impide publicar", async () => {
    buscarPerfilConductor.mockResolvedValueOnce({ ...perfilHabilitado, licencia_vencimiento: "2020-01-01" });

    const res = await enviar(app, "mi licencia se venció");

    expect(res.body.respuesta.texto).toMatch(/^La licencia no está vigente\./);
    expect(res.body.respuesta.enlace.ruta).toBe("/perfil/vehiculo");
  });

  test("debería resumir el historial y el próximo trayecto pendiente", async () => {
    listarTrayectosDeConductor.mockResolvedValueOnce([
      { id: "t3", fecha: "2099-05-22", hora: "07:00", sede_destino: "Facultad de Artes", estado_historial: "Pendiente" },
      { id: "t2", fecha: "2099-05-21", hora: "06:30", sede_destino: "Facultad de Ingeniería Civil", estado_historial: "Pendiente" },
      { id: "t1", fecha: "2026-11-01", hora: "06:30", sede_destino: "Facultad de Artes", estado_historial: "Completado" },
    ]);

    const res = await enviar(app, "cuántos viajes he hecho");

    expect(listarTrayectosDeConductor.mock.calls[0][0].conductorId).toBe(usuarioSesion.id);
    expect(res.body.respuesta.texto).toBe(
      "Has publicado 3 trayectos: 2 pendientes y 1 completado. El próximo sale el jueves 21 de mayo a las 06:30 hacia Facultad de Ingeniería Civil.",
    );
    expect(res.body.respuesta.enlace.ruta).toBe("/historial");
  });

  test("debería indicar que el historial está vacío", async () => {
    listarTrayectosDeConductor.mockResolvedValueOnce([]);

    const res = await enviar(app, "ver mi historial");

    expect(res.body.respuesta.texto).toBe("Aún no tienes registros en tu historial.");
  });

  test.each([
    ["olvidé mi contraseña", /^Tu contraseña debe tener entre 8 y 72 caracteres/],
    ["me registré con gmail y no deja", /^RideU es solo para la comunidad Unicauca/],
    ["el enlace de verificación expiró", /^Al registrarte, RideU envía un enlace de verificación/],
  ])("debería orientar la duda de cuenta «%s»", async (mensaje, esperado) => {
    const res = await enviar(app, mensaje);

    expect(res.body.respuesta.intencion).toBe("registro_cuenta");
    expect(res.body.respuesta.texto).toMatch(esperado);
  });

  test.each([
    ["ya no voy a ir, cancela mi reserva", "cancelar_reserva"],
    ["cambiar la hora de mi trayecto", "editar_trayecto"],
    ["cómo le escribo al conductor", "contacto_whatsapp"],
    ["¿cuánto cuesta el viaje?", "aporte"],
    ["¿qué puedes hacer?", "ayuda"],
    ["gracias", "agradecimiento"],
    ["qwerty", "desconocida"],
  ])("debería responder «%s» con la intención %s", async (mensaje, intencion) => {
    const res = await enviar(app, mensaje);

    expect(res.status).toBe(200);
    expect(res.body.respuesta.intencion).toBe(intencion);
    expect(res.body.respuesta.texto.length).toBeGreaterThan(0);
  });

  test("debería responder 500 si falla una consulta", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    buscarPerfilConductor.mockRejectedValueOnce(new Error("sin conexión"));

    const res = await enviar(app, "¿Estoy habilitado como conductor?");

    expect(res.status).toBe(500);
    expect(res.body.mensaje).toBe("Rodi no pudo responder en este momento. Intenta de nuevo.");
  });
});
