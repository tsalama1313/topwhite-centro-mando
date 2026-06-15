# Centro de Mando — Documento de entrega / integración

**Para:** Gonzalo (unificar Centro de Mando con su app)
**De:** Tomás · Top White
**Estado:** App construida, desplegada y funcionando con datos reales.

Este documento describe **cómo está armado realmente** el Centro de Mando hoy y propone una
**vía de integración recomendada** para unificarlo con tu app, con alternativas.
(Para el detalle técnico completo ver `ARQUITECTURA-COMPLETA.md`.)

---

## 1. Qué es y cómo está construido (resumen)

App web responsiva de gestión interna para Top White (4 sucursales físicas: Lomitas, Palermo Off,
Armenia, Villa del Parque + canales Mayorista/WhatsApp/Tiendanube). Reemplaza planillas de Excel.

3 capas desacopladas:
- **Backend de datos = Supabase** (PostgreSQL administrado, ref `toimscvklistptntejqs`). Trae gratis:
  API REST autogenerada por tabla/vista, Auth con roles, Row Level Security, Storage. Sin servidor propio.
- **Frontend = React 18 + Vite + TS + Tailwind + Recharts** (Vercel, `app-pi-pied-59.vercel.app`).
  Toda la lectura está centralizada en `app/src/data/api.ts`.
- **Ingesta = scripts Node** (`ingesta/`) que sacan ventas/stock/tráfico del ERP Ninox (sesión web,
  porque no hay API key de admin) y de Vemcount, y hacen UPSERT a Supabase. Idempotente + incremental.
  Automatizada con launchd (8am finaliza días cerrados; cada 15 min refresca el día en curso).

**Las reglas de negocio viven en vistas SQL** (venta neta, conversión con manejo de "sin dato",
ventas/m², etc.) → cualquier app que lea las vistas las hereda sin reimplementarlas.

---

## 2. Cómo unificarlo con tu app — OPCIÓN RECOMENDADA

> **Recomendación: usar Supabase como "data hub" compartido y que tu app lo consuma.
> No reescribir la ingesta ni las reglas; sólo leer los datos ya procesados.**

El trabajo difícil y valioso **no es la UI** — es (a) el modelo de datos, (b) los scripts que extraen
del ERP Ninox (que no tiene API y requirió ingeniería de scraping con sesión) y de Vemco, y (c) las
reglas de negocio embebidas en vistas SQL. **Todo eso es agnóstico del front.**

**Integración (Opción A):**
1. Tu app apunta a la **API REST autogenerada de Supabase** (o se conecta por Postgres/GraphQL) y lee
   las **vistas** (`v_dia_app`, etc.) → ya vienen con las métricas calculadas.
2. La **ingesta sigue corriendo** como está y mantiene Supabase actualizado.
3. La UI del Centro de Mando se puede **jubilar** (rehacés en tu stack leyendo las mismas vistas) o
   **mantener** embebida.
4. **Auth unificada:** usás el Auth de Supabase o ajustás las políticas RLS (ya filtran por sucursal/rol).

**Por qué es la mejor:** un único origen de verdad, sin duplicar lógica; si el ERP cambia se arregla
en un solo lugar (los scripts), no en dos apps.

---

## 3. Alternativas

| Opción | En qué consiste | Cuándo conviene | Costo |
|---|---|---|---|
| **A — Data hub compartido** (recomendada) | Tu app lee las vistas de Supabase; ingesta y reglas quedan como están | Tu app tiene UI propia y querés un único origen de datos | **Bajo** |
| **B — Embeber la app actual** | Centro de Mando como está, embebido (iframe / subdominio / micro-frontend) con SSO | Sumarlo ya, sin reescribir UI | **Muy bajo** |
| **C — Absorber el repo** | Te paso el repo React+Supabase completo y lo integrás a tu stack | Un único codebase a largo plazo | **Alto** |
| **D — Sólo el motor de datos** | Te llevás `schema.sql` + `ingesta/` + docs y armás tu backend/UI | Tu app ya tiene su backend | **Medio** |

En todas, lo reutilizable es lo mismo: **`schema.sql` + `ingesta/` + `ERP-API.md` + `VEMCO-API.md`.**
Lo único descartable/rehacible es la UI React.

---

## 4. Limitaciones y pendientes a saber

- **El ERP Ninox no da API de admin** → extracción por sesión web (cookies). Estable, pero cuidar
  throttle (409/429). Existe API oficial de terceros (`api.ninox.com.ar`, `X-NX-TOKEN`) con
  catálogo/categorías/precios/stock pero **NO ventas** (token a dev@banhaia.com).
- **Vemcount:** API v3, token JWT ~6 h.
- **Medios de pago:** parcial (vive en cobranzas/Caja con pagos divididos).
- **Automatización** corre en la Mac del usuario (depende de que esté encendida) → migrable a Edge Function.
- **Rotar el PAT de Supabase** antes de entregar accesos.

---

## 5. Checklist de entrega

- [ ] Acceso al **repo** (o ZIP).
- [ ] Acceso al **proyecto Supabase** (`toimscvklistptntejqs`) o `schema.sql` + dump.
- [ ] **Rotar** el PAT de Supabase y pasar uno nuevo con el alcance necesario.
- [ ] Credenciales de **Vemcount** (api_key) y del **ERP** (usuario de servicio para la ingesta).
- [ ] Este doc + `ARQUITECTURA-COMPLETA.md` + `ERP-API.md` + `VEMCO-API.md`.
- [ ] Definir qué opción (A–D) y qué pasa con la UI actual.

**Decisión que define todo:** ¿qué stack tiene la app de Gonzalo y querés un solo codebase o convivir?
App web + mínimo esfuerzo → **A** o **B**. Dueño de todo el código → **C**. Ya tiene backend → **D**.
