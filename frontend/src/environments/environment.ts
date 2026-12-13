/**
 * Entorno de producción (ng build). La dirección de la API se fija al compilar, con la variable
 * DACAPO_API_URL y el script scripts/compilar-produccion.mjs (npm run build:produccion), que la pasa a
 * ng build con --define. Sin ella (un ng build a secas) queda vacía: la API se pide al mismo origen que la
 * web (/api/...). Ninguna dirección real está escrita aquí (docs/despliegue.md).
 */
declare const DACAPO_API_URL: string | undefined;

export const environment = {
  apiUrl: typeof DACAPO_API_URL === 'string' ? DACAPO_API_URL : '',
};
