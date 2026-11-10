function aplicaPromoEquipo(equipo = 'ShopPro') {
  var lastCol = equiposss.getLastColumn();
  var lastRow = equiposss.getLastRow();
  var tablaBusqueda = equiposss.getRange(2, 1, lastRow - 1, lastCol).getValues();  //Se obtienen los arreglos de busqueda
  var listaBusqueda = tablaBusqueda.map(function (fila) { return fila[0] });  //El objeto de arreglos, se convierte a una lista de strings
  Logger.log(listaBusqueda);
  var indice = listaBusqueda.indexOf(equipo);  //Se busca la coincidencia con el nombre del estado, se guarda la posicion de la fila
  Logger.log(indice);
  if (indice >= 0) {
    if (tablaBusqueda[indice][lastCol - 4]) {
      Logger.log(tablaBusqueda[indice][lastCol - 4]);
      return tablaBusqueda[indice][lastCol - 4];
    } else {
      return false;
    }
  } else {
    return false;
  }
}

var PROMO_BANNER_DEFAULT = "https://firebasestorage.googleapis.com/v0/b/asia-robotica.appspot.com/o/Logos%2FlogoPrincipal2.png?alt=media&token=652b5fed-f174-4278-92c5-aa729a89ffeb";

// Fila 2 de 'Perfil de Descuento' como objeto { encabezado: valor }, para no depender de posiciones fijas
function getPromoConfig() {
  var hoja = ss.getSheetByName("Perfil de Descuento");
  var lc = hoja.getLastColumn();
  var encabezados = hoja.getRange(1, 1, 1, lc).getValues()[0];
  var fila = hoja.getRange(2, 1, 1, lc).getValues()[0];
  var cfg = {};
  encabezados.forEach(function (h, i) {
    if (h) cfg[String(h).trim()] = fila[i];
  });
  return cfg;
}

// Rango de descuento en MXN del equipo (tabla desde la fila 4):
// C = Desde, D = Hasta (máximo de la familia), F = ponderación, G = recomendado.
// Máximo permitido = Hasta x ponderación, sin bajar del Desde.
function getRangoPromoMXN(equipo) {
  var vacio = { min: 0, max: 0, rec: 0 };
  var hoja = ss.getSheetByName("Perfil de Descuento");
  var ultima = hoja.getLastRow();
  if (ultima < 4) return vacio;
  var tabla = hoja.getRange(4, 1, ultima - 3, 7).getValues();
  for (var i = 0; i < tabla.length; i++) {
    if (tabla[i][0] != equipo) continue;
    var desde = Number(tabla[i][2]) || 0;
    var hasta = Number(tabla[i][3]) || 0;
    if (!(hasta > 0)) return vacio;
    var pond = Number(tabla[i][5]);
    if (!(pond > 0) || pond > 1) pond = 1;
    var max = Math.max(desde, hasta * pond);
    var rec = Number(tabla[i][6]);
    if (!(rec > 0)) rec = (desde + max) / 2;
    rec = Math.min(max, Math.max(desde, rec));
    return { min: desde, max: max, rec: rec };
  }
  return vacio;
}

// Máximo permitido en MXN (0 si la máquina no participa)
function getTopePromoMXN(equipo) {
  return getRangoPromoMXN(equipo).max;
}

function descuentoPromoEquipo() {
  cotizadorss.getRange('F11').setValue(" ").setNumberFormat('0\%');
  cotizadorss.getRange('K11').setValue(0);
  cotizadorss.getRange('I11:J11').clearContent();
  cotizadorss.showRows(11);
  financiass.showRows(12);
  financiass.showColumns(4);
  SpreadsheetApp.flush();

  var info = getPromoDescInfo();
  if (!(info.tope > 0)) {
    // Sin tope: la promo (banner, TC) se mantiene pero el descuento queda en cero para captura manual
    cotizadorss.getRange('I11:J11').setValue(0);
    SpreadsheetApp.getUi().alert('Promoción Buen Fin', 'La máquina ' + cotizadorss.getRange('A9').getValue() +
      ' no tiene descuento del Buen Fin. Captura el descuento que consideres en la fila 11.', SpreadsheetApp.getUi().ButtonSet.OK);
    return;
  }
  aplicarDescuentoPromo(info.rec); // al activar M4 se aplica el recomendado; el menú permite ajustarlo
}

