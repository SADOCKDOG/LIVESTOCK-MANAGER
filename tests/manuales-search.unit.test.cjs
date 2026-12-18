const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function cargarVistaManual() {
  const estado = { textContent: '' };
  const contenedor = {
    innerHTML: '',
    querySelectorAll: () => [],
  };
  const elementos = [
    { tagName: 'H2', textContent: 'Documentos DIMOE' },
    { tagName: 'P', textContent: 'Consulta el archivo histórico de documentos ya registrados.' },
  ];
  class ParserHTMLSimulado {
    parseFromString() {
      return { querySelectorAll: () => elementos };
    }
  }
  const contexto = {
    window: {},
    DOMParser: ParserHTMLSimulado,
    fetch: async () => ({ ok: true, text: async () => '<h2>...</h2><p>...</p>' }),
    document: {
      getElementById: id => id === 'manuales-busqueda-estado' ? estado : contenedor,
    },
    console,
  };
  const archivoVista = path.join(__dirname, '..', 'js', 'views', 'manuales-view.js');
  vm.runInNewContext(fs.readFileSync(archivoVista, 'utf8'), contexto);
  const vista = contexto.window.ManualesView;
  vista._MANUALES = [{
    titulo: 'Manual documental',
    archivo: 'manual/documentos.html',
  }];
  return { vista, estado, contenedor };
}

test('el buscador indexa contenido, conserva el encabezado y no distingue tildes', async () => {
  const { vista, estado, contenedor } = cargarVistaManual();
  await vista._buscar('archivo DIMOE historico');

  assert.match(estado.textContent, /resultado encontrado/i);
  assert.match(contenedor.innerHTML, /Manual documental/);
  assert.match(contenedor.innerHTML, /Documentos DIMOE/);
  assert.match(contenedor.innerHTML, /Consulta el archivo histórico/);
});

test('el buscador no interpreta HTML en títulos o fragmentos del manual', async () => {
  const { vista } = cargarVistaManual();
  assert.equal(vista._escHtml('<script>alert(\"x\")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
});
