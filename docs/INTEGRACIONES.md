# Integraciones Externas — Cotizador AR

* **Versión:** 0.2
* **Estado:** Borrador técnico pendiente de validación
* **Fecha:** 2 de diciembre de 2026
* **Commit de referencia:** 714447a (rama `docs/diagnostico-migracion-webapp`)

## Registro de cambios v0.1 → v0.2

* Se agrega la sección 0 investigando el proceso de **creación inicial** de una cotización (folio, registro
  inicial, archivo de Sheets, vendedor, equipo): **no se encontró ningún endpoint ni función en este
  repositorio que realice esa creación**; se documenta explícitamente como operación externa pendiente de
  investigar en otro sistema.
* Se aclara en la fila #10 de la matriz que el campo que el código **realmente lee** de la respuesta de
  `enviarVentaCompartidaAPI` es `.id` (no `.id_sql`); `id_sql` es el nombre que el comentario del código usa
  para la **columna D** de `VtaCompartida` donde se guarda ese valor, no necesariamente el nombre literal
  del campo JSON. Se marca como pendiente de confirmar con el equipo de backend.
* Se añade la sección 5 "Clasificación de seguridad" distinguiendo credenciales embebidas confirmadas,
  credenciales vacías, autenticación desconocida y configuración hardcodeada, con pendientes priorizados.

## Objetivo y alcance

Documentar todas las integraciones HTTP salientes identificadas en el código, con especial detalle en las
21 operaciones cliente hacia **API19**. Para cada integración se indica qué se observó **desde el
consumidor** (este repositorio) frente a lo que estaría **confirmado en el servidor** (que este repositorio
no puede verificar). No se exponen claves ni tokens reales; donde el código los contiene, se marcan como
`[REDACTADO]` con su ubicación exacta.

> **Advertencia metodológica:** todo lo marcado como "observado desde el consumidor" es inferencia a partir
> de cómo Apps Script arma la petición y procesa la respuesta. No implica conocer la implementación interna
> de la API.

## 0. Creación inicial de una cotización (folio, archivo, vendedor, equipo)

Se investigó específicamente si este repositorio contiene la lógica de **alta** de una cotización nueva
(generación de folio, registro inicial en backend, creación del archivo de Google Sheets, asignación de
vendedor, registro inicial del equipo). Resultado de la búsqueda:

