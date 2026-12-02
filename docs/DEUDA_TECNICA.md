# Deuda Técnica — Cotizador AR

* **Versión:** 0.2
* **Estado:** Borrador técnico pendiente de validación
* **Fecha:** 2 de diciembre de 2026
* **Commit de referencia:** 714447a (rama `docs/diagnostico-migracion-webapp`)

## Registro de cambios v0.1 → v0.2

* **DT-01** se amplía para distinguir explícitamente: fallo reproducido por prueba automatizada, mapeo
  esperado según documentación, ubicación real en Sheets (pendiente de confirmar) y afectación histórica en
  producción (pendiente de investigar). No se modifica el código.
* **DT-11** se divide en dos hallazgos separados para distinguir credenciales **vacías** de credenciales
  **embebidas confirmadas** (antes estaban mezcladas en un solo hallazgo).
* Se añade **DT-13**: autenticación desconocida de API19/API25/API5, registrado como pendiente prioritario
  de seguridad, junto con la rotación de credenciales embebidas (DT-08 y el nuevo DT-11b).
* Se añade la sección "Clasificación de seguridad" como referencia cruzada a
  [INTEGRACIONES.md](./INTEGRACIONES.md) sección 5.

## Objetivo y alcance

Registrar hallazgos técnicos verificados en el código, cada uno con evidencia concreta (archivo y línea),
severidad e impacto en la migración a Web App. **No se corrige ningún hallazgo en este documento ni en el
código** (restricción explícita de esta fase).

## Convenciones

* **Severidad:** Crítica / Alta / Media / Baja.
* **Estado:** Todos los hallazgos están en estado **Abierto** (detectados en este diagnóstico, sin acción
  tomada).

## Hallazgos

### DT-01 — Defecto abierto en captura de `entrega.contacto_nombre` (no corregido)

Este hallazgo permanece **abierto**; a continuación se distinguen explícitamente sus cuatro componentes
para no mezclar hecho verificado con hipótesis:

1. **Fallo reproducido mediante prueba automatizada (hecho verificado):** ejecutando
   `node --test tests\datosPedido.test.cjs` en el commit de referencia, el caso "captura cada celda fiscal
   y entrega sin mezclar direcciones" falla de forma determinista y reproducible. El resultado exacto fue
   6 de 7 casos exitosos, con este caso como único fallo (ver [QA.md](./QA.md)).
2. **Mapeo esperado según documentación (hecho documental, no necesariamente el dato real en Sheets):**
   `docs/README.md` (sección heredada del README original) y [MODELO_DATOS.md](./MODELO_DATOS.md) listan
   `Entrega | Contacto/asuntos operativos | G15`. El código en `DatosPedido.js:27` usa `texto(15, 8)`
   (columna **H**), no `texto(15, 7)` (columna **G**, la documentada). Es además el único campo del bloque
   `entrega` que no usa columna 7: los otros 8 campos de `entrega` (`calle_numero`, `entre_calles`,
   `colonia`, `ciudad`, `telefono`, `celular`, `contacto_email`) sí usan columna 7, y solo `estado`/
   `codigo_postal` usan columna 9 por celdas combinadas — ese patrón es evidencia adicional (no prueba
   definitiva) a favor de que G15 es el mapeo correcto. Esta discrepancia entre código y documentación es
   lo que hace fallar el caso de prueba (cuyo fixture sigue el mapeo documentado).
3. **Ubicación real de la celda en la hoja `Pedido` de producción (pendiente de confirmar):** este
   repositorio no tiene acceso al archivo real de Google Sheets; no se puede confirmar si, en la plantilla
   o en las hojas ya desplegadas, el campo "Contacto/asuntos operativos" vive físicamente en G15, en H15, o
   si existe alguna fusión de celdas (`merge`) que haga que ambas referencias apunten al mismo valor
   visible. **No se asume que el código esté necesariamente equivocado sin verificar esto directamente en
   Sheets.**
4. **Afectación histórica en producción (pendiente de investigar):** no hay forma de confirmar desde este
   repositorio si boletines ya emitidos tienen este campo vacío en la base de datos de API19; requiere una
   consulta directa a esa base de datos por parte del equipo de backend.

