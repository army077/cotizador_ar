/**
 * Crea un negocio en Data CRM con los datos de la cotización activa.
 * El contacto se obtiene del enlace de Data CRM guardado en Cotizador!Q3.
 * El link del negocio creado se guarda en Cotizador!Q2 para evitar duplicados.
 * Si ya existe un negocio (Q2 con URL), ofrece agregar un comentario de seguimiento.
 */
function crearNegocioDataCRM() {
  var ui = SpreadsheetApp.getUi();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    ui.alert(
      'Negocio en proceso',
      'Ya hay otra operación de negocio en curso para esta cotización. Espera a que termine e intenta de nuevo.',
      ui.ButtonSet.OK
    );
    return;
  }

  try {
    var assignedUserId = String(banderas.getRange('Y2').getValue() || '').trim();

    // Verificar si ya existe un negocio vinculado a esta cotización
    var negocioExistente = obtenerNegocioExistenteDataCRM_(assignedUserId);
    if (negocioExistente.url) {
      if (hayVentaCompartidaDataCRM_()) {
        sincronizarNegociosCompartidosDataCRM_();
      }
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

    if (hayVentaCompartidaDataCRM_()) {
      sincronizarNegociosCompartidosDataCRM_();
    }

    var mensaje = 'El negocio se creó correctamente y quedó relacionado con el contacto.';
    if (negocioUrl) mensaje += '\n\n' + negocioUrl;
    ui.alert('Negocio creado', mensaje, ui.ButtonSet.OK);
  } catch (err) {
    console.error('Error al crear negocio en Data CRM:', err);
    ui.alert('No se pudo crear el negocio', err.message || String(err), ui.ButtonSet.OK);
  } finally {
    lock.releaseLock();
  }
}

// Lee Cotizador!Q2 para saber si ya hay un negocio vinculado a esta cotización.
// Si Q2 está vacía (desactualizada, hoja duplicada, fallo previo al guardarla, etc.),
// consulta Data CRM por cf_1241 (URL de la hoja) + vendedor asignado antes de concluir
// que no existe, para no crear negocios duplicados. assignedUserId es obligatorio para
// poder hacer esa consulta de respaldo; sin él, solo se confía en Q2.
function obtenerNegocioExistenteDataCRM_(assignedUserId) {
  var text = String(cotizadorss.getRange('Q2').getValue() || '').trim();
  var recordMatch = text.match(/[?&]record=(\d+)/i);
  if (recordMatch) return { url: text, id: '13x' + recordMatch[1] };

  if (!/^19x\d+$/.test(String(assignedUserId || ''))) return { url: '', id: '' };

  var cotizacionUrl = cotizadorss.getParent().getUrl();
  var encontrados = buscarNegocioEnDataCRMPorCotizacion_(cotizacionUrl, assignedUserId);
  if (!encontrados.length) return { url: '', id: '' };

  if (encontrados.length > 1) {
    // Mismo vendedor y misma cotización con más de un negocio: duplicidad real.
    // Se usa el más reciente (mayor ID) y se deja registro para revisión manual.
    console.error(
      'obtenerNegocioExistenteDataCRM_: se encontraron ' + encontrados.length +
      ' negocios duplicados para la cotización ' + cotizacionUrl + ' y vendedor ' + assignedUserId +
      ': ' + encontrados.map(function (n) { return n.id; }).join(', ')
    );
  }

  var elegido = encontrados.reduce(function (mejor, actual) {
    var idActual = Number(String(actual.id).split('x')[1]);
    var idMejor = Number(String(mejor.id).split('x')[1]);
    return idActual > idMejor ? actual : mejor;
  });

  var recordId = String(elegido.id).split('x')[1];
  var negocioUrl = 'https://server8.datacrm.la/datacrm/asiarobotica/index.php?module=Potentials&view=Detail&record=' + recordId;

  // Auto-reparar Q2 para que las próximas verificaciones no dependan de la API.
  cotizadorss.getRange('Q2').setValue(negocioUrl);

  return { url: negocioUrl, id: String(elegido.id) };
}

