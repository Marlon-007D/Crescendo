import { gsap } from 'gsap';
import { asentar } from '../../pruebas/utiles';
import { CambioAutomatico } from './cambio-automatico';

/** El reloj de GSAP lo mueve la prueba (gsap.updateRoot), no el navegador: no depende de lo rápido que vaya. */
let ahora = 0;
async function pasan(segundos: number): Promise<void> {
  ahora += segundos;
  gsap.updateRoot(ahora);
  await asentar();
}

describe('Cambio automático de instrumento', () => {
  beforeAll(() => {
    gsap.ticker.remove(gsap.updateRoot);
    ahora = gsap.ticker.time + 1;
    gsap.updateRoot(ahora);
  });
  afterAll(() => gsap.ticker.add(gsap.updateRoot));

  let barra: HTMLElement;
  let avanzar: ReturnType<typeof vi.fn<() => void>>;
  let fotos: () => Promise<void>;
  let auto: CambioAutomatico;
  beforeEach(() => {
    barra = document.createElement('div');
    avanzar = vi.fn<() => void>();
    fotos = () => Promise.resolve();
    auto = new CambioAutomatico({ intervalo: 6, inicio: 3, barra: () => barra, fotosListas: () => fotos(), avanzar });
  });
  afterEach(() => auto.destruir());
  const progreso = () => Number(barra.style.getPropertyValue('--progreso'));

  it('espera 3 s la primera vez y después avanza cada 6', async () => {
    auto.iniciar();
    expect(auto.disponible()).toBe(true);
    await pasan(8.9);
    expect(avanzar).not.toHaveBeenCalled();
    await pasan(0.2);
    expect(avanzar).toHaveBeenCalledTimes(1);
    await pasan(5.8);
    expect(avanzar).toHaveBeenCalledTimes(1);
    await pasan(0.3);
    expect(avanzar).toHaveBeenCalledTimes(2);
  });

  it('en pausa no avanza, y al reanudar sigue', async () => {
    auto.iniciar();
    await pasan(5);
    auto.pausar('foco');
    await pasan(60);
    expect(avanzar).not.toHaveBeenCalled();
    auto.reanudar('foco');
    await pasan(3.9);
    expect(avanzar).not.toHaveBeenCalled(); // sigue donde estaba
    await pasan(0.2);
    expect(avanzar).toHaveBeenCalledOnce();
  });

  it('con dos motivos de pausa, quitar uno no basta', async () => {
    auto.iniciar();
    auto.pausar('oculta');
    auto.pausar('raton-selector');
    auto.reanudar('oculta');
    await pasan(60);
    expect(avanzar).not.toHaveBeenCalled();
  });

  it('el botón se ve pausado solo si lo pausó la persona', () => {
    auto.iniciar();
    auto.pausar('foco');
    expect(auto.pausadoBoton()).toBe(false);
    auto.alternarBoton();
    expect(auto.pausadoBoton()).toBe(true);
    auto.alternarBoton();
    expect(auto.pausadoBoton()).toBe(false);
  });

  it('espera a las fotos; si se pausa mientras llegan, avanza al reanudar, una sola vez', async () => {
    let llegan!: () => void;
    const pedidas = vi.fn();
    fotos = () => new Promise((r) => { pedidas(); llegan = r; });
    auto.iniciar();
    await pasan(9.1);
    expect(pedidas).toHaveBeenCalledOnce();
    expect(avanzar).not.toHaveBeenCalled();
    auto.pausar('oculta');
    llegan();
    await asentar();
    expect(avanzar).not.toHaveBeenCalled();
    fotos = () => Promise.resolve();
    auto.reanudar('oculta');
    await asentar();
    expect(avanzar).toHaveBeenCalledOnce();
  });

  it('si las fotos fallan no se queda parada', async () => {
    fotos = () => Promise.reject(new Error('sin red'));
    auto.iniciar();
    await pasan(9.1);
    expect(avanzar).toHaveBeenCalledOnce();
  });

  it('al elegir la persona se acaba para siempre y la barra vuelve a cero', async () => {
    auto.iniciar();
    await pasan(6);
    expect(progreso()).toBeCloseTo(0.5);
    auto.detener();
    auto.iniciar();
    auto.reanudar('foco');
    await pasan(60);
    expect(avanzar).not.toHaveBeenCalled();
    expect(auto.disponible()).toBe(false);
    expect(progreso()).toBe(0);
  });
});
