# Manual técnico para la mesa de ayuda — Ride U

| Dato | Valor |
| --- | --- |
| Versión del documento | 1.0 |
| Fecha | 7 de diciembre de 2026 |
| Software | Ride U, release de las historias HU01 a HU11 |
| Dirigido a | Mesa de ayuda (nivel 1), soporte técnico (nivel 2) y equipo de desarrollo (nivel 3) |

Este manual explica cómo funciona Ride U por dentro y cómo atender las solicitudes de los usuarios después del release. Todo lo que describe se tomó del código de la rama `develop`. Los datos que el equipo aún no ha definido aparecen como **Por definir**.

## Contenido

1. [Qué es Ride U](#1-qué-es-ride-u)
2. [Arquitectura](#2-arquitectura)
3. [Puesta en marcha del release](#3-puesta-en-marcha-del-release)
4. [Comprobaciones después de desplegar](#4-comprobaciones-después-de-desplegar)
5. [Reglas del negocio que más preguntan](#5-reglas-del-negocio-que-más-preguntan)
6. [Catálogo de mensajes al usuario](#6-catálogo-de-mensajes-al-usuario)
7. [Problemas frecuentes y cómo resolverlos](#7-problemas-frecuentes-y-cómo-resolverlos)
8. [Registros del servidor](#8-registros-del-servidor)
9. [Consultas de diagnóstico en Oracle](#9-consultas-de-diagnóstico-en-oracle)
10. [Limitaciones conocidas del release](#10-limitaciones-conocidas-del-release)
11. [Niveles de atención y escalamiento](#11-niveles-de-atención-y-escalamiento)
12. [Reglas de seguridad para la mesa de ayuda](#12-reglas-de-seguridad-para-la-mesa-de-ayuda)
13. [Historial del documento](#13-historial-del-documento)

---

## 1. Qué es Ride U

Ride U es una aplicación web de trayectos compartidos para la comunidad de la Universidad del Cauca. Solo se registran personas con correo `@unicauca.edu.co`. Una misma cuenta puede ser pasajero y, si registra vehículo y licencia, también conductor.

### Funcionalidades del release

| HU | Funcionalidad | Quién la usa |
| --- | --- | --- |
| HU01 | Registro con correo institucional y verificación por enlace | Visitante |
| HU02 | Inicio y cierre de sesión | Usuario verificado |
| HU03 | Registro y actualización de vehículo y licencia | Conductor |
| HU04 | Publicación de trayectos | Conductor habilitado |
| HU05 | Edición y cancelación de trayectos | Conductor |
| HU06 | Búsqueda de trayectos por sede, fecha y hora | Pasajero |
| HU07 | Reserva de un cupo | Pasajero |
| HU08 | Cancelación de una reserva | Pasajero |
| HU09 | Historial de trayectos y reservas | Usuario |
| HU10 | Contacto con el conductor por WhatsApp | Pasajero con reserva |
| HU11 | Contacto con los pasajeros por WhatsApp | Conductor |

La aplicación tiene una página pública de **Ayuda** con preguntas frecuentes (`/ayuda`), a la que se llega desde el pie de cualquier pantalla. Conviene remitir al usuario a ella antes de abrir un caso.

### Estados que maneja el sistema

| Elemento | Estados | Significado |
| --- | --- | --- |
| Cuenta (`usuarios.estado`) | `Sin verificar` | Se registró, pero no ha abierto el enlace de verificación. No puede iniciar sesión. |
| | `Verificada` | Puede iniciar sesión, buscar y reservar. No puede publicar trayectos. |
| | `Habilitado` | Cuenta verificada con vehículo y licencia registrados. Puede publicar trayectos. |
| Trayecto (`trayectos.estado`) | `Disponible` | Publicado y vigente. |
| | `Cancelado` | El conductor lo canceló. Sale de las búsquedas. |
| Reserva (`reservas.estado`) | `Confirmada` | El pasajero tiene un cupo. |
| | `Cancelada` | El pasajero la canceló, o el conductor canceló el trayecto. |

En el historial, el usuario ve además «Pendiente» (el trayecto aún no sale) y «Completado» (la hora de salida ya pasó). Esos dos se calculan con la fecha y la hora; no se guardan en la base de datos.

## 2. Arquitectura

```text
Navegador ──► Frontend (React 19 + Vite 6) ──/api──► Backend (Node.js 20 + Express 4) ──► Oracle Database 19c o superior
                                                          │
                                                          └──► Servidor SMTP (correos de verificación y avisos)
```

| Componente | Tecnología | Ubicación en el repositorio |
| --- | --- | --- |
| Frontend | React 19, Vite 6, react-router-dom 7 | `frontend/` |
| Backend (API REST) | Node.js 20 o superior, Express 4 | `backend/src/` |
| Acceso a datos | `oracledb` en modo Thin (no requiere Oracle Instant Client) | `backend/src/config/database.js` |
| Base de datos | Oracle Database 19c o superior | Scripts en `backend/sql/` |
| Correo | `nodemailer` (modo `console` o `smtp`) | `backend/src/services/correo.js` |

Flujo de una petición en el backend: `routes → controllers → validation / models → services`.

### Sesión

- Al iniciar sesión, el backend entrega un token que el navegador guarda en `localStorage` y envía en cada petición como `Authorization: Bearer <token>`.
- En la base de datos solo se guarda el hash SHA-256 del token, en la tabla `sesiones`, con una vigencia de 7 días.
- Las contraseñas se guardan con bcrypt. Nadie, ni siquiera el administrador de la base, puede ver la contraseña de un usuario.

### Servicios de la API

Todas las rutas empiezan por `/api`. Las marcadas con 🔒 exigen sesión.

| Método y ruta | Uso | HU |
| --- | --- | --- |
| `POST /api/auth/registro` | Crear cuenta | HU01 |
| `POST /api/auth/verificacion` | Verificar la cuenta con el token del enlace | HU01 |
| `POST /api/auth/login` | Iniciar sesión | HU02 |
| `POST /api/auth/logout` 🔒 | Cerrar sesión | HU02 |
| `GET /api/auth/sesion` 🔒 | Datos del usuario de la sesión | HU02 |
| `GET /api/vehiculos` 🔒 | Consultar vehículo y licencia | HU03 |
| `POST /api/vehiculos` 🔒 | Registrar o actualizar vehículo y licencia | HU03 |
| `GET /api/sedes` 🔒 | Lista de sedes de destino | HU04, HU06 |
| `GET /api/trayectos/publicacion` 🔒 | Datos para publicar (habilitación y cupos máximos) | HU04 |
| `POST /api/trayectos` 🔒 | Publicar trayecto | HU04 |
| `GET /api/trayectos/mios` 🔒 | Trayectos vigentes del conductor | HU05 |
| `PATCH /api/trayectos/:id` 🔒 | Editar fecha, hora o cupos | HU05 |
| `POST /api/trayectos/:id/cancelacion` 🔒 | Cancelar trayecto | HU05 |
| `GET /api/trayectos` 🔒 | Buscar trayectos con filtros | HU06 |
| `GET /api/trayectos/disponibles` 🔒 | Trayectos próximos con filtros opcionales | HU06 |
| `GET /api/trayectos/:id` 🔒 | Detalle de un trayecto | HU07 |
| `POST /api/trayectos/:id/reservas` 🔒 | Reservar un cupo | HU07 |
| `GET /api/reservas` 🔒 | Reservas confirmadas del pasajero | HU08 |
| `POST /api/reservas/:id/cancelacion` 🔒 | Cancelar reserva | HU08 |
| `GET /api/historial` 🔒 | Historial del usuario | HU09 |
| `GET /api/reservas/:id/contacto-conductor` 🔒 | WhatsApp del conductor | HU10 |
| `GET /api/trayectos/:id/pasajeros` 🔒 | WhatsApp de los pasajeros confirmados | HU11 |

Una ruta que no existe bajo `/api` responde `404` con `{"mensaje": "La ruta solicitada no existe."}`.

Códigos HTTP que usa la API: `400` dato inválido, `401` sin sesión, `403` sin permiso, `404` no existe, `409` conflicto con el estado actual, `500` error interno.

### Modelo de datos

| Tabla | Contenido |
| --- | --- |
| `usuarios` | Nombre, correo, hash de la contraseña, WhatsApp, estado y token de verificación (hash y vencimiento) |
| `sesiones` | Hash del token de sesión y vencimiento |
| `vehiculos` | Placa, marca, modelo, color y capacidad de pasajeros |
| `licencias` | Categoría y fecha de vencimiento |
| `sedes` | Sedes de destino de la universidad (7 cargadas por la migración `004_sedes.sql`) |
| `trayectos` | Conductor, vehículo, origen, sede de destino, fecha, hora, cupos, cupos disponibles, aporte y estado |
| `reservas` | Trayecto, pasajero y estado |

Los identificadores son UUID generados por la aplicación, salvo el de las sedes, que es numérico.

## 3. Puesta en marcha del release

Los pasos detallados están en el [`README.md`](../../README.md) de la raíz. Este es el resumen para quien despliega.

### Requisitos

- Node.js 20 o superior y npm 10 o superior.
- Oracle Database 19c o superior, con el usuario (esquema) de la aplicación creado una sola vez por un administrador con [`backend/sql/admin/crear_usuario.sql`](../../backend/sql/admin/crear_usuario.sql).
- Un servidor SMTP para que los correos lleguen a los usuarios.

### Variables de entorno

Se leen del archivo `.env` en la raíz del repositorio. La plantilla es [`.env.example`](../../.env.example). El archivo `.env` nunca se sube al repositorio ni se comparte por chat o correo.

| Variable | Para qué sirve | Valor por defecto |
| --- | --- | --- |
| `PORT` | Puerto del backend | `3000` |
| `DB_USER` | Usuario de Oracle de la aplicación | — |
| `DB_PASSWORD` | Contraseña de ese usuario | — |
| `DB_CONNECT_STRING` | `host:puerto/servicio` de la base conectable (PDB) | — |
| `DB_POOL_MIN`, `DB_POOL_MAX` | Tamaño del pool de conexiones | `1` y `10` |
| `APP_URL` | Dirección pública del frontend. Se usa para armar el enlace de verificación | `http://localhost:5173` |
| `MAIL_MODE` | `console` imprime los correos en la terminal; `smtp` los envía | `console` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Servidor de correo | Puerto `587` |
| `MAIL_FROM` | Remitente de los correos | `Ride U <no-reply@rideu.local>` |

> **Importante para el release:** con `MAIL_MODE=console` ningún usuario recibe correos y nadie puede verificar su cuenta. En producción debe ser `smtp` y `APP_URL` debe apuntar a la dirección pública del frontend.

### Comandos

```bash
npm install --prefix backend
npm install --prefix frontend
npm run db:check --prefix backend      # comprueba la conexión a Oracle
npm run db:migrate --prefix backend    # crea o actualiza las tablas
npm run build --prefix frontend        # genera frontend/dist
npm start --prefix backend             # inicia la API
```

- `db:migrate` ejecuta en orden los archivos de `backend/sql/` (de `001` a `010`). Es idempotente: se puede repetir sin perder datos.
- **No se ejecuta `npm run db:seed` en producción.** Ese comando carga cuentas y trayectos de prueba con una contraseña conocida.
- El backend solo sirve la API. En desarrollo, Vite redirige `/api` al backend. En producción, el servidor web que publica `frontend/dist` debe redirigir `/api` al backend y devolver `index.html` en las demás rutas, para que funcionen las direcciones como `/trayectos/buscar` al recargar la página. **Por definir:** servidor web y dominio del despliegue.

## 4. Comprobaciones después de desplegar

| # | Comprobación | Resultado esperado |
| --- | --- | --- |
| 1 | `npm run db:check --prefix backend` | Conexión correcta con Oracle |
| 2 | Al arrancar el backend, la terminal muestra | `Correo de verificación en modo smtp.` y `API de Ride U en http://localhost:<PORT>` |
| 3 | Abrir `<dominio>/api/no-existe` | `{"mensaje":"La ruta solicitada no existe."}` (la API responde) |
| 4 | Registrar una cuenta de prueba con un correo institucional del equipo | Llega el correo «Verifica tu correo institucional de Ride U» |
| 5 | Abrir el enlace del correo | La cuenta queda «Verificada» y el enlace apunta al dominio público, no a `localhost` |
| 6 | Iniciar sesión y abrir la búsqueda de trayectos | Aparecen las sedes de destino |
| 7 | Recargar el navegador en una ruta interna | La página carga, no aparece un error 404 del servidor web |

Si la terminal muestra `Faltan DB_USER, DB_PASSWORD o DB_CONNECT_STRING en .env. La API no puede conectarse a Oracle.`, el archivo `.env` está incompleto o no está en la raíz del repositorio.

## 5. Reglas del negocio que más preguntan

| Regla | Valor | Dónde está |
| --- | --- | --- |
| Dominio permitido | Solo `@unicauca.edu.co`. Si el usuario escribe solo su nombre de usuario, se completa el dominio | `validation/registro.js` |
| Vigencia del enlace de verificación | 24 horas, un solo uso | `models/usuario.js` |
| Vigencia de la sesión | 7 días desde el inicio de sesión | `models/sesion.js` |
| Contraseña | Entre 8 y 72 caracteres | `validation/registro.js` |
| WhatsApp | Celular de Colombia de 10 dígitos que empiece por 3; se guarda como `+573XXXXXXXXX` | `validation/registro.js` |
| Placa | Tres letras y tres números (por ejemplo `ABC123`) | `validation/vehiculoLicencia.js` |
| Cupos por trayecto | Entre 1 y la capacidad del vehículo, con un máximo de 4 | `validation/trayecto.js` |
| Fecha y hora del trayecto | Posteriores al momento actual, en hora de Colombia (UTC-5) | `validation/trayecto.js` |
| Trayectos duplicados | Un conductor no puede tener dos trayectos disponibles en la misma fecha y hora | `controllers/trayectoController.js` |
| Reservas | Un cupo por reserva; no se reserva en el propio trayecto ni dos veces en el mismo | `controllers/reservaController.js` |
| Último cupo | Oracle bloquea la fila del trayecto (`FOR UPDATE`): si dos personas piden el último cupo, solo la primera lo obtiene | `models/reserva.js` |
| Cancelar reserva | Solo antes de la hora de salida del trayecto | `controllers/reservaController.js` |
| Editar o cancelar trayecto | Solo el conductor que lo publicó y antes de la hora de salida. Al editar, los cupos no pueden ser menos que las reservas confirmadas | `controllers/trayectoController.js` |
| Actualización de la disponibilidad | La pantalla de reserva consulta los cupos cada 5 segundos y la de búsqueda cada 10 segundos | `pages/ReservarTrayecto.jsx`, `pages/BuscarTrayecto.jsx` |
| Avisos por correo | Al pasajero cuando el conductor cancela el trayecto; al conductor cuando un pasajero cancela su reserva | `services/correo.js` |
| Búsquedas frecuentes | Se guardan solo en el navegador del usuario (`localStorage`) | `services/trayectosFrecuentes.js` |

## 6. Catálogo de mensajes al usuario

Estos son los mensajes que devuelve el backend. Cuando un usuario reporta un mensaje, búsquelo aquí para saber la causa y la respuesta.

### Registro y verificación (HU01)

| Mensaje | Causa | Qué hacer |
| --- | --- | --- |
| «Solo se permite el correo institucional @unicauca.edu.co.» | Usó un correo de otro dominio | Registrarse con el correo institucional |
| «El nombre completo debe tener entre 3 y 120 caracteres.» | Nombre muy corto o muy largo | Corregir el nombre |
| «La contraseña debe tener al menos 8 caracteres.» / «La contraseña no puede superar 72 caracteres.» | Longitud de la contraseña | Elegir otra contraseña |
| «Ingresa un número de celular de Colombia, de 10 dígitos y que empiece por 3.» | WhatsApp con formato inválido | Escribir el celular sin indicativo, por ejemplo `3001234567` |
| «Ya existe una cuenta con este correo institucional.» | Ya se registró antes | Iniciar sesión. Si nunca verificó la cuenta, ver el caso 7.1 |
| «Cuenta creada en estado «Sin verificar». Enviamos el enlace de verificación a tu correo institucional.» | Registro correcto | Revisar el correo, incluida la carpeta de spam |
| «No se pudo enviar el correo de verificación. Inténtalo de nuevo.» | Falló el SMTP. La cuenta no queda creada | Volver a registrarse. Si se repite, escalar a nivel 2 (configuración SMTP) |
| «Tu cuenta quedó en estado «Verificada».» | Verificación correcta | Iniciar sesión |
| «El enlace de verificación no es válido.» | Enlace incompleto, mal copiado o que no corresponde a ninguna cuenta | Abrir el enlace completo desde el correo |
| «El enlace de verificación expiró.» | Pasaron más de 24 horas | Ver el caso 7.1 |
| «Este enlace de verificación ya fue usado.» | La cuenta ya está verificada | Iniciar sesión |

### Inicio de sesión (HU02)

| Mensaje | Causa | Qué hacer |
| --- | --- | --- |
| «Ingresa tu correo institucional y tu contraseña.» | Dejó un campo vacío | Completar ambos campos |
| «Correo o contraseña incorrectos» | El correo no existe o la contraseña no coincide. Es genérico a propósito | Revisar lo escrito. Ver el caso 7.2 |
| «Debes verificar tu correo institucional para acceder» | Cuenta «Sin verificar» | Abrir el enlace del correo de verificación |
| «Debes iniciar sesión.» | Petición sin token | Iniciar sesión |
| «Tu sesión no es válida o expiró.» | Pasaron 7 días, cerró sesión en otro lado o el token se borró | Iniciar sesión de nuevo |

### Vehículo y licencia (HU03)

| Mensaje | Causa | Qué hacer |
| --- | --- | --- |
| «Este campo es obligatorio.» | Falta un dato | Completar el campo señalado |
| «La placa debe tener tres letras y tres números.» | Placa con otro formato | Escribirla como `ABC123` |
| «La licencia de conducción no está vigente.» | Fecha de vencimiento anterior a hoy | Registrar una licencia vigente |
| «La capacidad de pasajeros debe ser un entero mayor que 0.» | Capacidad inválida | Corregir la capacidad |
| «Ya existe un vehículo con esta placa.» | La placa la registró otra cuenta | Revisar la placa. Si el usuario es el dueño, escalar a nivel 2 |
| «Tienes un trayecto publicado con N cupos. La capacidad del vehículo no puede ser menor.» | Quiere bajar la capacidad por debajo de un trayecto vigente | Editar o cancelar primero ese trayecto |
| «Solo una cuenta en estado «Verificada» puede registrar el vehículo y la licencia.» | Cuenta sin verificar | Verificar la cuenta |

### Publicación, edición y cancelación de trayectos (HU04 y HU05)

| Mensaje | Causa | Qué hacer |
| --- | --- | --- |
| «Registra tu vehículo y una licencia vigente para habilitar tu perfil de conductor y poder publicar.» | Cuenta sin vehículo o sin licencia | Registrar vehículo y licencia |
| «La licencia no está vigente. Actualízala para habilitar tu perfil de conductor.» | La licencia venció después de registrarla | Actualizar la fecha de la licencia |
| «Ingresa al menos 1 cupo.» | Cupos en 0 o negativos | Ofrecer al menos un cupo |
| «La capacidad máxima es N.» | Más cupos que la capacidad del vehículo (máximo 4) | Reducir los cupos |
| «La fecha y la hora de salida deben ser posteriores al momento actual.» | Fecha u hora pasada (hora de Colombia) | Elegir una fecha y hora futuras |
| «Ya tienes un trayecto publicado para esa fecha y hora.» | Trayecto duplicado | Cambiar la hora o editar el trayecto existente |
| «La sede de destino no existe.» | Sede inválida | Elegir una sede de la lista. Si la lista está vacía, ver el caso 7.6 |
| «El trayecto tiene N reservas confirmadas: ofrece al menos N cupos.» | Al editar, dejó menos cupos que reservas | Mantener al menos ese número de cupos |
| «Este trayecto tiene N pasajeros con reserva confirmada. Confirma la cancelación para cancelar sus reservas y avisarles.» | Cancelación con reservas: falta confirmar | Confirmar si de verdad quiere cancelar |
| «Este trayecto ya inició y no se puede modificar.» | Ya pasó la hora de salida | No se puede editar ni cancelar |
| «Este trayecto ya fue cancelado.» | Ya estaba cancelado | Ninguna acción |
| «Solo el conductor que publicó el trayecto puede modificarlo.» | Intenta modificar un trayecto ajeno | Ninguna acción |
| «El trayecto cambió mientras lo editabas. Vuelve a cargarlo e inténtalo de nuevo.» | Alguien reservó mientras editaba | Recargar la página y volver a editar |

### Búsqueda, reserva y cancelación de reservas (HU06, HU07 y HU08)

| Mensaje | Causa | Qué hacer |
| --- | --- | --- |
| «No hay resultados disponibles» | Ningún trayecto coincide con los filtros o todos están llenos | Quitar filtros o buscar otro día |
| «Cupos agotados» | Otra persona tomó el último cupo | Buscar otro trayecto |
| «Ya tienes una reserva confirmada en este trayecto.» | Reserva repetida | Ninguna acción: ya tiene el cupo |
| «No puedes reservar un cupo en tu propio trayecto.» | El conductor intenta reservar en su trayecto | Ninguna acción |
| «Este trayecto ya no admite reservas.» | El trayecto se canceló o ya salió | Buscar otro trayecto |
| «Reserva confirmada. Tu cupo quedó asegurado.» | Reserva correcta | — |
| «No puedes cancelar la reserva porque el trayecto ya inició.» | Pasó la hora de salida | No se puede cancelar |
| «Esta reserva ya fue cancelada.» | Ya estaba cancelada | Ninguna acción |
| «Reserva cancelada. Tu cupo quedó libre, pero no se pudo avisar al conductor por correo.» | La cancelación sí quedó hecha; falló el correo | Sugerir al pasajero avisar al conductor por WhatsApp. Revisar SMTP (nivel 2) |

### Historial y contacto (HU09, HU10 y HU11)

| Mensaje | Causa | Qué hacer |
| --- | --- | --- |
| «Aún no tienes registros en tu historial.» | El usuario no tiene trayectos ni reservas | Ninguna acción |
| «El contacto por WhatsApp no está disponible.» | El número guardado de la otra persona no tiene formato válido | Escalar a nivel 2 para revisar el número (caso 7.8) |
| «No tienes una reserva confirmada con ese identificador.» | La reserva se canceló o no es del usuario | Volver al historial |
| «Solo el conductor del trayecto puede ver el contacto de sus pasajeros.» | Intenta ver pasajeros de un trayecto ajeno | Ninguna acción |

### Errores internos

Los mensajes que empiezan por «No se pudo…» o «No se pudieron…» (por ejemplo «No se pudo confirmar la reserva.» o «No se pudieron cargar las sedes.») corresponden a un error `500`: el backend no pudo completar la operación, casi siempre porque Oracle no respondió. Se escalan a nivel 2 con la hora exacta del error (ver la sección 8).

## 7. Problemas frecuentes y cómo resolverlos

### 7.1 No le llegó el correo de verificación o el enlace expiró

1. Pedir al usuario que revise spam y correo no deseado del buzón institucional.
2. Confirmar con la consulta 9.1 que la cuenta existe y está «Sin verificar».
3. Si el enlace expiró o nunca llegó: el release **no tiene opción para reenviar el enlace** (limitación 10.2). Escalar a nivel 2.
4. Nivel 2: revisar que `MAIL_MODE=smtp` y que la terminal del backend no muestre `Error al enviar el correo de verificación:`. **Por definir:** procedimiento aprobado por el equipo para reemitir el enlace.

### 7.2 No puede iniciar sesión

1. Si el mensaje es «Debes verificar tu correo institucional para acceder», seguir el caso 7.1.
2. Si es «Correo o contraseña incorrectos», confirmar que escribe el correo institucional completo. El correo no distingue mayúsculas.
3. Si olvidó la contraseña: el release **no tiene recuperación de contraseña** (limitación 10.1). Escalar a nivel 3. La mesa de ayuda nunca pide ni recibe contraseñas.

### 7.3 La sesión se cierra sola

La sesión dura 7 días. También se pierde si el usuario borra los datos del navegador, usa una ventana privada o cambia de navegador, porque el token se guarda en `localStorage`. Pedir que inicie sesión de nuevo.

### 7.4 No puede publicar un trayecto

1. Con la consulta 9.2, confirmar que la cuenta está «Habilitado», tiene vehículo y su licencia no ha vencido.
2. Si la licencia venció, debe actualizarla en «Mi vehículo».
3. Si los cupos que quiere ofrecer superan 4 o la capacidad del vehículo, la aplicación no lo permite.
4. Si la fecha y hora le parecen futuras pero el sistema las rechaza, recordar que se evalúan en hora de Colombia.

### 7.5 Un trayecto no aparece en la búsqueda

Un trayecto no aparece si está «Cancelado», si ya pasó su hora de salida o si no le quedan cupos. Confirmarlo con la consulta 9.3. La lista de búsqueda se actualiza cada 10 segundos.

### 7.6 La lista de sedes está vacía

Las sedes las carga la migración `004_sedes.sql`. Si la tabla `sedes` está vacía, nivel 2 ejecuta `npm run db:migrate --prefix backend`, que solo agrega las sedes que faltan.

### 7.7 Un pasajero dice que perdió su cupo

1. Con la consulta 9.4, revisar el estado de sus reservas.
2. Si la reserva está «Cancelada» y el trayecto también, la canceló el conductor; el pasajero debió recibir el correo «Tu trayecto de Ride U fue cancelado».
3. Si el trayecto sigue «Disponible», el pasajero canceló su reserva. Puede volver a reservar mientras haya cupos: la reserva cancelada se reactiva.

### 7.8 El botón de WhatsApp no aparece

La aplicación solo arma el enlace `wa.me` si el número guardado tiene el formato `+573XXXXXXXXX`. Si no lo tiene, muestra «El contacto por WhatsApp no está disponible.». El release no permite que el usuario cambie su número (limitación 10.3); escalar a nivel 2.

### 7.9 Toda la aplicación muestra errores «No se pudo…»

1. Nivel 2 revisa que Oracle esté en marcha: `npm run db:check --prefix backend`.
2. Revisa la terminal del backend en la hora reportada (sección 8).
3. Si Oracle estaba caído, el backend se recupera solo: el pool de conexiones se vuelve a crear en la siguiente consulta, sin reiniciar el proceso.

## 8. Registros del servidor

El backend escribe en la salida estándar de su proceso (la terminal o el gestor que lo ejecute). No guarda archivos de log propios. **Por definir:** dónde se conservan esos registros en el ambiente de producción.

| Texto en la terminal | Significado |
| --- | --- |
| `API de Ride U en http://localhost:<PORT>` | El backend arrancó |
| `Correo de verificación en modo console` / `smtp` | Modo de correo activo |
| `Faltan DB_USER, DB_PASSWORD o DB_CONNECT_STRING en .env…` | Configuración incompleta |
| `Error al <operación>:` seguido del error | Falló una operación; el usuario recibió un mensaje «No se pudo…». El error de Oracle trae un código `ORA-NNNNN` |
| `Error al validar la sesión:` | Falló la consulta de la sesión, casi siempre por Oracle |
| `Error al enviar el correo de verificación:` | Falló el SMTP durante un registro |
| `No se pudo deshacer el registro tras fallar el correo:` | Falló el correo y además no se pudo borrar la cuenta a medio crear. Revisar la cuenta con la consulta 9.1 |
| `No se pudo avisar al conductor <correo>:` | La reserva se canceló, pero el correo al conductor falló |
| `No se pudieron borrar las sesiones vencidas:` | Limpieza de sesiones fallida; no afecta al usuario |
| `MAIL_MODE debe ser console o smtp.` | Valor inválido en `.env` |
| `Faltan SMTP_HOST o MAIL_FROM.` | `MAIL_MODE=smtp` sin servidor configurado |

Códigos de Oracle frecuentes: `ORA-12541` o `ORA-12514` (no hay conexión con la base o el servicio no existe), `ORA-01017` (usuario o contraseña de la base incorrectos), `ORA-00001` (dato duplicado).

## 9. Consultas de diagnóstico en Oracle

Solo para nivel 2 y 3, conectados con el usuario de la aplicación. **Son consultas de lectura.** Cualquier cambio de datos lo aprueba el equipo de desarrollo y se hace con un script revisado, nunca a mano desde la mesa de ayuda.

### 9.1 Estado de una cuenta

```sql
SELECT nombre, correo, whatsapp, estado, token_verificacion_expira, creado_en
FROM usuarios
WHERE correo = LOWER(:correo);
```

### 9.2 Vehículo y licencia de un conductor

```sql
SELECT u.estado, v.placa, v.capacidad_pasajeros, l.categoria, l.fecha_vencimiento
FROM usuarios u
LEFT JOIN vehiculos v ON v.usuario_id = u.id
LEFT JOIN licencias l ON l.usuario_id = u.id
WHERE u.correo = LOWER(:correo);
```

### 9.3 Trayectos de un conductor

```sql
SELECT t.id, t.fecha, t.hora, s.nombre AS sede_destino, t.cupos, t.cupos_disponibles, t.estado
FROM trayectos t
JOIN usuarios u ON u.id = t.conductor_id
JOIN sedes s ON s.id = t.sede_destino_id
WHERE u.correo = LOWER(:correo)
ORDER BY t.fecha DESC, t.hora DESC;
```

### 9.4 Reservas de un pasajero

```sql
SELECT r.id, r.estado AS estado_reserva, t.fecha, t.hora, t.estado AS estado_trayecto, r.creado_en
FROM reservas r
JOIN usuarios u ON u.id = r.pasajero_id
JOIN trayectos t ON t.id = r.trayecto_id
WHERE u.correo = LOWER(:correo)
ORDER BY t.fecha DESC, t.hora DESC;
```

### 9.5 Coherencia de cupos de un trayecto

`cupos_disponibles` debe ser igual a `cupos` menos las reservas confirmadas:

```sql
SELECT t.cupos, t.cupos_disponibles,
       (SELECT COUNT(*) FROM reservas r WHERE r.trayecto_id = t.id AND r.estado = 'Confirmada') AS confirmadas
FROM trayectos t
WHERE t.id = :trayecto_id;
```

Si no cuadra, se escala a nivel 3 sin corregirlo a mano.

## 10. Limitaciones conocidas del release

| # | Limitación | Respuesta al usuario |
| --- | --- | --- |
| 10.1 | No hay recuperación de contraseña | Se escala a nivel 3 |
| 10.2 | No hay opción para reenviar el enlace de verificación | Se escala a nivel 2 |
| 10.3 | El usuario no puede cambiar su nombre, correo ni WhatsApp después del registro | Se escala a nivel 2 |
| 10.4 | No hay panel de administración: las consultas se hacen directamente en Oracle | — |
| 10.5 | La disponibilidad no es instantánea: se actualiza cada 5 o 10 segundos según la pantalla | Esperar unos segundos o recargar |
| 10.6 | Las conversaciones de WhatsApp ocurren fuera de Ride U; la mesa de ayuda no tiene acceso a ellas | — |
| 10.7 | No hay integración continua, monitoreo ni archivos de log configurados | — |

## 11. Niveles de atención y escalamiento

| Nivel | Quién | Atiende | Herramientas |
| --- | --- | --- | --- |
| 1 | Mesa de ayuda | Dudas de uso, mensajes de la sección 6, remisión a la página de Ayuda | Este manual y la aplicación |
| 2 | Soporte técnico | Correo, configuración, consultas de la sección 9, revisión de registros | Acceso al servidor y a Oracle (lectura) |
| 3 | Equipo de desarrollo | Defectos del código, corrección de datos, cambios de configuración | Repositorio y base de datos |

Al escalar un caso, registrar:

- Correo institucional del usuario (nunca su contraseña).
- Fecha y hora exactas del problema.
- Pantalla y acción que hacía.
- Mensaje que vio, copiado tal cual.
- Navegador y dispositivo.
- Captura de pantalla, si la tiene.

Un defecto confirmado se reporta al equipo con: pasos para reproducirlo, resultado esperado, resultado obtenido, gravedad e historia afectada (HU01 a HU11).

| Gravedad | Ejemplo | Tiempo de respuesta |
| --- | --- | --- |
| Crítica | Nadie puede iniciar sesión o la base no responde | **Por definir** |
| Alta | No se puede publicar o reservar | **Por definir** |
| Media | Un correo de aviso no llega | **Por definir** |
| Baja | Un texto o un detalle visual | **Por definir** |

Contactos de nivel 2 y nivel 3: **Por definir** por el equipo.

## 12. Reglas de seguridad para la mesa de ayuda

- Nunca pedir, recibir ni anotar la contraseña de un usuario.
- Nunca compartir el contenido de `.env`, la contraseña de la base de datos, credenciales SMTP ni tokens de sesión o de verificación.
- No revelar si un correo está registrado a alguien que no sea su dueño. Por eso el inicio de sesión responde con un mensaje genérico.
- Los datos personales (nombre, correo y WhatsApp) solo se consultan para atender el caso del propio usuario.
- No modificar ni borrar datos en Oracle desde la mesa de ayuda.

## 13. Historial del documento

| Versión | Fecha | Cambios |
| --- | --- | --- |
| 1.0 | 7 de diciembre de 2026 | Primera versión, a partir del código de `develop` con las historias HU01 a HU11 |
