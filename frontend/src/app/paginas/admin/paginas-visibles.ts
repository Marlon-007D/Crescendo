/**
 * Números de página que se enseñan (desde 0), con null donde van puntos suspensivos: siempre la primera y la
 * última, la actual y sus vecinas; cerca de un extremo, un bloque de cinco, así «…» nunca esconde una sola página.
 * Como mucho 7 elementos, para que quepan en una fila de 375 px con botones de 44 px.
 *   paginasVisibles(0, 20) → [0, 1, 2, 3, 4, null, 19]
 *   paginasVisibles(9, 20) → [0, null, 8, 9, 10, null, 19]
 */
export function paginasVisibles(actual: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i);
  const ultima = total - 1;
  // cerca de un extremo, un bloque de 5 pegado a ese extremo
  let desde = Math.max(1, actual - 1);
  let hasta = Math.min(ultima - 1, actual + 1);
  if (actual <= 3) {
    desde = 1;
    hasta = 4;
  } else if (actual >= ultima - 3) {
    desde = ultima - 4;
    hasta = ultima - 1;
  }
  const r: (number | null)[] = [0];
  if (desde > 1) r.push(null);
  for (let i = desde; i <= hasta; i++) r.push(i);
  if (hasta < ultima - 1) r.push(null);
  r.push(ultima);
  return r;
}
