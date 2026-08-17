/**
 * Crea un negocio en Data CRM con los datos de la cotización activa.
 * El contacto se obtiene del enlace de Data CRM guardado en Cotizador!Q3.
 */
function crearNegocioDataCRM() {
  var ui = SpreadsheetApp.getUi();

  try {
    var assignedUserId = String(banderas.getRange('Y2').getValue() || '').trim();
    var contactId = obtenerContactoIdDataCRM_();
    var folio = String(cotizadorss.getRange('A47').getDisplayValue() || '').trim();
    var cliente = String(cotizadorss.getRange('D4').getDisplayValue() || '').trim();
    var equipo = String(cotizadorss.getRange('A9').getDisplayValue() || '').trim();
    var amount = Number(cotizadorss.getRange('J36').getValue());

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
      throw new Error('El total de Cotizador!J36 no es válido.');
    }

    var potentialname = 'Cotización ' + folio + ' - ' + cliente + ' - ' + equipo;
    var confirmacion = ui.alert(
      'Crear negocio en Data CRM',
      'Negocio: ' + potentialname + '\n' +
      'Monto: ' + cotizadorss.getRange('J36').getDisplayValue() + '\n' +
      'Estatus: Negociando Cotización\n\n' +
      'Se relacionará con el contacto actual. ¿Deseas crearlo?',
      ui.ButtonSet.YES_NO
    );
    if (confirmacion !== ui.Button.YES) return;

    var result = enviarNegocioDataCRM_({
      potentialname: potentialname,
      contact_id: contactId,
      assigned_user_id: assignedUserId,
      amount: amount,
      closingdate: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
      description: 'Creado desde el cotizador de Google Sheets. Folio: ' + folio
    });

    var negocioId = result.data && result.data.id ? String(result.data.id) : '';
    var recordId = negocioId.indexOf('x') >= 0 ? negocioId.split('x')[1] : negocioId;
    var negocioUrl = recordId
      ? 'https://server8.datacrm.la/datacrm/asiarobotica/index.php?module=Potentials&view=Detail&record=' + recordId
      : '';

    var mensaje = 'El negocio se creó correctamente y quedó relacionado con el contacto.';
    if (negocioUrl) mensaje += '\n\n' + negocioUrl;
    ui.alert('Negocio creado', mensaje, ui.ButtonSet.OK);
  } catch (err) {
    console.error('Error al crear negocio en Data CRM:', err);
    ui.alert('No se pudo crear el negocio', err.message || String(err), ui.ButtonSet.OK);
  }
}

function obtenerContactoIdDataCRM_() {
  var range = cotizadorss.getRange('Q3');
  var text = range.getFormula() || range.getDisplayValue();
  var recordMatch = String(text).match(/[?&]record=(\d+)/i);
  return recordMatch ? '12x' + recordMatch[1] : '';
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
