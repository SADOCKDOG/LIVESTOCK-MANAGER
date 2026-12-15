const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { chromium } = require('playwright');

const PROJECT_ROOT = path.resolve(__dirname, '..', 'www');
let BASE_URL;
const QA_ORIGIN = 'https://support-fixtures.invalid';
const ORIGINAL = '<actual> & «siguiente»\nOtra línea';
const FECHA = '2026-11-20T12:00:00.000Z';

function startServer() {
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let file = decodeURIComponent(new URL(req.url, BASE_URL).pathname);
      if (file === '/') file = '/index.html';
      const target = path.join(PROJECT_ROOT, file);
      if (!target.startsWith(PROJECT_ROOT) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.writeHead(404); return res.end();
      }
      res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream' });
      fs.createReadStream(target).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      BASE_URL = `http://127.0.0.1:${server.address().port}`;
      resolve(server);
    });
  });
}

function fixtureDetail(overrides = {}) {
  return {
    ticket_id: 'fixture-1', github_issue_number: 41, estado: 'analizada', severidad: 'media',
    titulo: 'Informe editado', descripcion_original: ORIGINAL,
    descripcion: 'Resumen estructurado diferente del texto original.',
    pasos_reproduccion: ['Paso uno: reproducir & observar', 'Paso dos: guardar'],
    posible_causa: 'Posible causa no confirmada.', analisis_estado: 'completado',
    created_at: FECHA, updated_at: FECHA,
    respuestas: [
      { fecha: FECHA, texto: 'Primera respuesta útil.', autor: 'ia' },
      { fecha: '2026-11-21T12:00:00.000Z', texto: 'Respuesta del equipo.', autor: 'equipo' },
      { fecha: '2026-11-22T12:00:00.000Z', texto: 'Mensaje adicional de seguimiento.', autor: 'usuario' },
    ],
    ...overrides,
  };
}

function installNetworkFixtures(context, {
  detail = fixtureDetail(),
  tickets,
  getTickets,
  onConfirm = () => {},
} = {}) {
  const requests = [];
  return context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === BASE_URL && !/^\/(tickets|auth)\b/.test(url.pathname)) return route.continue();
    if (url.origin !== QA_ORIGIN) {
      requests.push({ blocked: true, url: route.request().url(), path: url.pathname, method: route.request().method() });
      return route.abort('blockedbyclient');
    }
    requests.push({ method: route.request().method(), path: url.pathname, body: route.request().postDataJSON(), authorization: route.request().headers().authorization });
    if (url.pathname === '/tickets' && route.request().method() === 'POST') {
      return route.fulfill({ json: { borrador: {
        ticket_id: 'draft-1', titulo: 'Título sugerido', descripcion: 'Resumen sugerido',
        descripcion_original: ORIGINAL, pasos_reproduccion: ['Paso sugerido'], severidad: 'media',
        posible_causa: 'Posible causa.',
      } } });
    }
    if (url.pathname === '/tickets/confirm' && route.request().method() === 'POST') {
      onConfirm(route.request().postDataJSON());
      return route.fulfill({ json: { ticket: detail } });
    }
    if (url.pathname === '/tickets' && route.request().method() === 'GET') {
      const lista = getTickets ? getTickets() : (tickets || [{
        ticket_id: 'fixture-1', titulo: detail.titulo, estado: detail.estado,
        severidad: detail.severidad, created_at: FECHA, respuestas: detail.respuestas.length,
        ultima_respuesta_at: detail.respuestas.at(-1).fecha,
      }]);
      return route.fulfill({ json: { tickets: lista } });
    }
    if (url.pathname === '/tickets/fixture-1' && route.request().method() === 'GET') {
      return route.fulfill({ json: detail });
    }
    if (url.pathname === '/tickets/t-ana' && route.request().method() === 'GET') {
      return route.fulfill({ json: { ...detail, ticket_id: 't-ana', estado: 'revision' } });
    }
    return route.fulfill({ status: 404, json: { error: 'Fixture no definido' } });
  }).then(() => requests);
}

