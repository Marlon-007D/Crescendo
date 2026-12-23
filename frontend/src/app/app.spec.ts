import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, RouterOutlet } from '@angular/router';
import { PaginaVacia, asentar, conSesionDe, montar, preparar, url } from '../pruebas/utiles';
import { App } from './app';

const listo = signal(false);
@Component({ template: '<h1>Una</h1>' })
class Una {}
@Component({ template: '<button>Nada</button>@if (listo()) {<h1>Tarde</h1>}' })
class ConDatos {
  readonly listo = listo;
}
@Component({ imports: [RouterOutlet], template: '<main id="contenido" tabindex="-1"><router-outlet /></main>' })
class Marco {}

describe('Aplicación', () => {
  let f: ComponentFixture<App>;
  beforeEach(async () => {
    listo.set(false);
    preparar({
      rutas: [
        {
          path: '', component: Marco, data: { descripcion: 'Del marco' },
          children: [
            { path: 'una', component: Una, title: 'Una · Da Capo', data: { descripcion: 'La página una' } },
            { path: 'datos', component: ConDatos, title: 'Datos', data: { indexar: false } },
          ],
        },
        { path: 'admin', component: PaginaVacia, data: { roles: ['ADMIN'], protegida: true } },
        { path: 'profesor', component: PaginaVacia, data: { roles: ['PROFESOR', 'ADMIN'], protegida: true } },
        { path: '**', component: PaginaVacia },
      ],
    });
    f = await montar(App);
  });
  const ir = async (a: string) => {
    await TestBed.inject(Router).navigateByUrl(a);
    await asentar();
  };

  describe('foco al cambiar de página', () => {
    it('la primera carga no lo mueve; después va al título de la página nueva', async () => {
      await ir('/una');
      expect(document.activeElement).toBe(document.body);
      await ir('/otra');
      await ir('/una');
      expect(document.activeElement?.tagName).toBe('H1');
    });

    it('si el título llega con los datos, espera en el contenido y pasa a él', async () => {
      await ir('/una');
      await ir('/datos');
      expect(document.activeElement?.id).toBe('contenido');
      listo.set(true);
      await asentar();
      expect(document.activeElement?.textContent).toBe('Tarde');
    });

    it('si mientras tanto se ha movido el foco, no se lo quita', async () => {
      await ir('/una');
      await ir('/datos');
      const b = (f.nativeElement as HTMLElement).querySelector('button')!;
      b.focus();
      listo.set(true);
      await asentar();
      expect(document.activeElement).toBe(b);
    });

    it('cambiar solo los filtros o ir a una sección no mueve el foco', async () => {
      await ir('/una');
      await ir('/una?q=1');
      expect(document.activeElement).toBe(document.body);
      await ir('/datos#seccion');
      expect(document.activeElement).toBe(document.body);
    });
  });

  describe('si la sesión cambia estando en una pantalla', () => {
    it('un módulo que ya no es para ese rol se cambia por el inicio del rol nuevo', async () => {
      await conSesionDe('ADMIN');
      await ir('/admin');
      await conSesionDe('ESTUDIANTE', { id: 'otra' });
      await asentar();
      expect(url()).toBe('/estudiante');
    });

    it('si el rol nuevo también entra, se queda', async () => {
      await conSesionDe('PROFESOR');
      await ir('/profesor');
      await conSesionDe('ADMIN', { id: 'otra' });
      await asentar();
      expect(url()).toBe('/profesor');
    });

    it('en /ingresar sigue al destino pedido, pero nunca a otro sitio', async () => {
      await ir('/ingresar?volver=%2Festudiante%2Fcuenta');
      await conSesionDe('ESTUDIANTE');
      await asentar();
      expect(url()).toBe('/estudiante/cuenta');
      await ir('/registro?volver=%2F%2Fmalo.test');
      await conSesionDe('PROFESOR', { id: 'otra' });
      await asentar();
      expect(url()).toBe('/profesor');
    });

    it('en una página pública no se mueve a nadie', async () => {
      await ir('/una');
      await conSesionDe('ADMIN');
      await asentar();
      expect(url()).toBe('/una');
    });
  });

  describe('SEO de cada página', () => {
    const meta = (s: string) => document.head.querySelector<HTMLMetaElement>(`meta[${s}]`)?.content ?? null;
    afterEach(() => document.head.querySelectorAll('meta[name=description], meta[name=robots], meta[property]').forEach((m) => m.remove()));

    it('pone la descripción más concreta y el título', async () => {
      await ir('/una');
      expect([meta('name="description"'), meta('property="og:description"'), meta('property="og:title"')]).toEqual(['La página una', 'La página una', 'Una · Da Capo']);
      await ir('/otra');
      expect(meta('name="description"')).toContain('Aprende piano desde cero');
    });

    it('noindex solo en las páginas marcadas, y se quita al salir', async () => {
      await ir('/datos');
      expect(meta('name="robots"')).toBe('noindex, nofollow');
      await ir('/una');
      expect(meta('name="robots"')).toBeNull();
    });
  });
});
