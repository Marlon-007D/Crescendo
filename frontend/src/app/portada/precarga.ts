import { instrumentoGuardado } from '../tema.service';
import { InstrumentoId, srcset, temaDe } from '../temas';

/**
 * Precarga la foto grande del instrumento del tema guardado (guitarra si no hay ninguno),
 * con prioridad alta. Se llama al cargar la ruta de la portada, en paralelo con su código:
 * así la foto no espera al JS y las demás rutas (p. ej. /clases/:id) no descargan ninguna.
 * Los otros dos instrumentos los pide la propia portada con prioridad baja.
 */
export function precargarFotoPortada(id: InstrumentoId = instrumentoGuardado()): void {
  if (document.head.querySelector(`link[data-precarga="${id}"]`)) return;
  const t = temaDe(id);
  const l = document.createElement('link');
  l.rel = 'preload';
  l.as = 'image';
  l.type = 'image/avif'; // sin AVIF el navegador lo ignora y usa el WebP del <picture>
  l.setAttribute('imagesrcset', srcset(t.foto, 'avif'));
  l.setAttribute('imagesizes', t.sizes); // igual que en el <img>: si no, se bajaría dos veces
  l.setAttribute('fetchpriority', 'high');
  l.dataset['precarga'] = id;
  document.head.append(l);
}
