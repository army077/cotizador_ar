# Flujo Comercial AS-IS — Cotizador AR

* **Versión:** 0.2
* **Estado:** Borrador técnico pendiente de validación
* **Fecha:** 2 de diciembre de 2026
* **Commit de referencia:** 714447a (rama `docs/diagnostico-migracion-webapp`)

## Registro de cambios v0.1 → v0.2

* Se elimina la transición `Modificada → EditaPedido`: `showPedido()` la bloquea explícitamente
  ([Logica.js:628](../Logica.js)).
* Se confirma que `Enviada → EditaPedido` **no requiere pasar por `Emitida`**: `showPedido()` solo bloquea
  `Nueva`, `Modificada` y `Vencida` ([Logica.js:628](../Logica.js)); `Enviada` no está en esa lista.
* Se corrige la dirección de la transición por vencimiento de TC: era `reCotizar → Modificada`; el código
  real escribe `reCotizar` (no lo origina), ver sección 2.3.
* Se añade la sección 2.1 "Transiciones explícitamente bloqueadas", separando lo permitido de lo
  rechazado por el propio código.
* Se precisa que, dentro de `publishPedido()`, la llamada intermedia `Quote2PDF('save', 'reCotizar')`
  **no escribe el literal `'reCotizar'` en `Cotizador!A45`** en ningún momento; ver sección 2.2.

## Objetivo y alcance

Documentar el ciclo de vida de una cotización (campo `Cotizador!A45`), sus estados, transiciones,
condiciones y operaciones asociadas, con base exclusivamente en asignaciones explícitas
(`cotizadorss.getRange('A45').setValue(...)`) y comparaciones (`status == '...'`) encontradas en el código.
No se infieren transiciones que no tengan una línea de código que las respalde.

## 1. Estados observados en `Cotizador!A45`

| Estado | ¿Se escribe explícitamente en código? | Evidencia de escritura |
|---|---|---|
| `Nueva` | Sí | [Logica.js (cambioStatus)](../Logica.js); valor por defecto en `status.html` |
| `Modificada` | Sí | [Logica.js (cambioStatus)](../Logica.js), [Triggers.js](../Triggers.js) (al editar una cotización `Emitida`/`Enviada`) |
| `Emitida` | Sí | [Logica.js:832](../Logica.js) (`Quote2PDF`, `statusPosterior`) |
| `Enviada` | Sí | [Logica.js:839](../Logica.js) y [Logica.js:861](../Logica.js) (`Quote2PDF`, `statusPosterior`) |
| `reCotizar` | Sí | [Triggers.js:334](../Triggers.js) (`alAbrir`), [Triggers.js:487](../Triggers.js) (`onEdit`) — ver sección 2.3. **No** se escribe dentro de `Quote2PDF`/`publishPedido` pese a usarse como parámetro ahí (ver sección 2.2) |
| `EditaPedido` | Sí | [Logica.js:1072](../Logica.js) (`Quote2PDF`), [Triggers.js:1758](../Triggers.js) (`onEdit` sobre `Pedido`) |
| `FirmaPedido` | Sí | [Logica.js:849](../Logica.js) y [Logica.js:1072](../Logica.js) (`Quote2PDF`, `statusPosterior`) |
| `BoletinEnviado` | Sí | [Logica.js (liberarPedidoOC/AM, enviarBoletin)](../Logica.js), [Re-enviar.js](../Re-enviar.js) |
| `Boletin` (sin sufijo) | **No** — solo se **compara** en `showPedido()` ([Logica.js:640](../Logica.js)), nunca se escribe | Ver DEUDA_TECNICA DT-10 |
| `Perdida` | **No** — solo se **compara** en `showPedido()` ([Logica.js:645](../Logica.js)), nunca se escribe en el código revisado | — |
| `Vencida` | **No** — solo se **compara** en `showPedido()` ([Logica.js:628](../Logica.js)), nunca se escribe en el código revisado | — |

Los tres últimos estados (`Boletin`, `Perdida`, `Vencida`) se comparan en el código pero no se encontró
ninguna asignación `setValue` que los produzca dentro de este repositorio. **Hipótesis no confirmada:**
podrían establecerse manualmente por el usuario (el campo no tiene protección total, ver
`Triggers.js`) o desde un proceso externo no visible aquí (p. ej. un trigger basado en tiempo o un ajuste
manual de celda). Debe confirmarse con negocio.

