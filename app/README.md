# Centro de Mando — App (MVP Módulos 1–3)

App web responsiva (React + Vite + TypeScript + Tailwind + Recharts) con los 3 módulos del MVP:
Resumen ejecutivo, Ventas & BI por categoría, y Tráfico & conversión (Vemco).

## Correr en local

```bash
cd centro-de-mando/app
npm install
npm run dev
```
Abrir en el navegador: **http://localhost:5173**
(Mobile-first: se ve igual de bien en el celular — probalo angostando la ventana.)

## Build de producción
```bash
npm run build      # genera dist/
npm run preview    # sirve el build para probar
```

## Estado de los datos
- **Tráfico (Módulo 3):** visitantes **reales** traídos de la API de Vemco
  (semanas 01–07 jun y 25–31 may 2026). Ver `../VEMCO-API.md`.
- **Resumen (Módulo 1):** ventas/tickets **modelados** sobre los visitantes reales
  (conversión y ticket promedio plausibles por sucursal) hasta conectar el sistema de gestión.
- **Categorías (Módulo 2):** datos de **ejemplo** hasta cargar la planilla BI real.

Toda la lógica de negocio (conversión con "sin dato", semáforos, agregados lun–dom) vive en
`src/data/api.ts`. Hoy lee de `src/data/vemco.json`; mañana esas mismas funciones se
reimplementan contra Supabase **sin tocar los componentes**.

## Estructura
```
src/
  data/
    types.ts        tipos del dominio
    api.ts          capa de datos + reglas de negocio (única fuente a migrar a Supabase)
    vemco.json      dataset (visitantes reales + ventas modeladas + categorías ejemplo)
  components/ui.tsx  KPI cards, paneles, alertas, semáforos
  modules/
    Resumen.tsx      Módulo 1
    Categorias.tsx   Módulo 2
    Trafico.tsx      Módulo 3 (heatmap Vemco)
  App.tsx            layout, filtro de sucursal, navegación inferior
```

## Próximo paso: conectar Supabase
1. Crear proyecto en supabase.com y correr `../schema.sql`.
2. `npm install` ya incluye `@supabase/supabase-js`.
3. Crear `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. Reimplementar las funciones de `src/data/api.ts` con consultas a las vistas
   (`v_resumen_periodo`, `v_categoria_dia`, `v_conversion_diaria`). Los componentes no cambian.
