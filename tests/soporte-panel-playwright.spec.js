/**
 * Playwright E2E tests for the support panel (Task #19).
 * Validates two commits:
 *   · 59d1e1d — pie «Soporte» en el sidebar + cajón acoplado y MINIMIZABLE.
 *   · e4a7736 — estados con color (badge variants) y botones del módulo en su sitio.
 *
 * The pie mounts into #sidebarStatus; the drawer is #sp-panel and its minimized
 * form is the floating bar #sp-min. The state chart (label + counter + license)
 * is driven via SoportePanel and persisted in localStorage.
 *
 * NOTE: erp-shell.js guarda la capa con `matchMedia('(min-width: 1024px)')`, así
 * que el sidebar (y por tanto el pie y el cajón) SOLO existe por encima de
 * 1024px. El contexto de navegación usa un viewport de escritorio (1280x900).
 * Se interactúa por DOM (element.click()) y se verifican clases en lugar de
 * strings de display, que es determinista y estable.
 */
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');

const PROJECT_ROOT = path.resolve(__dirname, '..', 'www');
const PORT = 8876;
const BASE_URL = `http://localhost:${PORT}`;

function startServer() {
  const http = require('http');
  const mime = {
    '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.mjs': 'text/javascript',
    '.webmanifest': 'application/manifest+json',
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const f = path.join(PROJECT_ROOT, p);
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        res.writeHead(404); return res.end();
      }
      res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    server.listen(PORT, () => resolve(server));
  });
}

// Clicks a DOM node by selector (deterministic; avoids pointer/hover flakiness
// on tiny fixed buttons).
async function clickDom(page, selector) {
  const ok = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    el.click();
    return true;
  }, selector);
  expect(ok).toBe(true);
}

