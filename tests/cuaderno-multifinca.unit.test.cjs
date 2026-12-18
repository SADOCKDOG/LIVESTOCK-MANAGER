'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const VIEW_PATH = path.resolve(__dirname, '..', 'js', 'views', 'cuaderno-view.js');

function loadCuadernoView(stores, activeFinca) {
  const code = fs.readFileSync(VIEW_PATH, 'utf8');
  const db = {
    async getAll(name) {
      return [...(stores[name] || [])];
    },
  };
  const sandbox = {
    window: { db },
    document: { getElementById: () => null },
    Fincas: {
      async getActive() { return activeFinca; },
      async getActiveId() { return activeFinca.id; },
    },
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.window.CuadernoDigitalView;
}

test('CuadernoDigitalView._recopilarDatos filtra registros por finca activa y no mezcla datos de otra finca', async () => {
  const hoy = new Date().toISOString().slice(0, 10);
  const stores = {
    rebanos: [
      { id: 10, fincaId: 1, nombre: 'Rebano Finca 1' },
      { id: 20, fincaId: 2, nombre: 'Rebano Finca 2' },
    ],
    animales: [
      { id: 101, fincaId: 1, rebanoId: 10, especie: 'Bovino', estado: 'activo', sexo: 'H' },
      { id: 102, rebanoId: 10, especie: 'Bovino', estado: 'activo', sexo: 'M' },
      { id: 201, fincaId: 2, rebanoId: 20, especie: 'Ovino', estado: 'activo', sexo: 'H' },
      { id: 202, rebanoId: 20, especie: 'Ovino', estado: 'activo', sexo: 'H' },
    ],
    sanitarios_ganado: [
      { id: 1, fincaId: 1, animalId: 101, fecha: hoy, tiempo_espera_carne_dias: 15 },
      { id: 2, fincaId: 2, animalId: 201, fecha: hoy, tiempo_espera_carne_dias: 30 },
    ],
    registro_eventos: [
      { id: 1, fincaId: 1, tipo: 'pesaje' },
      { id: 2, fincaId: 2, tipo: 'pesaje' },
    ],
    reproduccion_eventos: [
      { id: 1, animalId: 101, tipo: 'parto' },
      { id: 2, animalId: 201, tipo: 'parto' },
    ],
    comercializacion_carne: [
      { id: 1, fincaId: 1, total: 1000, peso_canal: 300 },
      { id: 2, fincaId: 2, total: 5000, peso_canal: 900 },
    ],
    comercializacion_leche: [
      { id: 1, fincaId: 1, litros: 400, total: 200 },
      { id: 2, fincaId: 2, litros: 9999, total: 5000 },
    ],
    produccion_carne: [],
    transportistas: [
      { id: 1, nombre: 'Trans Global' },
    ],
    documentos_legales: [
      { id: 1, fincaId: 1, tipo: 'dimoe' },
      { id: 2, fincaId: 2, tipo: 'dimoe' },
    ],
    movimientos_ganado: [
      { id: 1, fincaId: 1, tipo: 'entrada', fecha: hoy },
      { id: 2, fincaId: 2, tipo: 'salida', fecha: hoy },
    ],
    saneamientos: [
      { id: 1, fincaId: 1, tipo: 'TB' },
      { id: 2, fincaId: 2, tipo: 'BRU' },
    ],
  };

  const view = loadCuadernoView(stores, { id: 1, nombre: 'Finca Uno', rega: 'ES110000000001' });
  const data = await view._recopilarDatos();

  assert.equal(data.animales.length, 2, 'Solo debe incluir los 2 animales de la finca 1');
  assert.equal(data.rebanos.length, 1, 'Solo debe incluir el rebano de la finca 1');
  assert.equal(data.sanitarios.length, 1, 'Solo debe incluir tratamientos de la finca 1');
  assert.equal(data.reproduccion.length, 1, 'Solo debe incluir reproduccion de animales de la finca 1');
  assert.equal(data.ventasCarne.length, 1, 'Solo debe incluir ventas de carne de la finca 1');
  assert.equal(data.ventasLeche.length, 1, 'Solo debe incluir ventas de leche de la finca 1');
  assert.equal(data.movimientos.length, 1, 'Solo debe incluir movimientos de la finca 1');
  assert.equal(data.saneamientos.length, 1, 'Solo debe incluir saneamientos de la finca 1');
  assert.equal(data.transportistas.length, 1, 'Debe conservar catalogo global de transportistas');
  assert.ok(data.censo.Bovino, 'Debe incluir Bovino de finca 1');
  assert.equal(data.censo.Ovino, undefined, 'No debe filtrar Ovino de finca 2');
});