async function createPage(browser, viewport, options = {}) {
  const { oauth } = options;
  const context = await browser.newContext({ viewport, isMobile: viewport.width < 768, serviceWorkers: 'block' });
  await context.addInitScript(({ qaOrigin, oauth }) => {
    if (oauth) {
      const qa = window.__qa = {
        estado: { access: 'activa', sesionSoporte: true, licencia: { activa: true, expira: null }, ...oauth.estado },
        llamadas: [], compras: [], inicios: 0, cierres: 0, lecturas: 0, listeners: [],
        volver() { this.listeners.forEach((fn) => fn({ isActive: true })); },
        barreras: {},
        bloquear(nombre) {
          const { promise, resolve } = Promise.withResolvers();
          this.barreras[nombre] = { promise, liberar: resolve, entradas: 0 };
        },
        async esperar(nombre) {
          const barrera = this.barreras[nombre];
          if (barrera) { barrera.entradas++; await barrera.promise; }
        },
        salud: oauth.salud || { status: 200, json: { ok: true } },
      };
      const getItem = Storage.prototype.getItem;
      Storage.prototype.getItem = function (clave) {
        if (clave === 'livestock_support_session') qa.lecturas++;
        return getItem.call(this, clave);
      };
      window.getDigitalGoodsService = async () => { qa.compras.push('tienda'); throw new Error('Tienda no permitida'); };
      window.Capacitor = { isNativePlatform: () => false, Plugins: {
        App: { addListener: async (nombre, fn) => { if (nombre === 'appStateChange') qa.listeners.push(fn); } },
        ...(oauth.sinPuente ? {} : { QaAccess: {
          estado: async () => {
            await qa.esperar('estado');
            return structuredClone(qa.estado);
          },
          iniciar: async () => { qa.inicios++; qa.estado.inicio = 'en_curso'; },
          cerrar: async () => { qa.cierres++; qa.estado.access = 'ausente'; },
          pedir: async (args) => {
            qa.llamadas.push(args);
            if (args.ruta === '/' && args.metodo === 'GET') {
              const salud = qa.salud;
              await qa.esperar('salud');
              if (salud.code) throw { code: salud.code };
              return structuredClone(salud);
            }
            if (qa.error) {
              if (qa.error === 'QA_SUPPORT_SESSION') Object.assign(qa.estado, { sesionSoporte: false, licencia: null });
              throw { code: qa.error, message: 'Detalle nativo no publicable' };
            }
            if (args.ruta === '/auth/me') return { status: 200, json: { licencia: qa.estado.licencia, email: '' } };
            const ticket_id = '5a4b6a70-8f59-42c1-8808-d66ba4940c81';
            if (args.metodo === 'GET') {
              await qa.esperar('listado');
              return { status: 200, json: { tickets: [{ ticket_id, titulo: 'Incidencia local OAuth', estado: 'analizada', severidad: 'media' }] } };
            }
            if (qa.denegar) {
              return { status: 403, json: { codigo: 'LICENCIA_INACTIVA', error: 'Licencia QA inactiva' } };
            }
            return { status: 200, json: { borrador: { ticket_id, titulo: 'Borrador OAuth', descripcion: 'Resumen', pasos_reproduccion: [], severidad: 'media' } } };
          },
        } }),
      } };
      return;
    }
    window.SUPPORT_API_BASE = qaOrigin;
    localStorage.setItem('livestock_support_session', JSON.stringify({
      token: 'fixture-jwt-never-sent-outside-fixture',
      expira: '2099-01-01T00:00:00.000Z',
      licencia: { activa: true, expira: '2099-01-01T00:00:00.000Z' },
    }));
  }, { qaOrigin: QA_ORIGIN, oauth });
  const page = await context.newPage();
  const requests = await installNetworkFixtures(context, options);
  if (oauth) await context.route(`${BASE_URL}/index.html`, (route) => {
    const html = fs.readFileSync(path.join(PROJECT_ROOT, 'index.html'), 'utf8');
    return route.fulfill({ contentType: 'text/html', body: html.replace('<html ', '<html data-soporte-entorno="qa" data-soporte-transporte="oauth-nativo" ') });
  });
  await page.goto(`${BASE_URL}/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.App && !!window.SupportAPI && !!window.db);
  await page.evaluate(async () => {
    const id = await Fincas.getActiveId().catch(() => null);
    if (!id) {
      if (window.AsistenteConfiguracion?._ensureSeedData) await AsistenteConfiguracion._ensureSeedData();
      if (window.SeedData?.run) await SeedData.run(true);
    }
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.App && !!window.SupportAPI);
  if (oauth) await page.locator('#dash-alertas-container').waitFor({ state: 'attached' });
  if (oauth) await page.evaluate(() => {
    for (const metodo of ['comprarSoporte', 'restaurarSoporte', 'revalidarSoporte', 'registrarCorreoSoporte']) {
      window.PurchaseManager[metodo] = async () => { window.__qa.compras.push(metodo); return false; };
    }
  });
  return { context, page, requests };
}

async function navigate(page, hash) {
  await page.evaluate((value) => { location.hash = value; }, hash);
  await page.waitForFunction((value) => location.hash === value, hash);
}

async function openPanel(page) {
  await page.evaluate(() => window.SoportePanel.abrir());
  await expect(page.locator('#sp-panel')).toBeVisible();
}

let server;
let browser;
test.beforeAll(async () => {
  server = await startServer();
  browser = await chromium.launch({ headless: true, args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
});
test.afterAll(async () => {
  test.setTimeout(60000);
  server?.close();
  await browser?.close();
});

test.describe('Restauración local de Soporte con IA (fixtures cerrados)', () => {
  test.describe.configure({ timeout: 60000 }); // El arranque y cierre del contexto cuentan en el presupuesto.
  for (const entrada of ['panel', 'ruta']) {
    test(`${entrada}: conserva ediciones al añadir paso y confirma severidad`, async () => {
      let payload;
      const { context, page, requests } = await createPage(browser, { width: 1280, height: 900 }, {
        onConfirm: (body) => { payload = body; },
      });
      try {
        if (entrada === 'panel') {
          await openPanel(page);
          await page.getByRole('button', { name: 'Nueva incidencia' }).click();
          await page.locator('#sp-descripcion').fill('El informe no conserva los cambios que edité.');
          await page.getByRole('button', { name: 'Continuar' }).click();
          const panel = page.locator('#sp-panel');
          await expect(panel.getByLabel('Título')).toBeVisible();
          await panel.getByLabel('Título').fill('Edición del informe');
          await panel.getByLabel('Severidad').selectOption('alta');
          await panel.getByRole('button', { name: 'Añadir paso' }).click();
          await expect(panel.getByLabel('Título')).toHaveValue('Edición del informe');
          await expect(panel.getByLabel('Severidad')).toHaveValue('alta');
          await panel.locator('[data-paso]').last().fill('Paso añadido por la persona');
          await panel.getByLabel('Descripción').fill('Descripción revisada por la persona.');
          await panel.getByRole('button', { name: 'Enviar incidencia' }).click();
        } else {
          await navigate(page, '#/soporte');
          await expect(page.locator('#soporte-descripcion')).toBeVisible({ timeout: 15000 });
          await page.waitForFunction(() => document.querySelectorAll('#soporte-descripcion').length === 1);
          await page.waitForTimeout(200);
          const view = page.locator('#app-content');
          await view.getByLabel('¿Qué ha ocurrido?').fill('El informe no conserva los cambios que edité.');
          await expect(view.getByLabel('¿Qué ha ocurrido?')).toHaveValue('El informe no conserva los cambios que edité.');
          await view.getByRole('button', { name: 'Continuar' }).click();
          await expect(view.getByLabel('Título')).toBeVisible();
          await view.getByLabel('Título').fill('Edición del informe');
          await view.getByLabel('Severidad').selectOption('alta');
          await view.getByRole('button', { name: 'Añadir paso' }).click();
          await expect(view.getByLabel('Título')).toHaveValue('Edición del informe');
          await expect(view.getByLabel('Severidad')).toHaveValue('alta');
          await view.locator('[data-paso]').last().fill('Paso añadido por la persona');
          await view.getByLabel('Descripción').fill('Descripción revisada por la persona.');
          // Salir de la vista y volver no debe descartar lo escrito desde el último repintado.
          await navigate(page, '#/mis-incidencias');
          await expect(page.locator('#borrador-titulo')).toHaveCount(0);
          await navigate(page, '#/soporte');
          await expect(view.getByLabel('Descripción')).toHaveValue('Descripción revisada por la persona.');
          await expect(view.locator('[data-paso]').last()).toHaveValue('Paso añadido por la persona');
          await view.getByRole('button', { name: 'Enviar incidencia' }).click();
        }
        await expect.poll(() => payload).toBeTruthy();
        expect(payload).toMatchObject({
          ticket_id: 'draft-1', titulo: 'Edición del informe',
          descripcion: 'Descripción revisada por la persona.', severidad: 'alta',
          pasos_reproduccion: ['Paso sugerido', 'Paso añadido por la persona'],
        });
        expect(payload).not.toHaveProperty('descripcion_original');
        expect(requests.find((r) => r.path === "/tickets/confirm").authorization).toBe("Bearer fixture-jwt-never-sent-outside-fixture");
        expect(requests.some((request) => String(request.url || request.path).includes('production'))).toBe(false);
      } finally {
        await context.close();
      }
    });
  }

  for (const entrada of ['panel', 'ruta']) {
    for (const viewport of [{ width: 1280, height: 900 }, { width: 375, height: 812 }]) {
      test(`${entrada}: detalle separado, literal y accesible a ${viewport.width}px`, async () => {
        const { context, page } = await createPage(browser, viewport, {});
        try {
          if (entrada === 'panel') {
            await openPanel(page);
            await page.locator('#sp-tab-listado').click();
            await page.locator('[data-sp-ticket="fixture-1"] > div').first().click();
            const detail = page.locator('#sp-detalle-fixture-1');
            await expect(detail.getByText('Lo que reportaste')).toBeVisible();
            await expect(detail.getByText(ORIGINAL, { exact: true })).toBeVisible();
            await expect(detail.getByText('Resumen estructurado diferente del texto original.', { exact: true })).toBeVisible();
            await expect(detail.getByText('Pasos para reproducir')).toBeVisible();
            await expect(detail.getByText('Hipótesis sugerida por IA')).toBeVisible();
            await expect(detail.locator('script')).toHaveCount(0);
            await expect(detail.getByText('Primera respuesta útil.')).toBeVisible();
            await expect(detail.getByText('Respuesta del equipo.')).toBeVisible();
            await expect(detail.getByText('Mensaje adicional de seguimiento.')).toBeVisible();
            const textoHilo = await detail.locator('.mt-15').first().innerText();
            expect(textoHilo.indexOf('Asistente automático')).toBeGreaterThan(-1);
            expect(textoHilo.indexOf('Equipo')).toBeGreaterThan(textoHilo.indexOf('Asistente automático'));
            expect(textoHilo.indexOf('Tú')).toBeGreaterThan(textoHilo.indexOf('Equipo'));
            await expect.poll(() => page.evaluate(() => SupportAPI.estadoVisto('fixture-1'))).toBe('analizada');
          } else {
            await navigate(page, '#/mis-incidencias');
            await expect(page.locator('[data-ticket="fixture-1"]')).toBeVisible({ timeout: 15000 });
            await page.locator('[data-ticket="fixture-1"] > div').first().click();
            const detail = page.locator('#detalle-fixture-1');
            await expect(detail.getByText('Lo que reportaste')).toBeVisible();
            await expect(detail.getByText(ORIGINAL, { exact: true })).toBeVisible();
            await expect(detail.getByText('Resumen estructurado diferente del texto original.', { exact: true })).toBeVisible();
            await expect(detail.getByText('Pasos para reproducir')).toBeVisible();
            await expect(detail.getByText('Hipótesis sugerida por IA')).toBeVisible();
            await expect(detail.locator('script')).toHaveCount(0);
            const textoHilo = await detail.locator('.mt-15').first().innerText();
            expect(textoHilo.indexOf('Asistente automático')).toBeGreaterThan(-1);
            expect(textoHilo.indexOf('Equipo')).toBeGreaterThan(textoHilo.indexOf('Asistente automático'));
            expect(textoHilo.indexOf('Tú')).toBeGreaterThan(textoHilo.indexOf('Equipo'));
          }
        } finally {
          await context.close();
        }
      });
    }
  }

  test('el historial normal muestra sesión caducada si el servidor responde 401', async () => {
    const { context, page } = await createPage(browser, { width: 375, height: 812 });
    try {
      await page.locator('#dash-alertas-container').waitFor({ state: 'attached' });
      await context.route(`${QA_ORIGIN}/tickets`, (route) => route.fulfill({ status: 401, json: { error: 'Sesión no válida' } }));
      await navigate(page, '#/mis-incidencias');
      await expect(page.locator('#incidencias-lista').getByText(/Tu sesión ha caducado/i)).toBeVisible();
      expect(await page.evaluate(() => SupportAPI.tieneSesion())).toBe(false);
    } finally { await context.close(); }
  });

  test('una ficha legada no presenta el resumen como original', async () => {
    const legacy = fixtureDetail({ descripcion_original: null, posible_causa: null });
    const { context, page } = await createPage(browser, { width: 1280, height: 900 }, { detail: legacy });
    try {
      await navigate(page, '#/mis-incidencias');
      await expect(page.locator('[data-ticket="fixture-1"]')).toBeVisible({ timeout: 15000 });
      await page.locator('[data-ticket="fixture-1"] > div').first().click();
      const detail = page.locator('#detalle-fixture-1');
      await expect(detail.getByText('Lo que reportaste')).toBeVisible();
      await expect(detail.getByText(/reporte original no está disponible/i)).toBeVisible();
      await expect(detail.getByText('Resumen estructurado diferente del texto original.', { exact: true })).toBeVisible();
      await expect(detail.getByText('Hipótesis sugerida por IA')).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test('soporte-transporte y SupportAPI._peticion fallan cerrado en QA sin fallback a producción', async () => {
    const { context, page, requests } = await createPage(browser, { width: 1280, height: 900 }, {});
    try {
      const checks = await page.evaluate(async () => {
        const html = document.documentElement;
        const previo = html.getAttribute('data-soporte-entorno');
        const previoBase = window.SUPPORT_API_BASE;
        const llamadas = [];
        const fetchReal = window.fetch;
        window.fetch = async (url, init) => {
          llamadas.push({ url, credentials: init && init.credentials });
          return new Response(JSON.stringify({ tickets: [] }), { status: 200 });
        };
        try {
          html.setAttribute('data-soporte-entorno', 'qa');
          delete window.SUPPORT_API_BASE;
          let errorSinOrigen = '';
          let codigoSinOrigen = '';
          try { await window.SupportAPI.listarIncidencias(); } catch (e) {
            errorSinOrigen = e.message;
            codigoSinOrigen = e.codigo || '';
          }
          window.SUPPORT_API_BASE = 'http://qa.example.test';
          let errorHttp = '';
          try { await window.SupportAPI.listarIncidencias(); } catch (e) { errorHttp = e.message; }
          window.SUPPORT_API_BASE = 'https://user:pass@qa.example.test';
          let errorCred = '';
          try { await window.SupportAPI.listarIncidencias(); } catch (e) { errorCred = e.message; }
          window.SUPPORT_API_BASE = 'https://qa.example.test/api';
          await window.SupportAPI.listarIncidencias();
          html.removeAttribute('data-soporte-entorno');
          window.SUPPORT_API_BASE = '';
          await window.SupportAPI.listarIncidencias();
          return { errorSinOrigen, codigoSinOrigen, errorHttp, errorCred, llamadas };
        } finally {
          window.fetch = fetchReal;
          window.SUPPORT_API_BASE = previoBase;
          if (previo === null) html.removeAttribute('data-soporte-entorno');
          else html.setAttribute('data-soporte-entorno', previo);
        }
      });
      expect(checks.codigoSinOrigen).toBe('QA_CONFIGURACION');
      expect(checks.errorSinOrigen).toMatch(/QA/i);
      expect(checks.errorHttp).toMatch(/HTTPS/i);
      expect(checks.errorCred).toMatch(/credenciales/i);
      expect(checks.llamadas).toEqual([
        { url: 'https://qa.example.test/tickets', credentials: 'include' },
        { url: '/tickets', credentials: undefined },
      ]);
      expect(requests.filter((r) => r.blocked && String(r.url).includes('workers.dev'))).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('los cinco estados se renderizan y el primer estado visto no avisa ni se repite al refrescar', async () => {
    let estadoActual = 'analizada';
    const listaBase = [
      { ticket_id: 't-env', titulo: 'Caso enviada', estado: 'enviada', severidad: 'media', created_at: FECHA, respuestas: 0 },
      { ticket_id: 't-ana', titulo: 'Caso analizada', estado: 'analizada', severidad: 'media', created_at: FECHA, respuestas: 1, ultima_respuesta_at: FECHA },
      { ticket_id: 't-rev', titulo: 'Caso revision', estado: 'revision', severidad: 'alta', created_at: FECHA, respuestas: 1, ultima_respuesta_at: FECHA },
      { ticket_id: 't-cur', titulo: 'Caso curso', estado: 'curso', severidad: 'alta', created_at: FECHA, respuestas: 1, ultima_respuesta_at: FECHA },
      { ticket_id: 't-res', titulo: 'Caso resuelta', estado: 'resuelta', severidad: 'baja', created_at: FECHA, respuestas: 1, ultima_respuesta_at: FECHA },
    ];
    const { context, page } = await createPage(browser, { width: 375, height: 812 }, {
      getTickets: () => listaBase.map((item) => (
        item.ticket_id === 't-ana' ? { ...item, estado: estadoActual } : item
      )),
    });
    try {
      await page.evaluate(() => {
        window.__avisos = [];
        window.App.toast = (...args) => { window.__avisos.push(args); };
        localStorage.removeItem('livestock_incidencias_estados_vistos');
        localStorage.removeItem('livestock_incidencias_estados_avisados');
      });

      // En móvil el panel del sidebar no se monta; la ruta registra estado inicial.
      await navigate(page, '#/mis-incidencias');
      for (const rotulo of ['Enviada', 'Analizada', 'En revisión', 'En curso', 'Resuelta']) {
        await expect(page.locator('#incidencias-lista').getByText(rotulo, { exact: true })).toBeVisible();
      }
      await expect.poll(() => page.evaluate(() => window.SupportAPI.estadoVisto('t-ana'))).toBe('analizada');
      expect(await page.evaluate(() => window.__avisos)).toEqual([]);

      // La transición notificable se anuncia una vez desde MisIncidenciasView._cargar.
      estadoActual = 'revision';
      await page.evaluate(() => window.MisIncidenciasView.recargar());
      await expect.poll(() => page.evaluate(() => window.__avisos.length)).toBe(1);
      expect(await page.evaluate(() => window.__avisos[0][0])).toBe('El equipo se está mirando tu incidencia');

      // El refresco siguiente no repite el toast; abrir detalle consume el estado.
      await page.evaluate(() => window.MisIncidenciasView.recargar());
      await page.waitForTimeout(100);
      expect(await page.evaluate(() => window.__avisos.length)).toBe(1);
      await page.locator('[data-ticket="t-ana"] > div').first().click();
      await expect(page.locator('#detalle-t-ana')).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.SupportAPI.estadoVisto('t-ana'))).toBe('revision');
    } finally {
      await context.close();
    }
  });

      test('un puerto nativo notifica y volver abre el historial solo para id 90001; el fallo conserva el aviso emergente', async () => {
    const { context, page } = await createPage(browser, { width: 1280, height: 900 }, {});
    try {
      const result = await page.evaluate(async () => {
        const eventos = {};
        const llamadas = [];
        window.SoporteNotificacionesNativas = {
          notificar: async (aviso) => { llamadas.push(aviso); throw new Error('permiso denegado'); },
          alAbrir: (callback) => { eventos.abrir = callback; },
          alVolver: (callback) => { eventos.volver = callback; },
        };
        window.Toast = { info: (texto) => { window.__toast = texto; } };
        window.AvisosSoporteService._alTocarNotificacion();
        window.AvisosSoporteService._alVolverAlPrimerPlano();
        eventos.abrir(90001);
        const hashNotificacion = location.hash;
        location.hash = '#/ajustes';
        eventos.abrir(12);
        const hashArbitrario = location.hash;
        window.AvisosSoporteService._avisar([{ ticket_id: 'fixture-1', titulo: 'Informe editado' }]);
        await Promise.resolve();
        return { llamadas, hashNotificacion, hashArbitrario, toast: window.__toast };
      });
      expect(result.hashNotificacion).toBe('#/mis-incidencias');
      expect(result.hashArbitrario).toBe('#/ajustes');
      expect(result.llamadas[0]).toMatchObject({ id: 90001, titulo: 'Respuesta del soporte' });
      expect(result.toast).toContain('Míralo en Ajustes › Mis incidencias.');
    } finally {
      await context.close();
    }
  });
});

async function abrirEntradaQa(page, entrada) {
  if (entrada === 'panel') await openPanel(page);
  else await navigate(page, '#/soporte');
  return page.locator(entrada === 'panel' ? '#sp-panel' : '#app-content');
}

function comprobarSinSalidaSoporte(requests) {
  expect(requests.filter((r) => /workers\.dev|support-fixtures/.test(r.url || '') || /^\/(tickets|auth)\b/.test(r.path))).toEqual([]);
}

const viewportQa = { width: 1280, height: 900 };
test.describe('OAuth nativo QA: puente y host simulados', () => {
  test.describe.configure({ timeout: 60000 }); // El arranque y cierre del contexto cuentan en el presupuesto.
  for (const entrada of ['panel', 'ruta']) {
    test(`${entrada}: abre con metadatos sin JWT y solo delega ruta, método y JSON`, async () => {
      const { context, page, requests } = await createPage(browser, viewportQa, { oauth: {} });
      try {
        const ui = await abrirEntradaQa(page, entrada);
        const texto = 'Una incidencia de la prueba local OAuth.';
        await ui.locator('textarea').fill(texto, { timeout: 5000 });
        await ui.getByRole('button', { name: 'Continuar' }).click();
        await expect(ui.getByLabel('Título')).toHaveValue('Borrador OAuth');
        const estado = await page.evaluate(() => ({
          sesion: SupportAPI.tieneSesion(), lecturas: __qa.lecturas, compras: __qa.compras,
          storage: Object.keys(localStorage), post: __qa.llamadas.find((p) => p.metodo === 'POST'),
        }));
        expect(estado).toMatchObject({ sesion: true, lecturas: 0, compras: [] });
        expect(estado.storage).not.toContain('livestock_support_session');
        expect(estado.post).toEqual({ ruta: '/tickets', metodo: 'POST', json: { descripcion: texto, contexto: expect.any(Object) } });
        comprobarSinSalidaSoporte(requests);
      } finally { await context.close(); }
    });

    test(`${entrada}: inicia Access y refresca al reanudar sin ofrecer compras`, async () => {
      const { context, page, requests } = await createPage(browser, viewportQa, {
        oauth: { estado: { access: 'ausente', sesionSoporte: false, licencia: null } },
      });
      try {
        const ui = await abrirEntradaQa(page, entrada);
        await expect(ui.getByText(/Access QA.*no iniciada/i)).toBeVisible();
        await ui.getByRole('button', { name: 'Iniciar Access QA' }).click();
        await expect.poll(() => page.evaluate(() => __qa.inicios)).toBe(1);
        await page.evaluate(() => {
          __qa.volver();
          setTimeout(() => { __qa.estado.access = 'activa'; }, 180);
        });
        await expect(ui.getByText(/no hay una sesión sintética/i)).toBeVisible();
        // Solo la comprobación de salud: ninguna operación de Soporte sin sesión.
        const llamadas = await page.evaluate(() => __qa.llamadas);
        expect(llamadas.length).toBeGreaterThan(0);
        expect(llamadas.every((l) => l.ruta === '/' && l.metodo === 'GET')).toBe(true);
        await page.evaluate(() => Object.assign(__qa.estado, { sesionSoporte: true, licencia: { activa: false, expira: null } }));
        await ui.getByRole('button', { name: 'Actualizar estado QA' }).click();
        await expect(ui.getByText(/licencia QA no está activa/i)).toBeVisible();
        if (entrada === 'panel') await ui.getByRole('button', { name: 'Licencia' }).click();
        await expect(ui.getByText(/licencia QA no está activa/i)).toBeVisible();
        await expect(ui.getByRole('button', { name: /Activar soporte|Ya la tengo|Cambiar correo/ })).toHaveCount(0);
        expect(await page.evaluate(() => __qa.compras)).toEqual([]);
        comprobarSinSalidaSoporte(requests);
      } finally { await context.close(); }
    });
  }

  test('el historial directo y el panel conservan incidencias con licencia inactiva', async () => {
    const { context, page, requests } = await createPage(browser, viewportQa, { oauth: { estado: { licencia: { activa: false, expira: null } } } });
    try {
      await navigate(page, '#/mis-incidencias');
      await expect(page.locator('#incidencias-lista').getByText('Incidencia local OAuth')).toBeVisible();
      await openPanel(page);
      await page.locator('#sp-tab-listado').click();
      await expect(page.locator('#sp-lista').getByText('Incidencia local OAuth')).toBeVisible();
      expect(await page.evaluate(() => __qa.compras)).toEqual([]);
      comprobarSinSalidaSoporte(requests);
    } finally { await context.close(); }
  });

  test('falla cerrado sin puente, sin adaptador o con ruta absoluta', async () => {
    const { context, page, requests } = await createPage(browser, viewportQa, { oauth: { sinPuente: true } });
    try {
      const codigos = await page.evaluate(async () => {
        const codigo = async (fn) => { try { await fn(); return null; } catch (e) { return e.codigo; } };
        const sinPuente = await codigo(() => SupportAPI.listarIncidencias());
        const llamadas = [];
        Capacitor.Plugins.QaAccess = { pedir: async (args) => { llamadas.push(args); return { status: 200, json: {} }; } };
        const rutas = [];
        for (const ruta of ['https://support-fixtures.invalid/tickets', '//support-fixtures.invalid/tickets', '/tickets?otro=1']) {
          rutas.push(await codigo(() => SupportTransporte.fetch(ruta)));
        }
        delete window.SupportTransporte;
        const sinAdaptador = await codigo(() => SupportAPI.listarIncidencias());
        return { sinPuente, sinAdaptador, rutas, llamadas };
      });
      expect(codigos).toEqual({ sinPuente: 'QA_CONFIGURACION', sinAdaptador: 'QA_CONFIGURACION', rutas: Array(3).fill('QA_ACCESS_REQUEST_NOT_ALLOWED'), llamadas: [] });
      comprobarSinSalidaSoporte(requests);
    } finally { await context.close(); }
  });

  test('Access y errores de transporte conservan sesión; solo el 401 del Worker invalida Soporte', async () => {
    const { context, page, requests } = await createPage(browser, viewportQa, { oauth: {} });
    try {
      await expect.poll(() => page.evaluate(() => SupportAPI.tieneSesion())).toBe(true);
      const resultado = await page.evaluate(async () => {
        const estados = [];
        for (const codigo of ['QA_ACCESS_CANCELLED', 'QA_ACCESS_TRANSPORT', 'QA_ACCESS_BUSY', 'QA_ACCESS_TIMEOUT', 'QA_ACCESS_INVALID_REQUEST', 'QA_ACCESS_REQUEST_NOT_ALLOWED', 'QA_ACCESS_PAYLOAD_TOO_LARGE', 'DESCONOCIDO', 'QA_ACCESS_REQUIRED', 'QA_SUPPORT_SESSION']) {
          __qa.error = codigo;
          try { await SupportAPI.listarIncidencias(); } catch (e) {
            estados.push([e.codigo, SupportAPI.tieneSesion(), e.message.includes('Detalle nativo')]);
          }
        }
        return { estados, cierres: __qa.cierres, access: __qa.estado.access, licencia: SupportAPI.licenciaGuardada() };
      });
      const conservan = ['QA_ACCESS_CANCELLED', 'QA_ACCESS_TRANSPORT', 'QA_ACCESS_BUSY', 'QA_ACCESS_TIMEOUT', 'QA_ACCESS_INVALID_REQUEST', 'QA_ACCESS_REQUEST_NOT_ALLOWED', 'QA_ACCESS_PAYLOAD_TOO_LARGE', 'QA_ACCESS_TRANSPORT', 'QA_ACCESS_REQUERIDO'];
      expect(resultado).toEqual({ estados: [...conservan.map((codigo) => [codigo, true, false]), ['QA_SUPPORT_SESSION', false, false]], cierres: 0, access: 'activa', licencia: null });
      comprobarSinSalidaSoporte(requests);
    } finally { await context.close(); }
  });

  test('403 de licencia y Ajustes no revalidan compras; la provisión web está bloqueada', async () => {
    const { context, page, requests } = await createPage(browser, viewportQa, { oauth: {} });
    try {
      await expect.poll(() => page.evaluate(() => SupportAPI.tieneSesion())).toBe(true);
      const resultado = await page.evaluate(async () => {
        const codigo = async (fn) => { try { await fn(); return null; } catch (e) { return e.codigo; } };
        __qa.denegar = true;
        const denegada = await codigo(() => SupportAPI.pedirBorrador('Incidencia local'));
        const compra = await codigo(() => SupportAPI.iniciarSesion('fixture-no-es-credencial'));
        return { denegada, compra, sesion: SupportAPI.tieneSesion() };
      });
      expect(resultado).toEqual({ denegada: 'LICENCIA_INACTIVA', compra: 'QA_ACCESS_REQUEST_NOT_ALLOWED', sesion: true });
      await navigate(page, '#/ajustes');
      await expect(page.locator('#soporte-licencia').getByText(/licencia QA no está activa/i)).toBeVisible();
      expect(await page.evaluate(() => __qa.compras)).toEqual([]);
      expect(await page.evaluate(() => __qa.llamadas.some((p) => p.ruta === '/auth/verify-purchase'))).toBe(false);
      comprobarSinSalidaSoporte(requests);
    } finally { await context.close(); }
  });
});

async function rechazarAccessQa(page) {
  const codigo = await page.evaluate(async () => {
    __qa.error = 'QA_ACCESS_REQUIRED';
    try { await SupportAPI.listarIncidencias(); }
    catch (e) { return e.codigo; }
    finally { delete __qa.error; }
  });
  expect(codigo).toBe('QA_ACCESS_REQUERIDO');
}

test.describe('Ronda 1 OAuth QA', () => {
  test.describe.configure({ timeout: 60000 }); // El arranque y cierre del contexto cuentan en el presupuesto.

  test('actualización manual confirma Access solo con salud válida, aunque no llegue reanudación', async () => {
    const { context, page, requests } = await createPage(browser, viewportQa, { oauth: {} });
    try {
      const ui = await abrirEntradaQa(page, 'ruta');
      await expect(ui.locator('#soporte-descripcion')).toBeVisible();
      await rechazarAccessQa(page);
      const actualizar = ui.getByRole('button', { name: 'Actualizar estado QA' });
      await page.evaluate(() => { __qa.llamadas = []; }); // Descarta la confirmación inicial.
      for (const [i, salud] of [
        { code: 'QA_ACCESS_REQUIRED' },
        { status: 200, json: { ok: false } },
        { status: 201, json: { ok: true } },
      ].entries()) {
        await page.evaluate((r) => { __qa.salud = r; }, salud);
        await actualizar.click();
        await expect.poll(() => page.evaluate(() => __qa.llamadas.filter((p) => p.ruta === '/').length)).toBe(i + 1);
        await expect(actualizar).toBeEnabled();
        await expect(ui.getByRole('button', { name: 'Iniciar Access QA' })).toBeVisible();
        expect(await page.evaluate(() => ({ bloqueada: !SupportAPI.accesoQaActivo(), sesion: SupportAPI.tieneSesion() }))).toEqual({ bloqueada: true, sesion: true });
      }
      await page.evaluate(() => { __qa.salud = { status: 200, json: { ok: true } }; });
      await actualizar.click();
      await expect(ui.locator('#soporte-descripcion')).toBeVisible();
      expect(await page.evaluate(() => __qa.llamadas.filter((p) => p.ruta === '/'))).toEqual(Array(4).fill({ ruta: '/', metodo: 'GET' }));
      expect(await page.evaluate(() => __qa.llamadas.filter((p) => p.metodo === 'POST'))).toEqual([]);
      comprobarSinSalidaSoporte(requests);
    } finally { await context.close(); }
  });

  test('una salud anterior no desbloquea Access después de otro rechazo', async () => {
    const { context, page, requests } = await createPage(browser, viewportQa, { oauth: {} });
    try {
      await rechazarAccessQa(page);
      await page.evaluate(() => {
        __qa.bloquear('salud');
        __qa.actualizacion = SupportAPI.estadoLicencia();
      });
      await expect.poll(() => page.evaluate(() => __qa.barreras.salud.entradas)).toBe(1);
      await rechazarAccessQa(page);
      const resultado = await page.evaluate(async () => {
        __qa.barreras.salud.liberar();
        await __qa.actualizacion.catch(() => {});
        return { access: SupportAPI.accesoQaActivo(), sesion: SupportAPI.tieneSesion(), cierres: __qa.cierres };
      });
      expect(resultado).toEqual({ access: false, sesion: true, cierres: 0 });
      comprobarSinSalidaSoporte(requests);
    } finally { await context.close(); }
  });

  test('al reanudar mantiene el bloqueo con metadatos antiguos y comprueba salud en el sondeo', async () => {
    const { context, page, requests } = await createPage(browser, viewportQa, { oauth: {} });
    try {
      const ui = await abrirEntradaQa(page, 'ruta');
      await expect(ui.locator('#soporte-descripcion')).toBeVisible();
      await rechazarAccessQa(page);
      await page.evaluate(() => { __qa.llamadas = []; });
      await ui.getByRole('button', { name: 'Iniciar Access QA' }).click();
      await expect(page.locator('#soporte-qa-vivo')).toContainText('vuelve a la aplicación');
      await page.evaluate(() => {
        __qa.salud = { code: 'QA_ACCESS_REQUIRED' };
        __qa.bloquear('salud');
        __qa.volver();
      });
      await expect.poll(() => page.evaluate(() => __qa.barreras.salud.entradas)).toBe(1);
      await expect(ui.getByRole('button', { name: 'Iniciar Access QA' })).toBeVisible();
      await page.evaluate(() => {
        __qa.salud = { status: 200, json: { ok: true } };
        __qa.barreras.salud.liberar();
      });
      await expect(ui.locator('#soporte-descripcion')).toBeVisible();
      expect(await page.evaluate(() => __qa.llamadas.filter((p) => p.ruta === '/').length)).toBe(2);
      comprobarSinSalidaSoporte(requests);
    } finally { await context.close(); }
  });

  test('historial publica en el listado vigente al activarse la sesión durante su primer render', async () => {
    const { context, page, requests } = await createPage(browser, { width: 375, height: 812 }, {
      oauth: { estado: { sesionSoporte: false, licencia: null } },
    });
    try {
      await page.evaluate(() => { __qa.bloquear('estado'); __qa.bloquear('listado'); });
      await navigate(page, '#/mis-incidencias');
      await expect.poll(() => page.evaluate(() => __qa.barreras.estado.entradas)).toBe(1);
      expect(await page.evaluate(() => SupportAPI.tieneSesion())).toBe(false);
      await page.evaluate(() => {
        Object.assign(__qa.estado, { sesionSoporte: true, licencia: { activa: true, expira: null } });
        __qa.barreras.estado.liberar();
      });
      const lista = page.locator('#incidencias-lista');
      await expect(lista.getByText('Cargando…')).toBeVisible();
      await expect.poll(() => page.evaluate(() => __qa.barreras.listado.entradas)).toBe(1);
      await page.evaluate(() => __qa.barreras.listado.liberar());
      await expect(lista.getByText('Incidencia local OAuth')).toBeVisible();
      await expect(lista.getByText('Cargando…')).toHaveCount(0);
      comprobarSinSalidaSoporte(requests);
    } finally { await context.close(); }
  });

  for (const salud of [{ code: 'QA_ACCESS_REQUIRED' }, { status: 200, json: { ok: false } }, { code: 'QA_ACCESS_TRANSPORT' }]) {
    test(`un token local no abre Soporte si el Worker no confirma: ${JSON.stringify(salud)}`, async () => {
      const { context, page, requests } = await createPage(browser, viewportQa, { oauth: { salud } });
      try {
        const ui = await abrirEntradaQa(page, 'ruta');
        await expect(ui.locator('[data-soporte-aviso-qa]')).toBeVisible();
        await expect(ui.locator('#soporte-descripcion')).toHaveCount(0);
        expect(await page.evaluate(() => ({
          activa: SupportAPI.accesoQaActivo(), sesion: SupportAPI.tieneSesion(),
          otras: __qa.llamadas.filter((l) => l.ruta !== '/'),
        }))).toEqual({ activa: false, sesion: true, otras: [] });
        await page.evaluate(() => { __qa.salud = { status: 200, json: { ok: true } }; });
        await ui.getByRole('button', { name: 'Actualizar estado QA' }).click();
        await expect(ui.locator('#soporte-descripcion')).toBeVisible();
        comprobarSinSalidaSoporte(requests);
      } finally { await context.close(); }
    });
  }

  for (const [inicio, texto] of [['fallido', /no se pudo completar el acceso/i], ['cancelado', /se canceló/i], ['caducado', /tiempo máximo/i]]) {
    test(`el inicio ${inicio} se muestra, se anuncia una vez y conserva el foco`, async () => {
      const { context, page, requests } = await createPage(browser, { width: 375, height: 812 }, {
        oauth: { estado: { access: 'ausente', sesionSoporte: false, licencia: null } },
      });
      try {
        const ui = await abrirEntradaQa(page, 'ruta');
        const iniciar = ui.getByRole('button', { name: 'Iniciar Access QA' });
        await iniciar.focus();
        await page.keyboard.press('Enter');
        const vivo = page.locator('#soporte-qa-vivo');
        await expect(vivo).toContainText('vuelve a la aplicación');
        await page.evaluate(() => {
          window.__vivo = document.getElementById('soporte-qa-vivo'); window.__anuncios = [];
          new MutationObserver(() => __anuncios.push(__vivo.textContent)).observe(__vivo, { childList: true });
        });
        await page.evaluate((r) => { __qa.estado.inicio = r; __qa.volver(); }, inicio);
        await expect(ui.getByText(texto)).toBeVisible();
        await expect(vivo).toHaveText(texto);
        await expect(iniciar).toBeFocused();
        await page.waitForTimeout(1200);
        expect(await page.evaluate(() => [__anuncios.length, __vivo.isConnected])).toEqual([1, true]);
        comprobarSinSalidaSoporte(requests);
      } finally { await context.close(); }
    });
  }

  test('el inicio completado se anuncia y deja el foco en el formulario', async () => {
    const { context, page, requests } = await createPage(browser, { width: 375, height: 812 }, {
      oauth: { estado: { access: 'ausente', sesionSoporte: false, licencia: null } },
    });
    try {
      const ui = await abrirEntradaQa(page, 'ruta');
      await ui.getByRole('button', { name: 'Iniciar Access QA' }).focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('#soporte-qa-vivo')).toContainText('vuelve a la aplicación');
      await page.evaluate(() => {
        Object.assign(__qa.estado, { access: 'activa', sesionSoporte: true, licencia: { activa: true, expira: null }, inicio: 'completado' });
        __qa.volver();
      });
      await expect(ui.locator('#soporte-descripcion')).toBeVisible();
      await expect(page.locator('#soporte-qa-vivo')).toHaveText(/acceso completado/i);
      expect(await page.evaluate(() => document.getElementById('app-content').contains(document.activeElement))).toBe(true);
      comprobarSinSalidaSoporte(requests);
    } finally { await context.close(); }
  });

  test('un acceso caducado tras completarse no se presenta como pendiente de confirmar', async () => {
    const { context, page, requests } = await createPage(browser, { width: 375, height: 812 }, {
      oauth: { estado: { access: 'caducada', inicio: 'completado' } },
    });
    try {
      const ui = await abrirEntradaQa(page, 'ruta');
      await expect(ui.getByText(/se requiere iniciar sesión de nuevo/i)).toBeVisible();
      await expect(ui.locator('[data-qa-mensaje]')).toHaveText('');
      comprobarSinSalidaSoporte(requests);
    } finally { await context.close(); }
  });
});