## 2. Diagrama de estados

### 2.1 Transiciones efectivamente permitidas (confirmadas por código)

```mermaid
stateDiagram-v2
    [*] --> Nueva

    Nueva --> Emitida: QuotePDF2drive (action=save) [Logica.js:832]
    Nueva --> Enviada: QuotePDF2email (action=email) [Logica.js:839]
    Modificada --> Emitida: QuotePDF2drive (action=save)
    Modificada --> Enviada: QuotePDF2email (action=email)

    Emitida --> Enviada: QuotePDF2email (action=email, status=Emitida) [Logica.js:861]
    Emitida --> Modificada: onEdit detecta cambio en celda de Cotizador [Triggers.js]
    Enviada --> Modificada: onEdit detecta cambio en celda de Cotizador [Triggers.js]

    Emitida --> EditaPedido: showPedido(), no bloqueado [Logica.js:621-650]
    Enviada --> EditaPedido: showPedido(), no bloqueado - NO requiere pasar antes por Emitida [Logica.js:621-650]

    EditaPedido --> FirmaPedido: publishPedido() con Quote2PDF('save','EditaPedido') [Logica.js:764/1072]
    reCotizar --> FirmaPedido: publishPedido() con Quote2PDF('save','reCotizar') [Logica.js:768-769/1072]

    FirmaPedido --> BoletinEnviado: liberarPedidoOC() / liberarPedidoAM() [valida anticipo o autorización]
    FirmaPedido --> EditaPedido: onEdit detecta cambio en Pedido [Triggers.js:1755-1758]
    FirmaPedido --> reCotizar: onEdit detecta cambio en Cotizador [Triggers.js:484-487]

    BoletinEnviado --> EditaPedido: onEdit detecta cambio en Pedido [Triggers.js:1755-1758]
    BoletinEnviado --> reCotizar: onEdit detecta cambio en Cotizador [Triggers.js:484-487]
    BoletinEnviado --> BoletinEnviado: reEnviarBoletin() [Re-enviar.js, re-emite sin cambiar status]

    Emitida --> reCotizar: alAbrir() detecta TC congelado vencido, ejemplo [Triggers.js:325-334]
    FirmaPedido --> reCotizar: alAbrir() detecta TC congelado vencido, ejemplo [Triggers.js:325-334]
```

`(*)` Ver sección 2.3: por el texto literal del código, esta transición vía `alAbrir()` aplica desde
**cualquier estado distinto de `BoletinEnviado`**, no solo desde `Emitida`/`FirmaPedido`. Se dibujan solo
estos dos como ejemplo representativo para no saturar el diagrama; la regla completa está en la tabla de
la sección 2.3.

### 2.2 Precisión sobre `publishPedido()` y el parámetro `'reCotizar'`

Cuando `modificoCotizacion == true`, `publishPedido()` ejecuta dos llamadas seguidas
([Logica.js:768-769](../Logica.js)):

```js
Quote2PDF('save', 'reCotizar'); // Primero publica un PDF de la cotización (avanzando 1 a la revisión)
Quote2PDF('save', 'EditaPedido'); // Después publica el PDF del pedido
```

En ambas llamadas, `'reCotizar'`/`'EditaPedido'` son el **parámetro `status` recibido por la función**
(no una relectura de `Cotizador!A45`). Dentro de `Quote2PDF`, el único punto que escribe la celda en esta
ruta es [Logica.js:1072](../Logica.js):

```js
if (action == 'save' && (status == 'EditaPedido' || status == 'reCotizar')) {
  cotizadorss.getRange('A45').setValue(statusPosterior); // statusPosterior ya es 'FirmaPedido' (línea 856)
}
```

Para `status == 'reCotizar'`, `statusPosterior` ya fue fijado a `'FirmaPedido'` en
[Logica.js:855-856](../Logica.js). **Conclusión verificada:** en esta ruta de código, `Cotizador!A45`
**nunca llega a contener literalmente el texto `'reCotizar'`**; ambas llamadas terminan escribiendo
`'FirmaPedido'`. El diagrama de la v0.1 mostraba una transición `EditaPedido → reCotizar` que no ocurre
como escritura de celda; se corrige a `reCotizar --> FirmaPedido` (ruta real, cuando el estado *de
entrada* a `publishPedido()` ya era `reCotizar`) y `EditaPedido --> FirmaPedido` (ruta directa).

