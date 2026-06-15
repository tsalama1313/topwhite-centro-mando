# Centro de Mando — Top White · Arquitectura completa (as-built)

> Documento maestro del estado **real** del sistema (no el plan original).
> Última actualización: junio 2026. Para el plan/diseño original ver `ARQUITECTURA.md`;
> para opciones de entrega a un tercero ver `ENTREGA-GONZALO.md`.

App web responsiva de gestión interna para **Top White** (indumentaria femenina). Reemplaza
planillas de Excel con dashboards. Operación: 4 sucursales físicas (Lomitas Street, Palermo Off,
Armenia, Villa del Parque) + canales de Fábrica (Mayorista/WhatsApp, Tiendanube) + Web.

---

## 1. Arquitectura general (3 capas desacopladas)

```
  FUENTES                    INGESTA                      DATA HUB              FRONTEND
┌─────────────┐  scraping   ┌──────────────────┐  upsert ┌──────────────┐  REST  ┌──────────────┐
│ ERP Ninox   │────────────▶│ Node scripts     │────────▶│  SUPABASE    │◀──────▶│ React + Vite │
│ (web/sesión)│  (cookies)  │ (ingesta/)       │         │ PostgreSQL   │  anon  │ TS+Tailwind  │
│ Vemcount    │────────────▶│ + automatización │         │ + RLS        │  key   │ +Recharts    │
│ API v3      │  (token)    │ (launchd cron)   │         │ + API auto   │        │ (Vercel)     │
└─────────────┘             └──────────────────┘         └──────────────┘        └──────────────┘
```

**Principio rector:** la lógica de negocio vive en **vistas SQL** (no en el frontend) y la lectura
del front está centralizada en un solo archivo (`app/src/data/api.ts`). Cambiar el origen de datos
no toca los componentes.

---

## 2. Fuentes de datos

### 2.1 ERP Ninox Net — `https://topwhite.ninox.com.ar`
- **No hay API key de admin** (no se puede generar) y el marketplace está bloqueado por policy.
  Se usa la **API interna tipo DataTables con la sesión web** (login forms + cookies).
- **Login headless:** `POST /Account/Login` body `UserName/Password/RememberMe` → cookie de sesión.
- **Ventas:** `GET /Venta/jsGetPagedVentas?...&filtro={desde,hasta,sucursal}` (fechas DD/MM/YYYY).
  Respuesta: campo **`total` = VENDIDO NETO** (ya resuelve NC + facturas de cambio → **usar `total`,
  no sumar facturas a mano**). `cantidad` = unidades. Tickets = filas cuyo `ComprobanteTipo` no
  empieza con "NC". Exige los `columns[i][name]` exactos (params genéricos → 500). Ráfagas → 409/429.
- **Stock por temporada (lanzamiento):** `GET /Stk/jsGetPagedStock` filtro `{sucursal,temporadas,tipo:"1",tipof:"venta"}`.
  El stock filtra por `temporadas` (id de tag), **no** por `categorias`. Default-ea a la sucursal del
  form si no se pasa `sucursal` → siempre pasar sucursal. Stock actual = columna `Total`.
- **Categoría de un artículo:** del detalle `/articulos/ver/{artId}` (JSON embebido de ArticuloTag).
  Cada artículo tiene tags con `Tipo`: **Tipo 1 = CATEGORÍA**, Tipo 3 = temporada, Tipo 2 = marca/sublínea.
- **Curva producido vs vendido:** `GET /stock/reportes/getIngresoStockVentas` filtro
  `{desde,hasta,tipo:"fabricado",incluirCurva:true}` → desglose por color/talle (Ingresos=producido, Vendidos).
- Mapeo sucursales **ERP→app**: 8→Lomitas(1), 7→Palermo(2), 5→Armenia(3), 4→VdP(4). 6=Outlet, 2=Fábrica.
  Canales Fábrica (sucursal 2): **WhatsApp = depósito "Mayorista"**, **Tiendanube = depósito "Tienda minorista"**.
- Detalle en `ERP-API.md`.

### 2.2 Vemcount (Vemco) — contador de tráfico
- Base `https://vemcount.app/api/v3`. Auth: `POST /auth/login {api_key}` → access_token (JWT ~6 h).
- Tráfico: `POST /report` (source locations, period_step day, rango con form_date_from/to).
  `count_in` = visitantes; 0 → "sin dato".
- location_id: 35604 Lomitas, 33839 Palermo, 35553 Armenia, 35525 VdP.
- ⚠️ `vemcount.app` está **bloqueado por policy** para navegación automática en Chrome → se usa curl.
- Detalle en `VEMCO-API.md`.

---

## 3. Ingesta y automatización

