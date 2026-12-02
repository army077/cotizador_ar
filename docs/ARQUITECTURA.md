# Arquitectura AS-IS — Cotizador AR

* **Versión:** 0.2
* **Estado:** Borrador técnico pendiente de validación
* **Fecha:** 2 de diciembre de 2026
* **Commit de referencia:** 714447a (rama `docs/diagnostico-migracion-webapp`)

## Registro de cambios v0.1 → v0.2

* Se elimina la afirmación de que Google Sheets es la "única fuente de verdad": existen operaciones de
  persistencia real hacia **API19** (cotización, ítems, historial, boletines, compartidas, vendedores) que
  conviven con el estado almacenado en Sheets. Se reemplaza por una matriz de responsabilidades y fuente de
  información (sección 2.1) que distingue, para cada dominio de datos, dónde vive el valor "oficial".
* Se corrige la terminología de hosts: API19, API25 y API5 **no son hosts distintos**; son **prefijos de
  ruta diferentes bajo el mismo host observado** `desarrollotecnologicoar.com`.

## Objetivo y alcance

Documentar la arquitectura **actual** del cotizador a partir de evidencia directa del código fuente: qué
componentes existen, qué responsabilidad tiene cada uno y cómo se comunican. No propone arquitectura
objetivo (TO-BE). Los diagramas usan sintaxis Mermaid.

## 1. Vista de componentes

```mermaid
flowchart TB
    subgraph GS["Google Sheets (plantilla de cotización)"]
        SHEETS["Hojas: Cotizador, Pedido, Financiamiento,\nVtaCompartida, Equipos, Precios, Banderas,\nRevisión, Pagare, Perfil de Descuento, etc."]
    end

    subgraph GAS["Google Apps Script (16 .js + 6 .html, contenedor-bound)"]
        TRIG["Triggers.js\nonOpen / onEdit / alEditar"]
        LOGICA["Logica.js\nOrquestación, menú, flujo cotización-pedido-boletín"]
        PDF["Create PDF.js / Contrato.js\nGeneración de PDF y contratos"]
        BD["base de datos.js / VendedoresAPI.js\nCliente HTTP de API19"]
        CRM["DataCRMNegocios.js\nCliente HTTP de API25"]
        WA["WhatsAppAPI.js\nCliente HTTP de API5"]
        N8N["N8N ASC.js\nWebhook saliente"]
        LOGIS["Logisticos.js\nDistancias / vuelos / paquetería"]
        DESC["Perfil de Desc.js / Extras.js\nDescuentos y utilidades"]
    end

    subgraph BACKEND["Backend propio - MISMO HOST desarrollotecnologicoar.com, distinto prefijo de ruta por servicio"]
        API19["/api19/\nCotizaciones, ítems, historial,\nboletines, compartidas, vendedores"]
        API25["/api25/\nProxy de negocios/comentarios/contactos"]
        API5["/api5/\nWhatsApp y autorizaciones"]
    end

    subgraph EXTERNO["Servicios externos"]
        DRIVE["Google Drive\nPDFs, contratos, carpetas de pedido"]
        DOCS["Google Docs\nPlantillas de contrato/pre-contrato"]
        DATACRM["DataCRM (server8.datacrm.la)\nSolo como enlace mostrado al usuario;\nnunca se invoca por HTTP desde este repo"]
        MAPS["Google Maps Service\n(Geocoder / DirectionFinder)"]
        CONVERTAPI["ConvertAPI (v2.convertapi.com)\nFusión de PDFs, clave embebida en URL"]
        PAQ["PaqueteExpress API\nCotización de envíos"]
        GASWEB["Web Apps de Apps Script independientes\n(script.google.com/macros/s/...)\nCalendario, recordatorios ND, boletín legacy"]
        GMAIL["GmailApp / MailApp\nEnvío de correo"]
    end

    SHEETS <--> TRIG
    TRIG --> LOGICA
    LOGICA --> PDF
    LOGICA --> BD
    LOGICA --> CRM
    LOGICA --> WA
    LOGICA --> N8N
    LOGICA --> LOGIS
    LOGICA --> DESC
    PDF --> DRIVE
    PDF --> DOCS
    PDF --> CONVERTAPI
    BD -->|HTTPS JSON| API19
    CRM -->|HTTPS JSON| API25
    WA -->|HTTPS JSON| API5
    CRM -.->|solo URL mostrada, no HTTP| DATACRM
    LOGIS --> MAPS
    LOGIS --> PAQ
    LOGICA --> GASWEB
    LOGICA --> GMAIL
```

**Hecho confirmado:** no existe `doGet`/`doPost` en ningún archivo `.js` del repositorio (búsqueda
exhaustiva sin coincidencias). El proyecto **no es una Web App de Apps Script desplegada**; toda interacción
ocurre vía menú de Sheets (`onOpen`, `Logica.js:31`), diálogos modales (`HtmlService.createHtmlOutputFromFile`)
y disparadores de edición (`Triggers.js:353` `onEdit`, `Triggers.js:2207` `alEditar`).

