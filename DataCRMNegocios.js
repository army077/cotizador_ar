/**
 * Crea un negocio en Data CRM con los datos de la cotización activa.
 * El contacto se obtiene del enlace de Data CRM guardado en Cotizador!Q3.
 * El link del negocio creado se guarda en Cotizador!Q2 para evitar duplicados.
 * Si ya existe un negocio (Q2 con URL), ofrece agregar un comentario de seguimiento.
 */
function crearNegocioDataCRM() {
  var ui = SpreadsheetApp.getUi();

  try {
    // Verificar si ya existe un negocio vinculado a esta cotización
    var negocioExistente = obtenerNegocioExistenteDataCRM_();
    if (negocioExistente.url) {
      var opcion = ui.alert(
        'Oportunidad ya existente',
        'Esta cotización ya tiene una oportunidad en Data CRM:\n' + negocioExistente.url +
        '\n\n¿Deseas agregar un comentario de seguimiento (revisión) a esta oportunidad?',
        ui.ButtonSet.YES_NO
      );
      if (opcion === ui.Button.YES) {
        agregarComentarioSeguimiento_(negocioExistente.id);
      }
      return;
    }

    var assignedUserId = String(banderas.getRange('Y2').getValue() || '').trim();
    var contactId = obtenerContactoIdDataCRM_();
    var folio = String(cotizadorss.getRange('A47').getDisplayValue() || '').trim();
    var cliente = String(cotizadorss.getRange('D4').getDisplayValue() || '').trim();
    var equipo = String(cotizadorss.getRange('A9').getDisplayValue() || '').trim();
    var amount = Number(cotizadorss.getRange('J23').getValue());

    if (!contactId) {
      throw new Error('La cotización no tiene un contacto válido de Data CRM en Cotizador!Q3.');
    }
    if (!/^19x\d+$/.test(assignedUserId)) {
      throw new Error('No se encontró el usuario asignado de Data CRM en Banderas!Y2.');
    }
    if (!folio || !cliente || !equipo) {
      throw new Error('Faltan el folio, el cliente o el equipo en la cotización.');
    }
    if (!isFinite(amount) || amount < 0) {
      throw new Error('El subtotal de venta de Cotizador!J23 no es válido.');
    }

    var potentialname = 'Cotización ' + folio + ' - ' + cliente + ' - ' + equipo;
    var confirmacion = ui.alert(
      'Crear negocio en Data CRM',
      'Negocio: ' + potentialname + '\n' +
      'Monto antes de IVA y flete: ' + cotizadorss.getRange('J23').getDisplayValue() + '\n' +
      'Estatus: Negociando Cotización\n\n' +
      'Se relacionará con el contacto actual. ¿Deseas crearlo?',
      ui.ButtonSet.YES_NO
    );
    if (confirmacion !== ui.Button.YES) return;

    var cotizacionUrl = cotizadorss.getParent().getUrl();

    var result = enviarNegocioDataCRM_({
      potentialname: potentialname,
      contact_id: contactId,
      assigned_user_id: assignedUserId,
      amount: amount,
      closingdate: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
      description: 'Creado desde el cotizador de Google Sheets. Folio: ' + folio,
      cf_1241: cotizacionUrl
    });

    var negocioId = result.data && result.data.id ? String(result.data.id) : '';
    var recordId = negocioId.indexOf('x') >= 0 ? negocioId.split('x')[1] : negocioId;
    var negocioUrl = recordId
      ? 'https://server8.datacrm.la/datacrm/asiarobotica/index.php?module=Potentials&view=Detail&record=' + recordId
      : '';

    // Guardar el link del negocio en Q2 para detectar duplicados en futuras revisiones
    if (negocioUrl) {
      cotizadorss.getRange('Q2').setValue(negocioUrl);
    }

    var mensaje = 'El negocio se creó correctamente y quedó relacionado con el contacto.';
    if (negocioUrl) mensaje += '\n\n' + negocioUrl;
    ui.alert('Negocio creado', mensaje, ui.ButtonSet.OK);
  } catch (err) {
    console.error('Error al crear negocio en Data CRM:', err);
    ui.alert('No se pudo crear el negocio', err.message || String(err), ui.ButtonSet.OK);
  }
}

