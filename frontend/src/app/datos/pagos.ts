import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { lastValueFrom, timeout } from 'rxjs';
import { API_URL } from './api';

/** Lo que devuelve POST /api/pagos/cobro: nunca la clave de la API, solo lo que Paddle.js necesita. */
export interface Cobro {
  transaccion: string;
  tokenCliente: string;
  entorno: 'sandbox' | 'live';
}

/** Lo mínimo de Paddle.js v2 que se usa. */
interface PaddleJs {
  Environment: { set(entorno: string): void };
  Initialize(opciones: { token: string; eventCallback?: (e: { name?: string }) => void }): void;
  Checkout: { open(opciones: { transactionId: string; settings?: Record<string, unknown> }): void };
}

const SCRIPT_PADDLE = 'https://cdn.paddle.com/paddle/v2/paddle.js';

/**
 * Pagos con Paddle: el backend crea la transacción con el precio de la base y este servicio abre el cobro de
 * Paddle (tarjeta de crédito o débito, PayPal, Apple Pay o Google Pay) encima de la página. El acceso no lo da
 * el navegador: llega cuando Paddle avisa al backend de que el pago se completó.
 */
@Injectable({ providedIn: 'root' })
export class Pagos {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);
  private cargando: Promise<PaddleJs> | null = null;
  private iniciado = '';
  private alTerminar: (() => void) | null = null;

  cobrar(plan: string): Promise<Cobro> {
    return lastValueFrom(this.http.post<Cobro>(`${this.api}/api/pagos/cobro`, { plan }).pipe(timeout(20_000)));
  }

  /** Abre el cobro de Paddle para esa transacción; alTerminar se llama cuando Paddle dice que se pagó. */
  async abrir(cobro: Cobro, alTerminar: () => void): Promise<void> {
    if (!/^txn_[a-z0-9]{1,60}$/.test(cobro.transaccion)) throw new Error('transacción no válida');
    const paddle = await this.cargar();
    this.alTerminar = alTerminar;
    if (this.iniciado !== cobro.tokenCliente) {
      if (cobro.entorno === 'sandbox') paddle.Environment.set('sandbox');
      paddle.Initialize({
        token: cobro.tokenCliente,
        eventCallback: (e) => {
          if (e?.name === 'checkout.completed') this.alTerminar?.();
        },
      });
      this.iniciado = cobro.tokenCliente;
    }
    paddle.Checkout.open({ transactionId: cobro.transaccion, settings: { locale: 'es', displayMode: 'overlay' } });
  }

  private cargar(): Promise<PaddleJs> {
    const ya = (window as unknown as { Paddle?: PaddleJs }).Paddle;
    if (ya) return Promise.resolve(ya);
    this.cargando ??= new Promise<PaddleJs>((resolver, fallar) => {
      const s = document.createElement('script');
      s.src = SCRIPT_PADDLE;
      s.async = true;
      s.onload = () => {
        const p = (window as unknown as { Paddle?: PaddleJs }).Paddle;
        if (p) resolver(p);
        else fallar(new Error('Paddle.js no se cargó'));
      };
      s.onerror = () => {
        this.cargando = null;
        fallar(new Error('Paddle.js no se cargó'));
      };
      document.head.appendChild(s);
    });
    return this.cargando;
  }
}
