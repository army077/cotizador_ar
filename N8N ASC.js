// WEBHOOK N8N ASC & INSTALACIONES
function enviarWebhookN8N(payload) {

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