# Reglas de Negocio AS-IS — Cotizador AR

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

Documentar las reglas comerciales que están **efectivamente codificadas** en Apps Script, con su evidencia.
Donde la regla depende de una fórmula de Sheets que no es visible desde este repositorio, o requiere
confirmación del área comercial, se marca explícitamente como **pendiente**. No se inventa ninguna regla no
observada en el código.

## 1. Descuentos sobre el equipo

* El checkbox `Cotizador!M8` activa/desactiva la fila de descuento de equipo
  ([Triggers.js](../Triggers.js), bloque `cellA1Not == "M8"`).
* El descuento puede capturarse como porcentaje (`F11`) o como monto en USD/MXN (`I11`/`J11`); al editar
  cualquiera de los tres, se recalculan los otros dos y se valida contra un máximo (`K9` o el producto de
  precio × cantidad) con un diálogo de confirmación si se excede
  ([Triggers.js](../Triggers.js), bloques `cellA1Not == "F11"/"I11"/"J11"`).
* **Pendiente:** el origen del valor máximo (`K9`) depende de una fórmula de la hoja `Equipos`/`Cotizador`
  no visible desde Apps Script.

## 2. Promoción "Buen Fin"

* Se activa con el checkbox `Cotizador!M4`. Requiere: (a) que exista un destino capturado (`A28`), (b) que
  la promoción esté marcada como activa en la hoja `Perfil de Descuento` (columna `¿ACTIVA?`), y (c) que no
  haya vencido su `FECHA LIMITE` ([Perfil de Desc.js:87](<../Perfil de Desc.js>), `validarPromoEquipo`).
* El tope de descuento en MXN por equipo se calcula a partir de la tabla de `Perfil de Descuento` (desde
  fila 4): columna `Desde` (mínimo), `Hasta` (base del tope) × ponderación (columna `F`, acotada a [0,1]);
  el tope final es `max(Desde, Hasta × ponderación)` ([Perfil de Desc.js:39](<../Perfil de Desc.js>),
  `getRangoPromoMXN`). Si el equipo no tiene fila en la tabla, no participa en la promoción.
* El monto recomendado (`rec`) se usa por defecto al activar la promoción; el usuario puede ajustarlo dentro
  del rango permitido desde el diálogo `promoDescuento.html`, pero nunca fuera de `[min, tope]`
  ([Perfil de Desc.js:138](<../Perfil de Desc.js>), `aplicarDescuentoPromo`).
* Si el usuario edita manualmente el descuento de equipo mientras la promo está activa, se recorta
  automáticamente al tope (`limitarDescuentoPromo`, invocada desde `onEdit` en celdas `B9`/`C9`/`F11`/`I11`/`J11`).
* La promoción puede incluir o no descuento de accesorios según la columna `R2` de `Perfil de Descuento`
  (`aplicaDescAccs`); y puede fijar un tipo de cambio promocional si la columna `H2` lo indica
  (`promocionTC`/`fijarTC`, que también congela el TC por un número de días fijo).

## 3. Congelación de tipo de cambio (TC)

* Se puede congelar el TC por un número de días naturales entre 1 y 60
  ([Logica.js:1489](../Logica.js), `CongelaTC`).
* Opcionalmente se puede activar un "seguro por tipo de cambio congelado", con costo escalonado sobre el
  subtotal de equipo+accesorios (`SUM(J9:J18)`):

  | Días congelados | Costo del seguro |
  |---|---|
  | ≤ 15 | 0.6% |
  | 16 a 30 | 1.2% |
  | 31 a 45 | 1.7% |
  | 46 a 60 | 2.2% |

  (Evidencia: [Logica.js:1489-1535](../Logica.js), bloque de `costoSeguro`.)
* El TC también se congela **automáticamente** al registrar un pago en la hoja `Pagos` que, sumado a los
  pagos previos, alcanza el anticipo mínimo del equipo ([Triggers.js](../Triggers.js), bloque
  `activeName == 'Pagos'`, columna 7).
* Si el TC congelado vence (la fecha de vigencia ya pasó) y el estado no es `BoletinEnviado`, al abrir el
  archivo se fuerza el estado a `reCotizar` y se descongela automáticamente
  ([Triggers.js:325](../Triggers.js), `alAbrir`).
* Al generar un pedido (`EditaPedido`, `modificoPedido == false`) sin TC congelado, se congela
  automáticamente por 2 días como parte de la vigencia del pedido
  ([Logica.js (Quote2PDF)](../Logica.js), llamada a `CongelaTC(2, true)`).

## 4. Anticipo mínimo y liberación de pedido

