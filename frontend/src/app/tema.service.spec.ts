import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { fijarMedio } from '../pruebas/navegador';
import { asentar, montar } from '../pruebas/utiles';
import { VentajasCuenta } from './paginas/cuenta/ventajas-cuenta';
import { precargarFotoPortada } from './portada/precarga';
import { TemaService } from './tema.service';

const CLAVE = 'dacapo.instrumento';
const REDUCIDO = '(prefers-reduced-motion: reduce)';
const fondo = () => document.documentElement.style.getPropertyValue('--tema-bg').toUpperCase();

describe('Tema del instrumento', () => {
  it('quien llega por primera vez ve el piano, ya pintado', () => {
    const t = TestBed.inject(TemaService);
    expect([t.instrumento(), fondo()]).toEqual(['piano', '#C9D6CB']);
    expect(localStorage.getItem(CLAVE)).toBeNull();
  });

  it('recuerda lo elegido', () => {
    TestBed.inject(TemaService).elegir('violin');
    TestBed.resetTestingModule();
    expect(TestBed.inject(TemaService).instrumento()).toBe('violin');
  });

  it('un valor guardado que no existe no rompe nada', () => {
    localStorage.setItem(CLAVE, 'arpa');
    expect(TestBed.inject(TemaService).instrumento()).toBe('piano');
  });

  it('sin almacenamiento funciona igual, solo durante la visita', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('bloqueado'); });
    const t = TestBed.inject(TemaService);
    t.elegir('guitarra');
    expect([t.guardado(), t.instrumento()]).toEqual(['guitarra', 'guitarra']);
  });

  it('mostrar no guarda, y restaurar vuelve a lo elegido', () => {
    const t = TestBed.inject(TemaService);
    t.mostrar('violin');
    expect([t.instrumento(), t.guardado(), localStorage.getItem(CLAVE)]).toEqual(['violin', 'piano', null]);
    t.restaurar();
    expect(t.instrumento()).toBe('piano');
  });

  it('los colores cambian en 0,6 s, o en 0,15 s con movimiento reducido, sin cola de animaciones', () => {
    const a = vi.spyOn(gsap, 'to');
    const t = TestBed.inject(TemaService);
    t.elegir('violin');
    t.elegir('violin');
    expect(a).toHaveBeenCalledOnce();
    expect(a.mock.lastCall![1]).toMatchObject({ '--tema-bg': '#F8F4E9', duration: 0.6 });
    const primera = a.mock.results[0].value as gsap.core.Tween;
    fijarMedio(REDUCIDO, true);
    t.elegir('guitarra');
    expect(a.mock.lastCall![1]).toMatchObject({ '--tema-bg': '#284E3C', duration: 0.15 });
    expect(primera.isActive()).toBe(false);
  });
});

describe('Foto del tema en /ingresar y /registro', () => {
  afterEach(() => vi.useRealTimers());

  it('al cambiar de tema se funden dos y queda solo la nueva', async () => {
    const f = await montar(VentajasCuenta, { ventajas: [{ icono: 'gratis', texto: 'Gratis' }], etiqueta: 'Ventajas' });
    const capas = () => [...f.nativeElement.querySelectorAll('picture')].map((p: HTMLElement) => `${p.dataset['id']} ${p.classList.contains('sale') ? 'sale' : 'entra'}`);
    expect(capas()).toEqual(['piano entra']);
    const t = TestBed.inject(TemaService);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    t.elegir('violin');
    await asentar();
    expect(capas()).toEqual(['piano sale', 'violin entra']);
    vi.advanceTimersByTime(599);
    await asentar();
    expect(capas()).toHaveLength(2);
    vi.advanceTimersByTime(1);
    await asentar();
    expect(capas()).toEqual(['violin entra']);
  });
});

describe('Precarga de la foto de la portada', () => {
  const enlaces = () => [...document.head.querySelectorAll<HTMLLinkElement>('link[data-precarga]')];
  afterEach(() => enlaces().forEach((l) => l.remove()));

  it('precarga la del instrumento guardado, una sola vez', () => {
    localStorage.setItem(CLAVE, 'guitarra');
    precargarFotoPortada();
    precargarFotoPortada();
    expect(enlaces()).toHaveLength(1);
    const [l] = enlaces();
    expect([l.rel, l.as, l.type]).toEqual(['preload', 'image', 'image/avif']);
    expect(l.getAttribute('imagesrcset')).toBe('fotos/guitarra-480.avif 480w, fotos/guitarra-800.avif 800w, fotos/guitarra-854.avif 854w');
  });
});
