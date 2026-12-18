# Especificación: auditoría y actualización de manuales y base de conocimiento

**Estado:** propuesta aprobada para iniciar auditoría  
**Fecha:** 18 de diciembre de 2026  
**Alcance principal:** aplicación `LIVESTOCK-MANAGER` (Maestro Android/web) y su capa de presentación Piel ERP (Tauri), cuyos módulos y flujos funcionales deben documentarse de forma común cuando sean compartidos.

## Contexto y problema

El manual existente contiene documentación extensa, pero no garantiza una correspondencia completa y comprobable entre módulos, submódulos, rutas, pantallas, formularios, wizards, acciones y contenido visible en la aplicación actual. La experiencia comunicada con la respuesta automática sobre DIMOE demuestra además el riesgo de que el agente sugiera ubicaciones inexistentes o repita una ruta incorrecta.

La auditoría debe diferenciar tres activos: (1) manual de usuario, (2) índice/buscador del manual dentro de la aplicación y (3) base de conocimiento realmente consumida por el agente. No se debe inferir que actualizar uno actualiza los otros.

## Objetivos

1. Construir un inventario verificable de módulos, submódulos, rutas y pantallas a partir del código actual.
2. Comparar el inventario con el manual y clasificar cobertura, ausencia, desactualización, contradicción y contenido pendiente de validación visual.
3. Actualizar los manuales conservando una única descripción funcional para Android/web y Tauri cuando la diferencia sea solo de presentación; señalar explícitamente cualquier excepción real de plataforma.
4. Incorporar o proponer un buscador útil dentro del módulo de manuales, respetando la arquitectura existente y ofreciendo resultados navegables y accesibles.
5. Identificar con precisión las fuentes, formato, proceso de actualización y pruebas de la base de conocimiento consumida por soporte IA; proponer cómo mantenerla alineada con el manual y prevenir respuestas que inventen rutas.
6. Entregar un informe priorizado, trazable a evidencia, con verificación reproducible.

## Fuera de alcance

- Cambios en comportamiento funcional de negocio, permisos, licenciamiento o despliegue de la aplicación/Worker, salvo que sean imprescindibles y se aprueben en una fase posterior.
- Afirmar paridad entre Android y Tauri sin comprobarla. Compartir documentación es el objetivo; cada diferencia se documenta con evidencia.
- Presentar una respuesta del modelo o una coincidencia textual como prueba de que una pantalla existe.
- Considerar la base de conocimiento del agente como sustituto del manual completo.

## Método y evidencia

- Fuente de verdad de rutas y pantallas: código actual de navegación, registro de vistas, menús, componentes y wizards. La documentación y capturas previas son evidencia secundaria.
- Cada hallazgo incluirá módulo, ruta (si existe), archivo/línea o símbolo de código, documento/sección relacionada, categoría, severidad y acción recomendada.
- Etiquetas: **Correcto**, **Parcial**, **Ausente**, **Desactualizado**, **Contradictorio**, **No verificable sin ejecución visual**.
- La auditoría no marcará como verificados flujos que solo hayan sido inferidos estáticamente. Cuando la pantalla no pueda ejecutarse, quedará pendiente explícito.
- Las instrucciones de navegación del agente deben provenir de rutas documentadas y vigentes. Si no hay coincidencia fiable, el agente debe pedir aclaración o derivar al equipo, no improvisar una ruta.

## Criterios de aceptación

- Existe un inventario con cobertura de todos los módulos/submódulos descubiertos en el código y un estado de documentación para cada uno.
- Todos los hallazgos del informe son trazables a evidencia y distinguen observación, inferencia y validación visual.
- Los manuales actualizados describen ubicación, propósito, controles/campos, acciones, resultados, restricciones y rutas relevantes de cada pantalla dentro del alcance.
- Las diferencias reales de Android/Tauri se separan de las diferencias meramente visuales.
- El buscador (si se implementa en esta iniciativa) encuentra títulos y contenido, permite abrir la sección correcta, gestiona ausencia de resultados y es operable por teclado; se añade prueba automatizada.
- Se identifica la fuente efectiva de conocimiento del Worker/agente, su mecanismo de publicación/actualización y una prueba de consistencia entre contenido y rutas.
- No se despliega ni publica nada como parte de la auditoría documental sin aprobación explícita para ese paso.

## Entregables

1. Matriz de inventario y cobertura de módulos, rutas, pantallas y documentos.
2. Informe priorizado de brechas, contradicciones, riesgos y evidencia no verificable.
3. Manuales y enlaces/índice actualizados en los cambios aprobados.
4. Diseño/implementación del buscador, según viabilidad técnica y alcance aprobado.
5. Mapa de fuentes y flujo de publicación de la base de conocimiento del agente, más pruebas de coherencia.
6. Resumen de validación y lista de pendientes residuales.
