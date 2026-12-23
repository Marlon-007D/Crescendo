import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { fallar, peticion, preparar, responder, sinPeticiones } from '../../pruebas/utiles';
import { cargaPorParametro, cargaUnica, duracion } from './carga';
import { CatalogoRepositorio } from './catalogo.repositorio';
import { fechaUtc, precio } from './suscripcion-api';

const curso = (minutos: (number | undefined)[]) => ({
  id: 'c', titulo: 'C', nivel: 'Inicial', descripcion: '', clases: minutos.map((duracionMin, i) => ({ id: `k${i}`, titulo: '', nivel: 'Inicial', duracionMin })),
});

describe('Estado de carga', () => {
  it('una petición nueva cancela la anterior: la respuesta vieja que llega tarde no se ve', () => {
    const pedidos = new Map<string, Subject<string>>();
    const id = signal('a');
    const carga = TestBed.runInInjectionContext(() =>
      cargaPorParametro(id, (p) => {
        const s = new Subject<string>();
        pedidos.set(p, s);
        return s;
      }),
    );
    TestBed.tick();
    id.set('b');
    TestBed.tick();
    pedidos.get('b')!.next('datos de b');
    pedidos.get('a')!.next('datos de a');
    expect(carga()).toEqual({ estado: 'listo', datos: 'datos de b' });
  });

  it('un error no rompe la carga: reintentar vuelve a pedir', () => {
    let vez = 0;
    const respuestas = [new Subject<string>(), new Subject<string>()];
    const carga = TestBed.runInInjectionContext(() => cargaUnica(() => respuestas[vez++]));
    TestBed.tick();
    respuestas[0].error(new Error('caída'));
    expect(carga()).toEqual({ estado: 'error' });
    carga.reintentar();
    TestBed.tick();
    expect(carga()).toEqual({ estado: 'cargando' });
    respuestas[1].next('x');
    expect(carga()).toEqual({ estado: 'listo', datos: 'x' });
  });

  it.each([[0, '0 min'], [59, '59 min'], [60, '1 h 0 min'], [135, '2 h 15 min']])('duración de %i minutos', (min, esperado) => {
    expect(duracion(min)).toBe(esperado);
  });
});

describe('Catálogo desde la API', () => {
  let repo: CatalogoRepositorio;
  beforeEach(() => {
    preparar();
    repo = TestBed.inject(CatalogoRepositorio);
  });
  afterEach(() => vi.useRealTimers());

  it('suma cursos, clases y minutos (una clase sin duración cuenta 0) y lo pide una sola vez', async () => {
    const recibido = vi.fn();
    repo.instrumentos().subscribe(recibido);
    await responder('GET', '/api/catalogo', { instrumentos: [{ slug: 'piano', nombre: 'Piano', resumen: 'r', cursos: [curso([10, undefined]), curso([25])] }] });
    expect(recibido).toHaveBeenCalledWith([{ slug: 'piano', nombre: 'Piano', resumen: 'r', cursos: 2, clases: 3, minutos: 35 }]);
    repo.instrumentos().subscribe(recibido);
    await sinPeticiones();
    expect(recibido).toHaveBeenCalledTimes(2);
  });

  it('si falla, el siguiente intento vuelve a pedirlo', async () => {
    const error = vi.fn();
    repo.instrumentos().subscribe({ error });
    await fallar('GET', '/api/catalogo', 503);
    expect(error).toHaveBeenCalledOnce();
    const bien = vi.fn();
    repo.instrumentos().subscribe(bien);
    await responder('GET', '/api/catalogo', { instrumentos: [] });
    expect(bien).toHaveBeenCalledWith([]);
  });

  it('un identificador raro no puede cambiar la ruta que se pide', async () => {
    const error = () => undefined; // aquí solo importa la dirección
    repo.clase('../admin?x=1#y').subscribe({ error });
    repo.instrumento('a/b').subscribe({ error });
    await peticion('GET', '/api/clases/..%2Fadmin%3Fx%3D1%23y');
    await peticion('GET', '/api/instrumentos/a%2Fb');
  });

  it('sin respuesta en 10 segundos se da por caída', () => {
    vi.useFakeTimers();
    const error = vi.fn();
    repo.instrumento('piano').subscribe({ error });
    vi.advanceTimersByTime(9_999);
    expect(error).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(error).toHaveBeenCalledOnce();
  });
});

describe('Precios y fechas de la suscripción', () => {
  it('0 es «por definir», nunca una cifra inventada', () => {
    expect(precio(0, 'USD')).toBe('[precio por definir]');
  });

  it('los centavos se escriben con su moneda; una moneda mal guardada no rompe la página', () => {
    expect(precio(1299, 'USD')).toMatch(/^12,99\s(US)?\$$/);
    expect(precio(1299, 'xx')).toBe('12.99 xx');
  });

  it('la fecha es el día en UTC, aunque aquí todavía sea el anterior', () => {
    expect(fechaUtc('2026-04-01T00:30:00Z')).toBe('1 de abril de 2026');
    expect(fechaUtc('2026-04-01T23:30:00Z')).toBe('1 de abril de 2026');
  });
});