### 3.1 Scripts (Node, en `ingesta/`)
- **`sync-ventas.mjs [díasAtrás]`** — login ERP + ventas netas de los últimos N días **ya cerrados**
  + tráfico Vemco → UPSERT idempotente a `venta_diaria`/`trafico_diario`. Default 4 días (auto-corrige).
- **`sync-hoy.mjs [YYYY-MM-DD]`** — ingesta **intradía** del día EN CURSO (parcial), para ver el día en vivo.
- **`sync-medios.mjs [díasAtrás]`** — medios de pago por cobros de caja (no crítico).
- **`resumen-diario.mjs`** — escribe `informe-diario.txt` con el resumen del día anterior.
- **`run-diario.sh`** / **`run-hoy.sh`** — wrappers que loguean y reintentan.
- Otros: `erp-ventas.js` (extracción manual desde consola), `ninox-catalogo.mjs` (API oficial de
  terceros de Ninox — catálogo/categorías/precios/stock, NO ventas; token a dev@banhaia.com), `vemco.ts`.

### 3.2 Automatización (launchd en la Mac del usuario)
- ⚠️ **macOS TCC bloquea que launchd ejecute/lea scripts en `~/Desktop`** ("Operation not permitted").
  Por eso el **motor de cron vive en `/Users/tomas/centro-mando-sync`** (fuera del Desktop): copias de
  los scripts `ingesta/` + los 3 secretos + logs + `informe-diario.txt`. El proyecto en `~/Desktop` es
  la fuente; **si se editan scripts hay que re-copiar a `~/centro-mando-sync`**.
- Dos LaunchAgents en `~/Library/LaunchAgents/`:
  - **`com.topwhite.centro-mando.sync`** — 8:00 diario → `run-diario.sh` → finaliza/corrige días cerrados.
  - **`com.topwhite.centro-mando.hoy`** — cada 15 min, 10–22h → `run-hoy.sh` → refresca el día en curso
    (así cada reload de la app muestra datos frescos; la app es un front sin server, no puede pullear sola).
- **Tarea programada de Claude** `verificar-sync-centro-mando` (8:15) chequea la corrida y avisa.
- Validar manualmente: `launchctl start com.topwhite.centro-mando.sync`. Logs en `~/centro-mando-sync/ingesta/`.
- **Requiere Mac encendida.** Para 24/7 real → mover a Edge Function de Supabase (pendiente).

### 3.3 Reglas de negocio (embebidas en datos/vistas)
- Ventas = **total NETO** del ERP (resuelve cambios NC+factura).
- Vemco visitantes=0 → `sin_dato=true`: la conversión se calcula NULL (nunca se promedia un 0 falso).
- Conversión = tickets ÷ visitantes (excluyendo días sin_dato). Ticket prom = ventas ÷ tickets.
  UPT = unidades ÷ tickets. Ventas/m² = ventas ÷ m². Semana ISO lun–dom.

---

## 4. Data Hub — Supabase (PostgreSQL)

- **Project ref:** `toimscvklistptntejqs` · URL `https://toimscvklistptntejqs.supabase.co` · us-east-1.
- Administración por **Management API**: `POST https://api.supabase.com/v1/projects/{ref}/database/query`
  (PAT en `.supabase_token`). App lee con la **anon key** (`app/.env`).
- **RLS** en todas las tablas con policy `anon_read` (SELECT) → la app lee, nadie escribe desde el front.
- Tras crear/editar vistas: `notify pgrst, 'reload schema';`.

### Modelo (esquema en estrella)
**Dimensiones:** `sucursal(id,nombre,canal,m2,activa)`, `categoria`, `calendario(fecha,iso_*)`, `alias_sucursal`.
**Hechos diarios:** `venta_diaria(fecha,sucursal_id,monto_total,unidades,tickets,abierto)`,
`trafico_diario(fecha,sucursal_id,visitantes,sin_dato,abierto)`, `venta_categoria`, `stock_categoria`,
`venta_hora`, `venta_vendedor`, `devolucion_articulo`.
**Objetivos:** `meta(sucursal_id,anio,mes,objetivo)` — metas mensuales por sucursal (varían por mes).
**Control:** `ingesta` (auditoría de cargas).
**Vista clave:** `v_dia_app` (join venta_diaria+trafico_diario; cols fecha,sucursal_id,ventas,tickets,
unidades,visitantes,sin_dato) — es lo que consume el frontend. Schema completo en `schema.sql`.

---

## 5. Frontend — React + Vite + TypeScript + Tailwind + Recharts

- **Deploy:** Vercel (cuenta tsalama-7044). Link estable: `https://app-pi-pied-59.vercel.app`.
  Redeploy: `cd app && npm run build && npx vercel --prod --yes`. Env vars VITE_SUPABASE_URL/ANON_KEY.
