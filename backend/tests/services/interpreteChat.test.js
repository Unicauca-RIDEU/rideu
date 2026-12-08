import { describe, test, expect } from "@jest/globals";
import {
  INTENCIONES,
  describirFecha,
  detectarIntencion,
  extraerFecha,
  extraerHora,
  extraerSede,
  horaDesdeParaBusqueda,
  interpretarMensaje,
  normalizar,
  sumarDias,
} from "../../src/services/interpreteChat.js";

// Asistente Rodi: intérprete por reglas (intención, sede, fecha y hora del mensaje).

const SEDES = [
  { id: 1, nombre: "Facultad de Ingeniería Electrónica y Telecomunicaciones", direccion: "Calle 5 No. 4-70, sector Tulcán" },
  { id: 2, nombre: "Facultad de Ingeniería Civil", direccion: "Carrera 2 con Calle 15N, sector Tulcán" },
  { id: 3, nombre: "Facultad de Ciencias de la Salud", direccion: "Hospital Universitario San José, Popayán" },
  { id: 4, nombre: "Facultad de Ciencias Humanas y Sociales", direccion: "Carrera 3 con Calle 4, centro" },
  { id: 5, nombre: "Sede Norte del Cauca", direccion: "Calle 6 con Carrera 9, Santander de Quilichao" },
  { id: 6, nombre: "Facultad de Artes", direccion: "Claustro de Santo Domingo, carrera 5" },
  { id: 7, nombre: "Facultad de Ciencias Agropecuarias", direccion: "Vereda Las Guacas, vía al oriente" },
];

// Lunes 16 de noviembre de 2026.
const HOY = "2026-11-16";

describe("normalizar", () => {
  test("debería quitar tildes, signos y mayúsculas", () => {
    expect(normalizar("¿Alguien va para TULCÁN mañana?")).toBe("alguien va para tulcan manana");
  });

  test("debería devolver texto vacío si no recibe texto", () => {
    expect(normalizar(undefined)).toBe("");
  });
});

describe("detectarIntencion", () => {
  test.each([
    ["¿Alguien va para Tulcán mañana a las 7?", INTENCIONES.BUSCAR],
    ["busco cupo hoy en la tarde para Salud", INTENCIONES.BUSCAR],
    ["se acabaron los cupos?", INTENCIONES.BUSCAR],
    ["quiero reservar en el carro de las 6:30", INTENCIONES.RESERVAR],
    ["ya no voy a ir, cancela mi reserva", INTENCIONES.CANCELAR_RESERVA],
    ["cómo publico un viaje", INTENCIONES.PUBLICAR],
    ["quiero poner 5 cupos", INTENCIONES.PUBLICAR],
    ["me dice que no estoy habilitado", INTENCIONES.HABILITACION],
    ["mi licencia se venció, ¿qué hago?", INTENCIONES.HABILITACION],
    ["no me llegó el correo de verificación", INTENCIONES.REGISTRO],
    ["me registré con gmail y no deja", INTENCIONES.REGISTRO],
    ["el enlace dice que expiró", INTENCIONES.REGISTRO],
    ["olvidé mi contraseña", INTENCIONES.REGISTRO],
    ["cómo le escribo al conductor", INTENCIONES.WHATSAPP],
    ["quiénes van en mi carro mañana", INTENCIONES.WHATSAPP],
    ["cuántos viajes he hecho", INTENCIONES.HISTORIAL],
    ["cambiar la hora de mi trayecto", INTENCIONES.EDITAR_TRAYECTO],
    ["¿cuánto cuesta el viaje?", INTENCIONES.APORTE],
    ["Hola", INTENCIONES.SALUDO],
    ["gracias", INTENCIONES.AGRADECIMIENTO],
    ["¿qué puedes hacer?", INTENCIONES.AYUDA],
    ["qwerty", INTENCIONES.DESCONOCIDA],
    ["   ", INTENCIONES.DESCONOCIDA],
  ])("«%s» debería ser %s", (texto, esperada) => {
    expect(detectarIntencion(texto)).toBe(esperada);
  });
});

