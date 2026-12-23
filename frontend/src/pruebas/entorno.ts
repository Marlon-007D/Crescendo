import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { compartido, navegadorNuevo, prepararNavegador } from './navegador';

/** Se ejecuta antes de cada archivo de pruebas (setupFiles en angular.json). */
prepararNavegador();
beforeEach(navegadorNuevo);

/**
 * Las peticiones que la prueba dejó a propósito sin contestar se cortan con la pantalla todavía montada: si no,
 * su límite de tiempo (8-10 s) saltaría en mitad de otra prueba.
 */
const recogidas = compartido('recogidas', () => [] as TestRequest[]);
afterEach(async () => {
  const http = TestBed.inject(HttpTestingController, null, { optional: true });
  const abiertas = [...recogidas.splice(0), ...(http?.match(() => true) ?? [])].filter((p) => !p.cancelled);
  for (const p of abiertas) p.error(new ProgressEvent('error'));
  if (abiertas.length) await new Promise((r) => setTimeout(r, 0));
});
