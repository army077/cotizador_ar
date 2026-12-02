# QA — Estado Real de Pruebas — Cotizador AR

* **Versión:** 0.2
* **Estado:** Borrador técnico pendiente de validación
* **Fecha:** 2 de diciembre de 2026
* **Commit de referencia:** 714447a (rama `docs/diagnostico-migracion-webapp`)

## Registro de cambios v0.1 → v0.2

* Se elimina la afirmación "100% de sus ramas relevantes" para `DatosPedido.js`: no existe ninguna
  herramienta de cobertura instrumentada en el repositorio que permita medir "ramas", por lo que esa
  afirmación no era verificable y se retira.
* Se corrige el conteo de archivos `.js` sin ninguna prueba automatizada: **13**, no 14 (16 archivos `.js`
  totales − 3 archivos tocados, aunque sea parcialmente, por la suite existente).
* Se añade una distinción explícita entre **porcentaje de casos de prueba exitosos** (6/7 = 85.7%, una
  métrica real y verificable sobre los casos existentes) y **cobertura de código** (no medible sin
  instrumentación; no se reporta ningún porcentaje para esto).
* Se conservan sin cambio los resultados ya verificados: 7 casos, 6 exitosos, 1 fallido.

## Objetivo y alcance

Documentar los resultados **reales** de la única suite de pruebas automatizadas del repositorio
([tests/datosPedido.test.cjs](../tests/datosPedido.test.cjs)) y enumerar las pruebas pendientes necesarias
para una migración segura a Web App. **No se reportan porcentajes de cobertura**: el repositorio no tiene
ninguna herramienta de cobertura instrumentada (no hay `nyc`, `c8`, `jest --coverage` ni configuración
equivalente en `package.json`/manifiesto), por lo que cualquier porcentaje sería una estimación no
verificable.

## 1. Comando de ejecución y resultado real

```powershell
node --test tests\datosPedido.test.cjs
```

**Resultado de la ejecución real en el commit de referencia:**

```
tests 7
suites 0
pass 6
fail 1
cancelled 0
skipped 0
todo 0
```

La suite simula `SpreadsheetApp` y `UrlFetchApp` mediante `node:vm`, cargando directamente
`DatosPedido.js`, `base de datos.js` y `Re-enviar.js` como texto evaluado en un contexto aislado. No hace
peticiones de red reales ni escribe en Sheets reales.

## 2. Detalle de los 7 casos

| # | Nombre del caso | Resultado | Qué valida |
|---|---|---|---|
| 1 | "captura cada celda fiscal y entrega sin mezclar direcciones" | **❌ Falla** | Que `capturarDatosPedido()` lea cada celda del rango `B10:I17` en la posición correcta para fiscal y entrega |
| 2 | "emision y revision transmiten datos y conservan metadatos previos" | ✅ Pasa | Que `generarBoletin` y `generarR1Boletin` llamen a las rutas correctas de API19 y transmitan el mismo `datos_pedido` |
| 3 | "usa la captura previa al correo y permite comentario y status de reenvio" | ✅ Pasa | Que una captura previa se reutilice y que `comentario`/`status` sean parametrizables en `generarR1Boletin` |
| 4 | "celdas vacias siguen siendo texto y errores HTTP son explicitos" | ✅ Pasa | Que celdas vacías no rompan la captura y que un HTTP 500 lance una excepción explícita en `generarBoletin`/`generarR1Boletin` |
| 5 | "ASC bloqueado o no disponible no detiene Apps Script si el boletin fue confirmado" | ✅ Pasa | Que un estado `BLOQUEADO`/`NO_ENCOLADO` en la respuesta de API19 no impida continuar si el boletín igual se confirmó (`id` presente) |
| 6 | "la hoja Pedido es obligatoria" | ✅ Pasa | Que `capturarDatosPedido()` lance error explícito si no existe la hoja `Pedido` |
| 7 | "reenvio usa captura y no anuncia exito cuando API rechaza la revision" | ✅ Pasa | Que `reEnviarBoletin()` use los datos capturados, y que el mensaje de éxito/pendiente dependa del código HTTP real de la API |

### Causa raíz del caso fallido (#1)

