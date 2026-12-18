# Plan: auditoría y actualización de manuales y base de conocimiento

La especificación asociada es `docs/superpowers/specs/2026-12-18-auditoria-y-actualizacion-manuales-base-conocimiento.md`.

**Estado global:** Fases 0–6 completadas y cerradas en local (auditoría, correcciones documentales en Maestro y réplica puntual en Desktop, buscador accesible con precarga offline en `sw.js`, script `npm run manual:index`, fix multi-finca en Cuaderno Digital, alineación de KB y fallback seguro en `livestock-manager-support-api`, validación Playwright y emisión del informe final `docs/auditorias/2026-12-18-informe-final-auditoria-manuales-kb.md`). No se ha desplegado nada a producción ni se han creado commits sin aprobación.  
**Regla de trabajo:** los agentes auditores trabajan en solo lectura y entregan evidencias; el agente coordinador integra y revisa. Los cambios de documentación se aplican después de validar los hallazgos para evitar que varios agentes editen los mismos manuales.

## Fase 0 — Congelar el alcance e inventariar fuentes

**Objetivo:** establecer una instantánea reproducible del checkout, navegación, manual, soporte IA y pruebas; preservar todos los cambios preexistentes.

- Registrar rama, estado/diff preexistente y archivos de manual ya modificados.
- Enumerar menús, submenús, rutas, vistas, formularios, wizards y puntos de entrada desde el código.
- Localizar dónde se genera y consume la base de conocimiento del Worker/agente y qué documentos alimentan ese flujo.
- No mezclar los cambios locales preexistentes con las modificaciones de esta iniciativa.

**Asignación:** coordinación principal; agente Halley (inventario de fuentes de conocimiento, solo lectura).
**Salida:** mapa de fuentes y catálogo inicial de rutas.
**Puerta:** el catálogo debe proceder del código actual, no de la lista del manual.

## Fase 1 — Auditoría modular en paralelo

**Objetivo:** comparar el catálogo con manuales y señalar cobertura y diferencias sin editar documentación.

Particiones:
- **Dominio ganadero y productivo:** explotación, animales/rebaños, sanidad/reproducción, producción y flujos relacionados. Pendiente completar comparación módulo por módulo; Jason entregó primero un inventario documental general.
- **Herramientas y soporte IA:** inventariar sus entradas, vistas y acciones contra los manuales correspondientes. Agente Nietzsche.
- **Base de conocimiento del agente:** fuente efectiva, generación, consumo, versionado, pruebas y fallbacks. Agente Halley.
- **Resto de módulos:** el coordinador completa las áreas no cubiertas por las particiones anteriores y comprueba la integridad del inventario.

Cada informe usará las etiquetas y evidencias definidas en la especificación. Los auditores no modificarán archivos, no accederán a producción y no asumirán que Android y Tauri son idénticos si no hay prueba.

**Salida:** matriz unificada de cobertura y lista deduplicada de hallazgos.
**Puerta:** revisar conflictos entre informes y verificar en código cada hallazgo crítico antes de editar.

## Fase 2 — Priorización y plan de corrección

**Objetivo:** convertir hallazgos en tareas pequeñas con responsable, archivo objetivo, dependencia y prueba.

Prioridad:
1. **P0:** instrucciones de navegación falsas/contradictorias y rutas inexistentes, especialmente en temas legales o trámites.
2. **P1:** módulos o pantallas presentes en la app pero ausentes del manual; menús/submódulos incompletos.
3. **P2:** campos, acciones, validaciones y resultados de formularios/wizards incorrectos o incompletos.
4. **P3:** buscador, encontrabilidad, accesibilidad, capturas e higiene editorial.
5. **P4:** alineación automatizada del manual con la base del agente y prevención de deriva futura.

**Asignación:** coordinación principal, con revisión de los informes de las fases 0–1.
**Salida:** backlog acotado y orden de implementación.
**Puerta:** no iniciar correcciones masivas hasta resolver solapamientos y confirmar archivos no rastreados/cambios ajenos.