* **Archivo y línea:** [DatosPedido.js:27](../DatosPedido.js)
* **Impacto:** Si la celda real en Sheets es G15 (como documenta el README), el campo
  `datos_pedido.entrega.contacto_nombre` enviado a API19 llega vacío. Si la celda real fuera H15, el
  defecto estaría en la documentación, no en el código — de ahí la importancia de no corregir el código
  todavía sin verificar la celda real.
* **Severidad:** Alta (condicionada a la confirmación del punto 3; se mantiene Alta por precaución mientras
  no se descarte afectación en producción).
* **Recomendación:** (a) Verificar directamente en la hoja `Pedido` de la plantilla y de al menos una
  cotización real cuál celda contiene físicamente el dato de contacto de entrega; (b) solo después,
  decidir si se corrige `DatosPedido.js` o la documentación; (c) consultar con negocio/backend si hay
  boletines históricos afectados antes de cualquier corrección.
* **Estado:** Abierto. **No se modifica el código en esta fase.**

### DT-02 — Función duplicada `obtenerCPAutomatico`

* **Descripción:** La misma función se declara dos veces en el mismo archivo; la segunda declaración
  sobrescribe silenciosamente a la primera en tiempo de ejecución (comportamiento estándar de `var
  function` en JS, pero no documentado ni intencional aquí).
* **Evidencia:** Dos definiciones idénticas en su propósito, con la segunda etiquetada como "Función
  Maestra".
* **Archivo y línea:** [Logisticos.js:276](../Logisticos.js) y [Logisticos.js:300](../Logisticos.js)
* **Impacto:** Bajo riesgo funcional inmediato (la segunda versión gana y es ligeramente más robusta), pero
  confunde el mantenimiento y puede ocultar cuál versión realmente se ejecuta.
* **Severidad:** Media.
* **Recomendación:** Eliminar la primera declaración antes de portar esta lógica a la Web App.
* **Estado:** Abierto.

### DT-03 — Mismo endpoint de API19 implementado por funciones distintas con validación inconsistente

* **Descripción:** `apiActualizarItemMaquina` y `apiActualizarItemCotizacion` llaman exactamente a la misma
  ruta (`PUT /api19/cotizacion-items/{folio}/items/{itemId}`) con payloads parcialmente distintos.
  Adicionalmente, `apiActualizarCotizacion` y la lógica interna de `guardarDeadlineEnAPI` llaman ambas a
  `PUT /api19/cotizaciones/{folio}`, pero la primera valida `status >= 200 && status < 300` y la segunda
  valida únicamente `resp.getResponseCode() !== 200` (rechazaría, por ejemplo, un `201 Created`).
* **Archivo y línea:** [base de datos.js:91](<../base de datos.js>), [base de datos.js:110](<../base de datos.js>), [base de datos.js:31](<../base de datos.js>), [base de datos.js:413-460](<../base de datos.js>)
* **Impacto:** Mantenimiento duplicado; riesgo de que una corrección se aplique en una función y no en la
  otra para el mismo endpoint.
* **Severidad:** Media.
* **Recomendación:** Unificar en una sola función cliente por endpoint antes de migrar esta capa a la Web
  App.
* **Estado:** Abierto.

### DT-04 — Referencias a funciones sin implementación (UI muerta)

* **Descripción:** Varios botones de menú/sidebar invocan funciones de Apps Script que no existen en
  ningún archivo `.js` del repositorio. Se confirmó la ausencia de librerías externas en `appsscript.json`
  (`"dependencies": {}`), por lo que no pueden estar definidas fuera del repo.
* **Evidencia:** `BatchQuote()`, `SavePDFbatch()`, `SendPDFbatch()` y `Comichas` (botones en `page.html` y
  entrada de submenú en `Triggers.js`); `cambioPorcentaje(decimal)` (único uso dentro de
  `arrendadora.html`, que a su vez no se abre desde ningún `createHtmlOutputFromFile('arrendadora')` en el
  repositorio).
* **Archivo y línea:** [page.html:41-47](../page.html), [Triggers.js:23](../Triggers.js),
  [arrendadora.html:98](../arrendadora.html)
