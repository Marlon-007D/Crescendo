import { ComponentFixture, TestBed } from '@angular/core/testing';
import { fijarMedio, observadoresDe, ponerALaVista } from '../../pruebas/navegador';
import { asentar, boton, hayBoton, montar, preparar, pulsar, texto, textos, todos, uno } from '../../pruebas/utiles';
import { TemaService } from '../tema.service';
import { Inicio } from './inicio';

describe('Portada e inicio', () => {
  let f: ComponentFixture<Inicio>;
  beforeEach(() => preparar());
  const visible = () => todos(f, '.instrumento').filter((i) => !i.hasAttribute('aria-hidden')).map((i) => i.dataset['id']);
  const opcion = (nombre: string) => boton(f, nombre);

  it('abre con el piano, y el lector solo lee el instrumento que se ve', async () => {
    f = await montar(Inicio);
    expect(visible()).toEqual(['piano']);
    expect(uno(f, '.instrumento[data-id=piano] img').getAttribute('alt')).toContain('Piano vertical');
  });

  it('con un solo instrumento abierto no hay cambio automático ni su botón', async () => {
    f = await montar(Inicio);
    expect(hayBoton(f, 'Pausar cambio automático')).toBe(false);
    expect(todos(f, '.progreso')).toHaveLength(0);
  });

  it('elegir uno cerrado lo muestra, lo guarda y lo anuncia como «próximamente»', async () => {
    f = await montar(Inicio);
    await pulsar(opcion('Violín'));
    expect(visible()).toEqual(['violin']);
    expect(texto(uno(f, '[aria-live]'))).toBe('Mostrando violín (próximamente)');
    expect(TestBed.inject(TemaService).guardado()).toBe('violin');
    await pulsar(opcion('Piano'));
    expect(texto(uno(f, '[aria-live]'))).toBe('Mostrando piano');
  });

  it('la animación acaba con el nuevo a la vista y los demás ocultos, aunque se elija a mitad de otra', async () => {
    fijarMedio('(prefers-reduced-motion: no-preference)', false);
    fijarMedio('(prefers-reduced-motion: reduce)', true);
    f = await montar(Inicio);
    opcion('Violín').click();
    TestBed.tick();
    await pulsar(opcion('Guitarra'));
    const opacidad = (id: string) => Number(uno(f, `.instrumento[data-id=${id}]`).style.opacity);
    await vi.waitFor(() => expect(opacidad('guitarra')).toBe(1), 10_000);
    expect(opacidad('piano')).toBe(0);
    expect(opacidad('violin')).toBeLessThanOrEqual(0.01);
  });

  it('los adornos cambian de sitio entre celular y escritorio', async () => {
    f = await montar(Inicio);
    const metronomo = () => uno(f, '.adorno[data-tema=piano]').style.width;
    expect(metronomo()).toBe('7.5vw');
    fijarMedio('(max-width: 1279px)', true);
    await asentar();
    expect(metronomo()).toBe('11vw');
  });

  it('al salir de la portada vuelve el instrumento guardado', async () => {
    f = await montar(Inicio);
    const t = TestBed.inject(TemaService);
    t.mostrar('guitarra');
    f.destroy();
    expect(t.instrumento()).toBe('piano');
  });

  describe('cinta', () => {
    const cinta = () => uno(f, 'app-cinta');
    const quieta = () => uno(cinta(), '.cinta').classList.contains('quieta');

    it('se mueve solo a la vista y se puede pausar', async () => {
      f = await montar(Inicio);
      expect(quieta()).toBe(true);
      ponerALaVista(cinta(), true);
      await asentar();
      expect(quieta()).toBe(false);
      await pulsar(boton(cinta(), 'Pausar la cinta'));
      expect(quieta()).toBe(true);
      await pulsar(boton(cinta(), 'Reanudar la cinta'));
      expect(quieta()).toBe(false);
      ponerALaVista(cinta(), false);
      await asentar();
      expect(quieta()).toBe(true);
    });

    it('sus fotos se piden solo al acercarse y ya no se quitan; el lector lee cada texto una vez', async () => {
      f = await montar(Inicio);
      expect(todos(cinta(), 'img')).toHaveLength(0);
      ponerALaVista(cinta(), true);
      ponerALaVista(cinta(), false);
      await asentar();
      expect(todos(cinta(), 'img')).toHaveLength(16);
      expect(textos(cinta(), 'p.sr-only')).toEqual(['Piano, Desde cero, En español, A tu ritmo. Da capo, Volver al principio, Practicar, Repetir.']);
      expect(todos(cinta(), '.fila').every((x) => x.getAttribute('aria-hidden') === 'true')).toBe(true);
    });

    it('al salir deja de observar', async () => {
      f = await montar(Inicio);
      const c = cinta();
      expect(observadoresDe(c)).toBe(2);
      f.destroy();
      expect(observadoresDe(c)).toBe(0);
    });
  });

  describe('entrada de las secciones', () => {
    const debajo = () => vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 5000, bottom: 5100 } as DOMRect);

    it('lo que está más abajo aparece una sola vez, al llegar', async () => {
      debajo();
      f = await montar(Inicio);
      const fila = uno(f, 'app-para-quien .fila');
      expect(fila.classList.contains('aparece')).toBe(true);
      ponerALaVista(fila, false);
      expect(fila.classList.contains('visto')).toBe(false);
      ponerALaVista(fila, true);
      expect(fila.classList.contains('visto')).toBe(true);
      expect(observadoresDe(fila)).toBe(0);
    });

    it('con movimiento reducido, o si ya se ve, no se esconde nada', async () => {
      f = await montar(Inicio);
      expect(todos(f, '.aparece')).toHaveLength(0);
      TestBed.resetTestingModule();
      preparar();
      debajo();
      fijarMedio('(prefers-reduced-motion: reduce)', true);
      f = await montar(Inicio);
      expect(todos(f, '.aparece')).toHaveLength(0);
    });
  });

  it('las secciones que enlaza el pie existen, y los textos sin confirmar lo dicen', async () => {
    f = await montar(Inicio);
    for (const id of ['como-funciona', 'para-quien-es', 'quienes-somos', 'lista-de-espera']) {
      expect(texto(uno(f, `#${id} .insignia-prueba`))).toBe('[texto provisional]');
    }
    expect(boton(f, 'Conoce a los profesores').getAttribute('href')).toBe('/profesores');
  });
});