// Busca en Data CRM negocios vinculados a esta cotización (por cf_1241 = URL de la hoja)
// y al vendedor asignado. Si la llamada falla (red, formato, HTTP), lanza una excepción:
// quien la invoque debe abortar en vez de asumir "no existe" y arriesgarse a duplicar.
function buscarNegocioEnDataCRMPorCotizacion_(cotizacionUrl, assignedUserId) {
  var url = 'https://desarrollotecnologicoar.com/api25/negocios/buscar' +
    '?cf_1241=' + encodeURIComponent(cotizacionUrl) +
    '&assigned_user_id=' + encodeURIComponent(assignedUserId);
  var response = UrlFetchApp.fetch(url, { method: 'get', muteHttpExceptions: true });
  var status = response.getResponseCode();
  var body = response.getContentText();
  var result;
  try {
    result = JSON.parse(body);
  } catch (_err) {
    throw new Error('La API de negocios respondió con un formato inválido al buscar (HTTP ' + status + ').');
  }
  if (status < 200 || status >= 300 || !result.success) {
    var apiError = result.error && (result.error.message || result.error);
    throw new Error(apiError || ('Error al buscar negocio en Data CRM (HTTP ' + status + ').'));
  }
  return Array.isArray(result.data) ? result.data : [];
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
    var assignedUserId = String(banderas.getRange('Y2').getValue() || '').trim();
    var negocio = obtenerNegocioExistenteDataCRM_(assignedUserId);
    if (!negocio.id) return;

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
    if (hayVentaCompartidaDataCRM_()) {
      notificarComentariosNegociosCompartidosDataCRM_(texto);
    }
    console.log('Comentario de revisión agregado a oportunidad ' + negocio.id);
  } catch (err) {
    console.error('notificarRevisionEnOportunidad falló:', err);
  }
}