* Cada equipo tiene un porcentaje de anticipo mínimo (`Equipos` columna `ANTICIPO mín`). La función
  `comprobarAnticipo()` ([Logica.js:1829](../Logica.js)) compara el porcentaje pagado (`Pagos!P4`) contra
  ese mínimo (con tolerancia de `-0.01`) y devuelve:
  * `'Arrendadora'` si no cubre el mínimo **y** la forma de pago es `Arrendadora` (bloquea liberación sin
    autorización explícita).
  * `'Liberar'` si cubre el mínimo del equipo **o** un mínimo autorizado alterno (`Banderas!K3`).
  * `'Prohibido'` en cualquier otro caso.
* `liberarPedidoOC()` permite liberar sin cubrir el anticipo únicamente si existe una autorización previa
  registrada en `Banderas!K2` ([Logica.js:1656](../Logica.js)); de lo contrario exige pasar por
  `solicitarPedidoOC()`, que envía un correo a los contactos marcados como `'Gerencia'` en la hoja
  `Permisos protecciones`.
* `liberarPedidoAM()` exige que el estado sea `FirmaPedido` y aplica `comprobarAnticipo()` antes de enviar
  el boletín ([Logica.js:1754](../Logica.js)).
* En ambos casos, antes de liberar se pregunta si la venta debe compartirse con otro vendedor; si la
  respuesta es "sí", el boletín **no** se envía hasta completar `Compartir()` primero.

## 5. Financiamiento

* Enganche mínimo por equipo: columna `Enganche Min` de `Equipos`; si el enganche capturado en
  `Financiamiento!F9` es menor, se rechaza con alerta ([Triggers.js](../Triggers.js), bloque
  `activeName == 'Financiamiento'`, `cellA1Not == "F9"`).
* Plazo máximo de mensualidades por equipo: columna `Plazo` de `Equipos`; si el plazo capturado en
  `Financiamiento!F10` lo excede, se rechaza.
* Primer pago mínimo (monto o porcentaje) validado contra `Financiamiento!O3`/`O6`; si no se cumple, se
  rechaza la edición y se restaura el valor anterior.
* Si el primer pago no cubre también los gastos logísticos (comparado contra `Financiamiento!N3`/`O4`+`O10`),
  se ajusta automáticamente el monto pendiente y se etiqueta como "Más Gtos. Logísticos"; si no alcanza, se
  rechaza con mensaje explícito del mínimo requerido.
* El esquema de pagos (1, 2 o 3 pagos) puede modificarse manualmente vía `cambioEsquemas()`
  ([Logica.js:321](../Logica.js)), que recalcula las fórmulas de `Cotizador` y `Pedido` según el número de
  pagos elegido.
* **Pendiente de confirmar:** reglas exactas de "Esquema clásico" vs. "Entregas más/menos de 45 días"
  referenciadas en `Triggers.js` (hoja `Pagos`, columna 7) — dependen de celdas (`K39`, `U39`, `Y39`, `AA39`)
  cuyo significado de negocio completo no es inferible solo del código Apps Script.

## 6. ND (Nota de Descuento) y autorización

* El ND es un descuento adicional expresado como porcentaje sobre el subtotal de venta (`Cotizador!L7`,
  monto en `M7`).
* Hasta 30%: se considera autorización estándar; se registra en la hoja `Revisión` (`ModificaND`,
  [Logica.js:2591](../Logica.js)) con color de fondo verde si es > 0, sin bloquear el flujo.
* Mayor a 30%: requiere autorización explícita. `solicitarND_Boton()` ([Logica.js:2624](../Logica.js)) envía
  simultáneamente un correo (`enviarCorreoND`, con enlace de autorización hacia un Web App externo de Apps
  Script) y un WhatsApp a una lista fija de administradores (`enviarWhatsAppAutorizacion`, vía API5).
* `enviarCorreoNDCobranza()` ([Logica.js:2801](../Logica.js)) **bloquea el envío de la notificación a
  Cobranza** si el ND es > 30% y no está marcado como autorizado (`Revisión!H2`); además genera una alerta
  visual de "discrepancia de firma" si el porcentaje actual cambió respecto al que fue autorizado
  originalmente (`Revisión!I2`).
* ND al 100% (`modificarND100`, [Triggers.js:208](../Triggers.js)) esconde el desglose de IVA y oculta
  ciertas filas del pedido; requiere "solicitar autorización con gerencia" según el propio mensaje de la
  UI.

## 7. Ventas compartidas

* El porcentaje total compartido (incluyendo al vendedor principal) debe sumar exactamente 100%
  (`VtaCompartida!C5`); si no, `Compartir()` rechaza la operación
  ([Logica.js:1296](../Logica.js)).
* Cada fila de `VtaCompartida` (B2:H4) se clasifica automáticamente en `onEdit` según si tiene persona,
  porcentaje e ID SQL previo: `nuevo`, `cambio_persona`, `cambio_porcentaje`, `eliminar` o `sin_cambios`
  ([Triggers.js](../Triggers.js), bloque `activeName == 'VtaCompartida'`).
