'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const MANUAL_DIR = path.join(ROOT, 'manual');
const INDEX_PATH = path.join(MANUAL_DIR, 'search-index.json');
const VIEW_PATH = path.join(ROOT, 'js', 'views', 'manuales-view.js');

function loadManualesView() {
  const code = fs.readFileSync(VIEW_PATH, 'utf8');
  const sandbox = {
    window: {},
    document: { getElementById: () => null },
    Icons: new Proxy({}, { get: () => () => '' }),
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.window.ManualesView;
}

test('manual/search-index.json existe y contiene los manuales clave', () => {
  assert.ok(fs.existsSync(INDEX_PATH), 'Debe existir manual/search-index.json');
  const data = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));
  assert.ok(Array.isArray(data.documentos) && data.documentos.length >= 20);
  const archivos = new Set(data.documentos.map((d) => d.archivo));
  assert.ok(archivos.has('manual/manual-gestion-documental.html'));
  assert.ok(archivos.has('manual/manual-trazabilidad.html'));
  assert.ok(archivos.has('manual/manual-cuaderno-digital.html'));
  assert.ok(archivos.has('manual/manual-informes.html'));
  assert.ok(archivos.has('manual/manual-herramientas.html'));
  assert.ok(archivos.has('manual/manual-soporte-ia.html'));
});

test('ManualesView busca por texto con normalizacion de acentos y encuentra DIMOE y trazabilidad porcina', () => {
  const ManualesView = loadManualesView();
  const data = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));
  ManualesView._searchIndex = data.documentos;

  const resDimoe = ManualesView._buscarEnManuales('DIMOE');
  assert.ok(resDimoe.length > 0, 'Debe encontrar resultados para DIMOE');
  assert.ok(resDimoe.some((r) => r.archivo === 'manual/manual-gestion-documental.html'));

  const resPorcino = ManualesView._buscarEnManuales('trazabilidad porcina');
  assert.ok(resPorcino.length > 0, 'Debe encontrar trazabilidad porcina');
  assert.ok(resPorcino.some((r) => r.archivo === 'manual/manual-trazabilidad.html' && r.sectionId === 'trazabilidad-porcina'));

  const resAcentos = ManualesView._buscarEnManuales('exportacion oficial');
  assert.ok(resAcentos.length > 0, 'Debe normalizar acentos en exportacion oficial');

  const resVacio = ManualesView._buscarEnManuales('zzzztermnoexistente999');
  assert.equal(resVacio.length, 0, 'Debe devolver 0 resultados para terminos inexistentes');
});

test('ManualesView._resaltar escapa HTML para prevenir XSS', () => {
  const ManualesView = loadManualesView();
  const html = ManualesView._resaltar('<script>alert("dimoe")</script>', ['dimoe']);
  assert.ok(!html.includes('<script>'), 'No debe inyectar etiquetas script');
  assert.ok(html.includes('&lt;script&gt;'), 'Debe escapar <script>');
  assert.ok(html.includes('<mark '), 'Debe resaltar el termino buscado');
});

test('Integridad de enlaces y recursos locales en manual/*.html (0 rotos)', () => {
  const files = fs.readdirSync(MANUAL_DIR).filter((f) => f.endsWith('.html'));
  const broken = [];
  for (const f of files) {
    const html = fs.readFileSync(path.join(MANUAL_DIR, f), 'utf8');
    const re = /(?:src|href)="([^"]+)"/g;
    let m;
    while ((m = re.exec(html))) {
      const ref = m[1].split('#')[0].split('?')[0];
      if (!ref || /^(https?:|mailto:|tel:|javascript:|data:)/.test(ref)) continue;
      const target = path.resolve(MANUAL_DIR, decodeURIComponent(ref));
      if (!fs.existsSync(target)) broken.push(`${f} -> ${m[1]}`);
    }
  }
  assert.deepEqual(broken, [], `Referencias rotas encontradas: ${broken.join(', ')}`);
});