function notificarComentariosNegociosCompartidosDataCRM_(texto) {
  obtenerFilasCompartidasDataCRM_().forEach(function (row) {
    var negocioId = obtenerNegocioIdDesdeUrlDataCRM_(row.url);
    if (!negocioId) return;
    var usuario = obtenerUsuarioDataCRMPorCorreo_(row.correo);
    if (!usuario) return;
    enviarComentarioDataCRM_({
      related_to: negocioId,
      commentcontent: texto,
      assigned_user_id: String(usuario.id)
    });
  });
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

function obtenerUsuarioDataCRMPorCorreo_(correo) {
  var email = String(correo || '').trim().toLowerCase();
  if (!email) return null;

  var response = UrlFetchApp.fetch('https://desarrollotecnologicoar.com/api19/vendedores-folios/buscar?correo=' + encodeURIComponent(email), {
    method: 'get',
    muteHttpExceptions: true
  });
  var status = response.getResponseCode();
  var body = response.getContentText();
  var result;
  try {
    result = JSON.parse(body);
  } catch (_err) {
    throw new Error('La API de usuarios respondió con un formato inválido (HTTP ' + status + ').');
  }
  if (status < 200 || status >= 300) {
    throw new Error('No se pudo consultar el vendedor en api19 (HTTP ' + status + ').');
  }

  var usuario = result;
  return usuario && /^19x\d+$/.test(String(usuario.datacrm_id))
    ? { id: String(usuario.datacrm_id), vendedor_codigo: usuario.vendedor_codigo, vendedor_email: usuario.vendedor_email }
    : null;
}

function obtenerFilasCompartidasDataCRM_() {
  var values = compartirss.getRange('A2:H4').getValues();
  return values.map(function (row, index) {
    var porcentaje = Number(row[2]);
    if (porcentaje > 1) porcentaje /= 100;
    return {
      rowIndex: index + 2,
      porcentaje: porcentaje,
      idSql: String(row[3] || '').trim(),
      status: String(row[4] || '').trim(),
      codigo: String(row[5] || '').trim(),
      correo: String(row[6] || '').trim(),
      url: String(row[7] || '').trim()
    };
  }).filter(function (row) {
    return row.correo && row.porcentaje > 0;
  });
}

// Solo se considera compartida si hay personas adicionales en B3:B4 (B2 siempre trae precargado al vendedor principal).
function hayVentaCompartidaDataCRM_() {
  return obtenerFilasCompartidasDataCRM_().some(function (row) {
    return row.rowIndex >= 3;
  });
}

function obtenerNegocioIdDesdeUrlDataCRM_(url) {
  var match = String(url || '').match(/[?&]record=(\d+)/i);
  return match ? '13x' + match[1] : '';
}

function cancelarNegocioDataCRM_(negocioId) {
  if (!negocioId) return;
  actualizarNegocioDataCRM_(negocioId, { sales_stage: 'Closed Lost' });
}

function actualizarColaboradoresContactoDataCRM_(contactId, idsColaboradores) {
  if (!contactId) return;
  var ids = idsColaboradores.filter(function (id, index, array) {
    return /^19x\d+$/.test(id) && array.indexOf(id) === index;
  });
  var response = UrlFetchApp.fetch('https://desarrollotecnologicoar.com/api25/contactos/' + contactId, {
    method: 'put',
    contentType: 'application/json',
    payload: JSON.stringify({ collaborators: ids.join(',') }),
    muteHttpExceptions: true
  });
  var status = response.getResponseCode();
  var body = response.getContentText();
  var result;
  try {
    result = JSON.parse(body);
  } catch (_err) {
    throw new Error('La API de contactos respondió con un formato inválido (HTTP ' + status + ').');
  }
  if (status < 200 || status >= 300 || !result.success) {
    var apiError = result.error && (result.error.message || result.error);
    throw new Error(apiError || ('Error al actualizar colaboradores del contacto (HTTP ' + status + ').'));
  }
}

function sincronizarNegociosCompartidosDataCRM_(salesStage) {
  var contactId = obtenerContactoIdDataCRM_();
  var principalId = String(banderas.getRange('Y2').getValue() || '').trim();
  var baseAmount = Number(cotizadorss.getRange('J23').getValue());
  var folio = String(cotizadorss.getRange('A47').getDisplayValue() || '').trim();
  var cliente = String(cotizadorss.getRange('D4').getDisplayValue() || '').trim();
  var equipo = String(cotizadorss.getRange('A9').getDisplayValue() || '').trim();
  var rows = obtenerFilasCompartidasDataCRM_();
  var etapa = salesStage || (cotizadorss.getRange('A45').getValue() === 'BoletinEnviado' || banderas.getRange('B21').getValue()
    ? 'Closed Won'
    : 'Negociando Cotización');

  if (!contactId || !/^19x\d+$/.test(principalId)) {
    throw new Error('Faltan el contacto o el usuario principal de Data CRM.');
  }
  if (!isFinite(baseAmount) || baseAmount < 0) {
    throw new Error('El subtotal de venta de Cotizador!J23 no es válido.');
  }

  var usuarios = rows.map(function (row) {
    var usuario = obtenerUsuarioDataCRMPorCorreo_(row.correo);
    if (!usuario) throw new Error('No se encontró en Data CRM un vendedor con el correo ' + row.correo + '.');
    row.usuario = usuario;
    return usuario;
  });
  var sumaCompartida = rows.reduce(function (sum, row) { return sum + row.porcentaje; }, 0);
  if (sumaCompartida > 1) throw new Error('La suma de porcentajes compartidos no puede exceder 100%.');

  actualizarColaboradoresContactoDataCRM_(contactId, usuarios.map(function (usuario) {
    return String(usuario.id);
  }));

  var negocioPrincipal = obtenerNegocioExistenteDataCRM_(principalId);
  var montoPrincipal = baseAmount * (1 - sumaCompartida);
  if (negocioPrincipal.id && montoPrincipal > 0) {
    actualizarNegocioDataCRM_(negocioPrincipal.id, {
      amount: montoPrincipal,
      sales_stage: etapa
    });
  } else if (negocioPrincipal.id) {
    cancelarNegocioDataCRM_(negocioPrincipal.id);
  }

  rows.forEach(function (row) {
    var negocioId = obtenerNegocioIdDesdeUrlDataCRM_(row.url);
    var payload = {
      amount: baseAmount * row.porcentaje,
      assigned_user_id: String(row.usuario.id),
      sales_stage: etapa
    };
    if (negocioId) {
      actualizarNegocioDataCRM_(negocioId, payload);
    } else {
      var result = enviarNegocioDataCRM_({
        potentialname: 'Cotización ' + folio + ' - ' + cliente + ' - ' + equipo + ' - ' + row.codigo,
        contact_id: contactId,
        assigned_user_id: String(row.usuario.id),
        amount: payload.amount,
        closingdate: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
        sales_stage: payload.sales_stage,
        description: 'Venta compartida desde el cotizador. Folio: ' + folio,
        cf_1241: cotizadorss.getParent().getUrl()
      });
      var createdId = result.data && result.data.id ? String(result.data.id) : '';
      var recordId = createdId.indexOf('x') >= 0 ? createdId.split('x')[1] : createdId;
      if (!recordId) throw new Error('Data CRM no devolvió el ID del negocio compartido.');
      row.url = 'https://server8.datacrm.la/datacrm/asiarobotica/index.php?module=Potentials&view=Detail&record=' + recordId;
      compartirss.getRange(row.rowIndex, 8).setValue(row.url);
    }
  });
}

function cancelarNegocioCompartidoPorFilaDataCRM_(rowIndex) {
  var url = compartirss.getRange(rowIndex, 8).getValue();
  var negocioId = obtenerNegocioIdDesdeUrlDataCRM_(url);
  if (negocioId) cancelarNegocioDataCRM_(negocioId);
}

/**
 * Llamado automáticamente al liberar el pedido (boletín enviado).
 * Sin compartidos (VtaCompartida!B2:B4 vacío): Q2 es la fuente de verdad, se cierra en "Closed Won".
 * Con compartidos: se descarta el negocio de Q2 y la fuente de verdad pasa a VtaCompartida!H2:H4.
 */
function cerrarNegocioEnDataCRM_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    console.error('cerrarNegocioEnDataCRM_: no se pudo obtener el lock (otra operación en curso), se omite para evitar duplicar.');
    return;
  }

  try {
    var assignedUserId = String(banderas.getRange('Y2').getValue() || '').trim();
    var negocioExistente = obtenerNegocioExistenteDataCRM_(assignedUserId);
    var folio    = String(cotizadorss.getRange('A47').getDisplayValue() || '').trim();
    var cliente  = String(cotizadorss.getRange('D4').getDisplayValue()  || '').trim();
    var equipo   = String(cotizadorss.getRange('A9').getDisplayValue()  || '').trim();
    var amount   = Number(cotizadorss.getRange('J23').getValue());
    var montoStr = cotizadorss.getRange('J23').getDisplayValue();
    var texto = 'Pedido liberado — Boletín enviado' +
      '\nFolio: '  + folio  +
      '\nEquipo: ' + equipo +
      '\nMonto: '  + montoStr;

    if (hayVentaCompartidaDataCRM_()) {
      // Venta compartida: Q2 deja de ser el negocio vigente, la fuente de verdad son los negocios en H2:H4
      if (negocioExistente.id) {
        cancelarNegocioDataCRM_(negocioExistente.id);
        console.log('Negocio de Q2 descartado por venta compartida: ' + negocioExistente.id);
      }
      sincronizarNegociosCompartidosDataCRM_('Closed Won');
      notificarComentariosNegociosCompartidosDataCRM_(texto);
      return;
    }

    if (negocioExistente.id) {
      // Q2 es la fuente de verdad: solo actualizar el stage
      actualizarNegocioDataCRM_(negocioExistente.id, { sales_stage: 'Closed Won' });
      console.log('Negocio ' + negocioExistente.id + ' actualizado a Closed Won');
    } else {
      // No existe, crear en Closed Won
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
      enviarComentarioDataCRM_({ related_to: negocioExistente.id, commentcontent: texto, assigned_user_id: assignedUserId });
    }
  } catch (err) {
    console.error('cerrarNegocioEnDataCRM_ falló:', err);
  } finally {
    lock.releaseLock();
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