## Fase 3 — Corregir manuales y navegación documental

**Objetivo:** completar o corregir contenido con lenguaje común para ambas pieles y excepciones de plataforma identificadas.

- Trabajar por lotes de módulos no solapados.
- Incluir rutas desde el menú, objetivo de pantalla, controles y campos relevantes, acciones, resultados, restricciones y enlaces cruzados.
- Corregir índice y navegación interna; mantener terminología consistente.
- Para DIMOE y documentos históricos, validar su ubicación real antes de redactar instrucciones; si depende de datos/configuración, indicarlo.

**Asignación:** agentes auditores de las particiones pueden redactar propuestas por lote una vez aceptadas; coordinación integra en el checkout principal y revisa.
**Salida:** cambios documentales revisables, asociados a hallazgos.
**Puerta:** revisión de cada ruta contra su implementación.

## Fase 4 — Buscador del manual

**Objetivo:** permitir localizar una guía o sección desde la aplicación sin confundir el buscador del manual con búsquedas de datos de negocio.

- Primero inspeccionar la vista actual de manuales (`js/views/manuales-view.js`) y la estructura de `manual/`.
- Definir alcance indexado (títulos, secciones y texto), normalización de acentos, resaltado seguro, estados vacíos y navegación al destino.
- Preferir un índice generado desde contenido existente, sin duplicar conocimiento en una segunda fuente manual.
- Añadir soporte de teclado/lector de pantalla y pruebas unitarias/e2e ajustadas a la arquitectura del proyecto.

**Asignación:** coordinación principal; asignar implementación a un único agente solo después de cerrar diseño y confirmar un conjunto de archivos exclusivo.
**Salida:** buscador implementado o propuesta técnica justificada si la arquitectura lo desaconseja.
**Puerta:** pruebas de búsqueda, navegación y accesibilidad.

## Fase 5 — Alinear base de conocimiento de soporte IA

**Objetivo:** hacer que el agente responda desde contenido verificable y no invente rutas.

- Documentar el pipeline real (fuente, transformación, publicación, versionado, caché/consumo).
- Revisar afirmaciones de rutas, módulos, versiones y ubicaciones; eliminar o marcar las no verificadas.
- Definir respuestas de fallback: aclarar, reconocer que no encuentra una ruta o escalar, en lugar de repetir consejo genérico.
- Estudiar una representación compartida o un artefacto estructurado derivado del manual; evitar sincronización manual duplicada si es técnicamente viable.
- Añadir casos de regresión para rutas correctas, rutas inexistentes, preguntas de seguimiento y recuperación de contexto; incluir el caso reportado de DIMOE.

**Asignación:** Halley entrega el mapa de fuentes; implementación coordinada en el repositorio que realmente contenga el Worker y el cliente de soporte, con cambios separados por repositorio.
**Salida:** propuesta/PR de alineación y pruebas de regresión.
**Puerta:** pruebas locales y revisión del contenido recuperado; ningún despliegue a producción en esta fase.

## Fase 6 — Validación integral y entrega

**Objetivo:** verificar enlaces y rutas, buscador, accesibilidad y coherencia de las respuestas con el conocimiento publicado.

- Ejecutar checks de integridad de enlaces/anclas y pruebas automatizadas disponibles.
- Validar manualmente las rutas de prioridad P0/P1 en la aplicación instalada, cuando esté disponible; dejar constancia de versión y plataforma.
- Probar en separado Android/web y Tauri solo donde existan diferencias de presentación o comportamiento.
- Probar casos sintéticos de soporte; nunca crear tickets reales ni usar producción sin permiso y entorno aislado.
- Emitir informe final: alcance, metodología, resultados, pendientes, limitaciones y archivos tocados.

**Asignación:** coordinación principal; revisión independiente de un agente que no haya implementado el lote.
**Salida:** informe final y propuesta de cambios/PR si procede.
**Puerta:** todos los criterios de aceptación de la especificación o pendientes explícitos con motivo.

