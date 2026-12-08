import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { enviarMensajeChat } from "../services/chat.js";
import { IconoAuto, IconoFlecha } from "./Iconos.jsx";

// Asistente Rodi: burbuja de chat flotante en las pantallas con sesión.
// La conversación vive en el navegador; cada mensaje se interpreta en POST /api/chat.

const OPCIONES_INICIALES = [
  { etiqueta: "Buscar trayecto", mensaje: "Quiero buscar un trayecto" },
  { etiqueta: "Publicar trayecto", mensaje: "Quiero publicar un trayecto" },
  { etiqueta: "Mi perfil de conductor", mensaje: "¿Estoy habilitado como conductor?" },
  { etiqueta: "Mi historial", mensaje: "Ver mi historial" },
];

function saludoInicial(usuario) {
  const primerNombre = usuario?.nombre?.split(" ")[0];
  const inicio = primerNombre ? `Hola, ${primerNombre}. Soy Rodi` : "Hola, soy Rodi";
  return {
    autor: "rodi",
    texto: `${inicio}, el asistente de RideU. Te ayudo a conseguir cupo hacia tu sede, publicar tu trayecto o resolver dudas de tu cuenta. ¿Qué necesitas?`,
    opciones: OPCIONES_INICIALES,
  };
}

const pesos = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export default function ChatRodi({ usuario }) {
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState(() => [saludoInicial(usuario)]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const finRef = useRef(null);

  useEffect(() => {
    finRef.current?.scrollIntoView({ block: "end" });
  }, [mensajes, abierto]);

  async function enviar(mensaje) {
    const limpio = mensaje.trim();
    if (!limpio || enviando) return;
    setTexto("");
    setMensajes((actuales) => [...actuales, { autor: "usuario", texto: limpio }]);
    setEnviando(true);
    try {
      const resultado = await enviarMensajeChat(limpio);
      if (resultado.status === 401) {
        navigate("/login", { replace: true });
        return;
      }
      const respuesta = resultado.ok
        ? { autor: "rodi", ...resultado.respuesta }
        : { autor: "rodi", texto: resultado.mensaje ?? "Rodi no pudo responder. Intenta de nuevo." };
      setMensajes((actuales) => [...actuales, respuesta]);
    } catch {
      setMensajes((actuales) => [
        ...actuales,
        { autor: "rodi", texto: "No hay conexión con RideU. Revisa tu internet e intenta de nuevo." },
      ]);
    } finally {
      setEnviando(false);
    }
  }

  function alEnviar(evento) {
    evento.preventDefault();
    enviar(texto);
  }

  function irA(ruta) {
    setAbierto(false);
    navigate(ruta);
  }

  if (!abierto) {
    return (
      <button className="chat-burbuja" type="button" onClick={() => setAbierto(true)} aria-label="Abrir el chat con Rodi">
        <IconoAuto />
        <span>Rodi</span>
      </button>
    );
  }

  const ultimo = mensajes.length - 1;

  return (
    <section className="chat-ventana" aria-label="Chat con Rodi, el asistente de RideU">
      <header className="chat-encabezado">
        <span className="marca-icono">
          <IconoAuto />
        </span>
        <div>
          <strong>Rodi</strong>
          <small>Asistente de RideU</small>
        </div>
        <button className="chat-cerrar" type="button" onClick={() => setAbierto(false)} aria-label="Cerrar el chat">
          ×
        </button>
      </header>

      <div className="chat-mensajes" aria-live="polite">
        {mensajes.map((m, indice) => (
          <div key={indice} className={`chat-mensaje chat-${m.autor}`}>
            <p>{m.texto}</p>

            {m.trayectos?.length > 0 && (
              <ul className="chat-trayectos">
                {m.trayectos.map((t) => (
                  <li key={t.id}>
                    <strong>{t.hora}</strong> desde {t.origen}
                    <small>
                      {t.cuposDisponibles} {t.cuposDisponibles === 1 ? "cupo" : "cupos"} · aporte{" "}
                      {pesos.format(Number(t.aporteSugerido ?? 0))} · {t.conductor}
                    </small>
                  </li>
                ))}
              </ul>
            )}

            {m.enlace && (
              <button className="chat-enlace" type="button" onClick={() => irA(m.enlace.ruta)}>
                {m.enlace.etiqueta}
                <IconoFlecha />
              </button>
            )}

            {indice === ultimo && m.opciones?.length > 0 && (
              <div className="chat-opciones">
                {m.opciones.map((o) => (
                  <button key={o.mensaje} type="button" onClick={() => enviar(o.mensaje)} disabled={enviando}>
                    {o.etiqueta}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {enviando && <p className="chat-escribiendo">Rodi está escribiendo…</p>}
        <div ref={finRef} />
      </div>

      <form className="chat-formulario" onSubmit={alEnviar}>
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Escribe tu mensaje…"
          maxLength={300}
          aria-label="Mensaje para Rodi"
        />
        <button type="submit" disabled={enviando || !texto.trim()} aria-label="Enviar mensaje">
          <IconoFlecha />
        </button>
      </form>
    </section>
  );
}
