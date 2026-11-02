const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function load() {
  const cells = {
    B10: "  RAZON SOCIAL  ", B11: "Calle fiscal 1", B12: "Colonia fiscal",
    B13: "Ciudad fiscal", E12: "Estado fiscal", E13: "00123",
    B14: "Oficina: 33 1234 5678", C15: "Contacto fiscal", B16: "fiscal@example.test",
    B17: "RFC123456ABC", E17: "+52 33 0000 0000",
    G10: "Calle entrega 2", G11: "Entre A y B", G12: "Colonia entrega",
    G13: "Ciudad entrega", I13: "Estado entrega", G14: "33 9999 9999",
    I14: "00456", G15: "Contacto operativo", G16: "33 8888 8888",
    G17: "operativo@example.test",
  };
  let reads = 0;
  const sheet = {
    getRange(range) {
      assert.equal(range, "B10:I17");
      reads++;
      return { getDisplayValues: () => Array.from({ length: 8 }, (_, row) =>
        Array.from({ length: 8 }, (_, col) => cells[`${String.fromCharCode(66 + col)}${10 + row}`] || "")) };
    },
  };
  const requests = [];
  let responseCode = 200;
  const context = vm.createContext({
    ss: { getSheetByName: name => { assert.equal(name, "Pedido"); return sheet; } },
    UrlFetchApp: { fetch(url, options) {
      requests.push({ url, body: JSON.parse(options.payload) });
      return { getResponseCode: () => responseCode, getContentText: () => '{"id":340}' };
    } },
  });
  for (const file of ["DatosPedido.js", "base de datos.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context);
  }
  return { context, cells, requests, sheet, reads: () => reads, status: code => { responseCode = code; } };
}

test("captura cada celda fiscal y entrega sin mezclar direcciones", () => {
  const f = load();
  const data = JSON.parse(JSON.stringify(f.context.capturarDatosPedido(f.sheet)));
  assert.deepEqual(data, {
    fiscal: {
      razon_social: "RAZON SOCIAL", calle_numero: "Calle fiscal 1", colonia: "Colonia fiscal",
      ciudad: "Ciudad fiscal", estado: "Estado fiscal", codigo_postal: "00123",
      telefono: "Oficina: 33 1234 5678", contacto_nombre: "Contacto fiscal",
      contacto_email: "fiscal@example.test", rfc: "RFC123456ABC", celular: "+52 33 0000 0000",
    },
    entrega: {
      calle_numero: "Calle entrega 2", entre_calles: "Entre A y B", colonia: "Colonia entrega",
      ciudad: "Ciudad entrega", estado: "Estado entrega", telefono: "33 9999 9999",
      codigo_postal: "00456", contacto_nombre: "Contacto operativo",
      celular: "33 8888 8888", contacto_email: "operativo@example.test",
    },
  });
  assert.equal(f.reads(), 1);
});

test("emision y revision transmiten datos y conservan metadatos previos", () => {
  const f = load();
  f.context.generarBoletin(866, "vendedor@example.test");
  f.context.generarR1Boletin(866, "vendedor@example.test");
  assert.match(f.requests[0].url, /boletin-revisiones\/866$/);
  assert.match(f.requests[1].url, /866\/revisar$/);
  assert.equal(f.requests[0].body.datos_pedido.fiscal.razon_social, "RAZON SOCIAL");
  assert.equal(f.requests[1].body.status, "Revisión");
  assert.equal(f.requests[1].body.comentario, "Revisión del pedido");
  assert.deepEqual(f.requests[0].body.datos_pedido, f.requests[1].body.datos_pedido);
});

test("usa la captura previa al correo y permite comentario y status de reenvio", () => {
  const f = load();
  const captured = f.context.capturarDatosPedido();
  f.cells.B10 = "Cambio posterior";
  f.context.generarR1Boletin(866, "vendedor@example.test", captured, "Direccion corregida", "Emitido");
  assert.equal(f.requests[0].body.datos_pedido.fiscal.razon_social, "RAZON SOCIAL");
  assert.equal(f.requests[0].body.comentario, "Direccion corregida");
  assert.equal(f.requests[0].body.status, "Emitido");
  assert.equal(f.reads(), 1);
});

test("celdas vacias siguen siendo texto y errores HTTP son explicitos", () => {
  const f = load();
  f.cells.G10 = "";
  assert.equal(f.context.capturarDatosPedido().entrega.calle_numero, "");
  f.status(500);
  assert.throws(() => f.context.generarBoletin(866, "vendedor@example.test"), /emisión del boletín/);
  assert.throws(() => f.context.generarR1Boletin(866, "vendedor@example.test"), /revisión del boletín/);
});

test("ASC bloqueado o no disponible no detiene Apps Script si el boletin fue confirmado", () => {
  for (const estado of ["BLOQUEADO", "NO_ENCOLADO"]) {
    const f = load();
    f.context.UrlFetchApp.fetch = () => ({
      getResponseCode: () => 200,
      getContentText: () => JSON.stringify({ id: 340, asc: { estado } }),
    });
    assert.equal(f.context.generarBoletin(866, "vendedor@example.test").id, 340);
    assert.equal(f.context.generarR1Boletin(866, "vendedor@example.test").id, 340);
  }
});

test("la hoja Pedido es obligatoria", () => {
  const f = load();
  f.context.ss.getSheetByName = () => null;
  assert.throws(() => f.context.capturarDatosPedido(), /No se encontro la hoja Pedido/);
});

test("reenvio usa captura y no anuncia exito cuando API rechaza la revision", () => {
  for (const code of [200, 500]) {
    const f = load();
    const alerts = [];
    const ui = {
      ButtonSet: { OK: "OK", YES_NO: "YES_NO", OK_CANCEL: "OK_CANCEL" },
      alert(...args) { alerts.push(args); return "YES"; },
      prompt: () => ({ getResponseText: () => "Direccion actualizada" }),
    };
    f.context.SpreadsheetApp = { getUi: () => ui };
    f.context.Logger = { log() {} };
    const range = value => ({ getValue: () => value, setValue() {} });
    f.context.cotizadorss = { getRange: cell => range({
      A45: "BoletinEnviado", A47: 866,
    }[cell]) };
    f.context.banderas = { getRange: cell => range({
      B21: true, U2: 1, K2: true, B6: "vendedor@example.test",
    }[cell]) };
    f.context.pedidoss = f.sheet;
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "Re-enviar.js"), "utf8"), f.context);
    f.context.enviarBoletinDos = () => { f.cells.G10 = "Cambio posterior al envio"; };
    f.status(code);
    f.context.reEnviarBoletin();
    assert.equal(f.requests[0].body.status, "Emitido");
    assert.equal(f.requests[0].body.comentario, "Direccion actualizada");
    assert.equal(f.requests[0].body.datos_pedido.entrega.calle_numero, "Calle entrega 2");
    assert.equal(alerts.some(args => args[0] === "Envío exitoso"), code === 200);
    assert.equal(alerts.some(args => args[0] === "Registro pendiente"), code === 500);
  }
});
