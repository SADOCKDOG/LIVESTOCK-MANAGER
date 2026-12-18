/**
 * Livestock Manager - ManualesView v1.1.0
 * Lista todos los manuales de usuario, los visualiza dentro de la app
 * y permite exportarlos a PDF.
 */
const ManualesView = {
  _INDICE_PROMESA: null,
  _ULTIMOS_RESULTADOS: [],
  _BUSQUEDA_ID: 0,
  _MANUALES: [
    {
      id: 'index',
      titulo: 'Manual de Usuario General',
      descripcion: 'Guía completa de la aplicación: configuración, animales, producción, comercialización, informes y documentos.',
      icono: 'libro',
      archivo: 'manual/index.html',
      color: '#c9851f',
    },
    {
      id: 'carne',
      titulo: 'Ejemplo Práctico: Ovino de Carne',
      descripcion: 'Creación de explotación de ovino de carne desde cero. Cortijo San Pedro, raza Merina, Cádiz. 12 pasos detallados.',
      icono: 'carne',
      archivo: 'manual/ejemplo-ovino-carne.html',
      color: '#8b5e3c',
    },
    {
      id: 'leche',
      titulo: 'Ejemplo Práctico: Ovino de Leche',
      descripcion: 'Creación de explotación de ovino de leche. Quesería Los Llanos, raza Manchega, Granada. Control lechero y MOFA.',
      icono: 'leche',
      archivo: 'manual/ejemplo-ovino-leche.html',
      color: '#2563eb',
    },
    {
      id: 'produccion',
      titulo: 'Registros de Producción',
      descripcion: 'Todos los flujos de producción cárnica y láctea: pesajes, GMD, control lechero, analíticas, liquidaciones y MOFA.',
      icono: 'grafico',
      archivo: 'manual/registros-produccion.html',
      color: 'var(--c-purple)',
    },
    {
      id: 'comercializacion',
      titulo: 'Comercialización',
      descripcion: 'Venta Masiva de animales (5 pasos) y Albarán de Leche (6 pasos): trazabilidad, pesajes, compradores, SEUROP, transportista, analíticas, precio y MOFA.',
      icono: 'comercial',
      archivo: 'manual/manual-comercializacion.html',
      color: '#8b5e3c',
    },
    {
      id: 'pesadas',
      titulo: 'Pesadas Individual y por Lote',
      descripcion: 'Pesada individual de animal y pesaje por lote de rebaño en producción cárnica: asistente, búsqueda, registro de peso y GMD.',
      icono: 'balanza',
      archivo: 'manual/manual-pesadas.html',
      color: '#8b5e3c',
    },
    {
      id: 'control-lechero',
      titulo: 'Control Lechero',
      descripcion: 'Control lechero individual, control por lote y expedición de tanque (albarán de leche 6 pasos): calidad, analíticas, precio y MOFA.',
      icono: 'leche',
      archivo: 'manual/manual-control-lechero.html',
      color: '#2563eb',
    },
    {
      id: 'gastos',
      titulo: 'Gastos',
      descripcion: 'Control de costes analítico: categorías contables (alimentación, sanidad, electricidad, personal), imputación a rebaño/zona y rentabilidad.',
      icono: 'gastos',
      archivo: 'manual/manual-gastos.html',
      color: 'var(--c-warning)',
    },
    {
      id: 'compradores',
      titulo: 'Compradores — Gestión de Clientes',
      descripcion: 'Alta y gestión de compradores (cárnico, lácteo, híbrido), contratos, historial de ventas y entregas de leche. Cómo aparece en Venta Masiva y Albarán de Leche.',
      icono: 'compradores',
      archivo: 'manual/manual-compradores.html',
      color: 'var(--c-danger)',
    },
    {
      id: 'proveedores',
      titulo: 'Proveedores — Trazabilidad de Costes',
      descripcion: 'Alta y gestión de proveedores, categorías de suministro, asociación a gastos analíticos e historial de gasto por proveedor.',
      icono: 'proveedores',
      archivo: 'manual/manual-proveedores.html',
      color: 'var(--c-success)',
    },
    {
      id: 'transportistas',
      titulo: 'Transportistas — Bienestar en Transporte',
      descripcion: 'Alta de transportistas, tipos de vehículo, certificado de bienestar animal, uso en DIMOE de Venta Masiva e historial de expediciones.',
      icono: 'transportistas',
      archivo: 'manual/manual-transportistas.html',
      color: 'var(--c-info)',
    },
    {
      id: 'animales-rebanos',
      titulo: 'Animales y Rebaños — Gestión del Censo',
      descripcion: 'Estructura Finca→Zonas→Rebaños→Animales, alta de rebaño y animal, formato normativo del crotal (ES+12 dígitos), escáner, vinculación madre-cría y estados.',
      icono: 'animales',
      archivo: 'manual/manual-animales-rebanos.html',
      color: '#c9851f',
    },
    {
      id: 'zonas-sigpac',
      titulo: 'Importación de Zonas del SIGPAC',
      descripcion: 'Exporta el PDF oficial desde el Catastro (SIGPAC) e importa parcelas a la app: referencia catastral automática, superficie y localización.',
      icono: 'zonas',
      archivo: 'manual/manual-zonas.html',
      color: '#c9851f',
    },
    {
      id: 'contratos',
      titulo: 'Contratos — Acuerdos Comerciales',
      descripcion: 'Registro de contratos con compradores: tipos (carne/leche/mixto), vigencia, IVA, tabla de precios pactados y su integración en liquidaciones.',
      icono: 'contratos',
      archivo: 'manual/manual-contratos.html',
      color: 'var(--c-purple)',
    },
    {
      id: 'sanitarios',
      titulo: 'Sanitarios — Control de Tratamientos',
      descripcion: 'Registro de tratamientos veterinarios, tipos de medicamento, tiempos de espera para carne y leche, alertas de restricción y catálogo sanitario.',
      icono: 'sanidad',
      archivo: 'manual/manual-sanitarios.html',
      color: 'var(--c-danger)',
    },
    {
      id: 'reproduccion',
      titulo: 'Reproducción — Ciclo Reproductivo',
      descripcion: 'Ciclo reproductivo completo (celo→IA→diagnóstico→parto), genealogía, trazabilidad madre-cría, historial por animal e indicadores de fertilidad.',
      icono: 'reproduccion',
      archivo: 'manual/manual-reproduccion.html',
      color: 'var(--c-pink)',
    },
    {
      id: 'cuaderno-digital',
      titulo: 'Cuaderno Digital Ganadero (RD 787/2023)',
      descripcion: 'Generación del Cuaderno Digital de Explotación Ganadera: censo, movimientos, libro de tratamientos sanitarios y exportación oficial.',
      icono: 'contratos',
      archivo: 'manual/manual-cuaderno-digital.html',
      color: 'var(--c-success)',
    },
    {
      id: 'trazabilidad',
      titulo: 'Trazabilidad 360° de Animales',
      descripcion: 'Línea de tiempo cronológica con la vida completa del animal: nacimiento, pesajes, tratamientos, reproducción y venta final.',
      icono: 'trazabilidad',
      archivo: 'manual/manual-trazabilidad.html',
      color: 'var(--c-purple)',
    },
    {
      id: 'informes-analitica',
      titulo: 'Informes Premium e Inteligencia Analítica',
      descripcion: 'Inteligencia analítica para balances financieros (P y G, punto de equilibrio, PAC), rendimiento reproductivo, curvas de producción y exportaciones.',
      icono: 'grafico',
      archivo: 'manual/manual-informes-analitica.html',
      color: '#e0a83a',
    },
    {
      id: 'gestion-documental',
      titulo: 'Documentos de Transporte y Guías DIMOE',
      descripcion: 'Gestión y archivo oficial de documentos de movimiento de ganado, guías DIMOE y cadena alimentaria (ICA).',
      icono: 'documento',
      archivo: 'manual/manual-gestion-documental.html',
      color: 'var(--c-info)',
    },
    {
      id: 'herramientas',
      titulo: 'Herramientas, Agenda y Ajustes',
      descripcion: 'Configuración del sistema, copias de seguridad, importación RFID, Agenda y zonas/SIGPAC.',
      icono: 'libro',
      archivo: 'manual/manual-herramientas.html',
      color: 'var(--c-info)',
    },
    {
      id: 'soporte-ia',
      titulo: 'Soporte técnico con IA',
      descripcion: 'Licencia, creación y seguimiento de incidencias, respuestas automáticas e historial.',
      icono: 'libro',
      archivo: 'manual/manual-soporte-ia.html',
      color: 'var(--c-purple)',
    },
  ],

  async render() {
    const main = document.getElementById('app-content');
    main.innerHTML = `
      <div class="page-container">
        <div class="page-header">
          <h2 class="page-title"><span style="color:var(--c-purple); margin-right:6px;">|</span> ${Icons.libro()} MANUALES</h2>
          <p class="page-subtitle">Guías de usuario y ejemplos prácticos</p>
        </div>
        <section class="card-registro" style="--registro-color:var(--c-purple); padding:16px; margin-bottom:16px;" aria-label="Buscador de manuales">
          <label for="manuales-busqueda" style="display:block; font-weight:800; margin-bottom:8px;">Buscar dentro de los manuales</label>
          <input id="manuales-busqueda" type="search" class="form-input" placeholder="Ej.: documentos DIMOE, copia de seguridad, agenda" autocomplete="off">
          <p style="font-size:0.75rem; color:#aaa; margin:8px 0 0;">Busca por palabras en los títulos y el contenido. Los resultados abren el apartado correspondiente.</p>
          <div id="manuales-busqueda-estado" role="status" aria-live="polite" style="font-size:0.8rem; margin-top:10px;"></div>
          <div id="manuales-busqueda-resultados" class="flex flex-col gap-10" style="margin-top:8px;"></div>
        </section>
        <div id="manuales-list" class="flex flex-col gap-14 pb-20">
          ${this._renderLista()}
        </div>
        <div class="text-center text-gray text-xs mt-20" style="padding-bottom:30px;">
          Pulsa sobre un manual para leerlo.<br>
          Usa el botón PDF para generar una copia imprimible.
        </div>
      </div>`;

    const busqueda = main.querySelector('#manuales-busqueda');
    let temporizador;
    busqueda?.addEventListener('input', () => {
      clearTimeout(temporizador);
      temporizador = setTimeout(() => this._buscar(busqueda.value), 180);
    });
  },

  _normalizarBusqueda(texto) {
    return String(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  },

  _escHtml(texto) {
    return String(texto).replace(/[&<>"']/g, caracter => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[caracter]);
  },

  async _obtenerIndice() {
    if (!this._INDICE_PROMESA) {
      this._INDICE_PROMESA = Promise.all(this._MANUALES.map(async manual => {
        try {
          const respuesta = await fetch(manual.archivo);
          if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
          const html = await respuesta.text();
          const documento = new DOMParser().parseFromString(html, 'text/html');
          const selectores = 'h1,h2,h3,h4,h5,p,li,tr';
          let seccion = manual.titulo;
          return [...documento.querySelectorAll(selectores)].map(elemento => {
            const texto = elemento.textContent.replace(/\s+/g, ' ').trim();
            if (/^H[1-5]$/.test(elemento.tagName)) seccion = texto;
            if (texto.length < 18) return null;
            return { archivo: manual.archivo, titulo: manual.titulo, seccion, texto };
          }).filter(Boolean);
        } catch (error) {
          console.warn(`[Manuales] No se pudo indexar ${manual.archivo}`, error);
          return [];
        }
      })).then(secciones => secciones.flat());
    }
    return this._INDICE_PROMESA;
  },

  async _buscar(consulta) {
    const busquedaId = ++this._BUSQUEDA_ID;
    const estado = document.getElementById('manuales-busqueda-estado');
    const contenedor = document.getElementById('manuales-busqueda-resultados');
    const normalizada = this._normalizarBusqueda(consulta);
    this._ULTIMOS_RESULTADOS = [];
    if (!estado || !contenedor) return;
    contenedor.innerHTML = '';
    if (normalizada.length < 2) {
      estado.textContent = normalizada ? 'Escribe al menos dos caracteres.' : '';
      return;
    }

    estado.textContent = 'Buscando en los manuales…';
    const terminos = normalizada.split(/\s+/).filter(Boolean);
    const secciones = await this._obtenerIndice();
    if (busquedaId !== this._BUSQUEDA_ID) return;
    const resultados = secciones.map(seccion => {
      const texto = this._normalizarBusqueda(`${seccion.seccion} ${seccion.texto}`);
      const coincidencias = terminos.filter(termino => texto.includes(termino)).length;
      return { ...seccion, coincidencias };
    }).filter(resultado => resultado.coincidencias === terminos.length)
      .sort((a, b) => b.coincidencias - a.coincidencias)
      .slice(0, 30);

    this._ULTIMOS_RESULTADOS = resultados;
    estado.textContent = resultados.length
      ? `${resultados.length} resultado${resultados.length === 1 ? '' : 's'} encontrado${resultados.length === 1 ? '' : 's'}.`
      : 'No se encontraron coincidencias. Prueba con menos palabras o con otro término.';
    contenedor.innerHTML = resultados.map((resultado, indice) => `
      <button type="button" class="card-registro" data-manual-resultado="${indice}"
              style="--registro-color:var(--c-purple); padding:12px; text-align:left; cursor:pointer;">
        <strong>${this._escHtml(resultado.titulo)} · ${this._escHtml(resultado.seccion)}</strong>
        <span style="display:block; color:#bbb; font-size:0.78rem; margin-top:5px; line-height:1.4;">${this._escHtml(resultado.texto.slice(0, 220))}</span>
      </button>
    `).join('');
    contenedor.querySelectorAll('[data-manual-resultado]').forEach(boton => {
      boton.addEventListener('click', () => {
        const resultado = this._ULTIMOS_RESULTADOS[Number(boton.dataset.manualResultado)];
        if (resultado) this._abrirManual(resultado.archivo, resultado.titulo, resultado.texto);
      });
    });
  },

  /** Escapa un valor para interpolarlo entre comillas simples dentro de un atributo onclick. */
  _escAttr(valor) {
    return String(valor).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  },

  _renderLista() {
    return this._MANUALES.map(m => `
      <div class="card-registro manual-card" style="--registro-color: ${m.color}; padding:16px; cursor:pointer;"
           onclick="ManualesView._abrirManual('${m.archivo}', '${this._escAttr(m.titulo)}')">
        <div class="flex items-center gap-14">
          <span class="flex-shrink-0" style="width:32px; height:32px; color:${m.color}; display:flex; align-items:center; justify-content:center;">
            ${Icons[m.icono] ? Icons[m.icono]({ style: 'width:32px; height:32px;' }) : ''}
          </span>
          <div class="flex-1 min-w-0">
            <div style="font-weight:800; font-size:0.95rem; color:#fff; margin-bottom:4px;">${m.titulo}</div>
            <div style="font-size:0.78rem; color:#999; line-height:1.3;">${m.descripcion}</div>
          </div>
          <button class="btn btn-sm" style="flex-shrink:0; background:${m.color}; color:#fff; border:none; border-radius:8px; padding:8px 12px; font-size:0.7rem; font-weight:700;"
                  onclick="event.stopPropagation(); ManualPDF.exportar('${m.archivo}', '${this._escAttr(m.titulo)}')">
            ${Icons.exportar()} PDF
          </button>
        </div>
      </div>
    `).join('');
  },

  async _abrirManual(archivo, titulo, textoBuscado = '') {
    // Cargar el manual dentro de un overlay con iframe y botón de salir
    const overlay = document.createElement('div');
    overlay.id = 'manual-viewer-overlay';
    overlay.className = 'wizard-full-screen';
    overlay.style.cssText = `
      position:fixed; top:0; left:0; right:0; bottom:0; z-index:9999;
      background:#fff; display:flex; flex-direction:column;
    `;

    overlay.innerHTML = `
      <iframe id="manual-frame" src="${archivo}"
              style="flex:1; width:100%; border:none;"
              onerror="this.parentElement.innerHTML='<div style=\\'padding:40px;text-align:center;color:#999;\\'>Error al cargar el manual.</div>'">
      </iframe>
      <div style="display:flex; align-items:center; justify-content:space-between;
                  background:#1a1a2e; padding:8px 14px; padding-bottom:calc(8px + env(safe-area-inset-bottom)); flex-shrink:0; min-height:48px;
                  ">
        <span style="color:#fff; font-weight:800; font-size:0.85rem; display:flex; align-items:center; gap:8px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:70%;">
          <span style="color:#e0a83a; display:flex; align-items:center;">${Icons.libro()}</span>
          ${titulo || 'Manual'}
        </span>
        <button id="btn-cerrar-manual"
                style="background:rgba(255,255,255,0.15); border:none; color:#fff; font-size:0.85rem;
                       padding:8px 16px; border-radius:8px; cursor:pointer; font-weight:700;
                       display:flex; align-items:center; gap:6px; flex-shrink:0;">
          Volver ${Icons.siguiente()}
        </button>
      </div>
    `;

    const frame = overlay.querySelector('#manual-frame');
    if (textoBuscado) {
      frame.addEventListener('load', () => {
        const documento = frame.contentDocument;
        if (!documento) return;
        const objetivo = this._normalizarBusqueda(textoBuscado);
        const elemento = [...documento.querySelectorAll('h1,h2,h3,h4,h5,p,li,tr')]
          .find(candidato => this._normalizarBusqueda(candidato.textContent).includes(objetivo));
        if (elemento) {
          elemento.scrollIntoView({ block: 'center', behavior: 'smooth' });
          elemento.style.outline = '2px solid #a855f7';
          elemento.style.backgroundColor = 'rgba(168,85,247,0.12)';
        }
      }, { once: true });
    }
    document.body.appendChild(overlay);

    overlay.querySelector('#btn-cerrar-manual').onclick = () => {
      overlay.remove();
    };
  },
};

window.ManualesView = ManualesView;
