import { ComponentFixture } from '@angular/core/testing';
import { aviso, boton, fallar, montar, preparar, pulsar, responder, texto, textos, todos, uno } from '../../../pruebas/utiles';
import { ResumenAdmin } from './admin-api';
import { AdminResumen } from './admin-resumen';
import { GraficoSemanas } from './grafico-semanas';

const semanas = (...n: number[]) => n.map((cantidad, i) => ({ desde: new Date(Date.UTC(2026, 0, 5 + 7 * i)).toISOString().slice(0, 10), cantidad }));
const RESUMEN: ResumenAdmin = {
  cuentas: { total: 200, activas: 190, desactivadas: 10, estudiantes: 150, profesores: 40, admins: 10, altas7Dias: 3, altas30Dias: 12_345 },
  accesos: { soloContrasena: 100, soloGoogle: 60, ambos: 40 },
  altasPorSemana: semanas(1, 2),
  actividad: { cuentasConUso7Dias: 21, cuentasConUso30Dias: 84, sesionesPorSemana: semanas(5, 0) },
  suscripciones: { vigentes: 4, manuales: 4, pasarela: 0 },
};

describe('/admin (resumen)', () => {
  let f: ComponentFixture<AdminResumen>;
  const partes = (titulo: string) => {
    const t = todos(f, '.tarjeta').find((x) => texto(x.querySelector('h3')) === titulo)!;
    return [...t.querySelectorAll('li')].map((li) => [
      texto(li.querySelector('.parte-nombre')), texto(li.querySelector('.parte-cifra')), li.querySelector<HTMLElement>('.parte-barra span')!.style.width,
    ]);
  };
  beforeEach(async () => {
    preparar();
    f = await montar(AdminResumen);
  });

  it('reparte las cuentas por rol y por forma de entrar, con su proporción', async () => {
    await responder('GET', '/api/admin/resumen', RESUMEN);
    expect(texto(uno(f, '.cifra-grande'))).toBe('200');
    expect(partes('Por rol')).toEqual([['Estudiantes', '150', '75%'], ['Docentes', '40', '20%'], ['Administración', '10', '5%']]);
    expect(partes('Cómo entran')).toEqual([['Solo con contraseña', '100', '50%'], ['Solo con Google', '60', '30%'], ['Con las dos', '40', '20%']]);
    expect(textos(f, '.cifra')).toContain('12.345');
  });

  it('cuenta las suscripciones vigentes por origen, y no inventa ingresos', async () => {
    await responder('GET', '/api/admin/resumen', RESUMEN);
    expect(partes('Por origen')).toEqual([['Manuales (activadas en el panel)', '4', '100%'], ['De la pasarela de pago', '0', '0%']]);
    expect(textos(f, '.pendiente .sin-dato')).toEqual(Array(4).fill('Sin datos todavía'));
  });

  it('sin suscripciones las barras quedan a cero, no en un valor imposible', async () => {
    await responder('GET', '/api/admin/resumen', { ...RESUMEN, suscripciones: { vigentes: 0, manuales: 0, pasarela: 0 } });
    expect(partes('Por origen').map((p) => p[2])).toEqual(['0%', '0%']);
  });

  it.each([
    [403, 'Tu cuenta ya no tiene permiso de administración. Si te lo han cambiado, sal y vuelve a ingresar.'],
    [500, 'No se ha podido cargar el resumen. Algo ha fallado en el servidor. Vuelve a intentarlo en un momento.'],
  ])('un %i se explica y se puede reintentar', async (estado, mensaje) => {
    await fallar('GET', '/api/admin/resumen', estado);
    expect(aviso(f)).toBe(mensaje);
    await pulsar(boton(f, 'Reintentar'));
    await responder('GET', '/api/admin/resumen', RESUMEN);
    expect(aviso(f)).toBeNull();
  });
});

describe('Gráfico por semanas', () => {
  const crear = (n: number[]) => {
    preparar();
    return montar(GraficoSemanas, { id: 'altas', titulo: 'Altas por semana', nota: 'Cuentas nuevas.', unidad: 'Altas', semanas: semanas(...n) });
  };

  it('la barra más alta llena el espacio y las demás van en proporción', async () => {
    const f = await crear([2, 8, 0, 4]);
    expect(todos(f, '.barra').map((b) => b.style.height)).toEqual(['25%', '100%', '0%', '50%']);
    expect(texto(uno(f, '.nota'))).toBe('Cuentas nuevas. 14 en 4 semanas.');
  });

  it('sin datos no divide entre cero', async () => {
    const f = await crear([0, 0]);
    expect(todos(f, '.barra').map((b) => b.style.height)).toEqual(['0%', '0%']);
  });

  it('enseña el valor de la última semana y el de la que se señala', async () => {
    const f = await crear([2, 8, 4]);
    expect(textos(f, '.valor')).toEqual(['4']);
    await pulsar(todos(f, '.columna')[1]);
    expect(texto(todos(f, '.columna')[1].querySelector('.valor'))).toBe('8');
    expect(textos(f, '.valor')).toEqual(['8']);
  });

  it('los mismos datos están en texto para el lector y en una tabla', async () => {
    const f = await crear([2, 8]);
    expect(uno(f, '[role=img]').getAttribute('aria-label')).toBe(
      'Altas por semana. semana del 5 de enero de 2026: 2; semana del 12 de enero de 2026: 8.',
    );
    expect(textos(f, 'tbody tr')).toEqual(['5 de enero de 20262', '12 de enero de 20268']);
  });

  it('rotula una de cada tres semanas contando desde la actual', async () => {
    const f = await crear([1, 1, 1, 1, 1]);
    expect(todos(f, '.semana').map((s) => !s.classList.contains('oculta'))).toEqual([false, true, false, false, true]);
  });
});
