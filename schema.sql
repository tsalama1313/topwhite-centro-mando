-- ============================================================================
-- Centro de Mando — Top White
-- Esquema de base de datos (PostgreSQL / Supabase) — Módulos 1–3 (MVP)
-- Idioma de datos: Español (Argentina)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- DIMENSIONES
-- ---------------------------------------------------------------------------

create table if not exists sucursal (
  id      smallint primary key,
  nombre  text not null unique,
  canal   text not null check (canal in ('fisica','mayorista','web')),
  m2      numeric(8,2),                       -- null para mayorista/web
  activa  boolean not null default true
);

create table if not exists categoria (
  id      smallint primary key,
  nombre  text not null unique,
  rubro   text
);

-- Calendario: clave para comparativas semanales LUNES a DOMINGO (semana ISO)
create table if not exists calendario (
  fecha       date primary key,
  anio        int  not null,
  mes         int  not null,
  dia         int  not null,
  iso_anio    int  not null,                  -- año de la semana ISO
  iso_semana  int  not null,                  -- 1..53, la semana ISO arranca el lunes
  dia_semana  int  not null                   -- 1=lunes ... 7=domingo
);

-- Mapeo de variantes de nombre que aparecen en los Excel -> id real de sucursal
create table if not exists alias_sucursal (
  alias        text primary key,
  sucursal_id  smallint not null references sucursal(id)
);

-- Horario semanal de apertura por sucursal (dia_semana: 1=lunes .. 7=domingo).
-- Sirve para: validar "sin dato" de Vemco y para ventanas horarias futuras.
create table if not exists horario_sucursal (
  sucursal_id    smallint not null references sucursal(id),
  dia_semana     smallint not null check (dia_semana between 1 and 7),
  hora_apertura  time not null,
  hora_cierre    time not null,
  primary key (sucursal_id, dia_semana)
);

-- Cierres excepcionales (feriados / cierres puntuales). Es lo que permite
-- "ajustar por días abiertos" cuando un local cerró un día que normalmente abre.
create table if not exists cierre_excepcional (
  sucursal_id  smallint not null references sucursal(id),
  fecha        date not null,
  motivo       text,
  primary key (sucursal_id, fecha)
);

-- ---------------------------------------------------------------------------
-- HECHOS DIARIOS (granularidad: fecha + sucursal [+ categoria])
-- Clave natural -> permite UPSERT idempotente sin perder histórico.
-- ---------------------------------------------------------------------------

-- M1: ventas del sistema de gestión
create table if not exists venta_diaria (
  fecha        date     not null references calendario(fecha),
  sucursal_id  smallint not null references sucursal(id),
  monto_total  numeric(14,2) not null default 0,
  unidades     int      not null default 0,
  tickets      int      not null default 0,
  abierto      boolean  not null default true,
  primary key (fecha, sucursal_id)
);

-- M3: tráfico / conversión (Vemco)
-- REGLA: visitantes en 0/vacío = "sin dato del contador", NO venta real.
create table if not exists trafico_diario (
  fecha        date     not null references calendario(fecha),
  sucursal_id  smallint not null references sucursal(id),
  visitantes   int,                            -- null o 0 con sin_dato=true => sin dato
  tickets      int,
  sin_dato     boolean  not null default false,
  abierto      boolean  not null default true,
  primary key (fecha, sucursal_id)
);

-- M2: ventas por categoría (planilla BI)
create table if not exists venta_categoria (
  fecha        date     not null references calendario(fecha),
  sucursal_id  smallint not null references sucursal(id),
  categoria_id smallint not null references categoria(id),
  monto        numeric(14,2) not null default 0,
  unidades     int      not null default 0,
  costo        numeric(14,2),                  -- costo de lo vendido -> margen
  primary key (fecha, sucursal_id, categoria_id)
);