// Lee Cotizador!Q2 para saber si ya hay un negocio vinculado a esta cotización.
function obtenerNegocioExistenteDataCRM_() {
  var text = String(cotizadorss.getRange('Q2').getValue() || '').trim();
  var recordMatch = text.match(/[?&]record=(\d+)/i);
  if (!recordMatch) return { url: '', id: '' };
  return { url: text, id: '13x' + recordMatch[1] };
}

// Agrega un comentario de seguimiento (revisión) al negocio existente; pdfUrl es opcional.
function agregarComentarioSeguimiento_(negocioId, pdfUrl) {
  var ui = SpreadsheetApp.getUi();
  try {
    var assignedUserId = String(banderas.getRange('Y2').getValue() || '').trim();
    var folio    = String(cotizadorss.getRange('A47').getDisplayValue() || '').trim();
    var revision = String(cotizadorss.getRange('A49').getDisplayValue() || '').trim();
    var equipo   = String(cotizadorss.getRange('A9').getDisplayValue()  || '').trim();
    var monto    = cotizadorss.getRange('J23').getDisplayValue();

    if (!/^19x\d+$/.test(assignedUserId)) {
      throw new Error('No se encontró el usuario asignado de Data CRM en Banderas!Y2.');
    }

    var texto = 'Revisión de cotización' +
      '\nFolio: '    + folio +
      '\nRevisión: ' + revision +
      '\nEquipo: '   + equipo +
      '\nMonto: '    + monto;
    if (pdfUrl) texto += '\nPDF: ' + pdfUrl;

    enviarComentarioDataCRM_({ related_to: negocioId, commentcontent: texto, assigned_user_id: assignedUserId });
    ui.alert('Comentario agregado', 'Se agregó el comentario de seguimiento a la oportunidad.', ui.ButtonSet.OK);
  } catch (err) {
    console.error('Error al agregar comentario:', err);
    ui.alert('No se pudo agregar el comentario', err.message || String(err), ui.ButtonSet.OK);
  }
}

// Llamado automáticamente al generar un PDF; comenta en la oportunidad si existe una en Q2.
function notificarRevisionEnOportunidad(pdfUrl) {
  try {
    var negocio = obtenerNegocioExistenteDataCRM_();
    if (!negocio.id) return;

    var assignedUserId = String(banderas.getRange('Y2').getValue() || '').trim();
    var folio    = String(cotizadorss.getRange('A47').getDisplayValue() || '').trim();
    var revision = String(cotizadorss.getRange('A49').getDisplayValue() || '').trim();
    var equipo   = String(cotizadorss.getRange('A9').getDisplayValue()  || '').trim();
    var monto    = cotizadorss.getRange('J23').getDisplayValue();

    if (!/^19x\d+$/.test(assignedUserId)) return;

    var texto = 'Revisión de cotización' +
      '\nFolio: '    + folio +
      '\nRevisión: ' + revision +
      '\nEquipo: '   + equipo +
      '\nMonto: '    + monto;
    if (pdfUrl) texto += '\nPDF: ' + pdfUrl;

    enviarComentarioDataCRM_({ related_to: negocio.id, commentcontent: texto, assigned_user_id: assignedUserId });
    console.log('Comentario de revisión agregado a oportunidad ' + negocio.id);
  } catch (err) {
    console.error('notificarRevisionEnOportunidad falló:', err);
  }
}

function enviarComentarioDataCRM_(payload) {
  var url = 'https://desarrollotecnologicoar.com/api25/comentarios';
  var response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  var status = response.getResponseCode();
  var body = response.getContentText();
  var result;
  try {
    result = JSON.parse(body);
  } catch (_err) {
    throw new Error('La API de comentarios respondió con un formato inválido (HTTP ' + status + ').');
  }
  if (status < 200 || status >= 300 || !result.success) {
    var apiError = result.error && (result.error.message || result.error);
    throw new Error(apiError || ('Error al agregar comentario (HTTP ' + status + ').'));
  }
  return result;
}

function obtenerContactoIdDataCRM_() {
  var range = cotizadorss.getRange('Q3');
  var text = range.getFormula() || range.getDisplayValue();
  var recordMatch = String(text).match(/[?&]record=(\d+)/i);
  return recordMatch ? '12x' + recordMatch[1] : '';
}

/**
 * Llamado automáticamente al liberar el pedido (boletín enviado).
 * Caso 1 – Q2 vacío: crea el negocio directamente en status "Closed Won".
 * Caso 2 – Q2 con URL: actualiza el negocio existente a "Closed Won".
 * En ambos casos agrega un comentario al negocio.
 */