Confirmada en [DEUDA_TECNICA.md](./DEUDA_TECNICA.md) DT-01: `DatosPedido.js:27` lee la columna H15 en vez
de G15 para `entrega.contacto_nombre`. El caso de prueba está escrito correctamente según el mapeo
documentado en `README.md`; es el código el que no coincide con su propia documentación y con el resto del
patrón de columnas usado para `entrega`.

## 3. Alcance real de la suite existente

La suite toca, al menos parcialmente, **3 de los 16 archivos `.js`** del repositorio:

* `DatosPedido.js` (`capturarDatosPedido`) — se ejercitan sus rutas principales a través de los 7 casos
  (celdas con datos, celdas vacías, hoja `Pedido` ausente); **no hay medición de cobertura de ramas
  instrumentada**, por lo que no se afirma un porcentaje de ramas cubiertas, solo que las rutas
  observadas en los casos existentes pasan (salvo el caso #1, que falla).
* `base de datos.js` — solo `generarBoletin` y `generarR1Boletin` (2 de 18 funciones del archivo).
* `Re-enviar.js` — solo `reEnviarBoletin` (1 de 2 funciones del archivo).

### Conteo corregido de archivos sin ninguna prueba automatizada

| Cálculo | Valor |
|---|---|
| Total de archivos `.js` en el repositorio (`git ls-files`) | 16 |
| Archivos tocados por la suite existente (aunque sea parcialmente) | 3 (`DatosPedido.js`, `base de datos.js`, `Re-enviar.js`) |
| **Archivos `.js` sin ninguna prueba automatizada** | **13** |

Esto es un hecho verificable por inspección directa de `tests/` (un único archivo que solo hace
`require`/`vm.runInContext` de esos 3 archivos); no se expresa como porcentaje de cobertura de código por
falta de instrumentación.

### Porcentaje de casos exitosos vs. cobertura de código (no confundir)

| Métrica | Valor | ¿Qué mide? |
|---|---|---|
| Porcentaje de **casos de prueba exitosos** | **85.7%** (6 de 7 casos) | Proporción de los 7 casos existentes que pasan al ejecutarlos; es una medición real, calculada directamente del resultado de `node --test`. **No dice nada sobre cuánto código del repositorio está probado.** |
| **Cobertura de código** (líneas/ramas ejercitadas) | **No disponible** | Requeriría una herramienta de cobertura (`c8`, `nyc`, etc.) no presente en el repositorio. No se reporta ningún número para esta métrica en este documento. |

## 4. Pruebas pendientes necesarias para la migración

Priorizadas según las operaciones con backend ya delegado a API19 (ver
[INTEGRACIONES.md](./INTEGRACIONES.md)), por ser las de mayor probabilidad de reutilización directa en la
Web App:

| Área | Qué probar | Por qué es prioritario |
|---|---|---|
| CRUD de cotización (`base de datos.js` #1, #2, #4, #5, #17) | Payload exacto enviado, manejo de status fuera de 2xx, idempotencia | Son las funciones con mayor reutilización potencial en la Web App; hoy no tienen ninguna prueba |
| Ítems/accesorios (#3, #6, #7) y `sincronizarAccesoriosCotizacion` | Alta, reemplazo y baja de accesorios según el estado de la celda (vacío/nuevo/rojo) | Lógica de decisión compleja (`Logica.js:1217`) sin cobertura |
| Ventas compartidas (#10-14, `Compartir()`) | Que la suma de porcentajes no exceda 100%, sincronización con DataCRM, reversión ante error | Involucra dinero compartido entre vendedores; alto impacto si falla |
| Máquina de estados de cotización | Transiciones válidas descritas en [FLUJO_COMERCIAL.md](./FLUJO_COMERCIAL.md) | Hoy solo se verifica implícitamente mediante `if`s dispersos en `Logica.js`/`Triggers.js` |
| Reglas de descuento y ND | Topes de descuento por equipo, umbral de autorización de ND (30%), congelación de TC | Lógica financiera sensible sin ninguna prueba actual |
| `DatosPedido.js` | Agregar un caso de regresión específico para `entrega.contacto_nombre` una vez corregido DT-01 | Evitar que el bug reaparezca |

## Información pendiente de confirmar

* Si existen pruebas manuales documentadas fuera de este repositorio (p. ej. checklist de QA del equipo).
* Si hay ambiente de staging de API19/API25/API5 disponible para pruebas de integración antes de migrar.
