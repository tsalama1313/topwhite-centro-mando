# Centro de Mando — Top White

Aplicación web responsiva de gestión interna para Top White (indumentaria femenina).
Documento de arquitectura · MVP Módulos 1–3 · Idioma: Español (Argentina).

---

## 0. Resumen ejecutivo de la propuesta

| Decisión | Elección | Por qué |
|---|---|---|
| Patrón | **Data Hub** (un único repositorio limpio) + dashboards de solo lectura | Reemplaza Excel sin romper la operación actual |
| Backend | **Supabase** (PostgreSQL + Auth + Storage + API autogenerada) | Casi sin código de backend; un solo proveedor administrado |
| Frontend | **React + Vite + TypeScript + Tailwind + Tremor** | Responsivo, mobile-first, una sola tecnología |
| Ingesta de datos | Script **TypeScript** (SheetJS + Zod) con UI de carga | Un solo lenguaje en todo el stack; validación fuerte |
| Modelo de datos | **Esquema en estrella** (dimensiones + hechos diarios) | Permite sumar módulos 4–8 sin refactor |
| Despliegue | Vercel/Netlify (frontend) + Supabase (datos) | Gratis/barato, sin servidores que mantener |

**Principio rector:** *facilidad de mantenimiento sobre sofisticación*. Una sola persona técnica
(o el propio dueño con ayuda puntual) debe poder mantenerlo.

---

## 1. Stack tecnológico (justificado)

### 1.1 Backend de datos — Supabase

Supabase = PostgreSQL administrado + estas capas incluidas sin escribir backend:

- **Base de datos relacional (Postgres):** corazón del Data Hub. Robusto, gratuito, estándar.
- **API REST/GraphQL autogenerada:** cada tabla y vista queda expuesta como endpoint seguro.
  No hay que programar un servidor de API a mano.
- **Auth con roles:** `dueño`, `gerencia`, `encargada`. Login por email + contraseña.
- **Row Level Security (RLS):** una encargada solo ve su sucursal; gerencia ve todo. Se
  configura con políticas SQL, no con código de aplicación.
- **Storage:** guarda los Excel originales subidos (auditoría y reproceso).

> **Por qué no un backend propio (Node/Django/FastAPI):** sería más código para mantener,
> más superficie de bugs y un servidor más que cuidar. Para este volumen (4 locales + 2 canales,
> cargas semanales) Supabase cubre el 95% sin escribir backend.

### 1.2 Frontend — React + Vite + TypeScript

- **React + Vite:** rápido, estándar de mercado, fácil de contratar mantenimiento.
- **TypeScript:** evita errores tontos al manejar números/fechas (clave en reporting).
- **Tailwind CSS:** estilos responsivos sin pelear con CSS; mobile-first natural.
- **Tremor** (o shadcn/ui + Recharts): librería de componentes de **dashboards** (KPI cards,
  semáforos, gráficos de barras/líneas) pensada para esto exacto. Menos código a mano.
- **TanStack Query:** cache y refresco de datos; "tiempo real" práctico (refetch al abrir).

> **Mobile-first:** las encargadas usan celular. Diseñamos primero la vista de teléfono
> (navegación inferior tipo app) y luego escalamos a tablet/desktop para gerencia.

### 1.3 Ingesta de Excel — TypeScript (SheetJS + Zod)

Para mantener **un solo lenguaje** en todo el proyecto:

- **SheetJS (`xlsx`):** lee los `.xlsx`/`.csv` exportados.
- **Zod:** valida estructura y tipos de cada archivo (columnas esperadas, números, fechas).
- Corre como: (a) una pequeña **pantalla de carga** dentro de la app (drag & drop), o
  (b) un **script CLI** si se prefiere automatizar.

> **Alternativa documentada:** si en el futuro las transformaciones se vuelven pesadas,
> el módulo de ingesta puede migrar a **Python + pandas** sin tocar el resto (la base y el
> frontend no se enteran). Lo dejamos como puerta abierta, no como requisito.

### 1.4 Diagrama de alto nivel