describe("extraerSede", () => {
  test("debería reconocer una sede por su alias", () => {
    expect(extraerSede("busco cupo para Salud", SEDES)).toEqual({ sede: SEDES[2] });
  });

  test("debería reconocer una sede por su nombre completo", () => {
    expect(extraerSede("Trayectos a Facultad de Ingeniería Civil", SEDES)).toEqual({ sede: SEDES[1] });
  });

  test("debería devolver candidatas si el sector tiene varias sedes", () => {
    expect(extraerSede("alguien va para Tulcán", SEDES)).toEqual({ candidatas: [SEDES[0], SEDES[1]] });
  });

  test("debería devolver la sede si el sector tiene una sola", () => {
    expect(extraerSede("voy a Tulcán", [SEDES[0]])).toEqual({ sede: SEDES[0] });
  });

  test("debería devolver candidatas si el mensaje nombra dos sedes", () => {
    expect(extraerSede("de artes a salud", SEDES)).toEqual({ candidatas: [SEDES[2], SEDES[5]] });
  });

  test("debería devolver null si el mensaje no nombra ninguna sede", () => {
    expect(extraerSede("quiero buscar un trayecto", SEDES)).toBeNull();
  });
});

describe("extraerFecha", () => {
  test.each([
    ["hoy a las 7", HOY],
    ["sin fecha", HOY],
    ["mañana a las 7", "2026-11-17"],
    ["pasado mañana", "2026-11-18"],
    ["el viernes", "2026-11-20"],
    ["el lunes", HOY],
    ["el 20/11", "2026-11-20"],
    ["el 5/1/2027", "2027-01-05"],
    ["Trayectos a Artes el 2026-12-01", "2026-12-01"],
  ])("«%s» debería ser %s", (texto, esperada) => {
    expect(extraerFecha(texto, HOY)).toBe(esperada);
  });

  test("«en la mañana» no debería entenderse como el día siguiente", () => {
    expect(extraerFecha("busco cupo en la mañana", HOY)).toBe(HOY);
  });
});

describe("extraerHora", () => {
  test.each([
    ["a las 7", "07:00"],
    ["a las 6:30", "06:30"],
    ["a las 6 y media", "06:30"],
    ["a las 6 y cuarto", "06:15"],
    ["a las 2", "14:00"],
    ["a las 7 de la noche", "19:00"],
    ["7 pm", "19:00"],
    ["12 am", "00:00"],
    ["en la tarde", "12:00"],
    ["por la noche", "18:00"],
    ["sin hora", null],
    ["a las 25", null],
  ])("«%s» debería ser %s", (texto, esperada) => {
    expect(extraerHora(texto)).toBe(esperada);
  });
});

describe("horaDesdeParaBusqueda", () => {
  test("debería buscar desde una hora antes de la hora de llegada", () => {
    expect(horaDesdeParaBusqueda("a las 7", "07:00")).toBe("06:00");
  });

  test("debería respetar «desde las»", () => {
    expect(horaDesdeParaBusqueda("desde las 7", "07:00")).toBe("07:00");
  });

  test("debería respetar una franja sin número («en la tarde»)", () => {
    expect(horaDesdeParaBusqueda("en la tarde", "12:00")).toBe("12:00");
  });

  test("debería buscar todo el día si no hay hora", () => {
    expect(horaDesdeParaBusqueda("hoy", null)).toBe("00:00");
  });

  test("no debería bajar de medianoche", () => {
    expect(horaDesdeParaBusqueda("a las 0:30", "00:30")).toBe("00:00");
  });
});

describe("describirFecha y sumarDias", () => {
  test("debería describir hoy, mañana y otras fechas", () => {
    expect(describirFecha(HOY, HOY)).toBe("hoy");
    expect(describirFecha("2026-11-17", HOY)).toBe("mañana");
    expect(describirFecha("2026-11-23", HOY)).toBe("el lunes 23 de noviembre");
  });

  test("debería sumar días cambiando de mes y de año", () => {
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("interpretarMensaje", () => {
  test("debería entregar intención, sede, fecha y hora de una búsqueda", () => {
    expect(interpretarMensaje("¿Alguien va para Salud mañana a las 7?", { sedes: SEDES, hoy: HOY })).toEqual({
      intencion: INTENCIONES.BUSCAR,
      sede: { sede: SEDES[2] },
      fecha: "2026-11-17",
      hora: "07:00",
      horaDesde: "06:00",
    });
  });

  test("debería tratar como búsqueda un mensaje que solo nombra una sede", () => {
    expect(interpretarMensaje("voy a la FIET", { sedes: SEDES, hoy: HOY }).intencion).toBe(INTENCIONES.BUSCAR);
  });

  test("debería funcionar sin lista de sedes", () => {
    const resultado = interpretarMensaje("hola", { hoy: HOY });
    expect(resultado.intencion).toBe(INTENCIONES.SALUDO);
    expect(resultado.sede).toBeNull();
  });
});
