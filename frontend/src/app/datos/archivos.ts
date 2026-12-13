import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { lastValueFrom, timeout } from 'rxjs';
import { API_URL } from './api';

/** Archivo subido a un material: la ruta de la API que lo descarga, su nombre, tipo MIME y bytes. */
export interface ArchivoMaterial {
  url: string;
  nombre: string;
  tipo: string;
  tamano: number;
}

/** Lo que se acepta al subir (el servidor lo vuelve a comprobar por el contenido del archivo). */
export const ACEPTA_ARCHIVOS = '.pdf,.png,.jpg,.jpeg,.mp3,application/pdf,image/png,image/jpeg,audio/mpeg';
export const MAX_ARCHIVO_BYTES = 20 * 1024 * 1024;
const TIPOS = new Set(['application/pdf', 'image/png', 'image/jpeg', 'audio/mpeg']);
const EXTENSIONES = /\.(pdf|png|jpe?g|mp3)$/i;

const NOMBRES_TIPO: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/png': 'Imagen PNG',
  'image/jpeg': 'Imagen JPG',
  'audio/mpeg': 'Audio MP3',
};

export function nombreTipo(mime: string): string {
  return NOMBRES_TIPO[mime] ?? 'Archivo';
}

/** 1,2 MB · 340 KB */
export function tamanoLegible(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString('es', { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** null si el archivo elegido vale (tipo por extensión o MIME, y tamaño); si no, el mensaje. */
export function errorArchivo(f: File | null): string | null {
  if (!f) return 'Elige un archivo.';
  if (!TIPOS.has(f.type) && !EXTENSIONES.test(f.name)) return 'Solo se admiten archivos PDF, PNG, JPG o MP3.';
  if (f.size === 0) return 'El archivo está vacío.';
  if (f.size > MAX_ARCHIVO_BYTES) return 'El archivo puede ocupar como máximo 20 MB.';
  return null;
}

/**
 * Descarga el archivo de un material con la sesión: un enlace normal no llevaría el token (va en memoria,
 * no en una cookie), así que se pide como blob por HttpClient y se guarda con su nombre.
 */
@Injectable({ providedIn: 'root' })
export class DescargaArchivos {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  async descargar(a: ArchivoMaterial): Promise<void> {
    // solo rutas de la propia API: la URL viene del servidor, pero no se sigue otra cosa
    if (!/^\/api\/materiales\/[0-9a-f-]{36}\/archivo$/.test(a.url)) throw new Error('Ruta de archivo no válida');
    const blob = await lastValueFrom(this.http.get(`${this.api}${a.url}`, { responseType: 'blob' }).pipe(timeout(120_000)));
    const enlace = document.createElement('a');
    const url = URL.createObjectURL(blob);
    enlace.href = url;
    enlace.download = a.nombre;
    enlace.rel = 'noopener';
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

/** Mensaje para un fallo al descargar (el cuerpo es un blob, así que se decide por el estado). */
export function mensajeDescarga(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 401) return 'Inicia sesión para descargar este archivo.';
    if (e.status === 403) return 'Este archivo es solo para suscriptores.';
    if (e.status === 404) return 'Ese archivo ya no está disponible.';
    if (e.status === 0) return 'No hemos podido conectar con el servidor. Comprueba tu conexión.';
  }
  return 'No se ha podido descargar el archivo. Vuelve a intentarlo.';
}