```
┌──────────────────────────────────────────────────────────────┐
│                         USUARIOS                              │
│   Dueño / Gerencia (desktop)      Encargadas (celular)        │
└───────────────┬──────────────────────────┬───────────────────┘
                │            HTTPS          │
        ┌───────▼───────────────────────────▼───────┐
        │   FRONTEND — React + Vite + Tremor         │
        │   (Vercel/Netlify · responsivo)            │
        └───────────────────┬────────────────────────┘
                            │  API REST autogenerada + Auth
        ┌───────────────────▼────────────────────────┐
        │            SUPABASE                         │
        │  ┌────────────┐  ┌──────────┐  ┌─────────┐  │
        │  │ PostgreSQL │  │  Auth    │  │ Storage │  │
        │  │ (Data Hub) │  │ (roles)  │  │ (Excels)│  │
        │  └─────▲──────┘  └──────────┘  └────▲────┘  │
        └────────┼────────────────────────────┼───────┘
                 │ upsert                      │ archivo original
        ┌────────┴─────────────────────────────────────┐
        │   INGESTA — TypeScript (SheetJS + Zod)        │
        │   Extraer → Validar → Transformar → Cargar    │
        └────────▲──────────────────────────────────────┘
                 │
   ┌─────────────┴──────────────────────────────────────┐
   │  FUENTES (Excel/CSV)                                │
   │  • Sistema de gestión (ventas, stock)              │
   │  • Vemco (tráfico/conversión por sucursal y día)   │
   │  • Planilla BI por categoría                       │
   │  • Planilla de distribución                        │
   │  • Cargas manuales                                 │
   └────────────────────────────────────────────────────┘
```

---

## 2. Arquitectura de datos (Módulos 1–3)

### 2.1 Modelo conceptual — Esquema en estrella

Tres **dimensiones** compartidas (`sucursal`, `categoria`, `calendario`) y varias **tablas de
hechos** a nivel diario. Este patrón es la clave de la escalabilidad: los módulos 4–8 agregan
nuevas tablas de hechos reutilizando las mismas dimensiones, **sin refactorizar la base**.

```
            ┌───────────────┐
            │   calendario  │ (fecha, semana ISO lun-dom, ...)
            └───────┬───────┘
                    │
   ┌────────────┐   │   ┌────────────┐
   │  sucursal  │───┼───│ categoria  │
   └─────┬──────┘   │   └─────┬──────┘
         │          │         │
   ┌─────▼──────────▼─────────▼───────────────────────────┐
   │  HECHOS DIARIOS                                       │
   │  • venta_diaria        (M1)                           │
   │  • trafico_diario      (M3, Vemco)                    │
   │  • venta_categoria     (M2, BI)                       │
   │  • stock_categoria     (M2)                           │
   └──────────────────────────────────────────────────────┘
```

### 2.2 Reglas de negocio embebidas en el modelo

| Regla | Cómo se implementa |
|---|---|
| Vemco en **cero = "sin dato"** del contador, no venta real | Columna `sin_dato BOOLEAN` en `trafico_diario`. La conversión se calcula como `NULL` si `sin_dato` o `visitantes = 0`. Nunca se promedia un 0 falso. |
| Comparativas semanales **lunes a domingo** | Dimensión `calendario` con `iso_semana`/`iso_anio` (la semana ISO empieza el lunes). Toda agregación semanal agrupa por estas columnas. |
| Ajustar por **días abiertos** | Columna `abierto BOOLEAN` por día/sucursal. Los promedios "por día abierto" dividen por `COUNT(*) FILTER (WHERE abierto)`. |
| **Conversión** = tickets / visitantes | Vista `v_conversion_diaria`. |
| **Ventas por m²** = ventas / m² | `m2` vive en `sucursal`; se calcula en vista. |
| **Ticket promedio** = ventas / tickets | Vista de resumen. |

### 2.3 Esquema relacional (resumen)

> El archivo ejecutable completo está en [`schema.sql`](schema.sql). Acá va el resumen.

**Dimensiones**
- `sucursal(id, nombre, canal[fisica|mayorista|web], m2, activa)`
- `categoria(id, nombre, rubro)`
- `calendario(fecha, iso_anio, iso_semana, dia_semana, mes, anio)`
- `alias_sucursal(alias, sucursal_id)` — mapea variantes de nombre del Excel → id real.

**Hechos diarios** (clave natural = fecha + sucursal [+ categoría])
- `venta_diaria(fecha, sucursal_id, monto_total, unidades, tickets, abierto)`
- `trafico_diario(fecha, sucursal_id, visitantes, tickets, sin_dato, abierto)`
- `venta_categoria(fecha, sucursal_id, categoria_id, monto, unidades, costo)`
- `stock_categoria(fecha, sucursal_id, categoria_id, unidades, valor)`

**Auditoría / control**
- `ingesta(id, tipo, archivo, hash, filas, desde, hasta, estado, detalle, creado_en)` —
  registro de cada carga; `UNIQUE(tipo, hash)` para idempotencia (no reprocesar el mismo archivo).

**Vistas de métricas** (lo que consume el frontend; la lógica de negocio vive acá, no en el cliente)
- `v_conversion_diaria` — conversión con manejo de "sin dato".
- `v_resumen_periodo` — ventas totales, ticket promedio, conversión global por período.
- `v_categoria_periodo` — ventas, margen, rotación, stock y ranking por categoría.
- `v_semana` — agregados lun-dom ajustados por días abiertos.

### 2.4 Estructura JSON (cómo viaja al frontend)

Ejemplo de respuesta del **Resumen ejecutivo** (Módulo 1):

