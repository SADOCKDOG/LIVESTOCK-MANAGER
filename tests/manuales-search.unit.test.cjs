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

test('el manual de Informes refleja las claves y etiquetas del catálogo de la aplicación', () => {
  const fuenteInformes = fs.readFileSync(
    path.join(__dirname, '..', 'js', 'views', 'informes-view.js'),
    'utf8',
  );
  const manualInformes = fs.readFileSync(
    path.join(__dirname, '..', 'manual', 'manual-informes.html'),
    'utf8',
  );
  const categorias = [...fuenteInformes.matchAll(
    /(\w+):\s*\{\s*label:\s*\"[^\"]+\",\s*icon:\s*[^,]+,\s*tabs:\s*\{([\s\S]*?)\}\s*\}/g,
  )];

  assert.equal(categorias.length, 5);
  for (const [, categoria, bloqueTabs] of categorias) {
    const inicioSeccion = manualInformes.indexOf(`<section id=\"${categoria}\"`);
    assert.notEqual(inicioSeccion, -1, `falta la sección ${categoria}`);
    const finSeccion = manualInformes.indexOf('</section>', inicioSeccion);
    assert.notEqual(finSeccion, -1, `sección ${categoria} sin cierre`);
    const htmlSeccion = manualInformes.slice(inicioSeccion, finSeccion);
    const tabla = htmlSeccion.match(
      /<h3>[\s\S]*?<\/h3>[\s\S]*?<table[^>]*>([\s\S]*?)<\/table>/,
    );
    assert.ok(tabla, `falta el catálogo documentado de ${categoria}`);

    const esperadas = [...bloqueTabs.matchAll(/\"([\w-]+)\":\s*\"([^\"]+)\"/g)]
      .map(([, clave, etiqueta]) => [clave, etiqueta]);
    const documentadas = [...tabla[1].matchAll(
      /<tr><td><code>([^<]+)<\/code><\/td><td>([^<]+)<\/td><\/tr>/g,
    )].map(([, clave, etiqueta]) => [clave, etiqueta]);

    assert.deepEqual(documentadas, esperadas, `catálogo desactualizado: ${categoria}`);
  }
});