- **Capa de datos:** todo en `app/src/data/api.ts` — `cargarDatos()` (async, Promise.all de v_dia_app,
  sucursal, venta_hora, venta_vendedor, devolucion_articulo, meta), estado en memoria, y funciones de
  métricas sobre cualquier rango (`agregado`, `resumen`, `performanceSucursales`, `tablaVentaSucursal`,
  `acumuladoMensual`, `heatmapHoras`, etc.). `HOY` = fecha real. Cliente Supabase en `data/supabase.ts`.
- **Navegación: 8 pestañas** (`App.tsx`): 📊 KPI · 🏪 Sucursales · 🏆 Vendedores · 🕐 Horarios (heatmap
  día×hora) · 🏷️ Categorías · ↩️ Devoluciones · 💳 Medios · 🚶‍♀️ Tráfico.
- **Filtro de fecha global** (presets Hoy/Ayer/Semana pasada/Mes actual/Último mes/Personalizado +
  comparación con período anterior) en `components/DateFilter.tsx`. Filtro de sucursal por chips.
- **Dashboard KPI ampliado** (`modules/Resumen.tsx` + `components/Tablas.tsx`): además de las KPI cards,
  destacados y gráficos, dos tablas arriba:
  1. **Venta por sucursal** — una fila por sucursal (Venta, % del total, Tickets, Ticket prom.) + fila TOTAL;
     sigue el filtro de fecha.
  2. **Acumulado mensual vs. objetivo** — mes actual, por sucursal: Acumulado, Objetivo (tabla `meta`),
     % Cumplimiento (barra + semáforo 🟢≥100/🟡≥80/🔴<80), Proyección lineal a fin de mes, Año anterior
     (s/d hasta cargar 2025), + fila TOTAL.

---

## 6. Informe de stock y curvas (entregable aparte)

En `informe-stock/` — Excel de 4 hojas (`Informe_Stock_TopWhite.xlsx`, build ExcelJS en `build-informe.js`,
datos en `datos-stock.json`/`datos-fabrica.json`/`datos-curva.txt`): Portada · Stock Invierno 2026 ·
Stock Verano 2026 (por categoría, 4 sucursales + WhatsApp + Tiendanube) · Curva Producido vs Vendido
por talle (268 artículos). Sub-líneas Napoli/Cherry/Kiwano excluidas. También subido a Google Sheets.

---

## 7. Seguridad y secretos

- **Secretos** (gitignored, locales): `.erp_creds` (JSON usuario/password ERP), `.vemco_key`,
  `.supabase_token` (PAT). Existen en el proyecto `~/Desktop/...` y en el runtime `~/centro-mando-sync`.
- Sin PII de clientes (solo métricas agregadas). RLS por rol (pendiente auth por rol en la app).
- ⚠️ Rotar el PAT de Supabase antes de compartir accesos (se pegó una vez en chat).

---

## 8. Mapa de archivos

```
centro-de-mando/
├── ARQUITECTURA-COMPLETA.md   ← este doc (estado real)
├── ARQUITECTURA.md            ← diseño/plan original (Excel)
├── ENTREGA-GONZALO.md         ← opciones de integración con otra app
├── ERP-API.md · VEMCO-API.md  ← cómo se extrae de cada fuente
├── schema.sql                 ← esquema Supabase completo
├── app/                       ← frontend React (deploy Vercel)
│   └── src/{data/api.ts, modules/*, components/*}
├── ingesta/                   ← scripts Node (fuente; el cron corre la copia en ~/centro-mando-sync)
│   ├── sync-ventas.mjs · sync-hoy.mjs · sync-medios.mjs · resumen-diario.mjs
│   ├── run-diario.sh · run-hoy.sh · erp-ventas.js · ninox-catalogo.mjs · vemco.ts
└── informe-stock/             ← informe Excel de stock/curvas
~/centro-mando-sync/           ← RUNTIME del cron (fuera del Desktop por TCC) + secretos + logs
~/Library/LaunchAgents/        ← com.topwhite.centro-mando.{sync,hoy}.plist
```

---

## 9. Pendientes / roadmap

- Cargar objetivos de otros meses en `meta` (varían por mes).
- Extraer **ventas 2025 del ERP** → completar columna "Año anterior" (Lomitas no tiene; abrió abr-2026).
- `venta_categoria` por fecha + margen (costos) — categorías reales en el tiempo.
- Auto-actualización en la **nube** (Edge Function) para no depender de la Mac encendida.
- Medios de pago (cobranzas / API oficial). Auth por rol en la app. Rotar PAT.
