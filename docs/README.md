# Cotizador Google Sheets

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