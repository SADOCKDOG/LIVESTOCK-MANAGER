'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

test('cuenta las incidencias con respuesta o con estado nuevo, una vez cada una', () => {
  const window = {};
  vm.runInNewContext(leer('js', 'soporte-acceso.js'), {
    window, document: { readyState: 'loading', addEventListener() {} },
  });
  const api = { tieneRespuestaNueva: (i) => i.r, tieneEstadoNuevo: (i) => i.e };
  assert.equal(window.SoporteAcceso.contar(api, [{ r: 1 }, { e: 1 }, { r: 1, e: 1 }, {}]), 3);
  assert.equal(window.SoporteAcceso.contar(api, null), 0);
});

test('hay botón en la cabecera y entrada en el menú Más, los dos con contador', () => {
  const html = leer('index.html');
  assert.match(html, /id="header-soporte"[\s\S]{0,900}data-soporte-contador/);
  assert.match(html, /href="#\/soporte" class="more-sheet-item[\s\S]{0,900}data-soporte-contador/);
  assert.match(html, /src="js\/soporte-acceso\.js\?v=/);
});

function explicar(detalle) {
  const fuente = leer('js', 'services', 'support-api.js');
  const desde = fuente.indexOf('SupportAPI.EXPLICACION_ESTADOS = {');
  const hasta = fuente.indexOf('* Frase de la licencia para Ajustes.');
  const contexto = { SupportAPI: {} };
  vm.runInNewContext(fuente.slice(desde, fuente.lastIndexOf('/**', hasta)), contexto);
  return contexto.SupportAPI.explicacionEstado(detalle);
}
const resuelta = (...autores) => ({ estado: 'resuelta', respuestas: autores.map((autor) => ({ autor })) });

test('si la propone el asistente, no se atribuye al equipo', () => {
  assert.match(explicar(resuelta('ia', 'usuario', 'ia')), /El asistente propone/);
  assert.doesNotMatch(explicar(resuelta('ia', 'usuario', 'ia')), /equipo/);
});

test('si la última respuesta es del equipo, la da por resuelta el equipo', () => {
  assert.match(explicar(resuelta('ia', 'usuario', 'equipo')), /El equipo la da por resuelta/);
});

test('cerrada sin ninguna respuesta: la cerró el equipo', () => {
  assert.match(explicar(resuelta()), /El equipo la da por resuelta/);
});

test('ya confirmada por el usuario', () => {
  assert.match(explicar({ ...resuelta('ia'), confirmada_at: '2026-12-16' }), /Confirmaste/);
});

test('el resto de estados conserva su explicación', () => {
  assert.match(explicar({ estado: 'curso' }), /trabajando/);
});