async function seed(page) {
  await page.goto(`${BASE_URL}/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('typeof App !== "undefined" && typeof UI !== "undefined"', { timeout: 30000 });
  await page.evaluate(async () => {
    const id = await Fincas.getActiveId().catch(() => null);
    if (!id) {
      if (window.AsistenteConfiguracion?._ensureSeedData) await AsistenteConfiguracion._ensureSeedData();
      if (window.SeedData?.run) await SeedData.run(true);
    }
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction('!!window.App', { timeout: 30000 });
  await page.waitForTimeout(1500);
  // A route renders the ERP shell + sidebar.
  await page.evaluate(() => { location.hash = '#/ganaderia'; });
  await page.waitForTimeout(800);
}

test.describe('Soporte panel minimizable + pie sidebar (Tarea #19)', () => {
  let server, browser, context, page;
  let consoleErrors = [];

  test.beforeAll(async () => {
    server = await startServer();
    const { chromium } = require('playwright');
    browser = await chromium.launch({ headless: true, args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
    // >=1024px: por debajo erp-shell.js no instala la capa (sin sidebar ni pie).
    context = await browser.newContext({ viewport: { width: 1280, height: 900 }, isMobile: false, serviceWorkers: 'block' });
    // La suite es local: cualquier destino externo se bloquea antes de abrir la app.
    await context.route('**/*', (route) => {
      const origen = new URL(route.request().url()).origin;
      if (origen === BASE_URL) return route.continue();
      return route.abort('blockedbyclient');
    });
    page = await context.newPage();
    page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('pageerror', err => consoleErrors.push(err.message));
    await seed(page);
    await page.evaluate(() => {
      window.__supportOriginalTieneEstadoNuevo = SupportAPI.tieneEstadoNuevo;
      window.__supportOriginalTieneRespuestaNueva = SupportAPI.tieneRespuestaNueva;
    });
  });

  test.afterAll(async () => {
    await browser.close();
    server.close();
  });

  test('SoportePanel está definido y el pie «Soporte» se monta en el sidebar', async () => {
    const diag = await page.evaluate(() => ({
      hasPanel: typeof window.SoportePanel === 'object',
      hasPie: !!document.querySelector('#sidebarStatus .sp-pie'),
      pieLabel: document.querySelector('#sidebarStatus .sp-pie .sp-pie-rotulo')?.textContent || '',
      estado: document.querySelector('#sidebarStatus .sp-pie .sp-pie-estado')?.textContent || '',
    }));
    expect(diag.hasPanel).toBe(true);
    expect(diag.hasPie).toBe(true);
    expect(diag.pieLabel.trim().toLowerCase()).toBe('soporte');
    // Debe indicar «Con licencia» o «Sin licencia», nunca vacío.
    expect(diag.estado).toMatch(/licencia/i);
  });

  test('Clic en el pie abre el cajón #sp-panel', async () => {
    await clickDom(page, '#sidebarStatus .sp-pie');
    await page.waitForTimeout(200);
    const diag = await page.evaluate(() => {
      const panel = document.getElementById('sp-panel');
      return {
        existe: !!panel,
        visible: !!panel && !panel.classList.contains('oculto'),
        titulo: panel?.querySelector('.sp-cab-titulo')?.textContent?.trim() || '',
        tabs: panel?.querySelectorAll('.sp-tab').length || 0,
      };
    });
    expect(diag.existe).toBe(true);
    expect(diag.visible).toBe(true);
    expect(diag.titulo.toLowerCase()).toContain('soporte');
    expect(diag.tabs).toBe(3); // «Nueva incidencia» + «Mis incidencias» + «Licencia»
  });

  test('El botón Minimizar oculta el cajón y muestra la barra flotante #sp-min', async () => {
    // Asegurar abierto
    await clickDom(page, '#sidebarStatus .sp-pie');
    await page.waitForTimeout(150);
    await clickDom(page, '#sp-btn-min');
    await page.waitForTimeout(150);
    const diag = await page.evaluate(() => {
      const min = document.getElementById('sp-min');
      return {
        panelOculto: document.getElementById('sp-panel')?.classList.contains('oculto') || false,
        minExists: !!min,
        minOn: !!min && min.classList.contains('on'),
        minVisib: !!min && getComputedStyle(min).display !== 'none',
        localStorage: localStorage.getItem('lm_soporte_panel'),
      };
    });
    expect(diag.panelOculto).toBe(true);
    expect(diag.minExists).toBe(true);
    expect(diag.minOn).toBe(true);
    expect(diag.minVisib).toBe(true);
    expect(diag.localStorage).toBe('min'); // recuerda el estado minimizado
  });

  test('Clic en la barra flotante vuelve a abrir el cajón', async () => {
    await clickDom(page, '#sp-min');
    await page.waitForTimeout(200);
    const diag = await page.evaluate(() => ({
      panelVisible: !!document.getElementById('sp-panel') &&
        !document.getElementById('sp-panel').classList.contains('oculto'),
      minOculto: !document.getElementById('sp-min') ||
        getComputedStyle(document.getElementById('sp-min')).display === 'none',
      localStorage: localStorage.getItem('lm_soporte_panel'),
    }));
    expect(diag.panelVisible).toBe(true);
    expect(diag.minOculto).toBe(true);
    expect(diag.localStorage).toBe('open');
  });

  test('El botón Cerrar oculta el cajón y la barra', async () => {
    await clickDom(page, '#sp-btn-cerrar');
    await page.waitForTimeout(150);
    const diag = await page.evaluate(() => ({
      panelOculto: document.getElementById('sp-panel')?.classList.contains('oculto') || false,
      minOculto: !document.getElementById('sp-min') ||
        getComputedStyle(document.getElementById('sp-min')).display === 'none',
    }));
    expect(diag.panelOculto).toBe(true);
    expect(diag.minOculto).toBe(true);
  });

  test('No hay errores JS fatales durante el ciclo abrir/minimizar/cerrar', async () => {
    const fatal = consoleErrors.filter(e =>
      /TypeError|ReferenceError|SyntaxError|is not a function|is not defined/.test(e)
    );
    expect(fatal).toEqual([]);
  });

  test('Muestra el aviso cuando la licencia está próxima a caducar', async () => {
    await page.evaluate(() => {
      window.SupportAPI.tieneSesion = () => false;
      window.SupportAPI.licenciaGuardada = () => ({ activa: true, expira: '2099-01-01' });
      window.SupportAPI.textoLicencia = () => ({
        activa: true,
        aviso: true,
        titulo: 'Licencia activa',
        detalle: 'Válida hasta el 1 de enero de 2099.'
      });
      window.SupportAPI.correoGuardado = () => '';
    });

    await clickDom(page, '#sidebarStatus .sp-pie');
    await clickDom(page, '#sp-tab-licencia');

    const avisos = await page.locator('#sp-cuerpo p.text-sm.mt-10').allTextContents();
    expect(avisos.join(' ')).toContain('Válida hasta el 1 de enero de 2099.');
  });
  test('El borrador permite confirmar la severidad elegida y la hipótesis queda etiquetada', async () => {
  await page.evaluate(() => {
    window.__confirmacionesSoporte = [];
    SupportAPI.tieneSesion = () => true;
    SupportAPI.licenciaActiva = () => true;
    SupportAPI.pedirBorrador = async () => ({ borrador: {
      ticket_id: 'ticket-ui-prueba', titulo: 'Título largo de prueba',
      descripcion: 'Resumen estructurado', pasos_reproduccion: [],
      severidad: 'media', posible_causa: 'Hipótesis no confirmada',
    } });
    SupportAPI.confirmarIncidencia = async (borrador) => {
      window.__confirmacionesSoporte.push(JSON.parse(JSON.stringify(borrador)));
      return { ticket_id: borrador.ticket_id };
    };
    SupportAPI.listarIncidencias = async () => [];
    SupportAPI.tieneRespuestaNueva = () => false;
    SupportAPI.tieneEstadoNuevo = () => false;
    SoportePanel.abrir();
    SoportePanel.verFormulario();
    document.getElementById('sp-descripcion').value = 'El problema se reproduce al guardar y vuelve a ocurrir.';
    SoportePanel.pedirBorrador();
  });

  await page.waitForSelector('#sp-borrador-severidad');
  await expect(page.locator('#sp-borrador-severidad')).toHaveValue('media');
  await expect(page.locator('.sp-ficha')).toContainText('Hipótesis sugerida por IA');
  await page.locator('#sp-borrador-severidad').selectOption('alta');
  await expect(page.locator('[data-paso]')).toHaveCount(0);
  await clickDom(page, '#sp-btn-anadir-paso');
  await expect(page.locator('[data-paso]')).toHaveCount(1);
  await page.locator('#sp-borrador-titulo').fill('Título corregido por usuario');
  await page.locator('#sp-borrador-descripcion').fill('Descripción corregida\ncon dos líneas <sin HTML>.');
  await page.locator('[data-paso="0"]').fill('Paso añadido por usuario');
  await clickDom(page, '#sp-btn-anadir-paso');
  await clickDom(page, '#sp-btn-anadir-paso');
  await page.locator('[data-paso="2"]').fill('Paso final');
  await page.locator('#sp-btn-min').click();
  await page.locator('#sp-min').click();
  await expect(page.locator('#sp-borrador-severidad')).toHaveValue('alta');
  await expect(page.locator('#sp-borrador-titulo')).toHaveValue('Título corregido por usuario');
  await expect(page.locator('[data-paso="1"]')).toHaveValue('');
  expect(await page.evaluate(() => window.__confirmacionesSoporte.length)).toBe(0);
  await clickDom(page, '#sp-btn-enviar');
  await page.waitForFunction(() => window.__confirmacionesSoporte.length === 1);
  const confirmado = await page.evaluate(() => window.__confirmacionesSoporte[0]);
  expect(confirmado).toMatchObject({
    titulo: 'Título corregido por usuario',
    descripcion: 'Descripción corregida\ncon dos líneas <sin HTML>.',
    severidad: 'alta',
    pasos_reproduccion: ['Paso añadido por usuario', 'Paso final'],
  });
  });

test('El detalle conserva íntegro el reporte largo, estructura e hipótesis y escapa HTML', async () => {
  const resultado = await page.evaluate(() => {
    const reporte = 'Inicio <script>alert(1)</script> línea\n' + 'x'.repeat(2800) + '\nMARCADOR_FINAL 🐄';
    const detalle = {
      ticket_id: 'ticket-largo', estado: 'analizada', severidad: 'alta',
      descripcion_original: reporte, descripcion: 'Resumen <img src=x>',
      pasos_reproduccion: ['Paso <b>1</b>'], posible_causa: 'Hipótesis <svg>', respuestas: [],
    };
    const seguro = SoportePanel._detalle(detalle);
    const antiguo = MisIncidenciasView._detalle({ ticket_id: 'legacy', estado: 'enviada', respuestas: [] });
    const vista = MisIncidenciasView._detalle(detalle);
    return { seguro, antiguo, vista, reporte };
  });

  expect(resultado.seguro).toContain('MARCADOR_FINAL 🐄');
  expect(resultado.seguro).toContain('&lt;script&gt;');
  expect(resultado.seguro).not.toContain('<script>');
  expect(resultado.seguro).toContain('Resumen estructurado');
  expect(resultado.seguro).toContain('Paso &lt;b&gt;1&lt;/b&gt;');
  expect(resultado.seguro).toContain('Hipótesis sugerida por IA');
  expect(resultado.antiguo).toContain('incidencia antigua');
  expect(resultado.vista).toContain('MARCADOR_FINAL 🐄');
  expect(resultado.vista).toContain('&lt;img');
  expect(resultado.vista).not.toContain('<img');
});

test('Los títulos largos permanecen completos y pueden saltar de línea en ambas listas', async () => {
  const titulo = 'INCIDENCIA ' + 'título-largo-'.repeat(30);
  const resultado = await page.evaluate((valor) => {
    const filaPanel = SoportePanel._fila({ ticket_id: 't1', titulo: valor, estado: 'enviada' });
    const filaVista = MisIncidenciasView._fila({ ticket_id: 't2', titulo: valor, estado: 'enviada' });
    return { filaPanel, filaVista };
  }, titulo);
  expect(resultado.filaPanel).toContain(titulo);
  expect(resultado.filaPanel).toContain('sp-ticket-titulo');
  expect(resultado.filaVista).toContain(titulo);
  expect(resultado.filaVista).toContain('overflow-wrap:anywhere');
});

test('Abrir filas reales muestra el reporte completo, escapa contenido y admite tickets legacy', async () => {
  const reporte = 'Inicio <script>no-ejecutar()</script> línea\n' + 'x'.repeat(1800) + '\nMARCADOR_FINAL_VISIBLE 🐄';
  const tituloLargo = 'TICKET-LARGO-'.repeat(24) + 'MARCADOR_TITULO_VISIBLE';
  await page.evaluate((texto) => {
    SupportAPI.tieneSesion = () => true;
    SupportAPI.licenciaActiva = () => true;
    SupportAPI.listarIncidencias = async () => [
      { ticket_id: 'ticket-detalle-largo', titulo: texto.titulo, estado: 'analizada', created_at: '2026-11-21' },
      { ticket_id: 'ticket-detalle-legacy', titulo: 'Ticket antiguo', estado: 'enviada', created_at: '2026-11-20' },
    ];
    SupportAPI.detalleIncidencia = async (id) => id === 'ticket-detalle-largo'
      ? { ticket_id: id, estado: 'analizada', severidad: 'media', descripcion_original: texto.reporte,
          descripcion: 'Resumen <img src=x>', pasos_reproduccion: ['Paso <b>1</b>'], respuestas: [] }
      : { ticket_id: id, estado: 'enviada', respuestas: [] };
    SupportAPI.tieneRespuestaNueva = () => false;
    SupportAPI.tieneEstadoNuevo = () => false;
    SoportePanel.abrir();
    SoportePanel.verMisIncidencias();
  }, { reporte, titulo: tituloLargo });

  await page.waitForSelector('[data-sp-ticket="ticket-detalle-largo"]');
  const filaTitulo = page.locator('[data-sp-ticket="ticket-detalle-largo"] .sp-ticket-titulo').first();
  await expect(filaTitulo).toContainText('MARCADOR_TITULO_VISIBLE');
  const estiloTitulo = await filaTitulo.evaluate((el) => ({
    whiteSpace: getComputedStyle(el).whiteSpace,
    overflowWrap: getComputedStyle(el).overflowWrap,
    alto: el.scrollHeight,
  }));
  expect(estiloTitulo.whiteSpace).toBe('normal');
  expect(estiloTitulo.overflowWrap).toBe('anywhere');
  expect(estiloTitulo.alto).toBeGreaterThan(20);
  await clickDom(page, '[data-sp-ticket="ticket-detalle-largo"] > div');
  const detalle = page.locator('#sp-detalle-ticket-detalle-largo');
  await expect(detalle).toContainText('MARCADOR_FINAL_VISIBLE 🐄');
  await expect(detalle).toContainText('Paso <b>1</b>');
  expect(await detalle.locator('script').count()).toBe(0);
  expect(await detalle.locator('img').count()).toBe(0);
  const estiloReporte = await detalle.locator('.sp-ticket-texto').first().evaluate((el) => ({
    whiteSpace: getComputedStyle(el).whiteSpace,
    overflowWrap: getComputedStyle(el).overflowWrap,
    alto: el.scrollHeight,
  }));
  expect(estiloReporte.whiteSpace).toBe('pre-wrap');
  expect(estiloReporte.overflowWrap).toBe('anywhere');
  expect(estiloReporte.alto).toBeGreaterThan(40);

  await clickDom(page, '[data-sp-ticket="ticket-detalle-legacy"] > div');
  await expect(page.locator('#sp-detalle-ticket-detalle-legacy')).toContainText('reporte original no está disponible');
});

test('Estados iniciales no avisan; transiciones notificables avisan una vez y abrir consume las marcas', async () => {
  await page.evaluate(() => {
    localStorage.removeItem('livestock_incidencias_estados_vistos');
    localStorage.removeItem('livestock_incidencias_estados_avisados');
    localStorage.removeItem('livestock_incidencias_leidas');
    window.__avisosEstado = [];
    window.__ticketsEstado = [
      { ticket_id: 'estado-enviada', estado: 'enviada', titulo: 'Enviada', respuestas: 0 },
      { ticket_id: 'estado-analizada', estado: 'analizada', titulo: 'Analizada', respuestas: 0 },
    ];
    SupportAPI.tieneSesion = () => true;
    SupportAPI.licenciaActiva = () => true;
    SupportAPI.listarIncidencias = async () => window.__ticketsEstado;
    SupportAPI.detalleIncidencia = async (id) => ({
      ticket_id: id, estado: 'revision', severidad: 'media', respuestas: [
        { texto: 'Hemos empezado a revisarlo', autor: 'equipo', fecha: '2026-11-21T10:00:00.000Z' },
      ],
    });
    SupportAPI.tieneRespuestaNueva = (ticket) => !!ticket.ultima_respuesta_at &&
      SupportAPI._leidas()[ticket.ticket_id] !== ticket.ultima_respuesta_at;
    SupportAPI.tieneEstadoNuevo = (ticket) => SupportAPI.estadoVisto(ticket.ticket_id) !== ticket.estado;
    App.toast = (mensaje, tipo) => window.__avisosEstado.push({ mensaje, tipo });
    SoportePanel.montarPie();
  });

  await page.waitForFunction(() => SupportAPI.estadoVisto('estado-enviada') === 'enviada' &&
    SupportAPI.estadoVisto('estado-analizada') === 'analizada');
  expect(await page.evaluate(() => window.__avisosEstado)).toEqual([]);

  await page.evaluate(() => {
    window.__ticketsEstado = [{
      ticket_id: 'estado-enviada', estado: 'revision', titulo: 'Enviada', respuestas: 1,
      ultima_respuesta_at: '2026-11-21T10:00:00.000Z',
    }];
    SoportePanel.montarPie();
  });
  await page.waitForFunction(() => window.__avisosEstado.length === 1);
  await page.evaluate(() => SoportePanel.montarPie());
  await page.waitForTimeout(80);
  expect(await page.evaluate(() => window.__avisosEstado)).toHaveLength(1);
  expect(await page.evaluate(() => SoportePanel._fila(window.__ticketsEstado[0]))).toContain('Estado actualizado');
  expect(await page.evaluate(() => SoportePanel._fila(window.__ticketsEstado[0]))).toContain('Respuesta nueva');

  await page.evaluate(() => {
    SoportePanel.abrir();
    SoportePanel.verMisIncidencias();
  });
  await page.waitForSelector('[data-sp-ticket="estado-enviada"]');
  await clickDom(page, '[data-sp-ticket="estado-enviada"] > div');
  await expect(page.locator('#sp-detalle-estado-enviada')).toContainText('Hemos empezado a revisarlo');
  await expect(page.locator('[data-sp-ticket="estado-enviada"]')).not.toContainText('Estado actualizado');
  await expect(page.locator('[data-sp-ticket="estado-enviada"]')).not.toContainText('Respuesta nueva');
  expect(await page.evaluate(() => SupportAPI.estadoVisto('estado-enviada'))).toBe('revision');
  expect(await page.evaluate(() => SupportAPI._leidas()['estado-enviada'])).toBe('2026-11-21T10:00:00.000Z');

  for (const estado of ['curso', 'resuelta']) {
    await page.evaluate((nuevo) => {
      window.__ticketsEstado[0].estado = nuevo;
      SoportePanel.montarPie();
    }, estado);
    await page.waitForFunction((nuevo) => window.__avisosEstado.slice(-1)[0].mensaje ===
      SupportAPI.ESTADOS_NOTIFICABLES[nuevo], estado);
    await page.evaluate(() => SoportePanel.montarPie());
    await page.waitForTimeout(50);
    expect(await page.evaluate(() => window.__avisosEstado.filter((aviso) =>
      aviso.mensaje === SupportAPI.ESTADOS_NOTIFICABLES.curso).length)).toBe(1);
  }

  await page.evaluate(() => {
    window.__ticketsEstado[0] = { ticket_id: 'estado-analizada', estado: 'revision', titulo: 'Analizada', respuestas: 0 };
    SoportePanel.montarPie();
  });
  await page.waitForFunction(() => window.__avisosEstado.length === 4);
  expect(await page.evaluate(() => window.__avisosEstado[3].mensaje)).toBe(
    await page.evaluate(() => SupportAPI.ESTADOS_NOTIFICABLES.revision));
});

test('Con licencia caducada se puede leer historial, responder y confirmar resolución; no iniciar otra incidencia', async () => {
  await page.evaluate(() => {
    window.__accionesCaducidad = [];
    window.__ticketsCaducados = [{
      ticket_id: 'licencia-caducada', titulo: 'Ticket previo', estado: 'resuelta',
      respuestas: 1, ultima_respuesta_at: '2026-11-21T11:00:00.000Z',
    }, {
      ticket_id: 'licencia-confirmar', titulo: 'Propuesta de resolución', estado: 'resuelta',
      respuestas: 1, ultima_respuesta_at: '2026-11-21T11:15:00.000Z',
    }];
    window.__estadosCaducados = { 'licencia-caducada': 'resuelta', 'licencia-confirmar': 'resuelta' };
    SupportAPI.tieneSesion = () => true;
    SupportAPI.licenciaActiva = () => false;
    SupportAPI.listarIncidencias = async () => window.__ticketsCaducados;
    SupportAPI.detalleIncidencia = async (id) => ({
      ticket_id: id, estado: window.__estadosCaducados[id], severidad: 'media',
      confirmada_at: window.__estadosCaducados[id] === 'confirmada' ? '2026-11-21T11:30:00.000Z' : null,
      respuestas: [{ texto: 'Prueba la solución y confírmala si funciona', autor: 'equipo', fecha: id === 'licencia-confirmar' ? '2026-11-21T11:15:00.000Z' : '2026-11-21T11:00:00.000Z' }],
    });
    SupportAPI.responderIncidencia = async (id, texto) => {
      window.__accionesCaducidad.push(['responder', id, texto]);
      window.__estadosCaducados[id] = 'curso'; // El Worker reabre el ticket al recibir que sigue fallando.
    };
    SupportAPI.confirmarResolucion = async (id) => {
      window.__accionesCaducidad.push(['confirmar', id]);
      window.__estadosCaducados[id] = 'confirmada';
    };
    SupportAPI.tieneRespuestaNueva = () => true;
    SupportAPI.tieneEstadoNuevo = () => false;
    SoportePanel.abrir();
    SoportePanel.verMisIncidencias();
  });
  await page.waitForSelector('[data-sp-ticket="licencia-caducada"]');
  await clickDom(page, '[data-sp-ticket="licencia-caducada"] > div');
  const detalle = page.locator('#sp-detalle-licencia-caducada');
  await expect(detalle).toContainText('Prueba la solución');
  await expect(detalle.locator('[data-confirmar="licencia-caducada"]')).toBeVisible();
  await page.locator('#sp-mensaje-licencia-caducada').fill('Sigue fallando; por favor, reabridla.');
  await page.locator('[data-responder="licencia-caducada"] button').click();
  await page.waitForFunction(() => window.__accionesCaducidad.some((accion) => accion[0] === 'responder'));
  expect(await page.evaluate(() => window.__accionesCaducidad[0])).toEqual([
    'responder', 'licencia-caducada', 'Sigue fallando; por favor, reabridla.',
  ]);
  await expect(detalle).toContainText('En curso');

  await page.evaluate(() => {
    window.__ticketsCaducados[0].estado = 'curso';
    SoportePanel.verFormulario();
  });
  await expect(page.locator('#sp-descripcion')).toHaveCount(0);
  await expect(page.locator('#sp-cuerpo')).toContainText(/licencia|soporte/i);

  await page.evaluate(() => SoportePanel.verMisIncidencias());
  await page.waitForSelector('[data-sp-ticket="licencia-confirmar"]');
  await clickDom(page, '[data-sp-ticket="licencia-confirmar"] > div');
  const detalleConfirmar = page.locator('#sp-detalle-licencia-confirmar');
  await expect(detalleConfirmar.locator('[data-confirmar="licencia-confirmar"]')).toBeVisible();
  await clickDom(page, '[data-confirmar="licencia-confirmar"]');
  await page.waitForFunction(() => window.__accionesCaducidad.some((accion) => accion[0] === 'confirmar'));
  expect(await page.evaluate(() => window.__accionesCaducidad[1])).toEqual(['confirmar', 'licencia-confirmar']);
  await expect(detalleConfirmar).toContainText('Confirmaste que quedó resuelta');
});

test('Mis incidencias consume respuesta y cambio de estado al abrir el detalle', async () => {
  const resultado = await page.evaluate(async () => {
    localStorage.removeItem('livestock_incidencias_leidas');
    SupportAPI.tieneEstadoNuevo = window.__supportOriginalTieneEstadoNuevo;
    SupportAPI.tieneRespuestaNueva = window.__supportOriginalTieneRespuestaNueva;
    SupportAPI.marcarEstadoVisto('vista-principal', 'analizada');
    SupportAPI.detalleIncidencia = async () => ({
      ticket_id: 'vista-principal', estado: 'revision', respuestas: [
        { texto: 'Actualización del equipo', autor: 'equipo', fecha: '2026-11-21T12:00:00.000Z' },
      ],
    });
    const contenedor = document.createElement('div');
    contenedor.id = 'incidencias-lista-tarea5';
    contenedor.innerHTML = MisIncidenciasView._fila({
      ticket_id: 'vista-principal', titulo: 'Ticket de ruta principal', estado: 'revision',
      ultima_respuesta_at: '2026-11-21T12:00:00.000Z', respuestas: 1,
    });
    document.body.appendChild(contenedor);
    const antes = contenedor.textContent;
    await MisIncidenciasView.alternarDetalle('vista-principal');
    return {
      antes,
      despues: contenedor.textContent,
      estadoVisto: SupportAPI.estadoVisto('vista-principal'),
      respuestaLeida: SupportAPI._leidas()['vista-principal'],
      detalle: document.getElementById('detalle-vista-principal').textContent,
    };
  });
  expect(resultado.antes).toContain('Respuesta nueva');
  expect(resultado.antes).toContain('Estado actualizado');
  expect(resultado.despues).not.toContain('Respuesta nueva');
  expect(resultado.despues).not.toContain('Estado actualizado');
  expect(resultado.estadoVisto).toBe('revision');
  expect(resultado.respuestaLeida).toBe('2026-11-21T12:00:00.000Z');
  expect(resultado.detalle).toContain('Actualización del equipo');
});

test('Un nuevo ciclo revision tras la transición silenciosa analizada vuelve a avisar una vez', async () => {
  await page.evaluate(() => {
    localStorage.removeItem('livestock_incidencias_estados_vistos');
    localStorage.removeItem('livestock_incidencias_estados_avisados');
    SupportAPI.tieneEstadoNuevo = window.__supportOriginalTieneEstadoNuevo;
    window.__avisosCicloEstado = [];
    window.__ticketCicloEstado = { ticket_id: 'ciclo-repetido', estado: 'enviada', titulo: 'Ciclo', respuestas: 0 };
    SupportAPI.tieneSesion = () => true;
    SupportAPI.listarIncidencias = async () => [window.__ticketCicloEstado];
    App.toast = (mensaje) => window.__avisosCicloEstado.push(mensaje);
    SoportePanel.montarPie();
  });
  await page.waitForFunction(() => SupportAPI.estadoVisto('ciclo-repetido') === 'enviada');

  await page.evaluate(() => {
    window.__ticketCicloEstado.estado = 'revision';
    SoportePanel.montarPie();
  });
  await page.waitForFunction(() => window.__avisosCicloEstado.length === 1);

  await page.evaluate(() => {
    window.__ticketCicloEstado.estado = 'analizada';
    SoportePanel.montarPie();
  });
  await page.waitForFunction(() => SupportAPI.estadoVisto('ciclo-repetido') === 'analizada');

  await page.evaluate(() => {
    window.__ticketCicloEstado.estado = 'revision';
    SoportePanel.montarPie();
  });
  await page.waitForFunction(() => window.__avisosCicloEstado.length === 2);
  await page.evaluate(() => SoportePanel.montarPie());
  await page.waitForTimeout(80);
  const avisoRevision = await page.evaluate(() => SupportAPI.ESTADOS_NOTIFICABLES.revision);
  expect(await page.evaluate(() => window.__avisosCicloEstado)).toEqual([
    avisoRevision,
    avisoRevision,
  ]);
});
});