* **Impacto:** Pulsar esos botones en producción lanza un error de Apps Script ("Script function not
  found"); `arrendadora.html` es código completamente inalcanzable.
* **Severidad:** Media (afecta UX si se usan; no bloquea el flujo principal).
* **Recomendación:** Confirmar con el equipo si esta funcionalidad se retiró intencionalmente; si no, es
  una regresión a resolver antes de dar por completo el inventario para la Web App.
* **Estado:** Abierto.

### DT-05 — Manejo de errores HTTP inconsistente en el cliente de API19

* **Descripción:** De las 21 operaciones cliente hacia API19, unas lanzan `Error` explícito ante códigos
  fuera de 2xx (p. ej. `enviarVentaCompartidaAPI`, `generarBoletin`), otras solo loguean sin propagar el
  error (`agregarAccesorio`, `apiActualizarCotizacion`), y al menos una no valida el código de respuesta en
  absoluto (`desactivarAccesorio`, `registrarHistorialCotizacion`, `registrarArchivoCotizacion`).
* **Evidencia:** Ver matriz completa en [INTEGRACIONES.md](./INTEGRACIONES.md), columna "Manejo de
  errores".
* **Archivo y línea:** [base de datos.js:129](<../base de datos.js>) (ejemplo de no validación)
* **Impacto:** Fallos silenciosos: una desactivación de accesorio o un registro de historial podría fallar
  en el servidor sin que el vendedor ni el sistema se enteren.
* **Severidad:** Alta.
* **Recomendación:** Definir un único patrón de manejo de errores para el cliente HTTP antes de reutilizar
  esta capa en la Web App.
* **Estado:** Abierto.

### DT-06 — Acoplamiento fuerte a celdas fijas de Google Sheets

* **Descripción:** La práctica totalidad de la lógica de negocio lee y escribe celdas por notación A1
  fija (`cotizadorss.getRange('A45')`, etc.), sin una capa de abstracción de datos. `Triggers.js` (2,297
  líneas) implementa gran parte de las reglas de negocio directamente dentro del evento `onEdit`.
* **Evidencia:** Más de 300 referencias a `getRange('...')` solo en `Logica.js` y `Triggers.js` (conteo
  aproximado por inspección, no exhaustivo).
* **Archivo y línea:** [Logica.js:1-28](../Logica.js) (variables globales por hoja), [Triggers.js:353](../Triggers.js) (`onEdit`)
* **Impacto:** Cualquier reescritura de esta lógica para una Web App requiere reinterpretar manualmente
  cada celda y su significado; no hay capa de modelo reutilizable.
* **Severidad:** Crítica (es el principal bloqueador de migración incremental).
* **Recomendación:** Priorizar la extracción de "reglas de negocio puras" (cálculo de descuento, anticipo
  mínimo, etc.) a funciones sin dependencia de `SpreadsheetApp` antes de portar a la Web App.
* **Estado:** Abierto.

### DT-07 — Código muerto comentado de gran tamaño

* **Descripción:** `Contrato.js` conserva ~180 líneas de versiones previas de `substituteDataDoc` comentadas
  en bloque, en lugar de usar control de versiones para preservarlas.
* **Archivo y línea:** [Contrato.js](../Contrato.js), bloque comentado inmediatamente antes de la
  implementación activa de `substituteDataDoc` (línea 241).
* **Impacto:** Dificulta la lectura y aumenta el riesgo de que alguien reactive lógica obsoleta por error.
* **Severidad:** Baja.
* **Recomendación:** Eliminar el código comentado; la versión anterior ya está preservada en el historial
  de Git.
* **Estado:** Abierto.

### DT-08 — Clave de servicio de terceros embebida en el código fuente

* **Descripción:** La función de fusión de PDFs construye la URL de ConvertAPI con un parámetro `Secret=`
  cuyo valor está escrito en texto plano en el código fuente.
* **Archivo y línea:** [Create PDF.js:393](<../Create PDF.js>) (`mergePDF`)
* **Impacto:** Si el repositorio se vuelve público o cambia de visibilidad, la clave quedaría expuesta;
  cualquier tercero con el código podría consumir cuota de esa cuenta de ConvertAPI.
* **Severidad:** Alta (exposición de credencial).
* **Recomendación:** Rotar la clave y moverla a `PropertiesService.getScriptProperties()` o a un secreto
  gestionado por la futura Web App; **no se reproduce el valor en esta documentación**.
* **Estado:** Abierto.

### DT-09 — Lógica de negocio dependiente de correos/teléfonos hardcodeados

* **Descripción:** Decenas de ramas `if (correoVendedor == '...')` seleccionan firma de correo, BCC y
  remitente por dirección de correo electrónica textual; igualmente, los destinatarios de alertas de ND
  (Nota de Descuento) y cobranza son listas de correos/teléfonos fijos en el código.
* **Archivo y línea:** [Create PDF.js:sendPDF](<../Create PDF.js>) (cadena de `else if (bcc == '...')`),
  [Logica.js:enviarWhatsAppAutorizacion](../Logica.js) (arreglo `destinatarios` con nombres y teléfonos
  fijos), [Logica.js:enviarCorreoND / enviarCorreoNDCobranza](../Logica.js) (constantes `emailAdmin`,
  `emailCobranza`)
* **Impacto:** Cualquier cambio de personal (altas, bajas, cambio de puesto) requiere modificar y
  redesplegar código en lugar de un catálogo de configuración.
* **Severidad:** Media.
* **Recomendación:** Mover estas listas a una hoja de configuración o a la futura capa de configuración de
  la Web App.
* **Estado:** Abierto.

### DT-10 — Inconsistencia de literales de estado de cotización

* **Descripción:** La mayoría del código usa el literal `'BoletinEnviado'` para el estado final de venta
  exitosa, pero `showPedido()` compara contra el literal distinto `'Boletin'`, que no se usa en ninguna otra
  parte del código para fijar el estado (`cotizadorss.getRange('A45').setValue(...)` nunca escribe
  `'Boletin'`).
* **Archivo y línea:** [Logica.js:640](../Logica.js) (`showPedido`), comparar con las ~15 ocurrencias de
  `'BoletinEnviado'` en el mismo archivo. Ver también [FLUJO_COMERCIAL.md](./FLUJO_COMERCIAL.md) sección
  2.4.
* **Impacto:** Esa rama de `showPedido()` es inalcanzable en la práctica porque el estado real nunca es
  exactamente `'Boletin'`.
* **Severidad:** Baja.
* **Recomendación:** Confirmar si `'Boletin'` fue un estado legacy y, si no se usa, documentarlo como
  código muerto antes de formalizar la máquina de estados para la Web App.
* **Estado:** Abierto.

### DT-11 — Credenciales vacías en la integración con PaqueteExpress

* **Descripción:** La integración con PaqueteExpress declara `USER_API` y `PASS_API` como cadenas vacías
  con el comentario `// RELLENAR`. **Categoría de seguridad: credencial vacía** (no hay valor expuesto,
  pero tampoco hay credencial funcional en el código tal como está).
* **Archivo y línea:** [Logisticos.js:198](../Logisticos.js) (`USER_API`), [Logisticos.js:199](../Logisticos.js) (`PASS_API`), dentro de `paquetexpressAPI`.
* **Impacto:** No se puede confirmar si esta integración funciona en producción tal como está en el
  repositorio; si las credenciales se completan en otro lugar (Script Properties, por ejemplo) no es
  visible en este código.
* **Severidad:** Media.
* **Recomendación:** Confirmar con el equipo si esta integración está activa y, de ser así, dónde residen
  las credenciales reales.
* **Estado:** Abierto.

### DT-11b — Credencial embebida confirmada: `TOKEN_API` de PaqueteExpress

* **Descripción:** A diferencia de `USER_API`/`PASS_API` (DT-11, vacías), la constante `TOKEN_API` de la
  misma integración **sí contiene un valor fijo no vacío** escrito en texto plano en el código fuente.
  **Categoría de seguridad: credencial embebida confirmada** (igual categoría que DT-08).
* **Archivo y línea:** [Logisticos.js:200](../Logisticos.js) (`paquetexpressAPI`).
* **Impacto:** Si el repositorio cambia de visibilidad, este token quedaría expuesto a terceros.
* **Severidad:** Alta (exposición de credencial, igual criterio que DT-08).
* **Recomendación:** Rotar el token y moverlo a `PropertiesService.getScriptProperties()`; **no se
  reproduce el valor en esta documentación**.
* **Estado:** Abierto.

### DT-12 — Archivos obsoletos no eliminados del repositorio

* **Descripción:** `SalesUp.js` y `api_upnify.js` contienen únicamente un comentario ("Migrado a DataCRM")
  tras una migración confirmada en el historial de Git (commit `2e921d8`: *"se quitó todo lo que tiene que
  ver con upnify"*).
* **Archivo y línea:** [SalesUp.js](../SalesUp.js), [api_upnify.js](../api_upnify.js)
* **Impacto:** Ruido en el inventario; riesgo de que alguien asuma que siguen activos.
* **Severidad:** Baja.
* **Recomendación:** Eliminarlos del repositorio (ya están preservados en el historial de Git).
* **Estado:** Abierto.

### DT-13 — Autenticación desconocida en API19, API25 y API5 (nuevo en v0.2, pendiente prioritario)

* **Descripción:** Ninguna de las 21 operaciones cliente hacia API19, ninguna llamada hacia API25, y
  ninguna de las 2 llamadas hacia API5 incluye cabecera `Authorization`, API key en query string, cookie
  de sesión, ni ningún otro mecanismo de autenticación visible en el código Apps Script. Ver matriz
  completa y categorización en [INTEGRACIONES.md](./INTEGRACIONES.md) secciones 1-3 y 5.
* **Evidencia:** Revisión de las opciones (`options`) de **todas** las llamadas `UrlFetchApp.fetch(...)` en
  `base de datos.js`, `VendedoresAPI.js`, `DataCRMNegocios.js`, `WhatsAppAPI.js`, `Create PDF.js`
  (`sendComentarioDataCRM`): ninguna construye un objeto `headers` con credenciales.
* **Archivo y línea:** Transversal; ver matriz en [INTEGRACIONES.md](./INTEGRACIONES.md).
* **Impacto:** No se puede determinar, solo desde este repositorio, si estas APIs están protegidas por un
  mecanismo externo (IP allowlist, red privada, proxy) o si están efectivamente abiertas. Esto es un riesgo
  de seguridad **desconocido** que debe cerrarse antes de decidir cómo la futura Web App se autenticará
  contra estos mismos backends.
* **Severidad:** Alta (por ser un riesgo no cuantificado, no porque se haya confirmado una vulnerabilidad).
* **Recomendación:** Solicitar al equipo que opera API19/API25/API5 documentación formal de su mecanismo de
  autenticación **antes** de replicar estas llamadas en la Web App. Tratar como **pendiente prioritario**
  junto con la rotación de credenciales de DT-08 y DT-11b.
* **Estado:** Abierto.

## Resumen por severidad

| Severidad | Cantidad | IDs |
|---|---|---|
| Crítica | 1 | DT-06 |
| Alta | 5 | DT-01, DT-05, DT-08, DT-11b, DT-13 |
| Media | 5 | DT-02, DT-03, DT-04, DT-09, DT-11 |
| Baja | 3 | DT-07, DT-10, DT-12 |

## Clasificación de seguridad (referencia cruzada)

Ver [INTEGRACIONES.md](./INTEGRACIONES.md) sección 5 para la tabla completa de clasificación
(credenciales embebidas confirmadas / vacías / autenticación desconocida / configuración hardcodeada) y
los 3 pendientes prioritarios de seguridad para la Fase 2.


## Información pendiente de confirmar

* DT-01: ubicación real de la celda de contacto de entrega en la hoja `Pedido` de producción (G15 vs H15),
  y si ya afectó boletines reales (requiere consulta directa a Sheets y a la base de datos de API19).
* Vigencia real de la clave de ConvertAPI (DT-08) y del token de PaqueteExpress (DT-11b).
* Mecanismo de autenticación real de API19/API25/API5 (DT-13) — pendiente prioritario.
* Si los botones/funciones de DT-04 fueron retirados a propósito.
