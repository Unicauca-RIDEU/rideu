import { olvidarSesion, tokenSesion } from "./auth.js";

// Asistente Rodi: envía el mensaje del usuario. El backend toma el usuario de la sesión.

export async function enviarMensajeChat(mensaje) {
  const respuesta = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenSesion() ?? ""}`,
    },
    body: JSON.stringify({ mensaje }),
  });
  let cuerpo = {};
  try {
    cuerpo = await respuesta.json();
  } catch {
    cuerpo = {};
  }
  if (respuesta.status === 401) olvidarSesion();
  return { ok: respuesta.ok, status: respuesta.status, ...cuerpo };
}
