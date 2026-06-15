# ERP Ninox Net — API interna (ventas y stock)

Acceso a los datos del ERP `topwhite.ninox.com.ar` (Ninox Net) para los Módulos 1 y 2.

## Cómo se accede (importante)

- **No hay API key de admin** disponible (no se puede generar desde la cuenta actual) y el
  marketplace de integraciones está bloqueado por la policy de la organización.
- **Sí** se puede usar la **API interna tipo DataTables** que el propio ERP llama por detrás,
  aprovechando la **sesión web ya iniciada** (cookies). Se invoca con `fetch(...)` desde el
  contexto de la página (o con las cookies de sesión).
- Es server-side: hay que respetar un **throttle** (ráfagas rápidas devuelven `409 Conflict`);
  con ~150–300 ms entre llamadas y reintentos funciona.

## Mapeo de sucursales (ID interno del ERP → app)

| ERP id | Sucursal | app sucursal_id |
|---|---|---|
| 8 | Lomitas | 1 |
| 7 | Palermo OFF | 2 |
| 5 | Armenia | 3 |
| 4 | Villa del Parque | 4 |
| 6 | Outlet | (fuera de scope) |

## Endpoint de VENTAS

```
GET /Venta/jsGetPagedVentas
  ?<params DataTables>&filtro={"desde":"DD/MM/YYYY","hasta":"DD/MM/YYYY","sucursal":"<id>"}
  Headers: X-Requested-With: XMLHttpRequest   (credentials: include)
```

**Respuesta** (DataTables + agregados del ERP):
```json
{
  "draw": 1, "recordsTotal": 9, "recordsFiltered": 9,
  "total": 530465,      // ← VENDIDO NETO (lo que muestra la pantalla)
  "cantidad": 8,        // unidades
  "pendiente": 0, "pagado": 0,
  "data": [ [ id, "Fecha", "Hora", "Tipo", "Numero", "Entidad", "Total", "Cant", "Estado", "Sucursal", ... ], ... ]
}
```

### REGLA DE NEGOCIO CRÍTICA — venta neta
> ⚠️ **La venta del día = campo `total` de la respuesta** (el "VENDIDO" que calcula el ERP).
> **NO** sumar manualmente los comprobantes tipo Factura.
>
> Motivo: en los **cambios** en sucursal el proceso es **NC + Factura nueva**. Si uno suma las
> facturas (aunque reste las NC), esas facturas de cambio **inflan la venta** porque no son
> venta nueva. El ERP ya neutraliza ese efecto en `total`. Por eso se toma el número del ERP.

- **Ventas (monto)** → `respuesta.total` por día y sucursal (consultar día por día para tener
  el neto correcto de cada fecha).
- **Tickets** → cantidad de comprobantes **que no son NC** (para conversión = tickets/visitantes).
  *(Supuesto a validar con el negocio: si un cambio no debe contar como ticket, se ajusta.)*
- **Unidades** → `respuesta.cantidad`.
- **Privacidad:** se descarta la columna Entidad (nombre del cliente). No se guardan datos de clientes.

## Endpoint de STOCK

```
GET /Stk/jsGetPagedStock
  ?<params DataTables>&filtro={"sucursal":<id>,"deposito":"<dep>","tipo":"1","tipof":"venta","searchMode":"codigo"}
```
**Columnas de `data`:** `[id, artId, Sucursal, Deposito, Codigo, Descripcion, Color, Talle, Disponible, Reservado, Total, FechaModif]`.
Verificado: Palermo OFF devolvió **1.107** registros de stock en una sola llamada.

## Endpoint de CAJA / MEDIOS DE PAGO

El medio de pago **no** está en `/Venta` (la venta no guarda con qué se pagó). Vive en el
módulo **Caja**. La página `/Caja/Actual` usa un DataTable contra:

```
GET /Cajas/jsGetPaged          ← OJO: "Cajas" en plural (≠ /Caja/jsGetPagedCajas, que lista las cajas)
  ?<params DataTables>&filtro={"caja":"<cajaId>","desde":"DD/MM/YYYY","hasta":"DD/MM/YYYY"}
  Headers: X-Requested-With: XMLHttpRequest   (Cookie de sesión)
```

**Respuesta** — además de `data` (un movimiento por fila) trae **`formaspago`**: el agregado
**ya calculado por medio de pago** para el filtro pedido:
```json
{
  "data": [ [ id, comprobante, "DD/MM/YYYY - HH:MM", "Efectivo", "VENTA", concepto, "66.580", "" ], ... ],
  "formaspago": [
    { "Tipo": 1, "Nombre": "Efectivo", "Ingresos": 2328050, "CantidadIngresos": 30, "Egresos": ..., "SubTotal": ..., "Saldo": ... },
    ...
  ]
}
```
- Columna `data[3]` = medio, `data[4]` = tipo de movimiento (`VENTA`, `RETIRO`,
  `Nota de Crédito de Venta`, `Factura de Gasto`, `INGRESO`), `data[6]` = monto (es-AR, punto=miles).
- Para el **mix de medios** se usa `formaspago[].Ingresos` por medio (ya excluye egresos/retiros).

### Cajas RETAIL (las únicas que se integran)
Mapa sucursal → caja principal (del HTML de `/Caja`). Se **excluyen** Fábrica, Campana, Outlet
y las cajas **RESERVA** (señas):

| Sucursal (app id) | Caja principal |
|---|---|
| Lomitas (1)          | 18 |
| Palermo OFF (2)      | 13 |
| Armenia (3)          | 11 |
| Villa del Parque (4) | 10 |

### Medios de pago (Tipo → etiqueta)
`1=Efectivo`, `5=Tarjeta`, `6=Cuenta corriente`, `9=Depósito / Transferencia`, `11=Mercado Pago`.
**Cheque** (`2=CHEQUE`, `3=CHEQUE PROPIO`) **no se integra** (no se acepta en retail).

Ingesta: `ingesta/sync-medios.mjs` → tabla `cobranza_medio`. Tab "💳 Medios" del dashboard.

## Patrón de ingesta (a futuro, automatizable)

```
login (sesión web)  →  por cada sucursal y día:
  GET /Venta/jsGetPagedVentas (filtro día+sucursal)
     ventas  = total           (neto ERP)
     tickets = #comprobantes no-NC
     unidades= cantidad
  →  UPSERT venta_diaria (fecha, sucursal_id)
GET /Stk/jsGetPagedStock por sucursal  →  stock por artículo  →  stock_categoria (vía categoría del artículo)
```

> Para una automatización 24/7 sin navegador haría falta una **cookie de sesión** válida o,
> idealmente, habilitar la **API oficial de Ninox** (requiere admin del workspace). Mientras
> tanto, la extracción corre con la sesión abierta en el navegador.

## Estado

- ✅ Ventas netas (campo `total`) de las 4 sucursales, 25/05–07/06: extraídas y cargadas en la app.
- ✅ Regla de cambios (NC+Factura) aplicada usando el neto del ERP.
- 🔸 Categorías por artículo (para Módulo 2) y stock por categoría: endpoints ya identificados,
  pendiente mapear artículo→categoría.
