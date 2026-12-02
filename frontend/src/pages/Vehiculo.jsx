import { useEffect, useState } from "react";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { Aviso, Boton, EncabezadoPagina } from "@/components/ui";
import { IconoCheck } from "../components/Iconos.jsx";
import { obtenerVehiculo, registrarVehiculo } from "../services/vehiculo.js";
import Pie from "../components/Pie.jsx";
import EncabezadoSesion from "../components/EncabezadoSesion.jsx";
import BotonCancelar, { hayCambios } from "../components/BotonCancelar.jsx";

const OBLIGATORIO = "Este campo es obligatorio.";

const vacio = {
  placa: "",
  marca: "",
  modelo: "",
  color: "",
  capacidadPasajeros: "",
  categoriaLicencia: "",
  fechaVencimientoLicencia: "",
};

export default function Vehiculo() {
  const navigate = useNavigate();
  const location = useLocation();
  // Quien llega desde Publicar (por no estar habilitado) vuelve allí al terminar.
  const [desdePublicar] = useState(() => location.state?.desde === "publicar");
  const volver = desdePublicar
    ? { texto: "Volver a publicar trayecto", to: "/trayectos/publicar" }
    : { texto: "Volver al panel", to: "/panel" };
  const { usuario: usuarioSesion } = useOutletContext();
  const [usuario, setUsuario] = useState(usuarioSesion);
  const [datos, setDatos] = useState(vacio);
  const [errores, setErrores] = useState({});
  const [mensaje, setMensaje] = useState("");
  const [exito, setExito] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [guardado, setGuardado] = useState(usuarioSesion?.estado === "Habilitado");
  // Datos tal como están guardados: sirven para saber si hay cambios sin guardar.
  const [inicial, setInicial] = useState(vacio);

  // Una cuenta «Habilitado» ve sus datos actuales para poder actualizarlos.
  useEffect(() => {
    if (usuarioSesion?.estado !== "Habilitado") return undefined;
    let activo = true;
    obtenerVehiculo()
      .then((respuesta) => {
        if (!activo) return;
        if (respuesta.status === 401) {
          navigate("/login", { replace: true });
          return;
        }
        if (!respuesta.ok || !respuesta.vehiculo) {
          setMensaje("No se pudieron cargar tus datos actuales. Escríbelos de nuevo para actualizarlos.");
          return;
        }
        const actuales = {
          placa: respuesta.vehiculo.placa ?? "",
          marca: respuesta.vehiculo.marca ?? "",
          modelo: respuesta.vehiculo.modelo ?? "",
          color: respuesta.vehiculo.color ?? "",
          capacidadPasajeros: String(respuesta.vehiculo.capacidadPasajeros ?? ""),
          categoriaLicencia: respuesta.licencia?.categoria ?? "",
          fechaVencimientoLicencia: fechaLatina(respuesta.licencia?.fechaVencimiento),
        };
        setInicial(actuales);
        // Solo se precarga si la persona todavía no ha escrito nada.
        setDatos((actual) => (actual !== vacio ? actual : actuales));
      })
      .catch(() => {
        if (activo) {
          setMensaje("No se pudieron cargar tus datos actuales. Escríbelos de nuevo para actualizarlos.");
        }
      });
    return () => {
      activo = false;
    };
  }, [usuarioSesion?.estado, navigate]);

  // Resumen de lo guardado (no de lo que se está escribiendo).
  const resumen = resumenVehiculo(inicial);

  function cambiar(evento) {
    const { name, value } = evento.target;
    setDatos((actual) => ({ ...actual, [name]: value }));
    setErrores((actual) => ({ ...actual, [name]: "" }));
    setMensaje("");
  }

  async function enviar(evento) {
    evento.preventDefault();

    const validacion = validar(datos);
    if (!validacion.ok) {
      setErrores(validacion.errores);
      setMensaje(validacion.mensaje);
      setExito(false);
      return;
    }
    setEnviando(true);
    setMensaje("");
    try {
      const respuesta = await registrarVehiculo(validacion.datos);
      if (respuesta.status === 401) {
        navigate("/login", { replace: true });
        return;
      }
      if (!respuesta.ok) {
        setErrores(erroresPorCampo(respuesta.errores));
        setMensaje(respuesta.mensaje || "No se pudo guardar el vehículo.");
        setExito(false);
        return;
      }
      marcarHabilitado(respuesta.usuario ?? usuario, setUsuario);
      setErrores({});
      setMensaje(
        guardado
          ? "Vehículo y licencia actualizados."
          : "Vehículo guardado. Ya puedes publicar trayectos.",
      );
      setExito(true);
      setGuardado(true);
      setInicial(datos);
    } catch {
      setMensaje("No se pudo conectar con el servidor. Inténtalo de nuevo.");
      setExito(false);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="pantalla perfil">
      <EncabezadoSesion usuario={usuario} activo="Mi vehículo" />

      <main className="perfil-cuerpo">
        {/* Encabezado, estado y formulario comparten la misma columna centrada. */}
        <div className="vehiculo-columna">
          <EncabezadoPagina
            titulo="Mi vehículo"
            intro={
              guardado
                ? "Comparte el camino con tus datos al día."
                : "Registra tu vehículo y tu licencia vigente para habilitarte como conductor y publicar trayectos."
            }
            volver={volver}
          />

          <section
            className={guardado ? "vehiculo-estado vehiculo-estado-ok" : "vehiculo-estado"}
            aria-live="polite"
          >
            <p>
              <strong>{guardado ? "✓ Habilitado como conductor" : "Aún no estás habilitado como conductor"}</strong>
              <span>
                {guardado
                  ? resumen || "Ya puedes publicar trayectos."
                  : "Completa los dos pasos y guarda para poder publicar trayectos."}
              </span>
            </p>
            {guardado ? (
              /* Si llegó desde Publicar, continuar es la acción principal. */
              <Boton variante={desdePublicar ? "primario" : "secundario"} to="/trayectos/publicar">
                {desdePublicar ? "Continuar a publicar trayecto" : "Publicar trayecto"} →
              </Boton>
            ) : null}
          </section>

          <form className="perfil-form" onSubmit={enviar} noValidate>
            {mensaje && !exito ? <Aviso tono="error">{mensaje}</Aviso> : null}
            {mensaje && exito ? <Aviso tono="exito">{mensaje}</Aviso> : null}

            <section className="tarjeta">
              <h2 className="paso-titulo paso-titulo-grande">
                <span aria-hidden="true">1</span> Tu vehículo
              </h2>
              <p className="pista">Todos los campos son obligatorios.</p>
              <div className="campos">
                <Campo
                  nombre="placa"
                  etiqueta="Placa"
                  placeholder="FKU 284"
                  valor={datos.placa}
                  error={errores.placa}
                  onChange={cambiar}
                />
                <Campo
                  nombre="marca"
                  etiqueta="Marca"
                  placeholder="Chevrolet"
                  valor={datos.marca}
                  error={errores.marca}
                  onChange={cambiar}
                />
                <Campo
                  nombre="modelo"
                  etiqueta="Modelo"
                  placeholder="Onix · 2022"
                  valor={datos.modelo}
                  error={errores.modelo}
                  onChange={cambiar}
                />
                <Campo
                  nombre="color"
                  etiqueta="Color"
                  placeholder="Blanco"
                  valor={datos.color}
                  error={errores.color}
                  onChange={cambiar}
                />
                <Campo
                  nombre="capacidadPasajeros"
                  etiqueta="Capacidad de pasajeros"
                  placeholder="4"
                  valor={datos.capacidadPasajeros}
                  error={errores.capacidadPasajeros}
                  onChange={cambiar}
                  sufijo="pasajeros"
                  ancho
                  inputMode="numeric"
                />
              </div>
              <p className="pista">
                No incluye al conductor. Podrás ofrecer hasta 4 cupos por trayecto.
              </p>
            </section>

            <section className="tarjeta">
              <h2 className="paso-titulo paso-titulo-grande">
                <span aria-hidden="true">2</span> Licencia de conducción
              </h2>
              <div className="campos">
                <Campo
                  nombre="categoriaLicencia"
                  etiqueta="Categoría de licencia"
                  placeholder="B1"
                  valor={datos.categoriaLicencia}
                  error={errores.categoriaLicencia}
                  onChange={cambiar}
                />
                <Campo
                  nombre="fechaVencimientoLicencia"
                  etiqueta="Vencimiento de licencia"
                  placeholder="15 / 09 / 2029"
                  valor={datos.fechaVencimientoLicencia}
                  error={errores.fechaVencimientoLicencia}
                  onChange={cambiar}
                />
              </div>
              <p className="pista">
                La licencia debe estar vigente para habilitar tu perfil de conductor.
              </p>
            </section>

            <div className="vehiculo-acciones">
              <BotonCancelar
                hayCambios={hayCambios(datos, inicial)}
                onCancelar={() => navigate("/panel")}
                disabled={enviando}
              />
              <Boton
                className="boton-guardar"
                type="submit"
                icono={<IconoCheck />}
                cargando={enviando}
                textoCargando="Guardando…"
              >
                Guardar vehículo
              </Boton>
            </div>
          </form>
        </div>
      </main>

      <Pie />
    </div>
  );
}

function Campo({
  nombre,
  etiqueta,
  placeholder,
  valor,
  error,
  onChange,
  sufijo,
  ancho = false,
  inputMode,
}) {
  return (
    <label className={ancho ? "campo campo-ancho" : "campo"}>
      {etiqueta}
      <span className={error ? "caja caja-error" : "caja"}>
        <input
          name={nombre}
          placeholder={placeholder}
          value={valor}
          onChange={onChange}
          inputMode={inputMode}
          aria-invalid={Boolean(error)}
        />
        {sufijo ? <em aria-hidden="true">{sufijo}</em> : null}
      </span>
      {error ? <small>{error}</small> : null}
    </label>
  );
}

function resumenVehiculo(datos) {
  const modelo = [datos.marca.trim(), datos.modelo.trim()].filter(Boolean).join(" ");
  return [modelo, datos.color.trim(), datos.placa.trim().toUpperCase()].filter(Boolean).join(" · ");
}

function marcarHabilitado(usuario, setUsuario) {
  setUsuario({ ...usuario, estado: "Habilitado" });
}

function validar(datos) {
  const errores = {};
  const placa = datos.placa.trim().replace(/\s+/g, " ");
  const marca = datos.marca.trim();
  const modelo = datos.modelo.trim();
  const color = datos.color.trim();
  const categoriaLicencia = datos.categoriaLicencia.trim();
  const fecha = fechaIso(datos.fechaVencimientoLicencia);
  const capacidad = Number(datos.capacidadPasajeros);

  if (!placa) errores.placa = OBLIGATORIO;
  else if (!/^[A-Za-z]{3} ?\d{3}$/.test(placa)) {
    errores.placa = "La placa debe tener tres letras y tres números.";
  }
  if (!marca) errores.marca = OBLIGATORIO;
  if (!modelo) errores.modelo = OBLIGATORIO;
  if (!color) errores.color = OBLIGATORIO;
  if (!datos.capacidadPasajeros.trim()) {
    errores.capacidadPasajeros = OBLIGATORIO;
  } else if (!Number.isInteger(capacidad) || capacidad <= 0) {
    errores.capacidadPasajeros = "La capacidad de pasajeros debe ser un entero mayor que 0.";
  }
  if (!categoriaLicencia) errores.categoriaLicencia = OBLIGATORIO;
  if (!datos.fechaVencimientoLicencia.trim()) {
    errores.fechaVencimientoLicencia = OBLIGATORIO;
  } else if (!fecha) {
    errores.fechaVencimientoLicencia = "Usa el formato dd / mm / aaaa.";
  }

  const campos = Object.keys(errores);
  return {
    ok: campos.length === 0,
    errores,
    mensaje: campos.length === 1 ? errores[campos[0]] : "Completa los campos obligatorios.",
    datos: {
      placa,
      marca,
      modelo,
      color,
      capacidadPasajeros: capacidad,
      categoriaLicencia,
      fechaVencimientoLicencia: fecha,
    },
  };
}

// 'AAAA-MM-DD' → 'dd / mm / aaaa', el formato que muestra el formulario.
function fechaLatina(iso) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return partes ? `${partes[3]} / ${partes[2]} / ${partes[1]}` : "";
}

function fechaIso(valor) {
  const texto = valor.trim();
  const directa = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const latina = texto.match(/^(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})$/);
  if (!directa && !latina) return "";
  const anio = Number(directa?.[1] ?? latina[3]);
  const mes = Number(directa?.[2] ?? latina[2]);
  const dia = Number(directa?.[3] ?? latina[1]);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    return "";
  }
  return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function erroresPorCampo(errores = []) {
  return Object.fromEntries(errores.map((error) => [error.campo, error.mensaje]));
}
