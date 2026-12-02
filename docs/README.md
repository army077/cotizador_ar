# Cotizador AR — Documentación AS-IS (Fase 1: Diagnóstico)

* **Versión:** 0.2
* **Estado:** Borrador técnico pendiente de validación
* **Fecha:** 2 de diciembre de 2026
* **Repositorio:** cotizador_ar
* **Rama:** docs/diagnostico-migracion-webapp
* **Commit de referencia:** 714447a

## Registro de cambios v0.1 → v0.2

Sin correcciones de contenido en esta ronda de revisión; se actualiza únicamente el número de versión para
mantener consistencia con el resto de los documentos de la Fase 1. Ver el registro de cambios específico
dentro de cada documento corregido: [FLUJO_COMERCIAL.md](./FLUJO_COMERCIAL.md),
[MODELO_DATOS.md](./MODELO_DATOS.md), [INTEGRACIONES.md](./INTEGRACIONES.md), [QA.md](./QA.md),
[DEUDA_TECNICA.md](./DEUDA_TECNICA.md) y [ARQUITECTURA.md](./ARQUITECTURA.md).

## Objetivo y alcance

Este documento describe el estado **actual** (AS-IS) del cotizador de Asia Robótica, implementado como
complemento de Google Sheets con Google Apps Script. Es el punto de entrada a la documentación generada
en la Fase 1 del proyecto de migración a Web App (ver [Índice de documentación](#índice-de-documentación)).
No describe la arquitectura futura (TO-BE) ni implica cambios de comportamiento.

## Resumen del proyecto

Cotizador_ar es un sistema de cotización, pedidos y boletines de venta para equipos (routers CNC,
impresoras, etc.) operado desde una plantilla de Google Sheets. La lógica de negocio vive en 16 archivos
`.js` de Apps Script y 6 archivos `.html` (diálogos/sidebars). Parte de las operaciones de persistencia
(cotizaciones, ítems, historial, boletines, ventas compartidas, vendedores) ya están delegadas a un backend
HTTP/JSON propio (API19); otra parte (PDF, descuentos, validaciones de catálogo, permisos) vive únicamente
en fórmulas y script de Google Sheets. Ver detalle en [ARQUITECTURA.md](./ARQUITECTURA.md) e
[INTEGRACIONES.md](./INTEGRACIONES.md).

## Estructura del proyecto (según `git ls-files`, 30 archivos)

```text
cotizador_ar/
├── appsscript.json            Manifiesto de Apps Script (sin dependencias de librerías externas)
├── .gitignore
├── Logica.js                  Orquestación principal, menú, flujo de cotización/pedido (2,945 líneas)
├── Triggers.js                onOpen, onEdit, alEditar — reglas reactivas sobre celdas (2,297 líneas)
├── Create PDF.js              Generación de PDF, fusión de documentos, envío de correo (476 líneas)
├── Contrato.js                Generación de contrato/pre-contrato desde plantillas de Docs (693 líneas)
├── DataCRMNegocios.js         Integración con DataCRM vía API25 (568 líneas)
├── Re-enviar.js               Reenvío de boletín (446 líneas)
├── Logisticos.js              Distancias, vuelos, paquetería (602 líneas)
├── Perfil de Desc.js          Promoción "Buen Fin" y reglas de descuento (276 líneas)
├── Extras.js                  Utilidades: videos, destinos, números a letras (208 líneas)
├── WhatsAppAPI.js             Notificación de PDF por WhatsApp vía API5 (215 líneas)
├── VendedoresAPI.js           Consulta de vendedores vía API19 (99 líneas)
├── base de datos.js           Cliente de API19 — CRUD de cotizaciones/ítems/boletines (467 líneas)
├── DatosPedido.js             Captura de datos fiscales/entrega desde la hoja Pedido (37 líneas)
├── N8N ASC.js                 Webhook hacia n8n al enviar boletín (39 líneas)
├── SalesUp.js                 Obsoleto: stub de 1 línea tras migración a DataCRM
├── api_upnify.js              Obsoleto: stub de 1 línea tras migración a DataCRM
├── page.html / status.html / cambioTC.html / cambioEsquema.html
│   / arrendadora.html / promoDescuento.html    Diálogos y sidebar de la UI
├── docs/                      Esta documentación
└── tests/datosPedido.test.cjs Única suite de pruebas automatizadas del repositorio
```

Detalle completo de funciones, clasificación y referencias cruzadas en [INVENTARIO.md](./INVENTARIO.md).

## Instrucciones de despliegue

El proyecto se despliega como un **complemento vinculado a una plantilla de Google Sheets** (no es una Web
App independiente: no existe `doGet`/`doPost` en el repositorio). El flujo de despliegue documentado y
confirmado en código es el siguiente (específico para el cambio de captura de datos de pedido; generalízalo
con precaución para otros cambios, ya que no hay un pipeline de CI/CD confirmado en el repositorio):

1. Aplicar la migración `add_boletin_datos_pedido.sql` y desplegar el servicio `boletinDatosPedido.js` y la
   ruta `boletin_revisiones.js` en API19 (infraestructura fuera de este repositorio).
2. Reiniciar API19.
3. Actualizar en Apps Script los archivos `DatosPedido.js`, `base de datos.js`, `Logica.js` y `Re-enviar.js`,
   tanto en la plantilla maestra como en las hojas de cotización ya existentes que deban usar la nueva
   captura.

**Pendiente de confirmar:** no hay evidencia en el repositorio de cómo se sincroniza el código entre la
plantilla maestra y las decenas de hojas de cotización activas (ver lista de IDs de formularios en
[Triggers.js](../Triggers.js) como indicio de que existen múltiples copias desplegadas), ni de un mecanismo
de control de versiones de Apps Script (clasp u otro) integrado a este repositorio Git.

## Ejecución de pruebas

```powershell
node --test tests\datosPedido.test.cjs
```

Las pruebas simulan `SpreadsheetApp` y `UrlFetchApp` en memoria (vía `vm` de Node); no envían correos ni
escriben en producción, ni requieren credenciales. Resultado real verificado en el commit de referencia:
**6 de 7 casos exitosos, 1 caso fallido** (detalle y causa raíz en [QA.md](./QA.md) y
[DEUDA_TECNICA.md](./DEUDA_TECNICA.md)).

## Índice de documentación

| Documento | Contenido |
|---|---|
| [README.md](./README.md) | Este documento: visión general, estructura, despliegue, pruebas |
| [ARQUITECTURA.md](./ARQUITECTURA.md) | Diagramas de componentes y flujos AS-IS |
| [INVENTARIO.md](./INVENTARIO.md) | Inventario de archivos y funciones, clasificación de estado |
| [INTEGRACIONES.md](./INTEGRACIONES.md) | Matriz de integración con API19, API25, API5 y servicios externos |
| [MODELO_DATOS.md](./MODELO_DATOS.md) | Hojas, rangos y celdas que almacenan información de negocio |
| [DEUDA_TECNICA.md](./DEUDA_TECNICA.md) | Hallazgos técnicos con severidad y recomendación |
| [QA.md](./QA.md) | Resultados reales de pruebas y pruebas pendientes |
| [REGLAS_NEGOCIO.md](./REGLAS_NEGOCIO.md) | Reglas comerciales identificadas en el código |
| [FLUJO_COMERCIAL.md](./FLUJO_COMERCIAL.md) | Ciclo de vida de la cotización, estados y transiciones |

## Información pendiente de confirmar

* Proceso real de despliegue/sincronización entre la plantilla maestra y las hojas de cotización activas.
* Implementación interna de API19, API25 y API5 (solo se documenta el contrato observado desde este
  repositorio como consumidor).
* Vigencia y propósito exacto de integraciones aparentemente legacy (Upnify, SalesUp, varios Web Apps de
  Apps Script independientes invocados por URL).

---

## Datos fiscales y entrega del boletin

Al enviar el boletin de nueva venta se captura la hoja `Pedido` mediante
`DatosPedido.js`. La emision inicial y las revisiones transmiten `datos_pedido`
a API19. Se guarda una sola fila por boletin con la captura mas reciente.
No se incluyen tipo de persona, arrendadora ni contactos de pagos/compras.

| Bloque | Campo | Celda |
|---|---|---|
| Fiscal | Razon social | B10 |
| Fiscal | Calle y numero | B11 |
| Fiscal | Colonia | B12 |
| Fiscal | Ciudad | B13 |
| Fiscal | Estado | E12 |
| Fiscal | Codigo postal | E13 |
| Fiscal | Telefono(s) | B14 |
| Fiscal | Contacto | C15 |
| Fiscal | Correo | B16 |
| Fiscal | RFC | B17 |
| Fiscal | Celular | E17 |
| Entrega | Direccion | G10 |
| Entrega | Entre calles | G11 |
| Entrega | Colonia | G12 |
| Entrega | Ciudad | G13 |
| Entrega | Estado | I13 |
| Entrega | Telefono(s) | G14 |
| Entrega | Codigo postal | I14 |
| Entrega | Contacto/asuntos operativos | G15 |
| Entrega | Celular | G16 |
| Entrega | Correo | G17 |

Se leen los valores mostrados en una sola lectura de `B10:I17`, usando la
celda superior izquierda de cada rango combinado. CP, RFC y telefonos se
transmiten como texto. Los campos vacios se guardan como NULL en PostgreSQL.
La captura se realiza antes de enviar el correo y se entrega al helper de API.

### Despliegue

1. Aplicar `add_boletin_datos_pedido.sql` y desplegar el servicio
   `boletinDatosPedido.js` y la ruta actualizada `boletin_revisiones.js` en API19.
2. Reiniciar API19.
3. Actualizar en Apps Script `DatosPedido.js`, `base de datos.js`, `Logica.js`
   y `Re-enviar.js`, tanto en la plantilla como en las hojas existentes que
   deban usar esta captura.

Los Sheets antiguos sin `datos_pedido` siguen funcionando. No se rellena
informacion historica automaticamente ni se modifican productos de Zoho.
Una revision de un Sheet antiguo sin captura conserva los datos previamente
guardados; la revision de esos datos indica la ultima captura recibida.

Si el correo se envio pero fallo el registro en BD, no reenviar el correo
para recuperarlo. El registro requiere recuperacion en API19.
El reenvio muestra un aviso de registro pendiente ante un error HTTP.

### Pruebas locales

```powershell
node --test tests\datosPedido.test.cjs
```

Las pruebas simulan Sheets y HTTP; no envian correos ni escriben en produccion.