-- Medios de pago: INGRESOS de caja por medio (cobros), una fila por día/sucursal/medio.
-- Fuente: ERP módulo Caja (/Cajas/jsGetPaged → formaspago). Solo las 4 cajas RETAIL
-- principales; se excluye el cheque (no se acepta en retail). Ver ingesta/sync-medios.mjs.
-- OJO: es lo cobrado por medio, NO la venta neta del ERP (venta_diaria).
create table if not exists cobranza_medio (
  fecha        date     not null,
  sucursal_id  smallint not null references sucursal(id),
  medio        text     not null,                 -- Efectivo, Mercado Pago, Depósito / Transferencia, Tarjeta, Cuenta corriente
  ingresos     numeric(14,2) not null default 0,  -- total cobrado con ese medio ese día
  cantidad     int      not null default 0,        -- cantidad de movimientos de ingreso
  primary key (fecha, sucursal_id, medio)
);

-- M2: stock por categoría (snapshot por fecha de exportación)
create table if not exists stock_categoria (
  fecha        date     not null references calendario(fecha),
  sucursal_id  smallint not null references sucursal(id),
  categoria_id smallint not null references categoria(id),
  unidades     int      not null default 0,
  valor        numeric(14,2),
  primary key (fecha, sucursal_id, categoria_id)
);

-- ---------------------------------------------------------------------------
-- AUDITORÍA DE CARGAS (idempotencia + histórico de ingestas)
-- ---------------------------------------------------------------------------

create table if not exists ingesta (
  id         bigserial primary key,
  tipo       text not null,                    -- 'ventas','vemco','bi_categoria','stock',...
  archivo    text not null,
  hash       text not null,                    -- hash del archivo -> evita reprocesar
  filas      int,
  desde      date,
  hasta      date,
  estado     text not null,                    -- 'ok' | 'error' | 'parcial'
  detalle    jsonb,
  creado_en  timestamptz not null default now()
);
create unique index if not exists ux_ingesta_tipo_hash on ingesta(tipo, hash);

-- ---------------------------------------------------------------------------
-- VISTAS DE MÉTRICAS (la lógica de negocio vive acá, no en el frontend)
-- ---------------------------------------------------------------------------

-- Conversión diaria con manejo de "sin dato": NULL cuando no hay dato real.
create or replace view v_conversion_diaria as
select
  t.fecha,
  t.sucursal_id,
  t.visitantes,
  t.tickets,
  t.sin_dato,
  t.abierto,
  case
    when t.sin_dato or coalesce(t.visitantes,0) = 0 then null
    else round(t.tickets::numeric / t.visitantes, 4)
  end as conversion
from trafico_diario t;

-- Ventas por m² diarias (solo sucursales físicas con m2).
create or replace view v_ventas_m2_diaria as
select
  v.fecha,
  v.sucursal_id,
  v.monto_total,
  s.m2,
  case when s.m2 is not null and s.m2 > 0
       then round(v.monto_total / s.m2, 2) end as ventas_m2
from venta_diaria v
join sucursal s on s.id = v.sucursal_id;

-- Resumen por período: ventas totales, ticket promedio, conversión global.
-- Uso: select * from v_resumen_periodo where fecha between :desde and :hasta;
create or replace view v_resumen_periodo as
select
  v.fecha,
  v.sucursal_id,
  v.monto_total,
  v.tickets,
  t.visitantes,
  t.sin_dato
from venta_diaria v
left join trafico_diario t
  on t.fecha = v.fecha and t.sucursal_id = v.sucursal_id;
-- La app agrega: SUM(monto) ; SUM(monto)/NULLIF(SUM(tickets),0) ;
--                SUM(tickets)/NULLIF(SUM(visitantes) FILTER (WHERE NOT sin_dato),0)

-- Categoría por día con margen (la app agrega por período y arma el ranking).
create or replace view v_categoria_dia as
select
  vc.fecha,
  vc.sucursal_id,
  vc.categoria_id,
  c.nombre as categoria,
  vc.monto,
  vc.unidades,
  vc.costo,
  case when vc.monto > 0 and vc.costo is not null
       then round((vc.monto - vc.costo) / vc.monto, 4) end as margen_pct
from venta_categoria vc
join categoria c on c.id = vc.categoria_id;