* Solo se considera que hay venta compartida si existe al menos una persona adicional en las filas 3-4 (la
  fila 2 siempre trae precargado al vendedor principal) — [DataCRMNegocios.js:322](../DataCRMNegocios.js),
  `hayVentaCompartidaDataCRM_`.
* Al liberar el pedido (boletín enviado), si hay venta compartida, el negocio principal en DataCRM se
  recalcula al monto no compartido (`baseAmount * (1 - sumaCompartida)`) y cada vendedor compartido recibe
  su propio negocio por `baseAmount * porcentaje`
  ([DataCRMNegocios.js:363](../DataCRMNegocios.js), `sincronizarNegociosCompartidosDataCRM_`).

## 8. Permisos y roles

* La hoja `Permisos protecciones` define roles por correo: al menos `'Planner'`, `'Gerencia'`,
  `'Cobranza'`, `'Desarrollador'` y `'admindatos'` aparecen como valores de columna A en distintas
  funciones ([Logica.js:42](../Logica.js) `notificarPlanner`, [Logica.js:1713](../Logica.js)
  `notificarCobranza`, [Triggers.js](../Triggers.js) bloque de menú "Eres Admin").
* Solo usuarios con rol `Gerencia`, `Desarrollador` o `Planner` en esa hoja ven el submenú adicional "Eres
  Admin" (liberar por previa autorización, cambiar plazo de entrega, editar status, atender ND, modificar
  enganches) — [Triggers.js](../Triggers.js).
* `cambiarTE()` ([Logica.js:2896](../Logica.js)) restringe la modificación de tiempos de entrega a una
  lista fija de correos electrónicos autorizados (no depende de la hoja `Permisos protecciones`, sino de un
  arreglo hardcodeado en el propio código).
* `comprobarUsuario()` ([Logica.js:2525](../Logica.js)) exige que el correo efectivo del usuario
  (`Session.getEffectiveUser()`) esté en la columna B de `Permisos protecciones` para poder generar el
  contrato de compraventa.

## 9. Validaciones de catálogo (combinaciones y tamaños)

* Las combinaciones válidas de accesorios por modelo de equipo viven en la hoja `Combinations`; se aplican
  como `DataValidation` sobre `Cotizador!A14:A19` según la columna correspondiente al equipo seleccionado
  ([Logica.js:527](../Logica.js), `validaAccs`).
* Los tamaños válidos (X e Y) por modelo viven en la hoja `SizeXY`; se aplican igualmente como
  `DataValidation` sobre `B9`/`C9` ([Logica.js:535](../Logica.js), `validaTamanos`).
* Un router CNC con bomba de vacío tipo `B-VAC7`/`B-VACM` requiere una segunda bomba si el tamaño cotizado
  activa la bandera `Banderas!B24` ([Triggers.js](../Triggers.js), bloque de "BOMBA DE VACIO").
* **Pendiente de confirmar:** el contenido exacto de las tablas `Combinations` y `SizeXY` (matriz de
  compatibilidad) no es legible desde Apps Script; requiere acceso directo al archivo de Sheets.

## 10. Generación de pedido y documentos

* Un pedido no puede generarse si la cotización está en estado `Nueva`, `Modificada` o `Vencida`; debe
  "Emitirse" o "Enviarse" primero ([Logica.js:621](../Logica.js), `showPedido`).
* Publicar el pedido (`publishPedido`) detecta automáticamente discrepancias entre la forma de pago
  capturada (`Pedido!B37`) y el checkbox de financiamiento de la cotización (`Cotizador!M5`), y corrige
  forzosamente una de las dos con aviso al usuario.
* El contrato de compraventa solo puede generarse si `comprobarUsuario()` autoriza al usuario actual
  (sección 8); la carpeta de destino del pedido en el servidor se determina por la inicial del nombre o
  razón social del cliente, usando una tabla fija de rangos alfabéticos a carpetas de Drive
  ([Contrato.js:48](../Contrato.js), `findCorrectFolderOnServer`).
* El pre-contrato y el contrato se generan desde plantillas de Google Docs con sustitución de tags
  (`<<...>>`); el esquema de pagos (contado vs. financiamiento) determina qué tabla de montos se conserva y
  cuál se elimina del documento final ([Contrato.js:241](../Contrato.js), `substituteDataDoc`).

## Información pendiente de confirmar (requiere área comercial o acceso directo a Sheets)

* Fórmulas y topes exactos de descuento de equipo/accesorios cuando no hay promoción activa (dependen de
  columnas de `Equipos`/`Perfil de Descuento` no completamente enumerables desde Apps Script).
* Reglas completas de "Esquema clásico"/"Entregas más o menos de 45 días" (sección 5).
* Contenido de las matrices `Combinations` y `SizeXY` (sección 9).
* Criterio de negocio para el umbral de 30% en ND: por qué ese número específico y desde cuándo aplica.
* Vigencia actual de la promoción "Buen Fin" y si debe generalizarse como motor de promociones reutilizable
  en la Web App o tratarse como caso especial temporal.