```json
{
  "periodo": { "desde": "2026-06-01", "hasta": "2026-06-07", "tipo": "semana" },
  "comparado_con": { "desde": "2026-05-25", "hasta": "2026-05-31" },
  "metricas": [
    { "clave": "ventas_totales",  "valor": 18450200, "unidad": "ARS",
      "anterior": 17120000, "variacion_pct": 7.8,  "semaforo": "verde" },
    { "clave": "conversion_global","valor": 0.214,    "unidad": "ratio",
      "anterior": 0.221,    "variacion_pct": -3.2, "semaforo": "amarillo" },
    { "clave": "ticket_promedio", "valor": 41200,    "unidad": "ARS",
      "anterior": 39800,    "variacion_pct": 3.5,  "semaforo": "verde" }
  ],
  "advertencias": [
    { "tipo": "sin_dato_vemco", "sucursal": "Armenia", "dias": ["2026-06-03"] }
  ]
}
```

Regla de **semáforo** (configurable): `verde` si var ≥ +2%, `amarillo` entre −2% y +2%,
`rojo` si ≤ −2%. Para conversión/ticket se usa el mismo criterio sobre su variación.

---

## 3. Especificación de API / endpoints

Con Supabase, gran parte sale "gratis" como REST sobre tablas/vistas. Para encapsular la
lógica de negocio se exponen **vistas** y **funciones RPC** (Postgres functions). Endpoints
lógicos por módulo:

### Módulo 1 — Resumen ejecutivo
```
GET /resumen
  query: desde, hasta, sucursal_id?(todas), comparar_con=periodo_anterior|misma_semana_anio_pasado
  → JSON de sección 2.4 (métricas + semáforos + advertencias)
```

### Módulo 2 — Ventas & BI por categoría
```
GET /categorias
  query: desde, hasta, sucursal_id?, orden=ventas|margen|rotacion
  → [{ categoria, ventas, unidades, margen_pct, rotacion, stock_unidades, stock_valor, ranking }]

GET /categorias/comparativa
  query: periodo_a_desde, periodo_a_hasta, periodo_b_desde, periodo_b_hasta, sucursal_id?
  → [{ categoria, ventas_a, ventas_b, variacion_pct, semaforo }]
```

### Módulo 3 — Tráfico & conversión (Vemco)
```
GET /trafico
  query: desde, hasta, sucursal_id?
  → [{ fecha, sucursal, visitantes, tickets, conversion|null, sin_dato, abierto }]

GET /trafico/alertas
  query: desde, hasta
  → [{ fecha, sucursal, motivo:"sin_dato"|"cero_real" }]
```

### Ingesta (carga de datos)
```
POST /ingesta            (multipart: archivo, tipo)
  → { estado, filas_ok, filas_error, errores:[{fila, columna, motivo}], ingesta_id }

GET  /ingesta/historial  → últimas cargas con estado (para la pantalla de auditoría)
```

Seguridad: todos los GET requieren sesión; RLS filtra por sucursal según rol. `POST /ingesta`
solo para roles `dueño`/`gerencia`.

---

## 4. Flujo y plan de migración de datos

### 4.1 Pipeline de ingesta (robusto y mantenible)

Cada archivo pasa por 4 etapas. Si una falla, **no** toca la base (transacción).

```
1. EXTRAER    Leer el Excel/CSV con SheetJS. Detectar hoja y rango de tabla.
2. VALIDAR    Zod verifica columnas, tipos, fechas, números. Errores → reporte por fila.
3. TRANSFORMAR
   • Normalizar nombre de sucursal → sucursal_id vía `alias_sucursal`.
   • Calcular semana ISO (lun-dom) y poblar `calendario` si falta la fecha.
   • VEMCO: si visitantes = 0 o vacío → marcar sin_dato = true (no es venta real).
   • Marcar `abierto` (día con movimiento o según calendario de aperturas).
4. CARGAR     UPSERT por clave natural (ON CONFLICT DO UPDATE).
              Registrar en `ingesta` (tipo, hash, filas, rango de fechas).
```

**Idempotencia:** se calcula un `hash` del archivo. Si ya existe `(tipo, hash)` en `ingesta`,
se avisa "ya cargado" y no se reprocesa. Reexportar y volver a subir **corrige** datos
(el UPSERT pisa el valor de esa fecha/sucursal) sin duplicar filas.

### 4.2 Actualizaciones incrementales sin perder histórico

- La granularidad es **diaria por sucursal** (y por categoría). Cargar una semana nueva solo
  agrega/actualiza esas fechas; las anteriores quedan intactas.
- **Nunca se borra**: la corrección de un dato es un UPSERT sobre la misma clave.
- El **histórico de cargas** queda en la tabla `ingesta` + el archivo original en Storage.
  Si hace falta auditar "qué decía el dato el 5/6", se tiene el Excel original.
