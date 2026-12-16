'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const supportApiSource = fs.readFileSync(
  path.join(__dirname, '..', 'js', 'services', 'support-api.js'),
  'utf8',
);

function crearSupportAPI(sesion, respuestaServidor) {
  const almacenamiento = new Map([
    ['livestock_support_session', JSON.stringify(sesion)],
  ]);
  const window = { SUPPORT_API_BASE: 'https://support-api.test' };
  const localStorage = {
    getItem: (clave) => almacenamiento.get(clave) || null,
    setItem: (clave, valor) => almacenamiento.set(clave, valor),
    removeItem: (clave) => almacenamiento.delete(clave),
  };

  vm.runInNewContext(supportApiSource, {
    window,
    localStorage,
    fetch: async () => ({
      status: 200,
      ok: true,
      json: async () => respuestaServidor,
    }),
    console: { warn() {}, error() {}, log() {} },
  });

  return {
    api: window.SupportAPI,
    window,
    sesionGuardada: () => JSON.parse(almacenamiento.get('livestock_support_session')),
  };
}

test('estadoLicencia sincroniza y persiste el correo canónico de /auth/me', async () => {
  const { api, sesionGuardada } = crearSupportAPI(
    {
      token: 'sesion-de-prueba',
      expira: '2099-01-01T00:00:00.000Z',
      email: '',
      licencia: { activa: false },
    },
    {
      email: 'usuario@example.test',
      licencia: { activa: true, expira: '2099-02-01T00:00:00.000Z' },
    },
  );

  await api.estadoLicencia();

  assert.equal(api.correoGuardado(), 'usuario@example.test');
  assert.equal(api.licenciaGuardada().activa, true);
  assert.equal(sesionGuardada().email, 'usuario@example.test');
});

test('estadoLicencia no borra el correo guardado si la respuesta no lo incluye', async () => {
  const { api } = crearSupportAPI(
    {
      token: 'sesion-de-prueba',
      expira: '2099-01-01T00:00:00.000Z',
      email: 'usuario@example.test',
      licencia: { activa: false },
    },
    { licencia: { activa: true } },
  );

  await api.estadoLicencia();

  assert.equal(api.correoGuardado(), 'usuario@example.test');
});

test('estadoLicencia acepta que el servidor confirme el correo vacío', async () => {
  const { api } = crearSupportAPI(
    {
      token: 'sesion-de-prueba',
      expira: '2099-01-01T00:00:00.000Z',
      email: 'anterior@example.test',
      licencia: { activa: true },
    },
    { email: '', licencia: { activa: true } },
  );

  await api.estadoLicencia();

  assert.equal(api.correoGuardado(), '');
});

test('validarSuscripcionExpirada: licencia activa con fecha futura -> false', () => {
  const { api } = crearSupportAPI(null, {});
  const lic = { activa: true, expira: '2099-12-31T23:59:59.000Z' };
  const res = api.validarSuscripcionExpirada(lic);
  assert.equal(typeof res, 'boolean');
  assert.equal(res, false);
});

test('validarSuscripcionExpirada: licencia activa con fecha pasada -> true', () => {
  const { api } = crearSupportAPI(null, {});
  const lic = { activa: true, expira: '2000-01-01T00:00:00.000Z' };
  const res = api.validarSuscripcionExpirada(lic);
  assert.equal(typeof res, 'boolean');
  assert.equal(res, true);
});

test('validarSuscripcionExpirada: licencia activa con fecha igual a ahora -> true', () => {
  const { api } = crearSupportAPI(null, {});
  const ahoraIso = new Date().toISOString();
  const lic = { activa: true, expira: ahoraIso };
  const res = api.validarSuscripcionExpirada(lic);
  assert.equal(typeof res, 'boolean');
  assert.equal(res, true);
});

test('validarSuscripcionExpirada: licencia activa sin fecha (undefined) -> false (vitalicia)', () => {
  const { api } = crearSupportAPI(null, {});
  const lic = { activa: true };
  const res = api.validarSuscripcionExpirada(lic);
  assert.equal(typeof res, 'boolean');
  assert.equal(res, false);
});

test('validarSuscripcionExpirada: licencia activa con expira null -> false (vitalicia)', () => {
  const { api } = crearSupportAPI(null, {});
  const lic = { activa: true, expira: null };
  const res = api.validarSuscripcionExpirada(lic);
  assert.equal(typeof res, 'boolean');
  assert.equal(res, false);
});