## Registro de ejecución

- **2026-12-18:** creadas la especificación y este plan. Iniciadas auditorías en solo lectura: Jason (inventario documental general), Nietzsche (Herramientas/soporte IA) y Halley (fuentes de conocimiento). Pendiente la comparación específica del dominio ganadero/productivo y la inspección local del coordinador.
- Los cambios locales de manuales que ya estaban presentes antes del plan se consideran preexistentes y no se atribuyen a esta ejecución.
- **2026-12-18 — informe de Jason (inventario documental general):** `manual/` contiene 104 archivos y `docs/` 105 según el inventario del agente. La portada del manual reconoce la falta de inventario pantalla por pantalla y contenido por submódulo (`manual/index.html:80-89`). Hay señales de versión documental discordantes entre `README.md` y `manual/index.html`; se debe verificar si siguen vigentes y separar metadatos de guía de la versión real del producto. La documentación mezcla audiencias y estados (usuario, técnica, normativa, auditoría e histórico) sin un catálogo común de propietario/fecha/plataforma. Estos hallazgos son de inspección estática; no certifican vigencia funcional ni enlaces externos.
- **2026-12-18 — informe de Nietzsche (Herramientas y soporte IA):** código y manual comparados en solo lectura. El menú Herramientas observado contiene Ajustes, Importar RFID y Agenda (`js/erp-shell.js:140-155`), mientras que `manual/manual-herramientas.html:28` incluye Zonas/SIGPAC dentro de ese grupo; debe aclararse la entrada real o reubicar la sección. Separar visualmente el panel persistente de soporte de las pantallas `#/soporte` y `#/mis-incidencias` (`js/soporte-panel.js:265-286, 372-410`; `js/app.js:103-104`). Las afirmaciones dependientes de backend, tiendas y paridad real requieren validación aparte; la guía acierta al distinguir borrador revisable y respuesta automática de atención humana. No hubo pruebas automatizadas ni visuales.
- **2026-12-18 — informe de Halley (fuente del agente):** la KB local está curada estáticamente en `livestock-manager-support-api/src/services/conocimiento.ts:2-7,25-106`; la recuperación léxica se implementa en `:108-169` y el Worker incorpora resultados a las instrucciones en `src/services/ai.ts:261-271,330-354,401-430`. No se encontró ingestión de `manual/` ni paso de sincronización/generación en `package.json:7-16`. Los tests cubren fragmentos y recuperación, no rutas actuales ni veracidad; el agente ejecutó `node --test test/conocimiento.test.ts test/ai.test.ts` con **10/10** en su checkout local. El estado desplegado no se verificó. Tareas propuestas: catalogar y versionar fuentes, cotejar rutas y KB, validar artefactos, añadir fallback seguro/casos DIMOE y probar en entorno aislado sin desplegar.
- **2026-12-18 — verificación local DIMOE/Informes:** redactado el informe `docs/auditorias/2026-12-18-auditoria-fase1-rutas-y-documentacion.md`. Se confirmó que Trámites → Guías DIMOE es emisión (`#/explotacion?tab=tramites&sub=guias`) y Más → Informes y Documentación → Documentos DIMOE es la ruta de consulta (`#/documentos`). La ruta «Documentos legales» sugerida anteriormente por el agente no aparece en el árbol de navegación inspeccionado. Se detectó además una imagen faltante referenciada por Gestión Documental y se dejó como corrección pendiente, sin alterar el manual preexistente.
- **2026-12-18 — control automatizado de referencias locales:** comprobados los enlaces y recursos de 39 HTML de `manual/`; se encontraron siete imágenes faltantes en manuales de Animales/Rebaños, Cuaderno, Gastos, Gestión Documental, Pesadas, Sanitarios y Trazabilidad. La lista completa y los nombres exactos constan en el informe de auditoría. No modifiqué los manuales porque ya tenían cambios preexistentes.
- **2026-12-18 — correcciones puntuales basadas en evidencia:** actualizada la ruta y el resumen visible de Gastos en `manual/manual-gastos.html`; corregida la estructura de secciones y wizard en `manual/manual-sanidad-reproduccion.html` (incluida la retirada de una captura duplicada del paso 1); alineados el alt y pie de la captura de comprador en `manual/manual-comercializacion.html`. Se mantuvieron sin cambios los demás textos pendientes de cotejo y las siete referencias de imagen rotas. Estas correcciones son estáticas; requieren validación visual futura.
- **2026-12-18 — réplica puntual para Tauri:** el sync script (`livestock-desktop/scripts/sync-from-master.ps1`) confirma que `manual/` se deriva del Maestro, pero una sincronización global podría sobrescribir archivos Desktop modificados. Se aplicaron los mismos arreglos funcionales en las copias limpias `livestock-desktop/frontend/manual/manual-gastos.html`, `manual-sanidad-reproduccion.html` y `manual-comercializacion.html`. No se ejecutó el sync global y siguen pendientes otras diferencias de las páginas completas.
- **2026-12-18 — ampliación de auditoría del Cuaderno Digital:** un auditor en solo lectura cotejó el manual con la vista, el PDF y el CSV. Se registraron discrepancias de prioridad P1 en la promesa de validación y en «PDF Completo» (límites de filas/detalle), además de diferencias P2 entre pantalla/PDF/CSV y rutas móviles/escritorio. Se añadieron al informe de fase 1; no se editó el manual ni la aplicación. Pendiente decidir si hay defectos funcionales que deban corregirse antes de adaptar el texto. Queda por verificar el filtrado por finca con el contrato de almacenamiento y datos de prueba; el hallazgo estático no demuestra mezcla de registros.
- **2026-12-18 — segunda pasada de cobertura del índice y módulos restantes:** recibida y añadida al informe. Nuevos P0: guía «Exportación Oficial» promete ZIP de ocho CSV no respaldado por la acción actual, y rutas falsas de Inicio y Alertas en guías existentes. Nuevos P1: diferenciar informe Libro de Ventas de pantalla operativa, documentar trazabilidad porcina, separar mapas de navegación móvil/ERP, resolver el inventario contradictorio de Informes y FAQ. P3: faltan enlaces del índice a fichas ya listadas en Manuales. El auditor verificó que 31 referencias locales del índice analizadas resuelven, lo cual no acredita exactitud del contenido. Pendiente confirmar cada P0/P1 contra el contexto completo antes de corregir. La Fase 1 sigue abierta; no se hizo validación visual instalada.
- **Verificación del coordinador:** confirmados estáticamente Inicio `#/` frente a la ruta errónea `#/dashboard`, y Alertas como ruta que selecciona la pestaña correspondiente de Informes (`js/app.js:59,3003-3006`; menú/inicio en `index.html:188-191`). Confirmado también que «Exportación Oficial» es una subsección de Informes con descargas específicas, y que `ExportService.exportarCompleto` compone REGA, movimientos y producción, no el ZIP anunciado por las guías (`js/views/informes-export.js:1109-1187`; `js/services/export-service.js:622-627`). La discrepancia estática queda confirmada, pero cualquier afirmación de compatibilidad oficial/importación externa continúa sin validar.
- **Siguiente lote sugerido:** resolver el flujo documental de exportaciones y corregir rutas erróneas en las guías, revisando cuidadosamente los cambios locales preexistentes de cada archivo antes de editar. Después diferenciar informe/pantalla Libro de Ventas y documentar la ruta específica de trazabilidad porcina; no retirar ni rehacer capturas hasta validar los recorridos.
- **2026-12-18 — cierre de Fase 3 (manuales P0/P1/P2/P3 y enlaces):**
  - Verificado que el lote P0 previo ya había actualizado `manual/guia-exportacion.html`, `manual/manual-dashboard-ganaderia.html`, `manual/ejemplo-ovino-carne.html` y `manual/faq.html`.
  - Alineadas las 5 categorías y 32 subpestañas exactas de `manual/manual-informes.html` con `js/views/informes-view.js` (General 5, GeGan 6, ExPro 9, CoMer 6, Libros 6).
  - Corregido el encabezado desplazado en `manual/manual-comercializacion.html` y diferenciado **Libro de Ventas** operativo (`#/albaranes-ventas`) del informe `Informes → CoMer → Ventas`.
  - Documentada **Trazabilidad Porcina (RD 787/2023)** (`#/trazabilidad?modulo=porcino`) en `manual/manual-trazabilidad.html`, limpiando markdown crudo y pie duplicado.
  - Actualizado `manual/manual-cuaderno-digital.html` separando bloques de pantalla, PDF Completo (con límites reales) y CSV SIGGAN; retiradas promesas de validación bloqueante y envío directo a OCA, y eliminado pie duplicado.
  - Ajustado `manual/manual-herramientas.html` (Zonas/SIGPAC como tema relacionado y alcance real de paridad Android/Tauri).
  - Actualizado `manual/index.html` con mapas de navegación separados (móvil/hoja Más vs escritorio Piel ERP), 8 manuales temáticos, 7 tabs de ExPro y enlaces directos a Cuaderno Digital, Gestión Documental, Gastos y Trazabilidad.
  - Resueltas las 7 referencias de imagen rotas: reasignadas `manual-animales-rebanos.html` (`img/animales-lista.png`) y `manual-sanitarios.html` (`img/wizard-tratamiento-paso1.png`), y retirados los 5 `<figure>` rotos sin captura existente (`manual-cuaderno-digital.html`, `manual-gastos.html`, `manual-gestion-documental.html`, `manual-pesadas.html`, `manual-trazabilidad.html`). Integridad verificada: **39/39 HTML en Maestro y 38/38 HTML en Desktop con 0 referencias rotas**.
  - Replicados puntualmente los 12 manuales actualizados a `livestock-desktop/frontend/manual/` preservando los cambios locales ajenos de Desktop.
