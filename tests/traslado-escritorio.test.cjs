'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const leer = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');

function cargarTrazabilidad() {
  const window = {};
  const contexto = { window, Blob, atob, btoa, Uint8Array, console, document: { addEventListener() {} } };
  vm.runInNewContext(leer('trazabilidad.js') + '\n;window.Trazabilidad = window.Trazabilidad || Trazabilidad;', contexto);
  return window.Trazabilidad;
}

function cargarTraslado(extra = {}) {
  const window = { ...extra };
  vm.runInNewContext(leer('traslado-escritorio.js'), {
    window, location: { origin: 'http://tauri.localhost', pathname: '/', search: '' },
    localStorage: extra.almacen || {}, console, setTimeout,
  });
  return window.TrasladoEscritorio;
}

test('la copia conserva las imágenes guardadas como Blob, byte a byte', async () => {
  const T = cargarTrazabilidad();
  // Mayor que un tramo, con todos los valores de byte posibles.
  const bytes = Uint8Array.from({ length: 100_003 }, (_, i) => (i * 31) % 256);
  const datos = {
    croquis_parcelas: [{ id: 1, fincaId: 2, blob: new Blob([bytes], { type: 'image/png' }) }],
    fincas: [{ id: 2, nombre: 'Ñandú «2»', zonas: [{ croquisId: 1, limite: null }] }],
  };
  const json = await T.serializarBackup(datos);
  const vuelta = T._restaurarBinarios(JSON.parse(json));
  const blob = vuelta.croquis_parcelas[0].blob;
  assert.ok(blob instanceof Blob);
  assert.equal(blob.type, 'image/png');
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
  assert.deepEqual(JSON.parse(JSON.stringify(vuelta.fincas)), datos.fincas);
});

test('sin imágenes, la copia tiene el mismo formato de siempre', async () => {
  const datos = { fincas: [{ id: 1, alta: new Date('2026-11-01T10:00:00Z'), vacio: undefined, n: null }], _meta: { version: 'x' } };
  assert.equal(await cargarTrazabilidad().serializarBackup(datos), JSON.stringify(datos, null, 2));
});

test('antes de traer una copia se comprueba que lo es y qué contiene', () => {
  const { leerCopia } = cargarTraslado();
  const copia = leerCopia(JSON.stringify({ fincas: [{ nombre: 'A' }], animales: [{}, {}], _meta: { exportadoEn: '2026-12-15' } }));
  assert.deepEqual([copia.fincas.length, copia.animales, copia.fecha], [1, 2, '2026-12-15']);
  assert.throws(() => leerCopia('no es json'), /no es una copia/);
  assert.throws(() => leerCopia('{"fincas":[]}'), /ninguna finca/);
  assert.throws(() => leerCopia('null'), /ninguna finca/);
});

test('detecta los almacenes que no han llegado completos', async () => {
  const cuentas = { fincas: 1, animales: 1, croquis_parcelas: 0 };
  const { faltantes } = cargarTraslado({ db: {
    objectStoreNames: { contains: (n) => n in cuentas }, count: async (n) => cuentas[n],
  } });
  const datos = { _meta: {}, fincas: [{}], animales: [{}, {}], croquis_parcelas: [{ blob: {} }], futuro: [{}], futuro_vacio: [] };
  assert.deepEqual([...await faltantes(datos)], ['animales', 'futuro']);
});

test('una copia con almacenes desconocidos se rechaza antes de escribir', () => {
  const { incompatibles } = cargarTraslado({ db: { objectStoreNames: { contains: (n) => n === 'fincas' } } });
  assert.deepEqual([...incompatibles({ _meta: {}, fincas: [{}], futuro: [{}], futuro_vacio: [] })], ['futuro']);
  assert.deepEqual([...incompatibles({ _meta: {}, fincas: [{}] })], []);
});

test('solo se da por hecha la copia que realmente se ha generado', async () => {
  for (const [resultado, anotada] of [[true, true], [false, false], [undefined, false]]) {
    const guardado = {};
    const { descargarCopia } = cargarTraslado({
      App: { exportBackup: async () => resultado }, almacen: { setItem: (k, v) => { guardado[k] = v; } },
    });
    if (anotada) await descargarCopia(); else await assert.rejects(descargarCopia, /no generada/);
    assert.equal('lm_ultima_copia' in guardado, anotada);
  }
});

test('exportBackup informa de si la copia se entregó', () => {
  const app = leer('app.js');
  const inicio = app.indexOf('async exportBackup() {');
  const cuerpo = app.slice(inicio, app.indexOf('async importBackup', inicio));
  assert.doesNotMatch(cuerpo, /^\s*return;/m, 'ninguna salida sin resultado');
  assert.equal(cuerpo.match(/return true;/g).length, 2);
  assert.equal(cuerpo.match(/return false;/g).length, 2);
});
