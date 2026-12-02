# Modelo de Datos AS-IS — Cotizador AR

* **Versión:** 0.2
* **Estado:** Borrador técnico pendiente de validación
* **Fecha:** 2 de diciembre de 2026
* **Commit de referencia:** 714447a (rama `docs/diagnostico-migracion-webapp`)

## Registro de cambios v0.1 → v0.2

* Se corrige el encabezado de la sección 1: decía "(18)" pero la tabla listaba 19 hojas. Se recalculó el
  inventario completo contando directamente las variables `ss.getSheetByName(...)` declaradas al inicio de
  `Logica.js` más los accesos directos por nombre en otros archivos: el total correcto es **19 hojas**,
  todas pertenecientes al **mismo archivo de Google Sheets** del cotizador (no hay evidencia de que
  ninguna de estas 19 sea un archivo externo).
* Se añade la sección 1.1 distinguiendo explícitamente estas 19 hojas locales de las fuentes de datos
  **externas** (otro archivo de Google Sheets) confirmadas o pendientes de confirmar en el código.
* Se confirma que `Pagos` (`pagosss`) está correctamente incluida en el recuento, con su evidencia exacta.

## Objetivo y alcance

Documentar las hojas, rangos y celdas de Google Sheets identificadas directamente en el código como
portadoras de información de negocio (cotización, ítems, vendedores, pedido, boletines, revisiones, ventas
compartidas). **No se inventan esquemas de base de datos ni fórmulas**: todo lo listado aquí proviene de
referencias literales a `getRange(...)` en el código fuente. No se documentan fórmulas de Sheets en sí
mismas (viven en el archivo de Sheets, no en este repositorio) salvo cuando el propio código Apps Script
las escribe con `setFormula(...)`, en cuyo caso se cita tal cual aparece.

## 1. Hojas identificadas (19) — todas del archivo principal del cotizador

| Hoja | Variable en código | Evidencia |
|---|---|---|
| Cotizador | `cotizadorss` | [Logica.js:3](../Logica.js) |
| Pedido | `pedidoss` | [Logica.js:5](../Logica.js) |
| Financiamiento | `financiass` | [Logica.js:4](../Logica.js) |
| VtaCompartida | `compartirss` | [Logica.js:6](../Logica.js) |
| Combinations | `combinationsss` | [Logica.js:9](../Logica.js) |
| SizeXY | `sizeXYss` | [Logica.js:12](../Logica.js) |
| Banderas | `banderas` | [Logica.js:11](../Logica.js) |
| **Pagos** | `pagosss` | [Logica.js:15](../Logica.js): `var pagosss = ss.getSheetByName('Pagos');` |
| Equipos | `equiposss` | [Logica.js:16](../Logica.js) |
| Permisos protecciones | `permisosss` | [Logica.js:17](../Logica.js) |
| Calculo comisiones | `comisioness` | [Logica.js:18](../Logica.js) |
| AsesorCom | `asesorComss` | [Logica.js:19](../Logica.js) |
| TC USD/MXN | `tcss` | [Logica.js:20](../Logica.js): `var tcss = ss.getSheetByName('TC USD/MXN');` |
| Pagare | `pagaress` | [Logica.js:21](../Logica.js) |
| Revisión | `revision` | [Logica.js:22](../Logica.js) |
| Precios | `precioss` | [Logica.js:26](../Logica.js) |
| Busca el estado | `buscarSedeTecnico` | [Logica.js:28](../Logica.js) |
| Perfil de Descuento | (acceso directo por nombre, sin variable global) | [Triggers.js](../Triggers.js), [Perfil de Desc.js:25](<../Perfil de Desc.js>) |
| Tags | (acceso directo por nombre) | [Contrato.js:16](../Contrato.js) |

Las 19 se obtienen todas mediante `ss.getSheetByName(...)` o
`SpreadsheetApp.getActiveSpreadsheet().getSheetByName(...)` sobre el **mismo objeto de spreadsheet activo**
(`ss`/`SpreadsheetApp.getActiveSpreadsheet()`), nunca mediante `SpreadsheetApp.openById(<otro ID>)`. Esto
es la evidencia que permite afirmar que **todas pertenecen al archivo principal del cotizador**, no a
archivos externos.

## 1.1 Fuentes de datos externas (archivos distintos al cotizador principal)

A diferencia de la sección 1, estas fuentes sí involucran un **ID de Google Sheets distinto** al del
archivo del cotizador:

| Fuente externa | ¿Cómo se accede? | ¿Confirmado o pendiente? | Evidencia |
|---|---|---|---|
| Hoja `"vuelos x destino"` en el archivo `1tlPftL9B-x4xZ3zMCgrHENxTyMyewXOGSrBBKvstBjM` | `SpreadsheetApp.openById('1tlPftL9B...').getSheetByName("vuelos x destino")` — llamada directa de Apps Script | **Confirmado** (ID literal en el código) | [Logisticos.js:353](../Logisticos.js) (`buscaIATA`) y [Logisticos.js:379](../Logisticos.js) (`buscaIATACapital`) |
| Origen de `Precios!A2` (fórmula `IMPORTRANGE(Banderas!$B$30, "Precios!A2:AN104")`) | Fórmula de Sheets escrita por Apps Script (`setFormula`); el ID real del archivo de origen está guardado en la celda `Banderas!B30`, no en el código | **Pendiente de confirmar** — el código solo referencia la celda que contiene el ID, no el ID en sí | [Triggers.js:313](../Triggers.js) (`resetPrecios`), reescrita también en [Triggers.js:1720](../Triggers.js) |
| Origen de `TC USD/MXN!A1` (fórmula `IMPORTRANGE("1PW53fWv7Z7VsyicOrtNZQvQW6guAvruWNkzzNZaAsQU", "TC USD/MXN!A1:B3100")`) | Fórmula de Sheets escrita por Apps Script (`setFormula`), con el ID del archivo origen embebido como literal dentro de la fórmula | **Confirmado** (ID literal dentro de la fórmula, aunque la hoja *destino* `TC USD/MXN` sí es local, ver sección 1) | [Triggers.js:314](../Triggers.js) (`resetPrecios`) |

**Importante:** la hoja local `TC USD/MXN` (sección 1) y el archivo externo de origen del `IMPORTRANGE` son
cosas distintas: la primera vive dentro del cotizador y **recibe** datos importados desde la segunda, que
es un archivo de Google Sheets separado. Lo mismo aplica a `Precios`.

### Resumen del recuento corregido

| Categoría | Cantidad | Detalle |
|---|---|---|
| Hojas locales del archivo principal del cotizador | **19** | Tabla de la sección 1 |
| Archivos externos confirmados (ID literal en el código) | **2** | `vuelos x destino` (Logisticos.js) y el origen de `TC USD/MXN` vía `IMPORTRANGE` (Triggers.js) |
| Archivos externos pendientes de confirmar (ID solo disponible en una celda de Sheets, no en Apps Script) | **1** | Origen de `Precios` vía `IMPORTRANGE(Banderas!$B$30, ...)` |

## 2. Entidad: Cotización (hoja `Cotizador`)

| Campo de negocio | Celda | Evidencia |
|---|---|---|
| Equipo/modelo cotizado | `A9` | [Logica.js:8](../Logica.js) |
| Dimensión X / Y | `B9` / `C9` | [Logica.js:tamanoDefault](../Logica.js) |
| Cliente/contacto | `D4` | [DataCRMNegocios.js:46](../DataCRMNegocios.js) |
| Correo del cliente | `D6` | [Logica.js (Quote2PDF)](../Logica.js) |
| Cantidad de equipos | `E9` | [Triggers.js](../Triggers.js) |
| Moneda de cotización | `O3` | [Logica.js](../Logica.js) (`USD`, `MXN`, `USD->MXN`, `ALL`) |
| Tipo de cambio activo | `O4` | [Logica.js](../Logica.js) |
| Destino (ciudad/estado) | `A28` / `A29` | [Triggers.js](../Triggers.js) |
| Descuento equipo (%, USD, MXN) | `F11` / `I11` / `J11` | [Triggers.js](../Triggers.js) |
| Descuento accesorios (%, USD, MXN) | `F21` / `I21` / `J21` | [Triggers.js](../Triggers.js) |
| Descuento logísticos (%, USD, MXN) | `F32` / `I32` / `J32` | [Triggers.js](../Triggers.js) |
| ND (Nota de Descuento), % y monto | `L7` / `M7` | [Triggers.js](../Triggers.js), [Logica.js:ModificaND](../Logica.js) |
| Subtotal de venta (equipo+accs-descuentos, sin flete/IVA) | `J23` | [Logica.js (Quote2PDF, payload `subtotal_venta`)](../Logica.js) |
| IVA | `I24` / `J24` | [Triggers.js](../Triggers.js) (protegidas contra borrado) |
| Gran total | `J36` | [Logica.js:makePagares](../Logica.js) |
| Folio de cotización | `A47` | [Logica.js (payload API19, múltiples puntos)](../Logica.js) |
| Status de la cotización | `A45` | Ver [FLUJO_COMERCIAL.md](./FLUJO_COMERCIAL.md) |
| Revisión/versión | `A49` | [Logica.js (Quote2PDF, `aumentoVersion`)](../Logica.js) |
| Fecha de última emisión | `D45` | [Logica.js (Quote2PDF)](../Logica.js) |
| URL del negocio DataCRM vinculado | `Q2` | [DataCRMNegocios.js:85](../DataCRMNegocios.js) |
| Fórmula/URL del contacto DataCRM | `Q3` | [DataCRMNegocios.js:obtenerContactoIdDataCRM_](../DataCRMNegocios.js) |
| Usuario asignado en DataCRM | `Banderas!Y2` | [DataCRMNegocios.js:21](../DataCRMNegocios.js) |
| Link/descarga del PDF generado | `R3` / `R4` | [Logica.js (Quote2PDF)](../Logica.js) |