test('validarSuscripcionExpirada: licencia activa con expira vacío -> false (vitalicia)', () => {
  const { api } = crearSupportAPI(null, {});
  const lic = { activa: true, expira: '' };
  const res = api.validarSuscripcionExpirada(lic);
  assert.equal(typeof res, 'boolean');
  assert.equal(res, false);
});

test('validarSuscripcionExpirada: entradas inválidas o nulas -> false', () => {
  const { api } = crearSupportAPI(null, {});
  assert.equal(typeof api.validarSuscripcionExpirada(null), 'boolean');
  assert.equal(api.validarSuscripcionExpirada(null), false);
  assert.equal(typeof api.validarSuscripcionExpirada(undefined), 'boolean');
  assert.equal(api.validarSuscripcionExpirada(undefined), false);
  assert.equal(typeof api.validarSuscripcionExpirada({}), 'boolean');
  assert.equal(api.validarSuscripcionExpirada({}), false);
  assert.equal(typeof api.validarSuscripcionExpirada({ activa: false, expira: '2099-01-01T00:00:00.000Z' }), 'boolean');
  assert.equal(api.validarSuscripcionExpirada({ activa: false, expira: '2099-01-01T00:00:00.000Z' }), false);
  assert.equal(typeof api.validarSuscripcionExpirada('texto'), 'boolean');
  assert.equal(api.validarSuscripcionExpirada('texto'), false);
  assert.equal(typeof api.validarSuscripcionExpirada(123), 'boolean');
  assert.equal(api.validarSuscripcionExpirada(123), false);
  assert.equal(typeof api.validarSuscripcionExpirada([]), 'boolean');
  assert.equal(api.validarSuscripcionExpirada([]), false);
  assert.equal(typeof api.validarSuscripcionExpirada({ activa: true, expira: 'fecha-invalida' }), 'boolean');
  assert.equal(api.validarSuscripcionExpirada({ activa: true, expira: 'fecha-invalida' }), false);
});

test('validarSuscripcionExpirada: licencia inactiva -> false', () => {
  const { api } = crearSupportAPI(null, {});
  const lic = { activa: false, expira: '2099-12-31T23:59:59.000Z' };
  const res = api.validarSuscripcionExpirada(lic);
  assert.equal(typeof res, 'boolean');
  assert.equal(res, false);
});

test('confirmarIncidencia envía la severidad que el usuario confirmó', async () => {
  let solicitud;
  const almacenamiento = new Map([
    ['livestock_support_session', JSON.stringify({ token: 'sesion-prueba' })],
  ]);
  const window = { SUPPORT_API_BASE: 'https://support-api.test' };
  vm.runInNewContext(supportApiSource, {
    window,
    localStorage: {
      getItem: (clave) => almacenamiento.get(clave) || null,
      setItem: (clave, valor) => almacenamiento.set(clave, valor),
      removeItem: (clave) => almacenamiento.delete(clave),
    },
    fetch: async (url, opciones) => {
      solicitud = { url, opciones };
      return { status: 200, ok: true, json: async () => ({ ok: true }) };
    },
    console: { warn() {}, error() {}, log() {} },
  });

  await window.SupportAPI.confirmarIncidencia({
    ticket_id: 'ticket-prueba',
    titulo: 'Título',
    descripcion: 'Descripción',
    pasos_reproduccion: [],
    severidad: 'alta',
  }, {});

  assert.equal(solicitud.url, 'https://support-api.test/tickets/confirm');
  assert.equal(JSON.parse(solicitud.opciones.body).severidad, 'alta');
});

test('marcarEstadoVisto consume y libera la deduplicación del estado avisado', () => {
  const { api } = crearSupportAPI(null, {});
  api.marcarEstadoVisto('ticket-1', 'enviada');
  api.marcarEstadoAvisado('ticket-1', 'revision');

  assert.equal(api.estadoVisto('ticket-1'), 'enviada');
  assert.equal(api.estadoAvisado('ticket-1'), 'revision');

  api.marcarEstadoVisto('ticket-1', 'revision');
  assert.equal(api.tieneEstadoNuevo({ ticket_id: 'ticket-1', estado: 'revision' }), false);
  assert.equal(api.estadoAvisado('ticket-1'), null);
});

// --- Lecturas atrasadas del servidor ---------------------------------------

function crearConAvisos() {
  const { api, window } = crearSupportAPI({ token: 'sintetico' }, null);
  const avisos = [];
  window.App = { toast: (texto) => avisos.push(texto) };
  return { api, avisos };
}

