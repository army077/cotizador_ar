# Inventario de Código — Cotizador AR

* **Versión:** 0.2
* **Estado:** Borrador técnico pendiente de validación
* **Fecha:** 2 de diciembre de 2026
* **Commit de referencia:** 714447a (rama `docs/diagnostico-migracion-webapp`)

## Registro de cambios v0.1 → v0.2

Sin correcciones de contenido en esta ronda (las correcciones de esta revisión aplicaron a
[FLUJO_COMERCIAL.md](./FLUJO_COMERCIAL.md), [MODELO_DATOS.md](./MODELO_DATOS.md),
[INTEGRACIONES.md](./INTEGRACIONES.md), [QA.md](./QA.md), [DEUDA_TECNICA.md](./DEUDA_TECNICA.md) y
[ARQUITECTURA.md](./ARQUITECTURA.md)); se actualiza el número de versión por consistencia.

## Objetivo y alcance

Inventariar los 30 archivos rastreados por Git (`git ls-files`), sus funciones, responsabilidades,
dependencias y una clasificación de estado (activo / potencialmente obsoleto / duplicado / pendiente de
validación). Basado en lectura directa de cada archivo; no incluye hojas de cálculo (ver
[MODELO_DATOS.md](./MODELO_DATOS.md)).

## Clasificación usada

| Etiqueta | Significado |
|---|---|
| **Activo** | Código con al menos un punto de llamada confirmado en el repositorio |
| **Obsoleto (confirmado)** | El propio código o el historial de Git indica que ya no cumple función (p. ej. stub post-migración) |
| **Obsoleto (sospechoso)** | Sin puntos de llamada encontrados, pero no hay confirmación explícita de que se haya retirado a propósito |
| **Duplicado** | Mismo nombre de función declarado más de una vez, o misma ruta de API implementada por dos funciones distintas |
| **Pendiente de validación** | Requiere confirmación de negocio o de otro sistema (p. ej. API19) para saber si sigue vigente |

## 1. Archivos JavaScript (16)

| Archivo | Líneas | Funciones top-level | Estado | Nota |
|---|---|---|---|---|
| [Logica.js](../Logica.js) | 2,945 | 67 | Activo | Módulo central; concentra orquestación de UI, estado de cotización, API19, PDF, CRM, ND, TC |
| [Triggers.js](../Triggers.js) | 2,297 | 13 | Activo | `onEdit`/`alEditar` son los disparadores reactivos más grandes del proyecto |
| [DataCRMNegocios.js](../DataCRMNegocios.js) | 568 | 19 | Activo | Cliente de API25; varias funciones privadas (`_` final) |
| [Re-enviar.js](../Re-enviar.js) | 446 | 2 | Activo | Reenvío de boletín con captura de motivo |
| [Create PDF.js](../Create%20PDF.js) | 476 | 10 | Activo (con 2 excepciones) | `test()` y `a()` son utilidades de desarrollo/depuración, no se invocan en flujo de negocio |
| [Logisticos.js](../Logisticos.js) | 602 | 9 (8 nombres únicos) | Activo, con 1 duplicado | Ver sección 3 |
| [base de datos.js](../base%20de%20datos.js) | 467 | 18 | Activo | Cliente principal de API19 |
| [Perfil de Desc.js](../Perfil%20de%20Desc.js) | 276 | 18 | Activo | Reglas de promoción "Buen Fin" |
| [Extras.js](../Extras.js) | 208 | 7 | Activo | Utilidades (video, destino extranjero, número a letras) |
| [WhatsAppAPI.js](../WhatsAppAPI.js) | 215 | 1 | Activo | Cliente de API5 |
| [VendedoresAPI.js](../VendedoresAPI.js) | 99 | 3 | Activo (2 de 3) | `getVendedorInfoPorCodigoAPI` sin punto de llamada — pendiente de validación |
| [DatosPedido.js](../DatosPedido.js) | 37 | 1 | Activo, con defecto conocido | Ver [DEUDA_TECNICA.md](./DEUDA_TECNICA.md) DT-01 |
| [N8N ASC.js](../N8N%20ASC.js) | 39 | 1 | Activo | Invocado desde `Logica.js:2338` (`enviarWebhookN8N`) |
| [Contrato.js](../Contrato.js) | 693 | 19 | Activo, con código comentado extenso | Dos versiones previas de `substituteDataDoc` quedaron comentadas (~180 líneas) |
| [SalesUp.js](../SalesUp.js) | 1 | 0 | **Obsoleto (confirmado)** | Contenido íntegro: comentario "Migrado a DataCRM" |
| [api_upnify.js](../api_upnify.js) | 1 | 0 | **Obsoleto (confirmado)** | Mismo comentario; antes alojaba la integración con Upnify (ver commit `2e921d8`) |

