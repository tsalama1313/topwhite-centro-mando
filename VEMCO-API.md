# Integración Vemcount (Vemco) — Módulo 3

Especificación **verificada contra la API real** (no solo la doc): se hicieron llamadas
reales y se confirmaron endpoints, parámetros y formato de respuesta.

> ⚠️ La doc interactiva `vemcount.app/api/docs/v3` está detrás de login y bloqueada por la
> policy de Chrome de la organización; esta especificación se obtuvo llamando a la API
> directamente con la API key del cliente (guardada en `.vemco_key`, fuera del repo).

---

## 1. Autenticación  ✅ verificado

```
POST https://vemcount.app/api/v3/auth/login
Content-Type: application/json
Body: { "api_key": "<API_KEY>" }
```
Respuesta:
```json
{ "access_token": "<JWT>", "token_type": "bearer", "expires_at": 1780988499 }
```
- El JWT dura **~6 horas** (`exp`). Hay que re-loguear al expirar.
- La **API key directa como Bearer NO funciona** (da 401): siempre hay que loguear primero.
- En las llamadas siguientes: `Authorization: Bearer <access_token>`.

---

## 2. Listar sucursales  ✅ verificado

```
GET https://vemcount.app/api/v3/location
Authorization: Bearer <access_token>
```
Devuelve colección paginada `{ data:[...], links, meta }`. Campos útiles por location:
`id`, `name`, `sq_meter`, `timezone`, `hour_open`, `hour_close`, `currency`.

### Mapeo real de sucursales (de la API)
| location_id | Nombre (Vemco) | m² (sq_meter) | Timezone |
|---|---|---|---|
| 35604 | Lomitas Street   | 55 | America/Argentina/Buenos_Aires |
| 33839 | Palermo Off      | 60 | America/Argentina/Buenos_Aires |
| 35553 | Armenia          | 20 | America/Argentina/Buenos_Aires |
| 35525 | Villa del Parque | 50 | America/Argentina/Buenos_Aires |

> Verificar estos m² con el negocio: parecen ser **m² de salón de venta** (los uso para
> ventas/m²). Si difieren del valor "comercial", se ajustan en la tabla `sucursal`.

---

## 3. Reporte de tráfico  ✅ verificado

```
POST https://vemcount.app/api/v3/report
Authorization: Bearer <access_token>
Content-Type: application/json
```

### Parámetros confirmados
| Campo | Valores | Notas |
|---|---|---|
| `source` | `"locations"` | **plural** (otros valores dan 422) |
| `data` | `[35604, 33839, 35553, 35525]` | array de location_id |
| `period` | `yesterday` · `this_week` · `last_week` · `date` · `week` … | `this_week`/`last_week` arrancan **lunes** (✓ lun–dom) |
| `period_step` | `day` · `hour` · `week` | `day` = un bucket por día (lo que usamos) |
| `form_date_from` / `form_date_to` | `"YYYY-MM-DD"` | **requeridos solo** cuando `period:"date"` (rango custom) |

**Para la sincronización diaria:** `period:"yesterday", period_step:"day"`.
**Para la comparativa semanal:** `period:"last_week", period_step:"day"` → 7 buckets lun–dom.
**Para backfill histórico:** `period:"date", period_step:"day", form_date_from, form_date_to`.

### Forma de la respuesta (verificada)
```json
{
  "data": {
    "date_2026-05-25": {                 // clave del período
      "35604": {                          // location_id
        "data": { /* info de la sucursal */ },
        "dates": {
          "lun. 25 may 2026": { "data": { "count_in": "43", "dt": "2026-05-25 08:00:00" } },
          "mar. 26 may 2026": { "data": { "count_in": "41", "dt": "2026-05-26 08:00:00" } }
          // ... un bucket por día
        }
      }
    }
  }
}
```
- **`count_in`** = visitantes del día. Viene como **string** ("43") o como número `0`.
- **`dt`** = fecha/hora parseable → usar `dt.split(' ')[0]` para la fecha. (No parsear la
  etiqueta en español "lun. 25 may 2026".)
- La hora del `dt` (08:00) es la apertura; para el paso diario lo único relevante es la fecha.

### Ejemplo de datos reales obtenidos (semana 25–31 may 2026, count_in)
| Día | Lomitas | Palermo | Armenia | V. Parque |
|---|---|---|---|---|
| lun 25 | 43 | 99 | 41 | 152 |
| mar 26 | 41 | 67 | 33 | 72 |
| mié 27 | 36 | 50 | 47 | 88 |
| jue 28 | 35 | 60 | 33 | 108 |
| vie 29 | 70 | 120 | 82 | 182 |
| sáb 30 | 136 | 181 | 120 | 413 |
| dom 31 | 68 | 91 | 56 | 111 |
| **Total** | **429** | **668** | **412** | **1.126** |

---

## 4. Mapeo a `trafico_diario`

| Origen Vemco | Columna | Regla |
|---|---|---|
| `location_id` | `sucursal_id` | vía `alias_sucursal` (ver IDs arriba) |
| `dates[].data.dt` → fecha | `fecha` | `dt.split(' ')[0]` |
| `dates[].data.count_in` (int) | `visitantes` | castear string→int |
| `count_in == 0` | `sin_dato = true` | **regla crítica**: 0 = sin dato del contador, no venta real |
| (local cerrado) | `abierto = false` | según `hour_open`/calendario; opcional fase 2 |

`tickets` y la conversión NO salen de Vemco: los tickets vienen de `venta_diaria` (sistema de
gestión) y la conversión se calcula en `v_conversion_diaria` (`tickets/visitantes`).

---

## 5. Función de ingesta

Código listo en [`ingesta/vemco.ts`](ingesta/vemco.ts) — corre como **Supabase Edge Function**
(Deno) con cron diario, o como script local para el backfill. Flujo:

```
cron diario ~06:00 AR
  1. login(api_key) -> access_token
  2. POST /report  source=locations, data=[4 ids], period=yesterday, period_step=day
  3. por cada location/día:  visitantes=count_in ; sin_dato=(count_in==0)
  4. mapear location_id -> sucursal_id
  5. UPSERT trafico_diario  (idempotente por fecha+sucursal)
  6. log en tabla `ingesta` (tipo='vemco')
```

- `VEMCO_API_KEY` y las credenciales de Supabase van en **secrets**, nunca en el código.
- Idempotente: re-correr el mismo día no duplica (UPSERT por clave natural).
- Backfill: misma función con `period:"date"` y un rango amplio, una sola vez.

---

## 6. Estado / pendientes

- ✅ Auth, listado de sucursales, reporte diario y rango custom: **verificados con datos reales**.
- ✅ `location_id` y m² de las 4 sucursales: obtenidos de la API y **confirmados por el negocio**.
- ✅ Horarios de apertura cargados en `horario_sucursal` (los 4 locales abren los 7 días).
  Como no hay días de cierre programado, **todo `count_in = 0` es "sin dato"** (refuerza alertas).
- 🔸 Cargar feriados/cierres puntuales en `cierre_excepcional` cuando ocurran (ajuste de días abiertos).
- 🔸 Mover la API key de `.vemco_key` a los secrets de Supabase y borrar el archivo local.
