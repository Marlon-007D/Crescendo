import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, timeout } from 'rxjs';
import { API_URL } from './api';

/** Un plan de GET /api/planes. Los precios van en centavos; 0 = todavía sin definir. */
export interface Plan {
  id: string;
  instrumento: string;
  nombre: string;
  periodicidad: 'MENSUAL' | 'TRIMESTRAL' | 'ANUAL';
  meses: number;
  precioCentavos: number;
  /** ISO 4217 (USD por defecto) */
  moneda: string;
  inscripcionCentavos: number;
  /** solo si está definido */
  descuentoPorcentaje?: number;
}

export type EstadoSuscripcion = 'ninguna' | 'vigente' | 'programada' | 'vencida' | 'cancelada' | 'pendiente';

/** GET /api/suscripcion: la más reciente de la cuenta (o "ninguna"). */
export interface MiSuscripcion {
  estado: EstadoSuscripcion;
  plan?: { id: string; nombre: string; instrumento: string };
  inicio?: string;
  fin?: string;
}

/** Planes (públicos) y la suscripción de la cuenta (con sesión). Todavía no hay cobro. */
@Injectable({ providedIn: 'root' })
export class SuscripcionApi {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  planes(): Observable<{ planes: Plan[] }> {
    return this.http.get<{ planes: Plan[] }>(`${this.api}/api/planes`).pipe(timeout(8_000));
  }

  mia(): Observable<MiSuscripcion> {
    return this.http.get<MiSuscripcion>(`${this.api}/api/suscripcion`).pipe(timeout(8_000));
  }
}

/** «[precio por definir]» mientras valga 0; si no, el importe con su moneda (p. ej. «US$ 12,00»). */
export function precio(centavos: number, moneda: string): string {
  if (!centavos) return '[precio por definir]';
  try {
    return new Intl.NumberFormat('es', { style: 'currency', currency: moneda, minimumFractionDigits: 2 }).format(centavos / 100);
  } catch {
    return `${(centavos / 100).toFixed(2)} ${moneda}`;
  }
}

/** Fecha corta en español, del día en UTC (las suscripciones se guardan en UTC). */
export function fechaUtc(iso: string): string {
  return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