// Valida que la promo esté activa, vigente y que el equipo participe. Devuelve '' si todo está bien
function validarPromoEquipo() {
  if (!cotizadorss.getRange('M4').getValue()) return 'Primero activa la promoción (casilla M4).';
  var equipo = cotizadorss.getRange('A9').getValue();
  var cfg = getPromoConfig();
  if (!cfg['¿ACTIVA?']) return 'No hay Promoción vigente por el momento.';
  var limite = cfg['FECHA LIMITE'];
  if (limite instanceof Date && new Date().getTime() > limite.getTime() + 24 * 3600 * 1000) {
    return 'La promoción se ha vencido.';
  }
  if (!(getTopePromoMXN(equipo) > 0)) return 'La máquina ' + equipo + ' no tiene descuento del Buen Fin; captura el descuento manualmente en la fila 11.';
  return '';
}

function mostrarDescuentoPromo() {
  var ui = SpreadsheetApp.getUi();
  var casilla = cotizadorss.getRange('M4');
  if (!casilla.getValue()) {
    // Un setValue por script no dispara onEdit, se invoca la misma lógica de M4 manualmente
    cotizadorss.activate();
    casilla.setValue(true);
    SpreadsheetApp.flush();
    onEdit({ range: casilla, value: true });
    SpreadsheetApp.flush();
    if (!casilla.getValue()) return; // la activación ya mostró el motivo y desmarcó M4
  }
  var error = validarPromoEquipo();
  if (error) {
    ui.alert(error);
    return;
  }
  var html = HtmlService.createHtmlOutputFromFile('promoDescuento').setWidth(380).setHeight(400);
  ui.showModalDialog(html, 'Promoción Buen Fin');
}

// Datos que consume el diálogo HTML: rango y recomendado en la moneda de la cotización
function getPromoDescInfo() {
  var r = getRangoPromoMXN(cotizadorss.getRange('A9').getValue());
  var TC = Number(cotizadorss.getRange('O4').getValue());
  var enUSD = cotizadorss.getRange('O3').getValue() == 'USD';
  var conv = function (n) { return Math.round(enUSD && TC > 0 ? n / TC : n); };
  var max = Math.floor(enUSD && TC > 0 ? r.max / TC : r.max);
  return {
    min: Math.min(conv(r.min), max),
    tope: max,
    rec: Math.min(conv(r.rec), max),
    enUSD: enUSD,
    etiqueta: enUSD ? 'USD' : 'MXN'
  };
}

// Escribe el descuento elegido en la fila 11, revalidando el rango en el servidor
function aplicarDescuentoPromo(monto) {
  var info = getPromoDescInfo();
  var TC = Number(cotizadorss.getRange('O4').getValue());
  monto = Math.abs(Number(monto));
  if (isNaN(monto) || !(TC > 0)) throw new Error('Monto inválido');
  if (monto > info.tope) monto = info.tope;
  if (monto < info.min) monto = info.min;
  var mxn = info.enUSD ? monto * TC : monto;
  cotizadorss.getRange('F11').setValue(" ").setNumberFormat('0\%');
  cotizadorss.getRange('J11').setValue(-mxn);
  cotizadorss.getRange('I11').setValue(-mxn / TC);
}

// Recorta el descuento de equipo al tope de la promoción (MXN maestro, USD = MXN / TC)
function limitarDescuentoPromo() {
  var tope = getTopePromoMXN(cotizadorss.getRange('A9').getValue());
  var TC = Number(cotizadorss.getRange('O4').getValue());
  if (!(tope > 0) || !(TC > 0)) return;
  var actual = Math.abs(Number(cotizadorss.getRange('J11').getValue()) || 0);
  if (actual > tope) {
    cotizadorss.getRange('F11').clearContent();
    cotizadorss.getRange('J11').setValue(-tope);
    cotizadorss.getRange('I11').setValue(-tope / TC);
    SpreadsheetApp.getUi().alert('El descuento se limitó al máximo de la promoción: $' + Math.round(tope).toLocaleString('en-US') + ' MXN');
  }
}

function buscarPromo() {
  var vigente = banderas.getRange(3, 17, 3, 1).getValues();
  var tablaVigentes = vigente.map(function (fila) { return fila[0] });
  Logger.log("Tabla Vigentes: " + tablaVigentes);
  Logger.log("Largo Tab:" + tablaVigentes.length);
  var fila = null;
  for (var i = 0; i < tablaVigentes.length; i++) {
    if (tablaVigentes[i]) {
      fila = i + +3;
    }
  }
  return fila;
}

function promocionTC(tcPersonalizado, texto, numDias) {
  var cantidad = parseFloat(tcPersonalizado);
  fijarTC(cantidad, texto, numDias);
}

