import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay } from 'rxjs';
import { CatalogoRepositorio } from './catalogo.repositorio';
import { ClaseEnContexto, Curso, Instrumento, InstrumentoConCursos, InstrumentoResumen } from './modelos';

interface CatalogoJson {
  instrumentos: (Instrumento & { cursos: Curso[] })[];
}

/** Datos de prueba: un solo JSON estático, pedido una vez y compartido. */
@Injectable()
export class CatalogoJsonRepositorio extends CatalogoRepositorio {
  private readonly http = inject(HttpClient);
  private readonly datos$ = this.http
    .get<CatalogoJson>('datos/catalogo.json')
    .pipe(shareReplay({ bufferSize: 1, refCount: false }));

  instrumentos(): Observable<InstrumentoResumen[]> {
    return this.datos$.pipe(
      map((d) =>
        d.instrumentos.map(({ cursos, ...i }) => ({
          ...i,
          cursos: cursos.length,
          clases: cursos.reduce((n, c) => n + c.clases.length, 0),
          minutos: cursos.reduce((n, c) => n + c.clases.reduce((m, k) => m + k.duracionMin, 0), 0),
        })),
      ),
    );
  }

  instrumento(slug: string): Observable<InstrumentoConCursos | null> {
    return this.datos$.pipe(map((d) => d.instrumentos.find((i) => i.slug === slug) ?? null));
  }

  clase(id: string): Observable<ClaseEnContexto | null> {
    return this.datos$.pipe(
      map((d) => {
        for (const inst of d.instrumentos) {
          // todas las clases del instrumento en orden, para saber anterior y siguiente
          const lista = inst.cursos.flatMap((curso) => curso.clases.map((clase, i) => ({ clase, curso, numero: i + 1 })));
          const pos = lista.findIndex((x) => x.clase.id === id);
          if (pos === -1) continue;
          const { clase, curso, numero } = lista[pos];
          const ant = lista[pos - 1];
          const sig = lista[pos + 1];
          const { cursos: _, ...instrumento } = inst;
          return {
            clase,
            numero,
            curso,
            instrumento,
            anterior: ant ? { id: ant.clase.id, titulo: ant.clase.titulo } : null,
            siguiente: sig ? { id: sig.clase.id, titulo: sig.clase.titulo } : null,
            siguienteEsOtroCurso: !!sig && sig.curso.id !== curso.id,
          };
        }
        return null;
      }),
    );
  }
}