## 3. Entidad: Ítems de cotización (equipo + accesorios)

No existe una "hoja de ítems" separada: los ítems de accesorios viven como filas de la hoja `Cotizador`
(rango **A14:A19**, cantidad en **E14:E19**, color de celda en columna C como señal de estado) y se
sincronizan con API19 mediante `sincronizarAccesoriosCotizacion(folio)` ([Logica.js:1217](../Logica.js)):

| Campo | Celda / columna | Regla observada |
|---|---|---|
| Código de accesorio | Columna A, filas 14-19 | Si está vacío y hay `itemId` → se desactiva en API19 |
| ID de ítem en API19 | Columna C, filas 14-19 (texto) | Si hay código pero no `itemId` → alta; si `colorId == "#ff0000"` → reemplazo; si no → actualización |
| Cantidad | Columna E, filas 14-19 | — |
| Descripción | Columna (offset, ver código) | Leída por `sheet.getRange(row, ...)` en `sincronizarAccesoriosCotizacion` |
| Nomenclatura | Columna 15 (O) | [Logica.js:1230](../Logica.js) |
| ID de ítem de la máquina principal | `C12` | [Logica.js (Quote2PDF)](../Logica.js) |

**Pendiente de confirmar:** los índices de columna exactos para descripción/precio/descuento de accesorios
dentro de `sincronizarAccesoriosCotizacion` dependen de un layout de columnas de la hoja `Cotizador` que no
se reproduce aquí completo por el volumen del código; se referencia solo por archivo:línea.

## 4. Entidad: Pedido (hoja `Pedido`) — datos fiscales y de entrega

Rango fijo **B10:I17**, leído en una sola llamada `getDisplayValues()` por
[DatosPedido.js:1](../DatosPedido.js) (`capturarDatosPedido`):

| Bloque | Campo | Celda |
|---|---|---|
| Fiscal | Razón social | B10 |
| Fiscal | Calle y número | B11 |
| Fiscal | Colonia | B12 |
| Fiscal | Ciudad | B13 |
| Fiscal | Estado | E12 |
| Fiscal | Código postal | E13 |
| Fiscal | Teléfono(s) | B14 |
| Fiscal | Contacto | C15 |
| Fiscal | Correo | B16 |
| Fiscal | RFC | B17 |
| Fiscal | Celular | E17 |
| Entrega | Dirección | G10 |
| Entrega | Entre calles | G11 |
| Entrega | Colonia | G12 |
| Entrega | Ciudad | G13 |
| Entrega | Estado | I13 |
| Entrega | Teléfono(s) | G14 |
| Entrega | Código postal | I14 |
| Entrega | Contacto/asuntos operativos | G15 |
| Entrega | Celular | G16 |
| Entrega | Correo | G17 |

> **Nota de calidad de dato:** el código en `DatosPedido.js:27` lee `texto(15, 8)` (columna **H15**) para
> `entrega.contacto_nombre` en lugar de `texto(15, 7)` (columna **G15**, la indicada en esta tabla y
> confirmada por prueba automatizada). Ver [DEUDA_TECNICA.md](./DEUDA_TECNICA.md) DT-01. Esta tabla refleja
> el mapeo **documentado/esperado**, no el bug.

Otros campos de `Pedido` identificados:

| Campo | Celda | Evidencia |
|---|---|---|
| Forma de pago | `B37` | Valores observados: `Contado`, `Financiamiento`, `Arrendadora`, `Por Definir` — [Logica.js](../Logica.js) |
| Nombre de vendedor | `E4` | [Logica.js](../Logica.js) |
| Fecha de vencimiento de validez | `I52` | [Logica.js (showPedido)](../Logica.js) |
| Monto primer pago | `B38` | [Logica.js:enviarBoletin (pago25)](../Logica.js) |