### 2.3 Origen real de `reCotizar` (corrección de dirección respecto a v0.1)

La versión 0.1 de este documento afirmaba `reCotizar --> Modificada` al vencer el TC congelado. Es
**incorrecto**: el código escribe el literal `"reCotizar"`, no lo origina desde ahí. Evidencia exacta:

| Origen (vía) | Condición exacta en código | Escribe | Línea |
|---|---|---|---|
| `alAbrir()` (trigger `onOpen` instalable) | TC congelado con fecha de vencimiento ya pasada, **`status !== "BoletinEnviado"`**, y la promo (`M4`) no está activa | `cotizadorss.getRange('A45').setValue("reCotizar")` | [Triggers.js:334](../Triggers.js), condición en [Triggers.js:328](../Triggers.js) |
| `onEdit()` al editar `Cotizador` | `status == 'BoletinEnviado' || status == 'FirmaPedido'`, y el usuario confirma el diálogo | `cotizadorss.getRange('A45').setValue('reCotizar')` | [Triggers.js:487](../Triggers.js), condición en [Triggers.js:484](../Triggers.js) |

La condición de `alAbrir()` (`status !== "BoletinEnviado"`) **no restringe a un estado previo
específico**: por el texto literal del código, aplica a `Nueva`, `Modificada`, `Emitida`, `Enviada`,
`EditaPedido`, `FirmaPedido` o incluso `reCotizar` (no-operación). No hay evidencia de que el equipo
comercial congele el TC estando en `Nueva`/`Modificada` en la práctica (el TC se congela típicamente desde
`Emitida` en adelante, vía `CongelaTC()` o automáticamente al generar el pedido), pero el código **no lo
impide**; por eso se documenta la condición completa en vez de acotarla sin evidencia.

### 2.4 Transiciones explícitamente bloqueadas (`showPedido()`, [Logica.js:621-654](../Logica.js))

| Estado al invocar `showPedido()` | ¿Permite continuar a `EditaPedido`? | Mensaje / línea |
|---|---|---|
| `Nueva` | **No, bloqueado** | "No es posible generar un pedido... primero 'Emita' o 'Envíe'..." — [Logica.js:628](../Logica.js) |
| `Modificada` | **No, bloqueado** (corrección v0.2: la v0.1 dibujaba esta transición como permitida) | Mismo mensaje — [Logica.js:628](../Logica.js) |
| `Vencida` | **No, bloqueado** | Mismo mensaje — [Logica.js:628](../Logica.js) |
| `EditaPedido` | No avanza (ya está en ese estado) | "La hoja de pedido ya está activa." — [Logica.js:632](../Logica.js) |
| `FirmaPedido` | **No, bloqueado** | "El pedido ya fue publicado para firma de cliente..." — [Logica.js:636](../Logica.js) |
| `Boletin` | **No, bloqueado** | "El estatus ya es de venta exitosa..." — [Logica.js:640](../Logica.js) |
| `Perdida` | **No, bloqueado** | "El estatus es de venta perdida, cambia a 'EditaPedido'..." — [Logica.js:645](../Logica.js) |
| `reCotizar` | **No avanza vía `showPedido()`** (se espera usar `publishPedido()` directamente) | "La hoja de pedido ya está activa... al Publicar el PDF se creará una nueva revisión" — [Logica.js:650](../Logica.js) |
| `Emitida` | **Sí, permitido** | No está en ninguna condición de bloqueo |
| `Enviada` | **Sí, permitido, directo, sin pasar por `Emitida`** | No está en ninguna condición de bloqueo |

## 3. Condiciones de transición relevantes (no solo el estado)

