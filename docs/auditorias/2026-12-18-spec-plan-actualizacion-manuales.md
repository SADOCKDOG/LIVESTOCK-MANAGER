# Especificación y plan de actualización integral de manuales

**Fecha:** 18 de diciembre de 2026  
**Base de trabajo:** PR #219, rama `codex/manuales-audit-2026-12-18`  
**Estado:** plan aprobado para ejecución; alcance documental, sin despliegues ni publicación.

## 1. Objetivo

Completar una auditoría verificable de los manuales de LIVESTOCK-MANAGER para que describan la navegación, pantallas, pestañas, formularios, asistentes, controles, estados y acciones que existen en el código mantenido por Maestro Android y reutilizado/adaptado por la piel ERP Tauri. La documentación debe ayudar a localizar funciones y responder preguntas de soporte sin inventar rutas ni comportamientos.

La auditoría distingue entre:

- **Verificado en código:** fuente, ruta, condición o control identificado y contrastado.
- **Verificado visualmente:** observado en una versión concreta de Android o Tauri/WebView2, con versión y evidencia.
- **Histórico/no confirmado:** captura o texto cuya vigencia no se ha probado.
- **Pendiente:** discrepancia, ruta, control o comportamiento aún no inspeccionado.

La lectura del código no se presentará como prueba visual, reglamentaria, de producción o de publicación.

## 2. Alcance

Incluye todos los manuales HTML de `manual/`, sus rutas y referencias cruzadas, las imágenes/capturas incluidas y el buscador local de manuales. Las fuentes principales son los catálogos de navegación, vistas y wizards actuales de `js/`, los puntos de entrada de `index.html` y, para la navegación ERP, `js/erp-shell.js`.

Se auditará compatibilidad funcional de la documentación entre Maestro Android y Tauri. Se documentarán las diferencias comprobables de navegación, presentación e integración nativa, sin asumir equivalencia visual ni alterar las capacidades de una aplicación.

Fuera de alcance: cambios funcionales del producto, cambios en Worker/IA, migraciones de datos, consejos normativos no sustentados, publicación en tiendas, despliegues, fusión de PR y producción de nuevas capturas sin versión ejecutable identificada.

## 3. Criterios de aceptación

1. Cada ruta documentada existe en el catálogo/router vigente o queda marcada explícitamente como ruta indirecta/contextual.
2. Los nombres, orden y número de módulos/submódulos coinciden con la fuente actual; se anotan por separado las diferencias de navegación Android/Tauri.
3. Las afirmaciones de pantallas, formularios, asistentes, validaciones, permisos/condiciones, límites de registros, acciones y resultados se vinculan con código identificable o se retiran/etiquetan como no verificadas.
4. No se afirman bloqueos, cumplimiento legal, umbrales autonómicos, cálculos, exportaciones, datos de ejemplo ni resultados que no estén demostrados por las fuentes auditadas.
5. Cada captura se clasifica como actual verificada, histórica o pendiente de reemplazo. No se crea evidencia visual ficticia.
6. El informe central consolida hallazgos, cambios, fuentes, estado por manual y pendientes residuales.
7. El buscador local sigue indexando texto útil, tolera tildes y no interpreta contenido del manual como HTML ejecutable.
8. Se ejecutan las pruebas pertinentes, build y `git diff --check`; la revisión final inspecciona el diff completo y deja claros los límites de validación.

## 4. Fases y dependencias

### Fase 0 — Inventario y reglas de auditoría

- **Responsable:** agente coordinador.
- Congelar el estado de la rama/PR y preservar cambios ajenos.
- Enumerar manuales, módulos, rutas, capturas, fuentes y pruebas existentes.
- Aplicar las etiquetas de evidencia de esta especificación.
- **Salida:** matriz inicial manual → área → estado → fuente.
- **Puerta:** no iniciar ediciones paralelas hasta asignar archivos sin solapamiento.

### Fase 1 — Contraste estático por dominios y correcciones documentales

Trabajo paralelo sobre conjuntos de archivos disjuntos. Por cada manual: cotejar rutas/catálogos, vistas, formularios/wizards, acciones/validaciones, capturas y enlaces; corregir solo discrepancias demostrables; añadir a la matriz los casos pendientes. Los agentes no modifican código funcional, datos, configuración de publicación ni archivos de otros dominios.

Asignaciones activas:

| Agente | Dominio y archivos asignados | Entrega |
|---|---|---|
| Pasteur (`01a287ad-6d6d-78d1-b2df-9b72aebe0dd8`) | `manual/manual-explotacion-produccion.html`; fuentes `js/views/explotacion*`, `js/views/silos-view.js`, `js/views/wizards/*` relevantes | Corregir discrepancias demostrables fuera de lo ya revisado y listar controles/capturas pendientes. |
| Epicurus (`01a287ad-e8f6-7812-b4f4-df3786ff0773`) | Manuales de animales/rebaños, pesadas, reproducción, sanidad/reproducción, control lechero, sanitarios y trazabilidad | Contrastar rutas, acciones, formularios y condiciones; corregir solamente sus manuales asignados. |
| Linnaeus (`01a287ae-3708-7e73-b609-ae1bfd6ab2be`) | Manuales de herramientas, soporte IA, gestión documental, configuración/documentos, cuaderno digital y zonas | Contrastar código y contenido; diferenciar funciones documentadas de pruebas de backend/licencia no realizadas. |
| Carson (`01a287ae-ff3e-7632-a49c-36e452cc0efd`) | Manuales de comercialización, compradores, proveedores, transportistas y contratos | Contrastar navegación, wizards, formularios, estado y salidas; marcar evidencia histórica y pendientes. |
| Coordinador | `manual/index.html`, `manual/manual-dashboard-ganaderia.html`, `manual/manual-informes.html`, `manual/manual-informes-analitica.html`, buscador e informe de auditoría | Auditar cobertura restante, enlaces, catálogo y criterios compartidos; integrar resultados. |

- **Puerta:** revisión de cada diff por el coordinador; discrepancias sin fuente quedan pendientes, no se incorporan como hechos.

### Fase 2 — Cobertura, consistencia y navegación de la base documental

- **Responsable:** coordinador, con hallazgos de Fase 1.
- Completar matriz global y verificar que cada módulo del catálogo tiene manual/ruta o una ausencia explícita.
- Comprobar índice, migas, enlaces anterior/siguiente, anchors, capturas referenciadas y buscador.
- Reconciliar vocabulario de nombres de pantallas entre los manuales y fuentes.
- **Salida:** matriz de cobertura y lista priorizada de huecos.
- **Puerta:** no declarar base coherente si quedan rutas principales sin propietario documental.

### Fase 3 — Validación visual en clientes

- **Responsables:** coordinador y agente de QA cuando exista sesión/versiones disponibles.
- Registrar versiones/commit instalados y comprobar rutas representativas y las capturas candidatas en Maestro Android y Tauri/WebView2.
- Cubrir navegación común, diferencias de shell, estados sin datos, controles de formularios y accesos de soporte.
- No sustituir pruebas por capturas históricas ni por build.
- **Salida:** evidencias etiquetadas por cliente/versión y lista de capturas a actualizar.
- **Dependencia:** disponer de ambos clientes ejecutables y accesibles; si no, documentar exactamente el bloqueo.

### Fase 4 — QA documental e integración

- **Responsable:** coordinador.
- Ejecutar pruebas de búsqueda/manuales, validaciones de enlaces disponibles, `npm run build` y `git diff --check`.
- Revisar terminología, accesibilidad básica de imágenes/enlaces y afirmaciones de evidencia.
- Consolidar informe final: verificado, corregido, histórico, pendiente y no verificable.
- Integrar commits de dominios a la rama de PR #219 y actualizar su descripción/checklist.
- **Salida:** PR lista para revisión del usuario; sin merge, despliegue o publicación automática.

## 5. Protocolo para subagentes

- Trabajar únicamente en los archivos enumerados en su asignación; los límites de escritura son disjuntos.
- Antes de editar, revisar estado del worktree, instrucciones aplicables y evidencia ya anotada en el informe.
- No sobrescribir trabajo previo ni “modernizar” texto fuera de alcance.
- Citar en el informe del agente rutas de archivo y símbolos/fragmentos verificables.
- Para cada corrección, reportar afirmación anterior, evidencia del código, modificación y prueba pendiente.
- No borrar capturas ni reemplazarlas por ilustraciones; clasificarlas como históricas hasta validación visual.
- Devolver el diff/commit, archivos tocados, pruebas ejecutadas y bloqueos al coordinador para revisión e integración.

## 6. Riesgos y límites conocidos al iniciar

- Ya se contrastaron catálogos/rutas y partes de ExPro, Informes, CoMer, Herramientas y Soporte IA; el informe `2026-12-18-auditoria-navegacion-ganaderia.html` contiene el alcance y las limitaciones previas.
- ExPro Láctea y algunas capturas se corrigieron recientemente, pero todavía faltan revisión detallada de wizards, gráficos y prueba visual en las dos pieles.
- Catálogo correcto no implica que todos los párrafos de contenido, valores, umbrales, exportaciones o ejemplos de datos estén actualizados.
- Un mismo código compartido no garantiza idéntica presentación, shell o integración entre Android y Tauri.
- Las respuestas de soporte/IA requieren una validación de conocimiento independiente; esta especificación no autoriza desplegar ni probar contra producción.

### Backlog identificado al iniciar

