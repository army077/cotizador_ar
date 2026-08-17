/*
 * Notificación por WhatsApp (bot con Twilio) al vendedor cuando se genera el PDF
 * de la propuesta comercial / cotización.
 */

var WHATSAPP_API_BASE = 'https://desarrollotecnologicoar.com/api5';

// Nota de seguimiento capturada en Create PDF.js para personalizar el mensaje de WhatsApp (máx. 80 chars)
var _notaWhatsApp = '';

/**
 * Envía por WhatsApp el link del PDF recién generado al vendedor.
 * El teléfono se busca en la BD (api19, tabla vendedores_folios) a partir del correo del vendedor.
 * No lanza errores hacia arriba: un fallo aquí no debe detener la generación/envío del PDF.
 * @param {String} correoVendedor Correo del vendedor que está cotizando (usado para buscar su teléfono)
 * @param {String} nombreVendedor
 * @param {GoogleAppsScript.Drive.File} driveFile Archivo del PDF final ya guardado en Drive
 * @param {String|Number} folio
 */
function enviarWhatsAppPdfVendedor(correoVendedor, nombreVendedor, driveFile, folio) {
  if (!correoVendedor || !driveFile) return;

  var ui = SpreadsheetApp.getUi();

  var respuesta = ui.alert(
    'Enviar WhatsApp',
    '¿Deseas recibir por WhatsApp el PDF de esta cotización?',
    ui.ButtonSet.YES_NO
  );

  if (respuesta !== ui.Button.YES) {
    Logger.log('enviarWhatsAppPdfVendedor: envío cancelado por el usuario');
    return;
  }

  var vendedorInfo = getVendedorInfoAPI(correoVendedor);
  var telefonoDestino = vendedorInfo ? vendedorInfo.telefono : null;

  if (!telefonoDestino) {
    ui.alert(
      'WhatsApp',
      'No se encontró teléfono para el vendedor: ' + correoVendedor,
      ui.ButtonSet.OK
    );

    Logger.log(
      'enviarWhatsAppPdfVendedor: no se encontró teléfono para ' +
      correoVendedor
    );

    return;
  }

  var nombreCliente = cotizadorss.getRange('D4').getValue() || '';
  var nota = (_notaWhatsApp || '').trim();

  /*
   * =====================================================
   * VISTA PREVIA / EDICIÓN DEL WHATSAPP
   * =====================================================
   */

  while (true) {

    // Evitamos cosas como "propuesta.,"
    var notaLimpia = nota.replace(/[.,;:\s]+$/, '');

    var mensajeWhatsApp;

    if (notaLimpia) {

      mensajeWhatsApp =
        'Hola ' + nombreCliente + ', ' +
        notaLimpia +
        ', tu cotización con folio ' + folio +
        ' ya está lista, revisa el documento adjunto.';

    } else {

      mensajeWhatsApp =
        'Hola ' + nombreCliente +
        ', tu cotización con folio ' + folio +
        ' ya está lista, revisa el documento adjunto.';
    }

    var confirmar = ui.alert(
      'Vista previa de WhatsApp',
      'Este es el mensaje que se enviará:\n\n' +
      mensajeWhatsApp +
      '\n\n¿Deseas enviarlo?\n\n' +
      'SÍ = Enviar\n' +
      'NO = Editar comentario\n' +
      'CANCELAR = No enviar',
      ui.ButtonSet.YES_NO_CANCEL
    );

    /*
     * ENVIAR
     */
    if (confirmar == ui.Button.YES) {

      nota = notaLimpia;
      break;
    }

    /*
     * CANCELAR
     */
    if (confirmar == ui.Button.CANCEL) {

      Logger.log(
        'enviarWhatsAppPdfVendedor: envío cancelado en vista previa'
      );

      return;
    }

    /*
     * EDITAR
     */
    var editar = ui.prompt(
      'Editar comentario',
      'Comentario actual:\n\n' +
      nota +
      '\n\nEscribe el nuevo comentario (máximo 80 caracteres):',
      ui.ButtonSet.OK_CANCEL
    );

    if (editar.getSelectedButton() != ui.Button.OK) {
      continue;
    }

    var nuevoTexto = editar.getResponseText().trim();

    if (!nuevoTexto) {

      ui.alert(
        'Comentario vacío',
        'El comentario no puede estar vacío.',
        ui.ButtonSet.OK
      );

      continue;
    }

    if (nuevoTexto.length > 80) {

      ui.alert(
        'Comentario demasiado largo',
        'El comentario tiene ' + nuevoTexto.length + ' caracteres.\n\n' +
        'Máximo permitido: 80.\n' +
        'Debes eliminar ' + (nuevoTexto.length - 80) + ' caracteres.',
        ui.ButtonSet.OK
      );

      continue;
    }

    nota = nuevoTexto;

    // También actualizamos la variable global
    _notaWhatsApp = nuevoTexto;
  }


  /*
   * =====================================================
   * ENVÍO
   * =====================================================
   */

  try {

    driveFile.setSharing(
      DriveApp.Access.ANYONE_WITH_LINK,
      DriveApp.Permission.VIEW
    );

    var pdfUrl =
      'https://drive.google.com/uc?export=download&id=' +
      driveFile.getId();

    var payload = {
      telefono: telefonoDestino.toString().replace(/\D/g, ''),
      nombre: nombreCliente + (nota ? ', ' + nota : ''),
      folio: folio || '',
      pdfUrl: pdfUrl
    };

    var options = {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    };

    var res = UrlFetchApp.fetch(
      WHATSAPP_API_BASE + '/enviar_pdf_cotizacion',
      options
    );

    Logger.log(
      'WhatsApp PDF vendedor: ' +
      res.getResponseCode() +
      ' - ' +
      res.getContentText()
    );

  } catch (err) {

    Logger.log(
      'enviarWhatsAppPdfVendedor error: ' + err
    );
  }
}
