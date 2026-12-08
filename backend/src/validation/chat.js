// Validación del mensaje que el usuario envía al asistente Rodi.

export const LONGITUD_MAXIMA_MENSAJE = 300;

export function validarMensajeChat(body) {
  const mensaje = typeof body?.mensaje === "string" ? body.mensaje.trim() : "";

  if (!mensaje) {
    const texto = "Escribe un mensaje para Rodi.";
    return { ok: false, mensaje: texto, errores: [{ campo: "mensaje", mensaje: texto }] };
  }
  if (mensaje.length > LONGITUD_MAXIMA_MENSAJE) {
    const texto = `El mensaje no puede tener más de ${LONGITUD_MAXIMA_MENSAJE} caracteres.`;
    return { ok: false, mensaje: texto, errores: [{ campo: "mensaje", mensaje: texto }] };
  }
  return { ok: true, datos: { mensaje } };
}