function fijarTC(cantidad, texto, numDias) {
  if (cantidad != undefined) {
    var tipoCambioTexto = "=" + texto;
    var fechaVencimiento = getDueDate(numDias);
    cotizadorss.getRange('N4:O4').setValues([['TC MXN/USD - PERSONALIZADO', cantidad]]);
    cotizadorss.getRange('D47:D49').setValues([[numDias], ['Vigencia hasta'], [fechaVencimiento]])
    banderas.getRange('B20:C20').setValues([[true, fechaVencimiento]]);
    cotizadorss.getRange('J10').setFormula(tipoCambioTexto).setFontSize(10);
  }
}

function descuentoEquipo() {
  cotizadorss.getRange('F11').setValue(" ").setNumberFormat('0\%');
  cotizadorss.getRange('K11').setValue(0);

  var formulaEspecial = "=IF(M9=FALSE, -IF(L9*1000 - Equipos!AM2 > 0,   L9*1000 - Equipos!AM2, 0), Equipos!AN2) ";
  cotizadorss.getRange('I11').setFormula(formulaEspecial);
  //
  cotizadorss.getRange('J11').setFormula("=I11*TipoCamb");
  //cotizadorss.getRange('I11').clearContent();
  //cotizadorss.getRange('J11').clearContent();
  cotizadorss.showRows(11); //MOSTRAR FILA DE DESCUENTO EN EQUIPO
  financiass.showRows(12, 2);
  financiass.showColumns(4);
  var monedaCot = cotizadorss.getRange('O3').getValue();
  financiass.showRows(12);
  financiass.showColumns(4);
}

function descuentoAccs() {
  var TC = cotizadorss.getRange('O4').getValue();

  // Limpiamos formatos previos por si el usuario tenía configuraciones manuales
  cotizadorss.getRange("F21").setValue(" ").setNumberFormat('0%');
  cotizadorss.getRange('K21').setValue(0);

  // Tu lógica de fórmulas
  cotizadorss.getRange('I21').setFormula(`=SUM(S14:S19)`);
  cotizadorss.getRange("J21").setFormula("=I21*TipoCamb"); // Usar setFormula es más seguro que setValue para strings con "="

  cotizadorss.showRows(21);
}

//USD->MXN
function setTipoMonedaPromocionUSDMXN() {
  financiass.getRange('K4:K5').clearContent();
  financiass.getRange('P8:P10').clearContent();
  cotizadorss.hideColumns(9);
  cotizadorss.showColumns(7);
  cotizadorss.showColumns(8);
  cotizadorss.showColumns(10);
  cotizadorss.getRange('G25').clearContent();
  cotizadorss.getRange('H25').setValue("Total Equipo y Accs (NETO)");
  cotizadorss.getRange('G33').clearContent();
  cotizadorss.getRange('H33').setValue("Total Logísticos (NETO)");
  cotizadorss.getRange('G36').clearContent();
  cotizadorss.getRange('H36').setValue("Grán Total (NETO)");
  cotizadorss.getRange('O3').setValue("USD->MXN");
}

//MXN
function setTipoMonedaPromocionMXN() {
  financiass.getRange('K4:K5').clearContent();
  financiass.getRange('P8:P10').clearContent();
  cotizadorss.hideColumns(7);
  cotizadorss.hideColumns(9);
  cotizadorss.showColumns(8);
  cotizadorss.showColumns(10);
  cotizadorss.getRange('G25').clearContent();
  cotizadorss.getRange('H25').setValue("Total Equipo y Accs (NETO)");
  cotizadorss.getRange('G33').clearContent();
  cotizadorss.getRange('H33').setValue("Total Logísticos (NETO)");
  cotizadorss.getRange('G36').clearContent();
  cotizadorss.getRange('H36').setValue("Grán Total (NETO)");
  cotizadorss.getRange('D47').setValue(3);
  cotizadorss.getRange('O3').setValue("MXN");
}

function resetTipoMonedaPromo() {
  financiass.getRange('K4:K5').clearContent();
  financiass.getRange('P8:P10').clearContent();
  cotizadorss.hideColumns(9);
  cotizadorss.showColumns(7);
  cotizadorss.showColumns(8);
  cotizadorss.showColumns(10);
  cotizadorss.getRange('G25').clearContent();
  cotizadorss.getRange('H25').setValue("Total Equipo y Accs (NETO)");
  cotizadorss.getRange('G33').clearContent();
  cotizadorss.getRange('H33').setValue("Total Logísticos (NETO)");
  cotizadorss.getRange('G36').clearContent();
  cotizadorss.getRange('H36').setValue("Grán Total (NETO)");
  cotizadorss.getRange('O3').setValue("USD->MXN");
}