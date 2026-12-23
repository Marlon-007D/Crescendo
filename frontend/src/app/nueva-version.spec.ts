import { NavigationError } from '@angular/router';
import { asentar } from '../pruebas/utiles';
import { recargarSiFaltaVersion } from './nueva-version';

const ORIGEN = 'https://dacapo.prueba';
const falta = (archivo = `${ORIGEN}/chunk-ABC.js`) => new TypeError(`Failed to fetch dynamically imported module: ${archivo}`);

describe('Tras un despliegue', () => {
  const assign = vi.fn();
  const pedir = vi.fn();
  beforeEach(() => {
    assign.mockReset();
    pedir.mockReset().mockResolvedValue(new Response());
    vi.stubGlobal('location', { origin: ORIGEN, assign });
    vi.stubGlobal('fetch', pedir);
  });
  const navegar = async (error: unknown, url = '/planes') => {
    recargarSiFaltaVersion(new NavigationError(1, url, error));
    await asentar();
  };

  it('renueva el archivo que falta sin la caché y carga la dirección que se pidió', async () => {
    await navegar(falta());
    expect(pedir).toHaveBeenCalledWith(`${ORIGEN}/chunk-ABC.js`, { cache: 'reload' });
    expect(assign).toHaveBeenCalledExactlyOnceWith('/planes');
  });

  it('solo una vez por dirección: si vuelve a fallar no entra en bucle', async () => {
    await navegar(falta());
    await navegar(falta());
    expect(assign).toHaveBeenCalledOnce();
    await navegar(falta(), '/ayuda');
    expect(assign).toHaveBeenLastCalledWith('/ayuda');
  });

  it('recarga aunque el archivo no se pueda renovar', async () => {
    pedir.mockRejectedValue(new Error('sin red'));
    await navegar(falta());
    expect(assign).toHaveBeenCalledOnce();
  });

  it('no pide archivos de otro sitio', async () => {
    await navegar(falta('https://otro.test/chunk-ABC.js'));
    expect(pedir).not.toHaveBeenCalled();
    expect(assign).toHaveBeenCalledOnce();
  });

  it('cualquier otro error no recarga nada', async () => {
    await navegar(new Error('otra cosa'));
    expect(assign).not.toHaveBeenCalled();
  });

  it('sin sessionStorage no recarga: no podría evitar el bucle', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado'); });
    await navegar(falta());
    expect(assign).not.toHaveBeenCalled();
  });
});
