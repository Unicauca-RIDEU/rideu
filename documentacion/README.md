# Documentación — Ride U

Material de gestión, diseño y pruebas del proyecto.

## Plan de sprints

| Sprint | Fechas (2026) | Historias |
| --- | --- | --- |
| Sprint 1 | 9 oct – 22 oct | HU01 Registro con correo institucional · HU02 Inicio de sesión validado |
| Sprint 2 | 23 oct – 5 nov | HU03 Registrar vehículo y licencia · HU06 Buscar trayectos disponibles |
| Sprint 3 | 6 nov – 19 nov | HU04 Publicar trayecto · HU09 Consultar historial de trayectos y reservas |
| Sprint 4 | 20 nov – 3 dic | HU07 Reservar cupo en trayecto · HU10 Contacto WhatsApp para el pasajero · HU11 Contacto WhatsApp para el conductor |
| Sprint 5 | 4 dic – 17 dic | HU05 Editar o cancelar trayecto · HU08 Cancelar reserva |

Dependencias: HU01 → HU02 → HU03 → HU04 → HU05 · HU06 → HU07 → HU08 · HU07 → HU10 y HU11 · HU04 → HU11 · HU05 y HU07 → HU09.

## Documentación técnica

| Documento | Contenido |
| --- | --- |
| [Migración a Oracle](migracion-oracle/) | Cambio de PostgreSQL a Oracle Database: equivalencias del modelo y de las consultas, pruebas ejecutadas y pendientes |
| [Manual técnico para la mesa de ayuda](mesa-de-ayuda/) | Arquitectura, puesta en marcha del release, catálogo de mensajes, problemas frecuentes, consultas de diagnóstico y escalamiento |

## Documentos del proyecto

| Carpeta | Contenido | Versión vigente |
| --- | --- | --- |
| [backlog](backlog/) | Product Backlog y Planning Poker | v1.9 |
| [historias-usuario](historias-usuario/) | Historias de usuario y criterios de aceptación (Dado / Cuando / Entonces) | v1.5 |
| [storymapping](storymapping/) | Mapa de historias de usuario | — |
| [pruebas-funcionales](pruebas-funcionales/) | Casos de prueba funcionales, un documento Word y un registro Excel por sprint | Ver la tabla siguiente |
| [pruebas-unitarias](pruebas-unitarias/) | Registro y trazabilidad de las pruebas unitarias (UT-NN) y de los casos de ajuste (CU-NN) | — |
| [manejo-riesgos](manejo-riesgos/) | Plan de gestión de riesgos | v1.0 |
| [figma](figma/) | Prototipos de las pantallas | — |

Las versiones anteriores se conservan como historial; la vigente es siempre la de número mayor.

### Casos de prueba funcionales

La interfaz se rediseñó en el Sprint 5 (integrada en `develop` el 2 de diciembre de 2026). Las rutas, los botones y la navegación que citan los casos funcionales se toman de las Historias de usuario v1.4 y del Backlog v1.8, y las pruebas funcionales de todas las historias se ejecutan de nuevo sobre la nueva interfaz en `pruebas-funcionales/sprint-05/`.

La regresión sobre `develop` se ejecutó el 8 de diciembre de 2026: 49 casos, uno por criterio de las Historias de usuario v1.4; 48 pasan y 1 queda bloqueado (CA-HU10-02, cubierto por la prueba unitaria). Documentos: `RideU_TEST_TestCases_v1.1_SPRINT05.docx` y `RideU_TEST_RegistroCasosPrueba_v1.1_SPRINT05.xlsx` (registro acumulado, fila «Regresión S5»); las salidas de consola de los avisos por correo, del vencimiento de la sesión y de la reserva simultánea están en los archivos `regresion-*.txt` de la misma carpeta.

Los documentos de `sprint-01` a `sprint-04` se conservan como historial, pero no son vigentes: se ejecutaron sobre la interfaz anterior.

La trazabilidad de las pruebas unitarias está en [`pruebas-unitarias/Pruebas_Unitarias_RideU.xlsx`](pruebas-unitarias/Pruebas_Unitarias_RideU.xlsx).