| Operación buscada | ¿Se encontró en este repositorio? | Evidencia de la búsqueda |
|---|---|---|
| Generación de folio | **No** | Las únicas lecturas de `A47` (folio) son consumos de un valor **ya existente** en la celda (p. ej. [Logica.js:1094](../Logica.js), [DataCRMNegocios.js:41](../DataCRMNegocios.js)); no hay ninguna función que calcule o asigne un folio nuevo |
| Registro inicial de la cotización en backend | **No** | En `base de datos.js` solo existen `GET /api19/cotizaciones/{folio}` y `PUT /api19/cotizaciones/{folio}` (operaciones #1 y #2 de la matriz); **no existe un `POST /api19/cotizaciones`** (sin `{folio}`) en ningún archivo del repositorio |
| Creación del archivo de Google Sheets (clonado de la plantilla) | **No** | `SpreadsheetApp.create(...)` solo se usa para el PDF temporal de pagarés ([Logica.js:2383](../Logica.js)); `.makeCopy(...)` solo se usa para duplicar plantillas de contrato/pre-contrato/propuesta comercial ([Contrato.js:12](../Contrato.js), [Contrato.js:35](../Contrato.js), [Create PDF.js:362](<../Create PDF.js>)). Ninguna llamada clona el propio archivo cotizador |
| Asignación inicial de vendedor | **No** | `crearNegocioDataCRM()` **exige** que el folio, el cliente y el equipo ya existan y lanza error si faltan ([DataCRMNegocios.js:41-55](../DataCRMNegocios.js)); no asigna vendedor, solo lo lee de `Banderas!B5`/`Y2`, celdas ya pobladas |
| Registro inicial del equipo cotizado | **No** | El equipo (`Cotizador!A9`) se lee mediante validación de datos (lista desplegable contra `Combinations`), pero no hay código que lo registre por primera vez en API19; el primer `POST` observado hacia ítems requiere un `folio` ya existente ([base de datos.js:62](<../base de datos.js>)) |

**Indicio indirecto (no confirmado):** `Triggers.js` contiene una lista de ~40 IDs de **Google Forms**
nombrados como "Cotizador\<iniciales>" / "Cotizador Online..." (bloque dentro de `alEditar`, función que
activa/desactiva la recepción de respuestas de esos formularios). Esto sugiere que la creación de una
cotización nueva podría iniciarse a través de un **Google Form** vinculado a un Apps Script **distinto**
(el "manejador" del formulario), que generaría el folio, crearía el archivo Sheets a partir de la plantilla
y registraría la cotización en API19 — pero **ese código no está en este repositorio** y no puede
auditarse desde aquí.

**Conclusión (hecho vs. pendiente):**
* **Hecho confirmado:** este repositorio **no contiene** la lógica de creación inicial de cotizaciones; solo
  contiene lógica que **asume** que el folio, el archivo y la asignación de vendedor ya existen.
* **Pendiente de investigar en otro sistema:** el/los Apps Script vinculados a los ~40 Google Forms
  listados en `Triggers.js` (`alEditar`), y/o cualquier proceso interno de API19 que emita folios. **No se
  inventa ningún endpoint de creación**: si existe, vive fuera de este repositorio.

## 1. Matriz de las 21 operaciones cliente de API19

| # | Archivo:línea | Función Apps Script | Método | Ruta | Parámetros de entrada | Payload (observado) | Respuesta esperada (observada) | Responsabilidad | Manejo de errores |
|---|---|---|---|---|---|---|---|---|---|
| 1 | [base de datos.js:1](<../base de datos.js>) | `obtenerInformacionCotizacion(folio)` | GET | `/api19/cotizaciones/{folio}` | folio | — | JSON con campos de cotización (usa `url_ultimo_pedido`) | Lectura de cabecera | `try/catch`; devuelve `null` si status fuera de 2xx |
| 2 | [base de datos.js:31](<../base de datos.js>) | `apiActualizarCotizacion(folio, payload)` | PUT | `/api19/cotizaciones/{folio}` | folio, payload libre | Objeto arbitrario definido por el llamador (ver `Logica.js:1173`, payload con `status_actual`, `subtotal_*`, `tipo_cambio`, etc.) | JSON parseado si 2xx | Actualización de cabecera | `try/catch`; loguea y devuelve `null` |
| 3 | [base de datos.js:62](<../base de datos.js>) | `agregarAccesorio(folio, codigo, descripcion, cantidad, precio, descuento, nomenclatura)` | POST | `/api19/cotizacion-items/{folio}/items` | 7 campos | `{tipo:"ACCESORIO", codigo, descripcion, cantidad, precio_unitario, descuento, nomenclatura}` | `{id}` (se usa `data.id`) | Alta de accesorio | Si status fuera de 2xx, loguea y devuelve `null` (no lanza excepción) |
| 4 | [base de datos.js:91](<../base de datos.js>) | `apiActualizarItemMaquina(folio, itemId, payload)` | PUT | `/api19/cotizacion-items/{folio}/items/{itemId}` | folio, itemId, payload | Objeto libre (ver `Logica.js:1116`: `cantidad`, `precio_unitario`, `descuento`, `dimension_x/y`, `nomenclatura`) | JSON parseado | Actualización de ítem máquina | `try/catch`; loguea y devuelve `null` |
| 5 | [base de datos.js:110](<../base de datos.js>) | `apiActualizarItemCotizacion(folio, itemId, payload)` | PUT | `/api19/cotizacion-items/{folio}/items/{itemId}` | folio, itemId, payload | Objeto libre (`cantidad`, `precio`, `descuento`, `nomenclatura`) | JSON parseado | Actualización de ítem genérico | **Misma ruta que #4**, ver DEUDA_TECNICA DT-03 |
| 6 | [base de datos.js:129](<../base de datos.js>) | `desactivarAccesorio(cotizacionId, itemId)` | PATCH | `/api19/cotizacion-items/{cotizacionId}/items/{itemId}/desactivar` | cotizacionId, itemId | Sin cuerpo | No se valida código de respuesta | Baja lógica de accesorio | **No valida status** (DEUDA_TECNICA DT-05) |
| 7 | [base de datos.js:138](<../base de datos.js>) | `reemplazarAccesorio(folio, parentItemId, codigo, descripcion, cantidad, precio, descuento, nomenclatura)` | POST | `/api19/cotizacion-items/{folio}/items` | 8 campos | Igual a #3 + `parent_item_id` | `{id}` | Sustitución de accesorio manteniendo jerarquía | Igual a #3 |
| 8 | [base de datos.js:168](<../base de datos.js>) | `registrarHistorialCotizacion(folio, status, comentario, usuarioEmail)` | POST | `/api19/cotizacion-historial/{folio}/historial` | 4 campos | `{status, comentario, usuario_email}` | No se valida respuesta (solo se loguea) | Auditoría de cambio de estado | **No valida status** |
| 9 | [base de datos.js:188](<../base de datos.js>) | `registrarArchivoCotizacion(folio, nombre, urlPdf, driveId)` | POST | `/api19/cotizacion-archivos/{folio}/archivos` | 4 campos | `{tipo:"PDF", nombre, url, drive_id}` | No se valida respuesta | Registro de archivo adjunto | **No valida status**; además dispara `notificarRevisionEnOportunidad` (API25) como efecto colateral |
| 10 | [base de datos.js:213](<../base de datos.js>) | `enviarVentaCompartidaAPI(folio, vendedorCodigo, vendedorEmail, porcentaje)` | POST | `/api19/cotizacion-compartida/{folio}/compartir` | 4 campos | `{vendedor_codigo, vendedor_email, porcentaje_compartido}` | JSON; el código cliente lee el campo **`.id`** (ver nota abajo) | Alta de venta compartida | Lanza `Error` explícito si status fuera de 2xx |
| 11 | [base de datos.js:240](<../base de datos.js>) | `actualizarPorcentajeAPI(folio, vendedorCodigo, porcentaje)` | PUT | `/api19/cotizacion-compartida/{folio}/compartidos/{vendedorCodigo}` | 3 campos | `{porcentaje_compartido}` | JSON | Modificación de % compartido | Lanza `Error` explícito |
| 12 | [base de datos.js:265](<../base de datos.js>) | `eliminarVentaCompartidaAPI(folio, vendedorCodigo)` | DELETE | `/api19/cotizacion-compartida/{folio}/compartidos/{vendedorCodigo}` | 2 campos | — | `true` si 2xx | Baja de venta compartida | Lanza `Error` explícito |
| 13 | [base de datos.js:284](<../base de datos.js>) | `eliminarVentaCompartidaPorIdAPI(idSql)` | DELETE | `/api19/cotizacion-compartida/id/{idSql}` | idSql | — | `{ok, id}` | Baja por ID interno (ruta alterna a #12) | Lanza `Error` explícito |
| 14 | [base de datos.js:303](<../base de datos.js>) | `obtenerCompartidosAPI(folio)` | GET | `/api19/cotizacion-compartida/{folio}/compartidos` | folio | — | Array JSON | Lectura de compartidos | Lanza `Error` explícito |
| 15 | [base de datos.js:322](<../base de datos.js>) | `generarBoletin(folio, vendedorEmail, datosPedido)` | POST | `/api19/boletin-revisiones/{folio}` | 3 campos | `{usuario_email, comentario:"Emisión inicial del boletín", datos_pedido}` | JSON con `.id` (validado explícitamente en `Logica.js:2336`) | Emisión inicial de boletín | Lanza `Error` explícito ("No se pudo registrar la emisión del boletín") |
| 16 | [base de datos.js:349](<../base de datos.js>) | `generarR1Boletin(folio, vendedorEmail, datosPedido, comentario, status)` | POST | `/api19/boletin-revisiones/{folio}/revisar` | 5 campos | `{status, comentario, usuario_email, datos_pedido}` | JSON | Revisión/reenvío de boletín | Lanza `Error` explícito |
| 17 | [base de datos.js:413-460](<../base de datos.js>) | `guardarDeadlineEnAPI(folio)` | PUT | `/api19/cotizaciones/{folio}` | folio (lee celdas internamente) | `{fecha_entrega_comprometida, forma_pago}` | Valida únicamente `=== 200` (no rango 2xx) | Cálculo y registro de fecha de entrega comprometida | **Misma ruta que #2**, validación de status inconsistente (DEUDA_TECNICA DT-03) |
| 18 | [VendedoresAPI.js:16](../VendedoresAPI.js) | `getVendedorInfoAPI(correoVendedor)` | GET | `/api19/vendedores-folios` | correoVendedor (filtra client-side) | — | Array completo de vendedores | Búsqueda de vendedor por correo | `try/catch`; devuelve `null` |
| 19 | [VendedoresAPI.js:50](../VendedoresAPI.js) | `getVendedoresActivosAPI()` | GET | `/api19/vendedores-folios` | — | — | Array filtrado client-side por `activo` | Listado de vendedores activos | `try/catch`; devuelve `[]` |
| 20 | [VendedoresAPI.js:77](../VendedoresAPI.js) | `getVendedorInfoPorCodigoAPI(codigoVendedor)` | GET | `/api19/vendedores-folios/{codigoVendedor}` | codigoVendedor | — | Objeto JSON | Búsqueda por código | Sin puntos de llamada en el repo (ver INVENTARIO.md) |
| 21 | [DataCRMNegocios.js:280](../DataCRMNegocios.js) | `obtenerUsuarioDataCRMPorCorreo_(correo)` | GET | `/api19/vendedores-folios/buscar?correo={correo}` | correo | — | Objeto con `datacrm_id` | Resolución de vendedor → usuario DataCRM | Lanza `Error` explícito |

### Lectura de la matriz (hecho vs. supuesto)

* **Confirmado desde el consumidor:** método HTTP, ruta, forma del payload enviado y qué campos de la
  respuesta usa el código Apps Script (p. ej. `data.id`, `.id_sql`).
* **No confirmado (requiere al equipo de backend):** esquema completo de la respuesta, campos opcionales,
  códigos de error específicos, límites de payload, autenticación (no se observan cabeceras
  `Authorization` en ninguna de las 21 llamadas; ver sección 5).

### Precisión sobre `id` vs. `id_sql` en la operación #10 (venta compartida)

Se verificó línea por línea el código que **consume** la respuesta de `enviarVentaCompartidaAPI`
(operación #10) para responder si la API devuelve `id` o `id_sql`:

```js
// base de datos.js:213-236 (declaración de enviarVentaCompartidaAPI)
return JSON.parse(body); // ← aquí puedes sacar id_sql si lo necesitas

// Logica.js:1356 (Compartir(), caso 'nuevo')
sh.getRange(rowIndex, 4).setValue(resp.id); // Columna D = id_sql

// Logica.js:1370 (Compartir(), caso 'cambio_persona')
sh.getRange(rowIndex, 4).setValue(resp1.id); // Columna D = id_sql
```

* **Identificador devuelto por la API y efectivamente leído por el código:** `.id` (confirmado; es el
  nombre de propiedad que el código accede en ambos puntos de consumo).
* **Nombre de la columna/variable donde se almacena ese valor:** la columna **D** de la hoja
  `VtaCompartida`, a la que el propio código llama `id_sql` únicamente en sus comentarios — es una
  etiqueta de negocio para esa columna (sugiere que, del lado del servidor, ese valor corresponde a un ID
  de fila SQL), **no evidencia de que el campo JSON se llame literalmente `id_sql`**.
* El comentario de declaración en `base de datos.js` ("aquí puedes sacar id_sql si lo necesitas") es una
  nota del desarrollador original sobre el *significado* del dato, no una cita del esquema real de
  respuesta.
* **Pendiente de confirmar con el equipo de backend de API19:** si la respuesta JSON contiene únicamente
  `id`, o si además incluye un campo separado llamado `id_sql` que el código actual no está leyendo. Con la
  evidencia disponible en este repositorio, lo único verificable es que el código usa `.id`.

## 2. API25 — Proxy interno hacia DataCRM

Host: `https://desarrollotecnologicoar.com/api25/` (mismo host que API19 y API5; API19, API25 y API5 son
**prefijos de ruta distintos bajo el mismo host observado** `desarrollotecnologicoar.com`, no hosts
diferentes — ver corrección de terminología en [ARQUITECTURA.md](./ARQUITECTURA.md). Se tratan como
servicios lógicamente separados porque no comparten rutas ni formato de respuesta, pero esto es una
inferencia del consumidor, no una confirmación de que sean procesos/backends distintos en el servidor).

| Archivo:línea | Función | Método | Ruta | Responsabilidad |
|---|---|---|---|---|
| [DataCRMNegocios.js:153](../DataCRMNegocios.js) | `buscarNegocioEnDataCRMPorCotizacion_` | GET | `/api25/negocios/buscar?cf_1241=...&assigned_user_id=...` | Deduplicación de negocios por URL de cotización |
| [DataCRMNegocios.js:247](../DataCRMNegocios.js) y [Create PDF.js:459](<../Create PDF.js>) | `enviarComentarioDataCRM_` / `sendComentarioDataCRM` | POST | `/api25/comentarios` | Comentario de seguimiento en una oportunidad |
| [DataCRMNegocios.js:343](../DataCRMNegocios.js) | `actualizarColaboradoresContactoDataCRM_` | PUT | `/api25/contactos/{contactId}` | Sincroniza colaboradores del contacto para ventas compartidas |
| [DataCRMNegocios.js:523](../DataCRMNegocios.js) | `actualizarNegocioDataCRM_` | PUT | `/api25/negocios/{recordId}` | Actualiza monto/etapa de un negocio |
| [DataCRMNegocios.js:546](../DataCRMNegocios.js) | `enviarNegocioDataCRM_` | POST | `/api25/negocios` | Crea un negocio nuevo |

Todas las respuestas de API25 siguen el patrón `{success: boolean, data?, error?}`; el código cliente valida
`result.success` además del código HTTP (más estricto que la mayoría de las llamadas a API19).

**Importante:** `https://server8.datacrm.la/...` (DataCRM real) **nunca recibe una petición `UrlFetchApp`**
en este repositorio; solo se arma como texto de URL para mostrarlo al usuario en celdas y alertas (p. ej.
[DataCRMNegocios.js:85](../DataCRMNegocios.js)). Esto sugiere que API25 es un servicio propio de Asia
Robótica que envuelve la API de DataCRM, pero esto **no está confirmado** porque no hay acceso a su código.

## 3. API5 — WhatsApp y autorizaciones

Host: `https://desarrollotecnologicoar.com/api5/` (mismo host observado que API19/API25, prefijo de ruta
`/api5/` distinto).

| Archivo:línea | Función | Método | Ruta | Responsabilidad |
|---|---|---|---|---|
| [WhatsAppAPI.js:20](../WhatsAppAPI.js) (constante `WHATSAPP_API_BASE`) | `enviarWhatsAppPdfVendedor` | POST | `/api5/enviar_pdf_cotizacion` | Envía el PDF de cotización por WhatsApp al vendedor |
| [Logica.js:2669](../Logica.js) | `enviarWhatsAppAutorizacion` | POST | `/api5/enviar_autorizacion_pedido` | Notifica por WhatsApp a administradores una solicitud de ND (Nota de Descuento) >30% |

## 4. Otras integraciones externas

| Servicio | Uso | Evidencia | Observación |
|---|---|---|---|
| **n8n** (`developerar.app.n8n.cloud`) | Webhook saliente tras confirmar boletín, evento `boletin_enviado` | [N8N ASC.js:2](<../N8N ASC.js>), invocado desde [Logica.js:2338](../Logica.js) | Automatización externa; su lógica no está en este repositorio |
| **ConvertAPI** (`v2.convertapi.com`) | Fusión de dos PDFs (cotización + propuesta comercial) | [Create PDF.js:393](<../Create PDF.js>) (`mergePDF`) | Credencial embebida confirmada → **`[REDACTADO]`**, ver sección 5 y DEUDA_TECNICA DT-08 |
| **Google Maps Service** (`Maps.newGeocoder`, `Maps.newDirectionFinder`) | Geocodificación y cálculo de distancia a sede técnica | [Logisticos.js:9](../Logisticos.js), funciones `GOOGLEMAPS_*` | Servicio nativo de Apps Script, no requiere clave propia en el código |
| **PaqueteExpress** (`ctpw.paquetexpress.com.mx`) | Cotización de envíos por paquetería | [Logisticos.js:135](../Logisticos.js) (`paquetexpressAPI`) | Mezcla de **credenciales vacías** (`USER_API`/`PASS_API`) y **credencial embebida confirmada** (`TOKEN_API`) → **`[REDACTADO]`**, ver sección 5 |
| **Google Forms** (vía `FormApp.openById`) | Activar/desactivar aceptación de respuestas en ~40 formularios de cotizadores desplegados | [Triggers.js](../Triggers.js), función `alEditar` (bloque con lista extensa de IDs de formulario) | **Configuración hardcodeada** (no es credencial); indicio de múltiples copias desplegadas del cotizador, ver sección 0 |
| **Web Apps de Apps Script independientes** (`script.google.com/macros/s/...`) | (a) Creación de evento de calendario, (b) recordatorio ND vía macro, (c) webhook legacy "boletín enviado", (d) autorización de ND ("cerebro central") | [Logica.js:166](../Logica.js) (`agregarCalendario`), [Logica.js](../Logica.js) bloque `pago25` dentro de `enviarBoletin`, [Logica.js:1778](../Logica.js) y [Logica.js:1829](../Logica.js) (URL `AKfycbw_89un7...`), [Logica.js:2821](../Logica.js) (`enviarCorreoND`, URL `AKfycbxjI94...`) | **Configuración hardcodeada** (URLs de deployment, no son secretas en sí mismas pero son 4 deployments ajenos a este repositorio); se invocan por `UrlFetchApp.fetch(url)` con parámetros en query string. Su código fuente no es auditable desde aquí |
| **GmailApp / MailApp** | Envío de correos (boletín, autorización, ND, cobranza) | Múltiples ubicaciones en `Logica.js`, `Create PDF.js` | **Configuración hardcodeada**: remitentes y destinatarios fijos por correo (ver DEUDA_TECNICA DT-09) |

## 5. Clasificación de seguridad de credenciales y configuración

Para evitar ambigüedad, se distinguen explícitamente cuatro categorías. **No se reproduce ningún valor real
de clave, token o contraseña** en esta documentación.

| Categoría | Definición | Casos encontrados |
|---|---|---|
| **Credenciales embebidas confirmadas** | El código contiene un valor de secreto/token **no vacío** en texto plano | 1) Parámetro `Secret=` de ConvertAPI — [Create PDF.js:393](<../Create PDF.js>). 2) `TOKEN_API` de PaqueteExpress — [Logisticos.js:200](../Logisticos.js) (constante dentro de `paquetexpressAPI`) |
| **Credenciales vacías** | El código declara una variable para una credencial, pero su valor es una cadena vacía | `USER_API` ([Logisticos.js:198](../Logisticos.js)) y `PASS_API` ([Logisticos.js:199](../Logisticos.js)) de PaqueteExpress, con comentario `// RELLENAR` |
| **Autenticación desconocida** | No se observa ningún mecanismo de autenticación (cabecera `Authorization`, API key en query string, etc.) en las llamadas | **Las 21 operaciones hacia API19** (sección 1), **todas las llamadas a API25** (sección 2) y **ambas llamadas a API5** (sección 3). Es la categoría de mayor extensión y de mayor riesgo para la migración, porque no se sabe qué reemplazar |
| **Configuraciones hardcodeadas (no credenciales)** | Valores fijos de configuración operativa, no secretos de acceso | Lista de ~40 IDs de Google Forms ([Triggers.js](../Triggers.js), `alEditar`); correos/teléfonos de administradores y vendedores ([Logica.js:enviarWhatsAppAutorizacion/enviarCorreoND/enviarCorreoNDCobranza](../Logica.js), [Create PDF.js:sendPDF](<../Create PDF.js>)); IDs de carpetas de Drive y documentos de plantilla ([Contrato.js:findCorrectFolderOnServer](../Contrato.js)); URLs de 4 Web Apps de Apps Script independientes (ver sección 4) |

### Pendientes prioritarios de seguridad (para la Fase 2 de migración)

1. **[Prioridad alta] Revisión del mecanismo de autenticación de API19, API25 y API5** con el equipo que
   opera esa infraestructura, antes de replicar cualquiera de estas 23+ llamadas en la Web App. Si
   actualmente dependen de una lista blanca de IP o de la red interna de Apps Script, la Web App necesitará
   un mecanismo de autenticación explícito (API key, JWT u OAuth) que hoy no existe en el código cliente.
2. **[Prioridad alta] Rotación de las credenciales embebidas confirmadas**: la clave de ConvertAPI
   ([Create PDF.js:393](<../Create PDF.js>)) y el `TOKEN_API` de PaqueteExpress
   ([Logisticos.js](../Logisticos.js)), moviéndolas a `PropertiesService.getScriptProperties()` o al
   gestor de secretos de la futura Web App.
3. **[Prioridad media] Confirmar si la integración de PaqueteExpress está activa en producción** pese a
   tener `USER_API`/`PASS_API` vacíos, o si esas credenciales se inyectan en tiempo de ejecución desde un
   lugar no visible en este repositorio.

## Información pendiente de confirmar

* Autenticación real de API19/API25/API5 (no observable desde el consumidor).
* Código y propósito exacto de los 4 Web Apps de Apps Script independientes referenciados por URL.
* Si la integración con PaqueteExpress está realmente en producción dado que `USER_API`/`PASS_API` aparecen
  vacíos en el código fuente analizado.
* Vigencia de la clave de ConvertAPI (si sigue activa, debe rotarse y moverse a `PropertiesService` antes de
  cualquier publicación de este código).
* Proceso real de creación inicial de cotizaciones (folio, archivo de Sheets, vendedor, equipo) — confirmado
  que no vive en este repositorio (sección 0); requiere localizar y auditar el/los Apps Script vinculados a
  los Google Forms listados en `Triggers.js`.
* Si la respuesta de `enviarVentaCompartidaAPI` (operación #10) contiene un campo `id_sql` adicional al
  `id` que el código actualmente consume.