## 5. Entidad: Vendedores

No vive en una hoja propia del cotizador: la hoja `AsesorCom` solo provee la lista para validación
desplegable (`Logica.js:showPedido`); los datos reales (nombre, teléfono, correo, código, región,
`folder_id`, `activo`) se consultan a **API19** (`/api19/vendedores-folios`, ver
[INTEGRACIONES.md](./INTEGRACIONES.md) #18-21). El comentario en
[VendedoresAPI.js:1-4](../VendedoresAPI.js) confirma explícitamente que esto reemplaza "la hoja obsoleta de
búsqueda de vendedores".

## 6. Entidad: Boletines y Revisiones

| Campo | Ubicación | Evidencia |
|---|---|---|
| Payload `datos_pedido` (fiscal + entrega) | Construido desde `Pedido!B10:I17` | [DatosPedido.js](../DatosPedido.js) → enviado a API19 vía `generarBoletin`/`generarR1Boletin` |
| Flag de boletín ya enviado | `Banderas!B21` | [Logica.js](../Logica.js), [Re-enviar.js](../Re-enviar.js) |
| ND / Revisión (% y montos) | Hoja `Revisión`, celdas `A2` (%), `B1`/`B2`/`B4` (subtotal/montoND/total), `H2`-`H4` (autorización) | [Logica.js:ModificaND, enviarCorreoND, atenderSolicitud](../Logica.js) |
| Contador de boletines (uso interno API19) | `Banderas!U2` | [Re-enviar.js:14-16](../Re-enviar.js) |

## 7. Entidad: Ventas compartidas (hoja `VtaCompartida`)

| Columna | Campo | Evidencia |
|---|---|---|
| B | Persona/vendedor | [Triggers.js (alEditar sobre VtaCompartida)](../Triggers.js) |
| C | Porcentaje compartido | ídem |
| D | ID SQL devuelto por API19 (`id_sql`) | ídem |
| E | Status de fila (`nuevo`, `cambio_persona`, `cambio_porcentaje`, `eliminar`, `sin_cambios`) | calculado por `onEdit`, consumido por `Compartir()` ([Logica.js:1296](../Logica.js)) |
| F | Código de vendedor | [Logica.js:Compartir](../Logica.js) |
| G | Correo de vendedor | ídem |
| H | URL del negocio DataCRM asociado a esa fila | ídem, también `H1` contiene el encabezado `url_negocio_datacrm` |
| C5 (fuera del rango A2:H4) | Total de porcentaje compartido (debe ser exactamente `1` = 100%) | [Logica.js:Compartir](../Logica.js) |

## 8. Entidad: Catálogo de Equipos (hoja `Equipos`)

Columnas referenciadas por nombre de encabezado (no por letra fija, usando `indexOf` sobre la fila de
encabezados):

| Encabezado de columna | Uso | Evidencia |
|---|---|---|
| `ANTICIPO mín` | Porcentaje mínimo de anticipo requerido por equipo | [Logica.js:comprobarAnticipo](../Logica.js) |
| `Enganche Min` | Enganche mínimo permitido en financiamiento | [Triggers.js (hoja Financiamiento, celda F9)](../Triggers.js) |
| `Plazo` | Plazo máximo de financiamiento en meses | [Triggers.js](../Triggers.js) |
| `IDPropComercial` | ID de plantilla de Google Docs de propuesta comercial por equipo | [Create PDF.js:getPropComercialId](<../Create PDF.js>) |
| `Blade` | Indicador de marca/submarca del equipo | ídem |
| `S2` / `U2` | Plazo de entrega (semanas) y texto de plazo mostrado | [Logica.js:modificarPlazo, cambiarTE](../Logica.js) |

## Información pendiente de confirmar

* ID real del archivo externo de origen de `Precios` (actualmente solo referenciado indirectamente vía
  `Banderas!B30`, ver sección 1.1).
* Esquema completo de columnas de `Equipos`, `Precios`, `Combinations` y `SizeXY` más allá de las columnas
  citadas explícitamente en el código (requiere acceso directo al archivo de Sheets).
* Si existen hojas adicionales usadas solo desde fórmulas internas de Sheets (no visibles desde Apps
  Script) que también deban migrarse.
* Confirmación de negocio de los campos no observados aquí (p. ej. reglas fiscales de México para RFC,
  régimen fiscal) que probablemente deban agregarse para una Web App de facturación moderna.