## 2. Responsabilidades por componente

| Componente | Responsabilidad | Evidencia |
|---|---|---|
| Google Sheets (hojas) | Catálogo, precios, parámetros de descuento y **estado de trabajo en curso** de la cotización (ver matriz de fuente de información en 2.1 — **no** es la única fuente de verdad para todos los dominios de datos) | 19 hojas referenciadas por nombre en `Logica.js:3-26` (ver [MODELO_DATOS.md](./MODELO_DATOS.md)) |
| Triggers.js | Validación reactiva de celdas, bloqueo de rangos protegidos, recálculo de descuentos/TC, apertura de menú | `Triggers.js:4` (`onOpen`), `Triggers.js:353` (`onEdit`) |
| Logica.js | Orquesta el ciclo cotización → pedido → boletín; construye y envía payloads a API19; dispara PDF, correo, CRM | `Logica.js:780` (`Quote2PDF`), `Logica.js:1891`/`Re-enviar.js:67` (`enviarBoletin`) |
| Create PDF.js / Contrato.js | Exporta hojas a PDF (vía URL de export de Sheets autenticada con `ScriptApp.getOAuthToken()`), fusiona con propuesta comercial, genera contrato desde plantilla de Docs con reemplazo de tags | `Create PDF.js:246` (`convertSpreadsheetToPdf`), `Contrato.js:241` (`substituteDataDoc`) |
| base de datos.js / VendedoresAPI.js | Cliente HTTP hacia API19: CRUD de cotización, ítems, historial, archivos, compartidas, boletines, vendedores | Ver matriz completa en [INTEGRACIONES.md](./INTEGRACIONES.md) |
| DataCRMNegocios.js | Cliente HTTP hacia API25: crear/actualizar/cerrar negocios, comentarios, colaboradores de contacto | `DataCRMNegocios.js:546` (`enviarNegocioDataCRM_`) |
| WhatsAppAPI.js | Notifica por WhatsApp el PDF generado, resolviendo el teléfono del vendedor vía API19 | `WhatsAppAPI.js:20` |
| N8N ASC.js | Dispara un webhook saliente a n8n al confirmarse el boletín (automatización externa no documentada en este repo) | `N8N ASC.js:2` |
| Logisticos.js | Calcula distancia a sede técnica (Google Maps), costo de vuelo (hoja externa por ID), cotiza paquetería (API propia de PaqueteExpress) | `Logisticos.js:9`, `:135`, `:326` |
| Perfil de Desc.js | Calcula tope/recomendado de descuento de promoción y aplica reglas de TC de promoción | `Perfil de Desc.js:39` (`getRangoPromoMXN`) |

## 2.1 Matriz de responsabilidades y fuente de información (por dominio de datos)

Esta matriz reemplaza la afirmación genérica de "Sheets es la fuente de verdad": cada dominio de datos
tiene una fuente distinta, y en varios casos **coexisten dos copias** (una en Sheets, otra en API19) sin
que el código garantice sincronización automática en ambos sentidos.

| Dominio de datos | Fuente observada en este repositorio | ¿Hay persistencia en API19? | Evidencia |
|---|---|---|---|
| Cabecera de cotización (status, montos, moneda, TC) | **Ambas**: Sheets (`Cotizador!A45`, etc.) es lo que el usuario edita en vivo; se replica a API19 vía `apiActualizarCotizacion`/`guardarDeadlineEnAPI` en los puntos de `Quote2PDF` que generan PDF | Sí | [base de datos.js:31](<../base de datos.js>), [Logica.js:1173](../Logica.js) |
| Ítems de la cotización (máquina + accesorios) | **Ambas**: filas de `Cotizador!A14:A19` son la captura; se sincronizan a API19 vía `sincronizarAccesoriosCotizacion` | Sí | [Logica.js:1217](../Logica.js) |
| Historial de cambios de estado | **Solo API19** (Sheets no guarda un historial propio, solo el estado actual) | Sí (es la única copia) | [base de datos.js:168](<../base de datos.js>) |
| Datos fiscales/entrega del pedido | **Sheets** (`Pedido!B10:I17`) es la captura; se envía a API19 solo en el momento de emitir/revisar el boletín, no en cada edición | Sí, pero de forma puntual (no continua) | [DatosPedido.js](../DatosPedido.js), [base de datos.js:322](<../base de datos.js>) |
| Ventas compartidas | **Ambas**: `VtaCompartida!A2:H4` es la captura; el ID devuelto por API19 se guarda de vuelta en la columna D | Sí | [base de datos.js:213](<../base de datos.js>), [Logica.js:1296](../Logica.js) |
| Vendedores (nombre, teléfono, correo, código, región) | **Solo API19** (`/api19/vendedores-folios`); la hoja `AsesorCom` solo provee una lista de validación de nombres, no los datos completos | Sí (es la única copia; reemplaza explícitamente una hoja previa) | [VendedoresAPI.js:1-4](../VendedoresAPI.js) |
| Catálogo de equipos, precios, combinaciones, tamaños | **Solo Sheets** (`Equipos`, `Precios`, `Combinations`, `SizeXY`); no se encontró ninguna llamada a API19 que lea o escriba este catálogo | No (sin evidencia) | Ausencia de llamadas a API19 en `Logisticos.js`/`Perfil de Desc.js` relacionadas con catálogo |
| Oportunidades/negocios comerciales | **Solo API25/DataCRM**; Sheets solo guarda la URL del negocio (`Cotizador!Q2`) como referencia de conveniencia, no como dato autoritativo | No aplica a API19 (API25 es el sistema de registro) | [DataCRMNegocios.js:85](../DataCRMNegocios.js) |