function crearConServidor(responder) {
  const { api } = crearSupportAPI({ token: 'sintetico' }, null);
  api._peticion = async (ruta, opciones) => structuredClone(responder(ruta, opciones || {}));
  return api;
}
const T0 = '2026-12-15T19:02:00.000Z', T1 = '2026-12-15T19:02:43.000Z', T2 = '2026-12-15T19:03:33.000Z', T3 = '2026-12-15T19:04:00.000Z';
const FICHA = { ticket_id: 't1', estado: 'analizada', updated_at: T0, cerrada_at: null, confirmada_at: null, respuestas: [{ autor: 'ia', texto: 'Hola', fecha: T0 }] };

test('el mensaje propio aparece aunque el servidor devuelva la ficha anterior, y no se duplica después', async () => {
  let servidor = FICHA;
  const mensaje = { autor: 'usuario', texto: 'Sigue fallando', fecha: T1 };
  const api = crearConServidor((ruta) => ruta.endsWith('/responder') ? { respuesta: mensaje, estado: 'revision' } : servidor);
  await api.responderIncidencia('t1', 'Sigue fallando');
  let d = await api.detalleIncidencia('t1');
  assert.deepEqual([...d.respuestas.map((r) => r.texto)], ['Hola', 'Sigue fallando']);
  assert.equal(d.estado, 'revision');
  servidor = { ...FICHA, estado: 'curso', updated_at: T3, respuestas: [...FICHA.respuestas, mensaje, { autor: 'equipo', texto: 'Voy', fecha: T3 }] };
  d = await api.detalleIncidencia('t1');
  assert.equal(d.estado, 'curso', 'lo posterior del equipo manda');
  assert.deepEqual([...d.respuestas.map((r) => r.texto)], ['Hola', 'Sigue fallando', 'Voy']);
});

test('la confirmación se refleja al momento y una reapertura posterior la retira', async () => {
  let servidor = { ...FICHA, estado: 'resuelta', cerrada_at: T1, updated_at: T1 };
  const api = crearConServidor((ruta) => ruta.endsWith('/confirmar') ? { confirmada_at: T2 } : servidor);
  await api.confirmarResolucion('t1');
  assert.equal((await api.detalleIncidencia('t1')).confirmada_at, T2);
  servidor = { ...servidor, cerrada_at: T3, updated_at: T3 };
  assert.equal((await api.detalleIncidencia('t1')).confirmada_at, null, 'un cierre nuevo exige otra confirmación');
  servidor = { ...FICHA, estado: 'curso', updated_at: T3 };
  const d = await api.detalleIncidencia('t1');
  assert.deepEqual([d.estado, d.confirmada_at], ['curso', null]);
});

test('el listado no retrocede respecto al detalle ya visto, pero acepta lo más reciente', async () => {
  let fila = { ticket_id: 't1', estado: 'enviada', updated_at: T0, cerrada_at: null, respuestas: 0, ultima_respuesta_at: null };
  const detalle = { ...FICHA, estado: 'revision', updated_at: T1, respuestas: [...FICHA.respuestas, { autor: 'usuario', texto: 'x', fecha: T1 }] };
  const api = crearConServidor((ruta) => ruta === '/tickets' ? { tickets: [fila, { ticket_id: 'otro', estado: 'enviada', updated_at: T0 }] } : detalle);
  await api.detalleIncidencia('t1');
  let lista = await api.listarIncidencias();
  assert.deepEqual([lista[0].estado, lista[0].respuestas, lista[0].ultima_respuesta_at, lista[1].estado], ['revision', 1, T0, 'enviada']);
  fila = { ...fila, estado: 'resuelta', updated_at: T3 };
  lista = await api.listarIncidencias();
  assert.equal(lista[0].estado, 'resuelta');
});

test('los cambios propios caducan y no sobreviven al cierre de sesión', async () => {
  const api = crearConServidor((ruta) => ruta.endsWith('/responder') ? { respuesta: { autor: 'usuario', texto: 'x', fecha: T1 }, estado: 'revision' } : FICHA);
  await api.responderIncidencia('t1', 'x');
  api.cerrarSesion();
  assert.equal((await api.detalleIncidencia('t1')).respuestas.length, 1);
});