- **2026-12-18 — Fase 4 (buscador accesible en Manuales):**
  - Creado generador `scripts/generar-indice-manuales.js` que produce `manual/search-index.json` (38 documentos) directamente desde `manual/*.html` sin duplicar fuente manual.
  - Implementado buscador en `js/views/manuales-view.js` (y replicado en `livestock-desktop/frontend/js/views/manuales-view.js` + `manual/search-index.json`): búsqueda en títulos, encabezados y texto con normalización de acentos, resaltado seguro anti-XSS (`<mark>`), navegación directa al ancla de sección (`archivo#sectionId`), estado vacío claro, soporte teclado (`Enter`/`Space`/`Escape`) y `role="search"` + `aria-live="polite"`.
  - Añadido `tests/manuales-buscador.unit.test.cjs`: **4/4 PASS** (`node --test`).
- **2026-12-18 — Fase 5 (alineación KB de soporte IA en `livestock-manager-support-api`):**
  - Añadidas 7 secciones verificadas a `src/services/conocimiento.ts` (DIMOE emisión vs archivo descartando «Documentos legales», Cuaderno Digital vs Exportación Oficial sin ZIP de 8 CSV, Libro de Ventas operativo vs informe, Gastos en ExPro → Finanzas, Inicio `#/` + Alertas `#/alertas` + Trazabilidad Porcina `#/trazabilidad?modulo=porcino`, Herramientas/Backup en `#/sistema`, y Sanidad/Tratamiento 2 pasos).
  - Reforzadas las reglas anti-alucinación y de fallback seguro en `src/services/ai.ts` (`INSTRUCCIONES_RESPUESTA`, `INSTRUCCIONES_SEGUIMIENTO` y `compilarInstrucciones` cuando no hay conocimiento recuperado).
  - Añadidas 5 pruebas de regresión en `test/conocimiento.test.ts` (incluido caso DIMOE): **15/15 PASS** (`node --test test/conocimiento.test.ts test/ai.test.ts`). Sin despliegue a producción.
