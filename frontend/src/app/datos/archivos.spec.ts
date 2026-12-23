import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { fallar, peticion, preparar, sinPeticiones } from '../../pruebas/utiles';
import { ArchivoMaterial, DescargaArchivos, MAX_ARCHIVO_BYTES, errorArchivo, mensajeDescarga, nombreTipo, tamanoLegible } from './archivos';

const archivo = (nombre: string, tipo: string, bytes = 10): File => {
  const f = new File(['x'], nombre, { type: tipo });
  Object.defineProperty(f, 'size', { value: bytes });
  return f;
};

describe('errorArchivo', () => {
  it.each([
    [archivo('partitura.pdf', 'application/pdf'), null],
    [archivo('FOTO.JPEG', ''), null], // algunos sistemas no dan el tipo: vale la extensión
    [archivo('tope.mp3', 'audio/mpeg', MAX_ARCHIVO_BYTES), null],
    [archivo('pasado.mp3', 'audio/mpeg', MAX_ARCHIVO_BYTES + 1), 'El archivo puede ocupar como máximo 20 MB.'],
    [archivo('vacio.pdf', 'application/pdf', 0), 'El archivo está vacío.'],
    [archivo('programa.exe', 'application/octet-stream'), 'Solo se admiten archivos PDF, PNG, JPG o MP3.'],
    [archivo('pagina.pdf.html', 'text/html'), 'Solo se admiten archivos PDF, PNG, JPG o MP3.'],
    [null, 'Elige un archivo.'],
  ])('%#', (f, esperado) => {
    expect(errorArchivo(f)).toBe(esperado);
  });
});

describe('textos de los archivos', () => {
  it.each([[0, '1 KB'], [340 * 1024, '340 KB'], [1.25 * 1024 * 1024, '1,3 MB'], [20 * 1024 * 1024, '20 MB']])('%d bytes → %s', (b, t) => {
    expect(tamanoLegible(b)).toBe(t);
  });

  it('el tipo, con un nombre que se entiende', () => {
    expect([nombreTipo('application/pdf'), nombreTipo('audio/mpeg'), nombreTipo('text/x')]).toEqual(['PDF', 'Audio MP3', 'Archivo']);
  });

  it.each([
    [401, 'Inicia sesión para descargar este archivo.'],
    [403, 'Este archivo es solo para suscriptores.'],
    [404, 'Ese archivo ya no está disponible.'],
    [0, 'No hemos podido conectar con el servidor. Comprueba tu conexión.'],
    [500, 'No se ha podido descargar el archivo. Vuelve a intentarlo.'],
  ])('un %i al descargar se explica', (status, mensaje) => {
    expect(mensajeDescarga(new HttpErrorResponse({ status }))).toBe(mensaje);
  });
});

describe('DescargaArchivos', () => {
  const URL_ARCHIVO = '/api/materiales/0f8fad5b-d9cb-469f-a165-70867728950e/archivo';
  const a: ArchivoMaterial = { url: URL_ARCHIVO, nombre: 'partitura.pdf', tipo: 'application/pdf', tamano: 3 };
  let guardados: string[];

  beforeEach(() => {
    preparar();
    guardados = [];
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:prueba', revokeObjectURL: () => undefined }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      guardados.push(`${this.download} ← ${this.href}`);
    });
  });

  it('lo pide a la API y lo guarda con su nombre, sin dejar el enlace en la página', async () => {
    const hecho = TestBed.inject(DescargaArchivos).descargar(a);
    (await peticion('GET', URL_ARCHIVO)).flush(new Blob(['pdf']));
    await hecho;
    expect(guardados).toEqual(['partitura.pdf ← blob:prueba']);
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it.each(['https://malo.test/x', '//malo.test/api/materiales/x/archivo', '/api/auth/yo', `${URL_ARCHIVO}/../../../auth/yo`])(
    'no pide otra cosa que un archivo de la API: %s',
    async (url) => {
      await expect(TestBed.inject(DescargaArchivos).descargar({ ...a, url })).rejects.toThrow('Ruta de archivo no válida');
      await sinPeticiones();
    },
  );

  it('si falla, no guarda nada', async () => {
    const hecho = TestBed.inject(DescargaArchivos).descargar(a).catch((e: unknown) => mensajeDescarga(e));
    await fallar('GET', URL_ARCHIVO, 404, new Blob());
    expect(await hecho).toBe('Ese archivo ya no está disponible.');
    expect(guardados).toEqual([]);
  });
});