1. **ExPro/Láctea:** revisar formularios de tanque, analítica, albarán y movimiento de balance; confirmar los cinco gráficos y los datos/selector de cada uno; no confundir campos del modelo con controles visibles.
2. **ExPro/Silos y Producción:** cotejar telemetría, estados, alertas, acciones, condiciones de disponibilidad y capturas contra `silos-view.js` y renderizadores actuales.
3. **ExPro/Trámites e integración:** separar emisión de guías, archivo DIMOE y rutas Infolac/SIGGAN/BADIGEX; revisar campos y resultados descritos sin convertir etiquetas del código en promesas de integración real.
4. **Informes:** aunque se actualizó el catálogo de cinco categorías/32 pestañas, auditar cada descripción de informes, filtros, métricas, gráficos, exportaciones, datos demo y capturas que quedó expresamente pendiente.
5. **Ganadería y operación:** contrastar tabs, pantallas y controles de los manuales de animales/rebaños, pesadas, reproducción, sanidad/sanitarios, trazabilidad, zonas y cuaderno digital.
6. **Administración y archivos:** contrastar Herramientas, configuración y documentos, gestión documental, manuales y buscador; revisar accesos diferentes por shell y estados vacíos/errores.
7. **Comercial:** completar revisión de Comercialización y manuales de compradores, proveedores, transportistas y contratos: filtros, wizards, botones, validaciones, permisos y salidas generadas.
8. **Soporte con IA:** cotejar las instrucciones que ve el usuario y el contrato de soporte con el código disponible; separar lo que puede responder la base documental de lo que depende del Worker, licencia, red o un despliegue no verificado.
9. **Capturas y coherencia final:** inventariar todas las imágenes por manual; validar visualmente las candidatas o dejarlas marcadas como históricas; cruzar rutas, títulos, enlaces, anchors e índice.
10. **Temas heredados retirados del manual de configuración:** revisión detallada del alta/edición de fincas y límites por plan, subexplotaciones SIGGAN/BADIGEX, patrimonio/ICA, y guía/datos demo CHAMORRO. Las guías antiguas enlazadas se mantienen como históricas hasta que sus afirmaciones sean cotejadas; no se consideran cobertura actual.

## 7. Definition of done

La iniciativa queda lista para revisión cuando todas las fases estén cerradas o sus bloqueos estén aceptados explícitamente; cada manual tenga estado en la matriz; las afirmaciones no verificadas estén corregidas o claramente etiquetadas; las pruebas documentales pasen; el informe final permita auditar cada decisión; y la PR no incluya cambios de producto o de publicación no solicitados.

## 8. Registro de ejecución

| Fase | Estado | Evidencia / próximo paso |
|---|---|---|
| 0 — Inventario y reglas | Completada | Spec, alcance y límites establecidos; enlaces HTML del índice revisados (21 referencias, 18 destinos únicos, ninguno inexistente). |
| 1 — Contraste por dominios | Pasada prioritaria terminada; auditoría exhaustiva pendiente | ExPro, Operaciones animales, Administración y Comercial corrigieron discrepancias prioritarias. Coordinador revisó los diffs, reparó un enlace interno roto y añadió cobertura pendiente explícita. Los agentes reportan pendientes; no equivale a auditar exhaustivamente cada frase ni a validar visualmente. |
| 2 — Cobertura y consistencia | En curso | Se comprobó que los 38 HTML del directorio manual no tienen enlaces locales a HTML/anchors rotos. Falta terminar Informes/dashboard y generar matriz final de cobertura por funcionalidad. |
| 3 — Validación visual | Pendiente de acceso/versiones | Probar Maestro Android y Tauri/WebView2; si no se dispone de cliente/versión, conservar el bloqueo como no verificado. |
| 4 — QA e integración | QA documental inicial ejecutado; integración pendiente | `npm run build`, `node --check js/views/manuales-view.js`, pruebas de manuales (3/3), revisión local de enlaces y `git diff --check` pasan. Falta revisión final del diff, actualizar la PR y registrar cualquier limitación restante. |

### Entregas recibidas de Fase 1

- **ExPro — Pasteur:** discrepancias sobre los asistentes lácteos, tipos de movimiento Letra Q, interpretación sanitaria, Silos, Producción y afirmaciones normativas. Pendientes: campos/validaciones completos, gráficos, trámites externos y validación visual.
- **Operaciones animales — Epicurus:** correcciones prioritarias en animales/rebaños, pesadas, reproducción, sanidad, control lechero y trazabilidad. Pendientes: afirmaciones extensas de Sanidad/normativa, validación de wizards y capturas.
- **Administración — Linnaeus:** correcciones de ruta DIMOE, Cuaderno Digital, Zonas, Configuración, Herramientas y Soporte IA. Pendientes: licencia/Worker, portal catastral, casos límite de importación y validación visual.
- **Comercial — Carson:** correcciones en contratos, transportistas, comercialización y capturas de proveedores; Compradores se revisó sin discrepancia evidente. Pendientes: filtros/acciones/formularios completos, datos demo y normativa.

La revisión del coordinador confirmó además que la poda de `manual-configuracion-documentos.html` había dejado huecos: fincas/límites por plan, subexplotaciones, Patrimonio/ICA y demo CHAMORRO se exponen ahora como pendientes con sus guías heredadas etiquetadas, no como contenido vigente. Ningún agente hizo commit, push, despliegue o publicación.