function cerrarNegocioEnDataCRM_() {
  try {
    var negocioExistente = obtenerNegocioExistenteDataCRM_();
    var assignedUserId = String(banderas.getRange('Y2').getValue() || '').trim();
    var folio    = String(cotizadorss.getRange('A47').getDisplayValue() || '').trim();
    var cliente  = String(cotizadorss.getRange('D4').getDisplayValue()  || '').trim();
    var equipo   = String(cotizadorss.getRange('A9').getDisplayValue()  || '').trim();
    var amount   = Number(cotizadorss.getRange('J23').getValue());
    var montoStr = cotizadorss.getRange('J23').getDisplayValue();

    if (negocioExistente.id) {
      // Caso 2: negocio ya existe, solo actualizar el stage
      actualizarNegocioDataCRM_(negocioExistente.id, { sales_stage: 'Closed Won' });
      console.log('Negocio ' + negocioExistente.id + ' actualizado a Closed Won');
    } else {
      // Caso 1: no existe, crear en Closed Won
      var contactId = obtenerContactoIdDataCRM_();
      if (!contactId || !/^19x\d+$/.test(assignedUserId)) {
        console.log('cerrarNegocioEnDataCRM_: faltan contacto o usuario, se omite la creación');
        return;
      }
      var potentialname = 'Cotización ' + folio + ' - ' + cliente + ' - ' + equipo;
      var result = enviarNegocioDataCRM_({
        potentialname: potentialname,
        contact_id: contactId,
        assigned_user_id: assignedUserId,
        amount: amount,
        closingdate: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
        sales_stage: 'Closed Won',
        description: 'Creado desde el cotizador de Google Sheets. Folio: ' + folio,
        cf_1241: cotizadorss.getParent().getUrl()
      });
      var negocioId = result.data && result.data.id ? String(result.data.id) : '';
      var recordId  = negocioId.indexOf('x') >= 0 ? negocioId.split('x')[1] : negocioId;
      if (recordId) {
        var negocioUrl = 'https://server8.datacrm.la/datacrm/asiarobotica/index.php?module=Potentials&view=Detail&record=' + recordId;
        cotizadorss.getRange('Q2').setValue(negocioUrl);
        negocioExistente = { id: '13x' + recordId, url: negocioUrl };
        console.log('Negocio creado en Closed Won: ' + negocioUrl);
      }
    }

    // Plus: comentario automático al cerrar
    if (negocioExistente.id && /^19x\d+$/.test(assignedUserId)) {
      var texto = 'Pedido liberado — Boletín enviado' +
        '\nFolio: '  + folio  +
        '\nEquipo: ' + equipo +
        '\nMonto: '  + montoStr;
      enviarComentarioDataCRM_({ related_to: negocioExistente.id, commentcontent: texto, assigned_user_id: assignedUserId });
    }
  } catch (err) {
    console.error('cerrarNegocioEnDataCRM_ falló:', err);
  }
}

// Actualiza un negocio existente en Data CRM (PUT).
function actualizarNegocioDataCRM_(negocioId, payload) {
  var recordId = negocioId.indexOf('x') >= 0 ? negocioId.split('x')[1] : negocioId;
  var url = 'https://desarrollotecnologicoar.com/api25/negocios/' + recordId;
  var response = UrlFetchApp.fetch(url, {
    method: 'put',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  var status = response.getResponseCode();
  var body   = response.getContentText();
  var result;
  try {
    result = JSON.parse(body);
  } catch (_err) {
    throw new Error('La API respondió con formato inválido al actualizar negocio (HTTP ' + status + ').');
  }
  if (status < 200 || status >= 300 || !result.success) {
    var apiError = result.error && (result.error.message || result.error);
    throw new Error(apiError || ('Error al actualizar negocio en Data CRM (HTTP ' + status + ').'));
  }
  return result;
}

function enviarNegocioDataCRM_(payload) {
  var url = 'https://desarrollotecnologicoar.com/api25/negocios';
  var response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  var status = response.getResponseCode();
  var body = response.getContentText();
  var result;

  try {
    result = JSON.parse(body);
  } catch (_err) {
    throw new Error('La API respondió con un formato inválido (HTTP ' + status + ').');
  }

  if (status < 200 || status >= 300 || !result.success) {
    var apiError = result.error && (result.error.message || result.error);
    throw new Error(apiError || ('Error de Data CRM (HTTP ' + status + ').'));
  }
  return result;
}
