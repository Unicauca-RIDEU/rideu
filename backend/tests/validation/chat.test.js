import { describe, test, expect } from "@jest/globals";
import { LONGITUD_MAXIMA_MENSAJE, validarMensajeChat } from "../../src/validation/chat.js";

// Asistente Rodi: validación del mensaje del usuario.
describe("validarMensajeChat", () => {
  test("debería aceptar un mensaje y quitarle los espacios de los extremos", () => {
    expect(validarMensajeChat({ mensaje: "  hola  " })).toEqual({ ok: true, datos: { mensaje: "hola" } });
  });

  test.each([[{}], [{ mensaje: "   " }], [{ mensaje: 7 }], [null]])(
    "debería rechazar un mensaje vacío o que no es texto (%p)",
    (body) => {
      const resultado = validarMensajeChat(body);
      expect(resultado.ok).toBe(false);
      expect(resultado.mensaje).toBe("Escribe un mensaje para Rodi.");
      expect(resultado.errores).toEqual([{ campo: "mensaje", mensaje: "Escribe un mensaje para Rodi." }]);
    },
  );

  test("debería rechazar un mensaje demasiado largo", () => {
    const resultado = validarMensajeChat({ mensaje: "a".repeat(LONGITUD_MAXIMA_MENSAJE + 1) });
    expect(resultado.ok).toBe(false);
    expect(resultado.mensaje).toBe("El mensaje no puede tener más de 300 caracteres.");
  });

  test("debería aceptar un mensaje con la longitud máxima", () => {
    expect(validarMensajeChat({ mensaje: "a".repeat(LONGITUD_MAXIMA_MENSAJE) }).ok).toBe(true);
  });
});
