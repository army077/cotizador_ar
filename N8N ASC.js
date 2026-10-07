// WEBHOOK N8N ASC & INSTALACIONES
function enviarWebhookN8N(payload = {
      numero_pedido: cotizadorss.getRange('A47').getValue(),
      razon_social: pedidoss.getRange('B10').getValue(),
      telefono: pedidoss.getRange('B14').getDisplayValue(),
      equipo: cotizadorss.getRange('A9').getValue(),
      vendedor: pedidoss.getRange('E4').getValue(),
      carpeta_pedido: "145NyQtOZMRsQi7LesJGYpTZHf-T2KwSj",
      spreadsheet_id: "1-xliQwWfhDhFK4A-ZlXLEFSWtLF1JKfFIh3UD0UtweM",
      spreadsheet_url: "https://docs.google.com/spreadsheets/d/1-xliQwWfhDhFK4A-ZlXLEFSWtLF1JKfFIh3UD0UtweM/edit"
  }) {

  const url = 'https://developerar.app.n8n.cloud/webhook/29404587-1060-4856-8fb3-c5cc3719828f';
  Logger.log(payload);
  const body = {
    origen: 'Google Apps Script',
    accion: 'boletin_enviado',
    ...payload,
    fecha: new Date().toISOString()
  };

  const opciones = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  };

  try {
    const respuesta = UrlFetchApp.fetch(url, opciones);

    const codigo = respuesta.getResponseCode();
    const contenido = respuesta.getContentText();

    console.log('Código HTTP:', codigo);
    console.log('Respuesta n8n:', contenido);

    if (codigo < 200 || codigo >= 300) {
      throw new Error(`Error HTTP ${codigo}: ${contenido}`);
    }

    return contenido;

  } catch (error) {
    console.error('Error al ejecutar webhook:', error);
    throw error;
  }
}