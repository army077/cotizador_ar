function capturarDatosPedido(hojaPedido) {
  var hoja = hojaPedido || ss.getSheetByName("Pedido");
  if (!hoja) throw new Error("No se encontro la hoja Pedido para capturar facturacion y entrega.");

  var valores = hoja.getRange("B10:I17").getDisplayValues();
  function texto(fila, columna) {
    return String(valores[fila - 10][columna - 2]).trim();
  }

  return {
    fiscal: {
      razon_social: texto(10, 2),
      calle_numero: texto(11, 2),
      colonia: texto(12, 2),
      ciudad: texto(13, 2),
      estado: texto(12, 5),
      codigo_postal: texto(13, 5),
      telefono: texto(14, 2),
      contacto_nombre: texto(15, 3),
      contacto_email: texto(16, 2),
      rfc: texto(17, 2),
      celular: texto(17, 5)
    },
    entrega: {
      calle_numero: texto(10, 7),
      entre_calles: texto(11, 7),
      colonia: texto(12, 7),
      ciudad: texto(13, 7),
      estado: texto(13, 9),
      telefono: texto(14, 7),
      codigo_postal: texto(14, 9),
      contacto_nombre: texto(15, 8),
      celular: texto(16, 7),
      contacto_email: texto(17, 7)
    }
  };
}
