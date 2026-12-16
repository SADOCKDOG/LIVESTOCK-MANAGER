'use strict';
// Comportamientos que Maestro y Desktop deben compartir, aunque cada uno tenga su app.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const leer = (ruta) => fs.readFileSync(path.join(__dirname, '..', 'js', ruta), 'utf8').replace(/\r\n/g, '\n');
const metodo = (nombre) => leer('app.js').match(new RegExp(`^  (?:async )?${nombre}\\(.*\\) \\{\\n[\\s\\S]*?^  \\},?$`, 'm'))[0].replace(/,$/, '');
const crear = (nombres, contexto, extra = '') => {
  vm.runInNewContext(`var App = { ${extra} ${nombres.map(metodo).join(',\n')} };`, contexto);
  return contexto.App;
};

test('una vista que no carga se comunica en vez de dejar «Cargando...»', async () => {
  const App = crear(['_ensureRouteScripts'], {}, "_routeGroups: { '/a': 'bien', '/b': ['bien', 'mal'] }, async _ensureViewGroup(g) { return g !== 'mal'; },");
  assert.equal(await App._ensureRouteScripts('/a'), true);
  assert.equal(await App._ensureRouteScripts('/b'), false);
  assert.equal(await App._ensureRouteScripts('/sin-grupo'), true);
});

test('las vistas bajo demanda usan el mismo token de caché que index.html', async () => {
  const pedidos = [];
  const document = {
    querySelector: () => ({ getAttribute: () => 'js/app.js?v=9.99' }),
    createElement: () => ({}),
    body: { appendChild(s) { pedidos.push(s.src); s.onload(); } },
  };
  const App = crear(['_ensureViewGroup'], { document, console }, "_viewGroups: { v: ['js/views/v.js'] }, _viewGroupLoadPromises: {},");
  assert.equal(await App._ensureViewGroup('v'), true);
  assert.deepEqual(pedidos, ['js/views/v.js?v=9.99']);
});

test('el enlace a un trámite abre su sub-pestaña', async () => {
  const pedidas = [];
  const ExplotacionView = { _aplicarTramiteSubDesdeRuta: (s) => pedidas.push(s), render: async () => {} };
  const App = crear(['renderExplotacion'], { ExplotacionView, window: { ExplotacionView } });
  await App.renderExplotacion(new URLSearchParams('tab=tramites&sub=censo'));
  await App.renderExplotacion(new URLSearchParams('tab=lacteo&sub=tanques'));
  assert.deepEqual(pedidas, ['censo']);
});

test('copias y restauraciones se auditan igual en las dos aplicaciones', () => {
  for (const [nombre, accion, motivo] of [['exportBackup', 'EXPORT', 'export_backup'], ['importBackup', 'RESTORE', 'import_backup']]) {
    const cuerpo = metodo(nombre);
    const registros = cuerpo.split('AuditService.record({').slice(1);
    assert.ok(registros.length >= 2, nombre);
    for (const r of registros) {
      assert.ok(r.includes(`action: '${accion}'`) && r.includes("tipo_entidad: 'copia_seguridad'") && r.includes(`motivo_tarea: '${motivo}'`), nombre);
    }
  }
});

test('el PDF de un manual usa siempre el tema claro', () => {
  const contexto = { window: {} };
  vm.runInNewContext(leer('services/manual-pdf.js'), contexto);
  const css = contexto.window.ManualPDF._aPapel('@media (prefers-color-scheme: dark) { a{} } @media (prefers-color-scheme: light) { b{} }');
  assert.equal(css, '@media (width < 0px) { a{} } @media (width >= 0px) { b{} }');
});