- Para `stock_categoria` la fecha es un **snapshot** (foto del stock ese día), así se conserva
  la evolución del inventario en el tiempo.

### 4.3 Mapeo fuente → tabla (plan concreto)

| Archivo de origen | Tabla destino | Notas de transformación |
|---|---|---|
| Export ventas (gestión) | `venta_diaria` | Sumar a nivel día/sucursal; derivar tickets si vienen por comprobante |
| Export stock (gestión) | `stock_categoria` | Snapshot por fecha de exportación |
| Export Vemco | `trafico_diario` | **Regla del cero → sin_dato**; mapear nombres de sucursal |
| Planilla BI por categoría | `venta_categoria` | Mapear categoría → `categoria_id`; traer costo para margen |
| Planilla de distribución | (Módulo 6, fase 2) | Se documenta el mapeo ahora, se carga después |
| Cargas manuales | la tabla que corresponda | Misma validación Zod; idealmente vía la pantalla de carga |

### 4.4 Migración inicial (backfill) — pasos

1. **Cargar dimensiones:** dar de alta las 4 sucursales + Mayorista + Web (con `m2`), y el
   catálogo de categorías. Definir `alias_sucursal` con todas las variantes que aparecen en los Excel.
2. **Backfill histórico:** correr la ingesta sobre los Excel históricos, de los más viejos a los
   más nuevos, por tipo.
3. **Reconciliación:** comparar totales del Data Hub vs. los Excel para 2–3 períodos de control
   (que cierre ventas totales y conversión). Documentar diferencias.
4. **Corte:** a partir de fecha X, la carga es semanal por la app. El Excel deja de ser la fuente
   de verdad.

---

## 5. Roadmap Módulos 4–8 (sin refactor de la base)

La arquitectura está pensada para crecer **agregando tablas de hechos + vistas + pantallas**,
reutilizando dimensiones y el motor de ingesta (que es "pluggable": un módulo nuevo = registrar
un `tipo` con su esquema Zod y su mapeo).

| # | Módulo | Qué agrega a la base | Reutiliza | Esfuerzo* |
|---|---|---|---|---|
| 4 | **Performance por sucursal** | Tabla `meta` (objetivos por sucursal/mes); vistas de ventas/m², ranking, productividad | `venta_diaria`, `sucursal.m2` (ya existen) | **S** (1–2 sem) |
| 5 | **Inventario & reposición** | `movimiento_stock`, reglas min/max por categoría/sucursal | `stock_categoria`, dimensiones | **L** (3–5 sem) |
| 6 | **Distribución** | `transferencia` (origen→destino, fecha, categoría, unidades) desde planilla de distribución | dimensiones, motor de ingesta | **M** (2–3 sem) |
| 7 | **Merchandising** | `espacio` (m²/lineales por categoría) + vistas de productividad del espacio | `venta_categoria`, `sucursal` | **M** (2–3 sem) |
| 8 | **RRHH / turnos** | `empleada` (sin datos sensibles), `turno`; vistas de productividad por turno | `venta_diaria`, calendario | **M** (2–4 sem) |

\* Esfuerzo orientativo para un desarrollador: **S**=chico, **M**=medio, **L**=grande.

**Por qué no requiere refactor:**
- Las **dimensiones** (`sucursal`, `categoria`, `calendario`) ya son las definitivas.
- Cada módulo es una **tabla de hechos nueva** + vistas + una pantalla más en la navegación.
- El **frontend** ya tiene el layout responsivo y la navegación; sumar módulos es agregar tabs.
- La **ingesta** ya es genérica; sumar fuente = registrar un nuevo `tipo`.

**Orden sugerido:** 4 → 6 → 5 → 7 → 8 (Performance da valor inmediato con datos que ya están;
Distribución desbloquea Inventario; Merchandising y RRHH al final).

---

## 6. Notas de seguridad y privacidad

- **Sin datos sensibles de clientes:** el modelo solo guarda métricas agregadas (ventas, tráfico,
  stock). No hay PII de compradoras.
- **Roles:** `encargada` ve solo su sucursal (RLS); `gerencia`/`dueño` ven todo.
- **Auditoría:** toda carga queda registrada en `ingesta` con autor y fecha.
- Los Excel originales en Storage quedan con acceso restringido a `gerencia`/`dueño`.

---

## 7. Próximos pasos recomendados

1. Validar el catálogo de **categorías** y los **m²** reales de cada local.
2. Pasarme 1 archivo real de cada fuente (anonimizado) para fijar el mapeo de columnas exacto.
3. Levantar el proyecto Supabase y correr [`schema.sql`](schema.sql).
4. Implementar la pantalla de **carga** + ingesta de Vemco y ventas (las de mayor valor).
5. Conectar el mockup ([`mockup.html`](mockup.html)) a datos reales.