| Transición | Condición adicional (más allá del estado) | Evidencia |
|---|---|---|
| `FirmaPedido` → `BoletinEnviado` (vía `liberarPedidoOC`) | Requiere `Banderas!K2 == true` (autorización previa) si no se cubre el anticipo mínimo | [Logica.js:1656](../Logica.js) |
| `FirmaPedido` → `BoletinEnviado` (vía `liberarPedidoAM`) | `comprobarAnticipo()` debe devolver `'Liberar'`; si devuelve `'Arrendadora'` o `'Prohibido'`, se bloquea con alerta | [Logica.js:1754](../Logica.js), [Logica.js:1829](../Logica.js) |
| Cualquier liberación de boletín | Si hay venta compartida sin confirmar (`VtaCompartida` filas con cambios pendientes), se **detiene** el envío hasta ejecutar `Compartir()` | [Logica.js:1656/1754](../Logica.js) |
| `publishPedido()` | Requiere que `Banderas!B28` (bandera "necesita buscar vuelo") sea `false`; si es `true`, bloquea con alerta | [Logica.js (publishPedido)](../Logica.js) |
| Edición de `Cotizador` estando en `Emitida`/`Enviada` | Dispara confirmación al usuario; si acepta, pasa a `Modificada` y marca `Banderas!B13 = true` (bandera de "modificó cotización") | [Triggers.js](../Triggers.js) |
| Edición de `Cotizador` o `Pedido` estando en `BoletinEnviado`/`FirmaPedido` | Dispara confirmación explícita ("¿Estás seguro de continuar?"); si se cancela, se revierte el valor editado (`e.oldValue`) | [Triggers.js](../Triggers.js) |

## 4. Secuencia operativa de alto nivel (end-to-end)

```mermaid
flowchart TD
    A["Nueva: captura de equipo/accesorios/descuentos"] --> B{"¿Grabar o Enviar PDF?"}
    B -->|Grabar (save)| C["Emitida"]
    B -->|Enviar (email)| D["Enviada"]
    C --> E["showPedido(): habilita hoja Pedido"]
    D --> E
    E --> F["EditaPedido: captura datos fiscales/entrega (B10:I17)"]
    F --> G["publishPedido()"]
    G -->|modificoPedido=false: Quote2PDF('save','EditaPedido')| H["FirmaPedido"]
    G -->|modificoPedido=true: Quote2PDF('save','reCotizar') + Quote2PDF('save','EditaPedido')| H
    H --> J{"¿Cubre anticipo mínimo?"}
    J -->|Sí| K["liberarPedidoAM / liberarPedidoOC"]
    J -->|No, pero autorizado| K
    J -->|No, y sin autorización| L["Bloqueado: solicitarPedidoOC() envía correo a Gerencia"]
    K --> M{"¿Venta compartida?"}
    M -->|Sí, pendiente de compartir| N["Compartir() — detiene envío hasta completar"]
    M -->|No, o ya compartida| O["enviarBoletin(): correo HTML + datos_pedido a API19"]
    O --> P["BoletinEnviado"]
    P --> Q["cerrarNegocioEnDataCRM_(): Closed Won en API25"]
    P --> R["enviarWebhookN8N(): automatización externa"]
    P -.->|reEnviarBoletin()| P
```

## 5. Transiciones no justificables con el código disponible

* **`Boletin`, `Perdida`, `Vencida`:** se comparan pero no se producen en el código auditado. No se dibujan
  como transiciones de salida/entrada en el diagrama de estados porque no hay evidencia de código que las
  origine; solo se documentan como estados "fantasma" en la tabla de la sección 1.
* **Reversión de `BoletinEnviado` a un estado anterior a `FirmaPedido`:** no se encontró ninguna función que
  revierta un boletín ya enviado a un estado previo a `FirmaPedido`; el único camino hacia atrás documentado
  es `BoletinEnviado`/`FirmaPedido` → `reCotizar` (vía edición detectada en `onEdit`), que vuelve a avanzar
  hacia `FirmaPedido`, no hacia `Nueva`/`Modificada`.

## Información pendiente de confirmar

* Origen real de los estados `Boletin`, `Perdida` y `Vencida` (¿edición manual, proceso externo, o código
  legacy ya retirado?).
* Si existe un mecanismo de cancelación/pérdida de venta formal, y en qué estado debería reflejarse.
* Confirmación de negocio de que el diagrama de la sección 2 representa el 100% de las transiciones
  permitidas, o si existen reglas adicionales aplicadas manualmente fuera de Apps Script.