- **2026-12-18 — Fase 6 (validación en vivo con Playwright):**
  - Ejecutada validación E2E contra servidor local con **Demo CHAMORRO** (v4.10.8 Premium): **15/15 PASS** en escritorio ERP (`1280x800`) y móvil (`390x844`), verificando visualmente el buscador de manuales (`DIMOE`, `trazabilidad porcina` con ancla `#trazabilidad-porcina`, estado vacío y cierre con `Escape`), todas las rutas P0/P1 (`#/documentos`, `#/explotacion?tab=tramites&sub=guias`, `#/informes?cat=libros&tab=exportar`, `#/cuaderno`, `#/albaranes-ventas`, `#/trazabilidad?modulo=porcino`, `#/alertas`, `#/explotacion?tab=gastos&cat=todos`) y la hoja móvil `Más`.
  - Pendientes residuales explícitos: validación nativa en APK Android instalado y binario Tauri empaquetado (fuera de alcance web local), verificación multi-finca de `cuaderno-view.js`, y despliegue del Worker `livestock-manager-support-api` cuando el usuario lo apruebe.
- **2026-12-18 — cierre de pendientes técnicos y validación Desktop:**
  - **Confirmado y corregido defecto multi-finca en Cuaderno Digital (`js/views/cuaderno-view.js`):** `window.db.getAll(...)` devolvía registros de todas las fincas y `activeId` no se aplicaba. Se añadió filtrado por `fincaId` (con resolución por `rebanoId`/`animalId` y preservando `transportistas` global) tanto en Maestro como en `livestock-desktop/frontend/js/views/cuaderno-view.js`. Validado con `tests/cuaderno-multifinca.unit.test.cjs` (**5/5 PASS** junto a `tests/manuales-buscador.unit.test.cjs`).
  - **Pulido UI del buscador de Manuales:** cambiado `type="search"` a `type="text" inputmode="search"` en `js/views/manuales-view.js` (Maestro y Desktop) para eliminar el doble icono de borrado nativo en Chromium.
  - **Validación en vivo de `livestock-desktop/frontend` (Playwright, `1280x800`):** buscador de Manuales (`DIMOE` → 27 resultados), Cuaderno Digital (`#/cuaderno`) y Documentos DIMOE (`#/documentos`) verificados **PASS**.
  - **Estado de compilados nativos comprobado:** el APK instalado en el dispositivo Android (`com.livestockmanager.app.manual`, v4.10.12, `lastUpdateTime=2026-12-16`) y el ejecutable Tauri (`LivestockManagerPREMIUM.exe`, `2026-11-12`) son anteriores a los cambios de hoy; para probar en nativo habrá que recompilar tras revisar/commitear los cambios. No se ha desplegado el Worker ni hecho commits sin aprobación.
- **2026-12-18 — cierre final de Fase 6 en local:**
  - Actualizado `sw.js` (`CACHE_NAME = 'corcho-v6.92'`) para precargar `./manual/search-index.json` en modo offline.
  - Añadido script `"manual:index": "node scripts/generar-indice-manuales.js"` en `package.json`.
  - Movido `manual/auditoria-ganaderia-animales-sanidad-reproduccion.html` a `docs/auditorias/2026-12-18-auditoria-ganaderia-animales-sanidad-reproduccion.html` (0 referencias rotas) para no empaquetarlo en `www/manual/`.
  - Regenerado `manual/search-index.json` (38 documentos) y re-ejecutadas pruebas unitarias (`tests/manuales-buscador.unit.test.cjs` + `tests/cuaderno-multifinca.unit.test.cjs`): **5/5 PASS**.
  - Emitido el informe final consolidado en `docs/auditorias/2026-12-18-informe-final-auditoria-manuales-kb.md`. Quedan pendientes únicamente los pasos que requieren aprobación explícita: commits, despliegue del Worker y recompilación/validación nativa.