**Fuentes observadas vs. oficiales (hecho vs. pendiente):** todo lo anterior es lo que se **observa desde
el código cliente** (qué lee y qué escribe Apps Script). Cuál de las dos copias es la "fuente de verdad
oficial" en caso de conflicto (por ejemplo, si alguien edita `Cotizador!A45` manualmente sin pasar por
`Quote2PDF`) **no está definido en ningún lugar del código** y es una decisión de negocio **pendiente de
confirmar**, no algo que este repositorio resuelva por sí mismo.

## 3. Flujo principal: cotización → pedido → boletín (secuencia)

```mermaid
sequenceDiagram
    actor V as Vendedor
    participant SH as Google Sheets (Cotizador/Pedido)
    participant GAS as Apps Script (Logica.js)
    participant API19
    participant DRIVE as Google Drive
    participant CRM as API25 (DataCRM)
    participant N8N

    V->>SH: Captura equipo, accesorios, descuentos
    SH->>GAS: onEdit valida rangos y recalcula (Triggers.js)
    V->>GAS: Menú "Grabar/Enviar PDF de Cotización" (QuotePDF2drive/email)
    GAS->>GAS: Quote2PDF() arma PDF, decide status siguiente
    GAS->>DRIVE: convertSpreadsheetToPdf() exporta hoja a PDF
    GAS->>API19: apiActualizarItemMaquina / apiActualizarCotizacion / registrarHistorialCotizacion
    GAS->>CRM: sendComentarioDataCRM (si hay oportunidad vinculada en Q2)
    V->>GAS: showPedido() / publishPedido() (status EditaPedido/FirmaPedido)
    GAS->>API19: guardarDeadlineEnAPI, sincronizarAccesoriosCotizacion
    V->>GAS: liberarPedidoOC / liberarPedidoAM (valida anticipo mínimo)
    GAS->>GAS: enviarBoletin() arma correo HTML y adjunta PDF del pedido
    GAS->>API19: generarBoletin / generarR1Boletin (datos_pedido)
    GAS->>CRM: cerrarNegocioEnDataCRM_ (Closed Won)
    GAS->>N8N: enviarWebhookN8N(boletin_id, folio, ...)
```

## 4. Hecho vs. supuesto

* **Confirmado (terminología corregida en v0.2):** API19, API25 y API5 se observan bajo **el mismo host**
  `desarrollotecnologicoar.com`, diferenciados únicamente por **prefijo de ruta** (`/api19/`, `/api25/`,
  `/api5/`). No son "hosts distintos"; la v0.1 de este documento usaba esa expresión de forma imprecisa. Se
  tratan como servicios lógicamente separados en esta documentación porque sus rutas y formatos de
  respuesta no se solapan en el código cliente, **no** porque se haya confirmado que son procesos o bases
  de datos distintas en el servidor (eso sigue sin confirmar, ver DEUDA_TECNICA DT-13).
* **Confirmado:** `server8.datacrm.la` (DataCRM) nunca recibe una llamada `UrlFetchApp.fetch` desde este
  repositorio; solo se construye como URL de visualización para humanos.
* **Supuesto, no confirmado:** no hay evidencia en el repositorio de cómo se autentican las llamadas a
  API19/API25/API5 (no se observan cabeceras `Authorization` ni API keys en las peticiones); debe
  confirmarse con el equipo que opera esa infraestructura. Ver DEUDA_TECNICA DT-13 (pendiente prioritario)
  e [INTEGRACIONES.md](./INTEGRACIONES.md) sección 5.
* **Supuesto, no confirmado:** no se sabe si existe un balanceador, caché o CDN frente a estas APIs; solo se
  documenta el contrato visto desde el consumidor.

## Información pendiente de confirmar

* Arquitectura interna de API19/API25/API5 (si son el mismo proceso/backend con distintas rutas, o
  procesos separados detrás de un mismo dominio; base de datos, lenguaje, hosting).
* Mecanismo de autenticación/autorización de esas APIs (DT-13, pendiente prioritario).
* Inventario de los Web Apps de Apps Script independientes invocados por URL (fuera de este repositorio).
* Regla de negocio para resolver conflictos entre la copia en Sheets y la copia en API19/API25 cuando
  ambas existen (sección 2.1).