test('el contador de respuestas no baja aunque la fila traiga un estado más nuevo', async () => {
  const detalle = { ...FICHA, updated_at: T1, respuestas: [...FICHA.respuestas, { autor: 'equipo', texto: 'Voy', fecha: T1 }] };
  const fila = { ticket_id: 't1', estado: 'resuelta', updated_at: T3, cerrada_at: T3, respuestas: 1, ultima_respuesta_at: T0 };
  const api = crearConServidor((ruta) => ruta === '/tickets' ? { tickets: [fila] } : detalle);
  await api.detalleIncidencia('t1');
  const [t] = await api.listarIncidencias();
  assert.deepEqual([t.estado, t.respuestas, t.ultima_respuesta_at], ['resuelta', 2, T1]);
});

test('una lectura atrasada no pierde respuestas ni hace retroceder el estado ya visto', async () => {
  const reciente = { ...FICHA, estado: 'curso', updated_at: T2, respuestas: [...FICHA.respuestas, { autor: 'equipo', texto: 'Voy', fecha: T2 }] };
  let servidor = reciente;
  const fila = { ticket_id: 't1', estado: 'analizada', updated_at: T0, respuestas: 1, ultima_respuesta_at: T0 };
  const api = crearConServidor((ruta) => ruta === '/tickets' ? { tickets: [fila] } : servidor);
  await api.detalleIncidencia('t1');
  servidor = FICHA;
  const d = await api.detalleIncidencia('t1');
  assert.deepEqual([d.estado, d.updated_at, d.respuestas.length], ['curso', T2, 2]);
  const [l] = await api.listarIncidencias();
  assert.deepEqual([l.estado, l.respuestas, l.ultima_respuesta_at], ['curso', 2, T2]);
  // Estado más nuevo con el hilo todavía atrasado: cada parte se concilia por su lado.
  servidor = { ...FICHA, estado: 'resuelta', cerrada_at: T3, updated_at: T3 };
  const r = await api.detalleIncidencia('t1');
  assert.deepEqual([r.estado, r.cerrada_at, r.respuestas.length], ['resuelta', T3, 2]);
});

test('una respuesta sustituida por el servidor no se duplica', async () => {
  let servidor = { ...FICHA, respuestas: [{ autor: 'ia', texto: 'Acuse provisional', fecha: T0 }] };
  const api = crearConServidor(() => servidor);
  await api.detalleIncidencia('t1');
  servidor = { ...FICHA, updated_at: T1, respuestas: [{ autor: 'ia', texto: 'Análisis real', fecha: T1 }] };
  assert.deepEqual([...(await api.detalleIncidencia('t1')).respuestas.map((x) => x.texto)], ['Análisis real']);
});

test('el contador y la fecha de la última respuesta se concilian por separado', async () => {
  const detalle = { ...FICHA, updated_at: T1, respuestas: [...FICHA.respuestas, { autor: 'equipo', texto: 'a', fecha: T1 }] };
  let fila = { ticket_id: 't1', estado: 'curso', updated_at: T3, respuestas: 1, ultima_respuesta_at: T3 };
  const api = crearConServidor((ruta) => ruta === '/tickets' ? { tickets: [fila] } : detalle);
  await api.detalleIncidencia('t1');
  let [l] = await api.listarIncidencias();
  assert.deepEqual([l.respuestas, l.ultima_respuesta_at], [2, T3], 'contador atrasado, fecha nueva');
  fila = { ...fila, respuestas: 2, ultima_respuesta_at: T0 };
  [l] = await api.listarIncidencias();
  assert.deepEqual([l.respuestas, l.ultima_respuesta_at], [2, T1], 'mismo contador, fecha atrasada');
});

test('volver al estado visto abre un ciclo nuevo de aviso, salvo que sea una lectura atrasada', () => {
  const { api, avisos } = crearConAvisos();
  const ver = (estado, updated_at) => api.avisarCambiosDeEstado([{ ticket_id: 't1', estado, updated_at }]);
  ver('analizada', T0);
  ver('revision', T1);
  ver('analizada', T0); // réplica anterior a lo ya avisado
  ver('revision', T1);
  assert.equal(avisos.length, 1);
  ver('analizada', T2);
  ver('revision', T3);
  ver('revision', T3);
  assert.equal(avisos.length, 2);
});

test('una lectura atrasada en otro estado tampoco repite el aviso', () => {
  const { api, avisos } = crearConAvisos();
  const ver = (estado, updated_at) => api.avisarCambiosDeEstado([{ ticket_id: 't1', estado, updated_at }]);
  ver('enviada', T0);
  ver('resuelta', T2);
  ver('analizada', T1); // réplica atrasada en un estado sin aviso
  ver('resuelta', T2);
  assert.equal(avisos.length, 1);
  assert.equal(api.estadoVisto('t1'), 'enviada', 'la réplica no cuenta como estado visto');
});
