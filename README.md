# Centro de Mando — Top White

App web interna de gestión para **Top White** (indumentaria). Reemplaza planillas de Excel con
dashboards de venta, tráfico, conversión, objetivos, categorías, devoluciones y más, sobre datos
reales del ERP Ninox + el contador de tráfico Vemcount, centralizados en Supabase.

## Documentación
- **[ARQUITECTURA-COMPLETA.md](ARQUITECTURA-COMPLETA.md)** — estado real del sistema (leer primero).
- [ARQUITECTURA.md](ARQUITECTURA.md) — diseño/plan original.
- [ENTREGA-GONZALO.md](ENTREGA-GONZALO.md) — opciones para integrar con otra app.
- [ERP-API.md](ERP-API.md) · [VEMCO-API.md](VEMCO-API.md) — cómo se extrae cada fuente.

## Stack
React + Vite + TypeScript + Tailwind + Recharts (frontend, deploy en Vercel) · Supabase
(PostgreSQL + RLS + API autogenerada) · ingesta en Node (scripts en `ingesta/`).

## Estructura
```
app/            Frontend React (capa de datos en src/data/api.ts)
ingesta/        Scripts de extracción ERP/Vemco → Supabase + automatización
informe-stock/  Generador del informe de stock/curvas (Excel)
schema.sql      Esquema completo de Supabase
```

## Puesta en marcha (frontend)
```bash
cd app
cp .env.example .env      # completar con las claves de Supabase
npm install
npm run dev
```

## Secretos (NO se versionan)
`.erp_creds`, `.vemco_key`, `.supabase_token` (en la raíz) y `app/.env`. Ver `.gitignore`.
La automatización diaria corre desde `~/centro-mando-sync` (ver ARQUITECTURA-COMPLETA.md).

> Repositorio **privado** — herramienta interna con lógica de negocio.