## 2. Archivos HTML (6)

| Archivo | Líneas | ¿Se carga desde algún `.js`? | Estado |
|---|---|---|---|
| [page.html](../page.html) | 94 | Sí (`Logica.js:31`, sidebar del menú) | Activo, con botones muertos (ver sección 3) |
| [status.html](../status.html) | 95 | Sí (`Logica.js:229`) | Activo |
| [cambioTC.html](../cambioTC.html) | 96 | Sí (`Logica.js:274`) | Activo |
| [cambioEsquema.html](../cambioEsquema.html) | 113 | Sí (`Logica.js:314`) | Activo |
| [promoDescuento.html](../promoDescuento.html) | 106 | Sí (`Perfil de Desc.js:117`) | Activo |
| [arrendadora.html](../arrendadora.html) | 105 | **No** — ningún `createHtmlOutputFromFile('arrendadora')` encontrado | **Obsoleto (sospechoso)** |

## 3. Duplicados y referencias sin implementación

| Hallazgo | Evidencia | Clasificación |
|---|---|---|
| `obtenerCPAutomatico` declarada dos veces en el mismo archivo | [Logisticos.js:276](../Logisticos.js) y [Logisticos.js:300](../Logisticos.js); la segunda sobrescribe a la primera en tiempo de ejecución | Duplicado |
| `apiActualizarItemMaquina` y `apiActualizarItemCotizacion` implementan la **misma ruta** `PUT /api19/cotizacion-items/{folio}/items/{itemId}` | [base de datos.js:91](<../base de datos.js>) y [base de datos.js:110](<../base de datos.js>) | Duplicado (ver INTEGRACIONES.md #4/#5) |
| `apiActualizarCotizacion` y la lógica interna de `guardarDeadlineEnAPI` llaman al **mismo endpoint** `PUT /api19/cotizaciones/{folio}` con payloads distintos | [base de datos.js:31](<../base de datos.js>) y [base de datos.js:413-460](<../base de datos.js>) | Duplicado |
| `BatchQuote`, `SavePDFbatch`, `SendPDFbatch`, `Comichas` referenciadas en menú/sidebar sin definición en ningún `.js` | [page.html:41-47](../page.html), [Triggers.js:23](../Triggers.js) | Pendiente de validación (posible código retirado sin limpiar su referencia) |
| `cambioPorcentaje` referenciada solo en `arrendadora.html:98`, sin definición | [arrendadora.html](../arrendadora.html) | Pendiente de validación |

## 4. Dependencias principales entre módulos

```mermaid
flowchart LR
    Triggers.js --> Logica.js
    Logica.js --> "Create PDF.js"
    Logica.js --> "base de datos.js"
    Logica.js --> DataCRMNegocios.js
    Logica.js --> Logisticos.js
    Logica.js --> "Perfil de Desc.js"
    Logica.js --> Re-enviar.js
    "Create PDF.js" --> Contrato.js
    "Create PDF.js" --> VendedoresAPI.js
    "Create PDF.js" --> WhatsAppAPI.js
    Re-enviar.js --> "base de datos.js"
    Re-enviar.js --> DatosPedido.js
    "base de datos.js" --> DatosPedido.js
    Logica.js --> "N8N ASC.js"
    DataCRMNegocios.js --> VendedoresAPI.js
```

Nota: Apps Script comparte un único espacio de nombres global por proyecto (no hay `import`/`require`), por
lo que estas dependencias se infieren de las llamadas a funciones entre archivos, no de declaraciones
explícitas.

## 5. Archivos no-código

| Archivo | Rol |
|---|---|
| [appsscript.json](../appsscript.json) | Manifiesto; confirma que no hay librerías externas declaradas (`"dependencies": {}`) |
| [.gitignore](../.gitignore) | Control de versiones |
| [tests/datosPedido.test.cjs](../tests/datosPedido.test.cjs) | Única suite de pruebas; ver [QA.md](./QA.md) |

## Información pendiente de confirmar

* Si `SalesUp.js`, `api_upnify.js` y `arrendadora.html` pueden eliminarse del repositorio o si algún otro
  sistema fuera de este repo aún los referencia.
* Si `getVendedorInfoPorCodigoAPI`, `BatchQuote`, `SavePDFbatch`, `SendPDFbatch`, `Comichas` y
  `cambioPorcentaje` son código retirado intencionalmente o una regresión.
