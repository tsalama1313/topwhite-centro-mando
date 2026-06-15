// Tipos del dominio — Centro de Mando

export interface Sucursal {
  id: number;
  nombre: string;
  m2: number;
}

export type Semana = "actual" | "anterior";

// Fila de tráfico (visitantes reales de Vemco + ventas modeladas)
export interface FilaTrafico {
  semana: Semana;
  sucursal_id: number;
  fecha: string; // YYYY-MM-DD
  dia: string; // Lun..Dom
  visitantes: number;
  sin_dato: boolean; // visitantes === 0 -> sin dato del contador
  tickets: number;
  ventas: number;
}

export interface VemcoData {
  sucursales: Sucursal[];
  semanas: Record<Semana, { desde: string; hasta: string }>;
  trafico: FilaTrafico[];
}

export type Semaforo = "verde" | "amarillo" | "rojo";

export interface Metrica {
  clave: string;
  etiqueta: string;
  valor: number;
  anterior: number;
  variacion_pct: number;
  semaforo: Semaforo;
  formato: "moneda" | "porcentaje" | "numero" | "decimal";
}

export interface FilaCategoria {
  categoria: string;
  ventas: number;
  unidades: number;
  precio_prom: number | null;
  participacion: number; // % sobre el total
}

// Mix de medios de pago: ingresos de caja por medio (cobros), filtrable por rango/sucursal.
export interface FilaMedio {
  medio: string;
  ingresos: number;      // total cobrado con ese medio en el período
  cantidad: number;      // cantidad de movimientos de ingreso
  participacion: number; // % sobre el total cobrado del período
}