-- Días abiertos por sucursal (fuente de verdad para comparativas ajustadas).
-- abierto = tiene horario ese día de la semana Y no hay cierre excepcional.
create or replace view v_dia_sucursal as
select
  c.fecha,
  s.id as sucursal_id,
  (h.dia_semana is not null and ce.fecha is null) as abierto,
  h.hora_apertura,
  h.hora_cierre
from calendario c
cross join sucursal s
left join horario_sucursal h
  on h.sucursal_id = s.id and h.dia_semana = c.dia_semana
left join cierre_excepcional ce
  on ce.sucursal_id = s.id and ce.fecha = c.fecha
where s.canal = 'fisica';
-- Uso en comparativas semanales:
--   COUNT(*) FILTER (WHERE abierto)  -> días abiertos del período (para promediar bien)

-- ---------------------------------------------------------------------------
-- DATOS SEMILLA (ejemplo — ajustar m2 reales)
-- ---------------------------------------------------------------------------

-- m2 obtenidos de la API de Vemco (sq_meter). Confirmar con el negocio si son los
-- m2 de salón que se quieren usar para ventas/m2.
insert into sucursal (id, nombre, canal, m2) values
  (1, 'Lomitas Street',   'fisica', 55),
  (2, 'Palermo Off',      'fisica', 60),
  (3, 'Armenia',          'fisica', 20),
  (4, 'Villa del Parque', 'fisica', 50),
  (5, 'Mayorista',        'mayorista', null),
  (6, 'Web',              'web',       null)
on conflict (id) do nothing;

-- Alias incluye los location_id de Vemco (clave para la ingesta de tráfico).
insert into alias_sucursal (alias, sucursal_id) values
  ('35604', 1), ('LOMITAS', 1), ('Lomitas St', 1),
  ('33839', 2), ('PALERMO', 2), ('Palermo', 2),
  ('35553', 3), ('ARMENIA', 3),
  ('35525', 4), ('VILLA DEL PARQUE', 4), ('VDP', 4),
  ('MAYORISTA', 5),
  ('WEB', 6), ('E-COMMERCE', 6)
on conflict (alias) do nothing;

insert into categoria (id, nombre, rubro) values
  (1, 'Remeras',    'Superior'),
  (2, 'Pantalones', 'Inferior'),
  (3, 'Vestidos',   'Entero'),
  (4, 'Camperas',   'Abrigo'),
  (5, 'Accesorios', 'Complementos'),
  (6, 'Calzado',    'Calzado')
on conflict (id) do nothing;

-- Horarios de apertura (dia_semana: 1=lun .. 7=dom). Los 4 locales abren los 7 días.
-- Lomitas Street (1): todos los días 10–21
insert into horario_sucursal (sucursal_id, dia_semana, hora_apertura, hora_cierre)
select 1, d, time '10:00', time '21:00' from generate_series(1,7) as d
on conflict do nothing;
-- Palermo Off (2): todos los días 11–21
insert into horario_sucursal (sucursal_id, dia_semana, hora_apertura, hora_cierre)
select 2, d, time '11:00', time '21:00' from generate_series(1,7) as d
on conflict do nothing;
-- Armenia (3): Lun–Sáb 11–20, Dom 11–19
insert into horario_sucursal (sucursal_id, dia_semana, hora_apertura, hora_cierre)
select 3, d, time '11:00', time '20:00' from generate_series(1,6) as d
on conflict do nothing;
insert into horario_sucursal (sucursal_id, dia_semana, hora_apertura, hora_cierre)
values (3, 7, time '11:00', time '19:00')
on conflict do nothing;
-- Villa del Parque (4): Dom–Jue 10–20, Vie–Sáb 10–21
insert into horario_sucursal (sucursal_id, dia_semana, hora_apertura, hora_cierre)
values (4, 7, time '10:00', time '20:00'),  -- domingo
       (4, 1, time '10:00', time '20:00'),
       (4, 2, time '10:00', time '20:00'),
       (4, 3, time '10:00', time '20:00'),
       (4, 4, time '10:00', time '20:00'),
       (4, 5, time '10:00', time '21:00'),  -- viernes
       (4, 6, time '10:00', time '21:00')   -- sábado
on conflict do nothing;
