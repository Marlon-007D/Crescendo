import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Sesion, destinoSeguro } from '../../sesion/sesion';
import { VentajasCuenta, type Ventaja } from './ventajas-cuenta';
import { BotonGoogle } from './boton-google';
import {
  MAX_BYTES, MIN_CARACTERES, bytes, caracteres, errorClaveNueva, errorCorreo, leerProblema, mensajeEspera, valor,
} from './formulario';

type CampoRegistro = 'nombre' | 'correo' | 'clave';

/**
 * /registro: crea una cuenta de estudiante y entra directamente. La contraseña sigue la política del
 * backend: al menos 12 caracteres, como mucho 72 bytes, sin el correo dentro y no de las más comunes.
 */
@Component({
  selector: 'app-registro',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, BotonGoogle, VentajasCuenta],
  styleUrl: './cuenta.css',
  template: `
    <section class="pagina pagina-cuenta">
      <div class="cuenta">
        <div class="cabeza">
          <div class="linea">
            <p class="etiqueta">Cuenta</p>
            <span class="insignia-prueba">[texto provisional]</span>
          </div>
          <h1 class="titulo-gigante">Crea tu cuenta</h1>
          <p class="promesa">Empieza hoy con la primera clase de piano.</p>
        </div>

        <form class="formulario superficie" novalidate (submit)="enviar($event)" aria-labelledby="titulo-form">
          <h2 id="titulo-form" class="sr-only">Datos de tu cuenta</h2>
          <p #aviso class="aviso" role="alert" tabindex="-1" [hidden]="!problema()">
            <span class="marca" aria-hidden="true">!</span>
            <span>
              {{ problema() }}
              @if (correoEnUso()) {
                <a routerLink="/ingresar" [queryParams]="volverParam()">Ingresa con ella</a>.
              }
            </span>
          </p>
          <app-boton-google [volver]="volver()" />

          <div class="campo" [class.invalido]="err().nombre">
            <label for="nombre">Nombre</label>
            <input #campo_nombre id="nombre" name="nombre" type="text" autocomplete="name" required
                   [value]="nombre()" (input)="cambiar('nombre', valor($event))" (blur)="tocar('nombre')"
                   [attr.aria-invalid]="err().nombre ? true : null"
                   [attr.aria-describedby]="err().nombre ? 'nombre-error' : null" />
            @if (err().nombre; as e) {
              <p class="error" id="nombre-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
            }
          </div>

          <div class="campo" [class.invalido]="err().correo">
            <label for="correo">Correo electrónico</label>
            <input #campo_correo id="correo" name="correo" type="email" inputmode="email" autocomplete="email"
                   autocapitalize="none" spellcheck="false" required
                   [value]="correo()" (input)="cambiar('correo', valor($event))" (blur)="tocar('correo')"
                   [attr.aria-invalid]="err().correo ? true : null"
                   [attr.aria-describedby]="err().correo ? 'correo-error' : null" />
            @if (err().correo; as e) {
              <p class="error" id="correo-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
            }
          </div>

          <div class="campo" [class.invalido]="err().clave">
            <label for="clave">Contraseña</label>
            <p class="ayuda" id="clave-ayuda">
              Al menos {{ min }} caracteres; una frase que recuerdes sirve. Sin reglas de mayúsculas ni símbolos.
            </p>
            <div class="con-boton">
              <input #campo_clave id="clave" name="clave" [type]="verClave() ? 'text' : 'password'"
                     autocomplete="new-password" autocapitalize="none" spellcheck="false" required
                     [value]="clave()" (input)="cambiar('clave', valor($event))" (blur)="tocar('clave')"
                     [attr.aria-invalid]="err().clave ? true : null"
                     [attr.aria-describedby]="err().clave ? 'clave-ayuda clave-error' : 'clave-ayuda clave-cuenta'" />
              <button type="button" class="ver" aria-controls="clave" (click)="verClave.set(!verClave())">
                {{ verClave() ? 'Ocultar' : 'Mostrar' }}<span class="sr-only"> contraseña</span>
              </button>
            </div>
            @if (err().clave; as e) {
              <p class="error" id="clave-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
            } @else {
              <p class="contador" id="clave-cuenta">{{ cuenta() }}</p>
            }
          </div>

          <button type="submit" class="boton-principal" [attr.aria-disabled]="enviando()">
            {{ enviando() ? 'Creando la cuenta…' : 'Crear la cuenta' }}
          </button>
          <p class="cambio">¿Ya tienes cuenta? <a routerLink="/ingresar" [queryParams]="volverParam()">Ingresa</a></p>
        </form>

        <app-ventajas-cuenta [ventajas]="ventajas" etiqueta="Lo que tienes al crear tu cuenta" />
      </div>
    </section>
  `,
})
export class Registro {
  protected readonly ventajas: readonly Ventaja[] = [
    { icono: 'gratis', texto: 'Empieza gratis' },
    { icono: 'ritmo', texto: 'Aprende a tu ritmo' },
    { icono: 'volver', texto: 'Vuelve a la clase cuando quieras' },
  ];

  readonly volver = input<string>();

  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly aviso = viewChild.required<ElementRef<HTMLElement>>('aviso');
  private readonly campoNombre = viewChild.required<ElementRef<HTMLInputElement>>('campo_nombre');
  private readonly campoCorreo = viewChild.required<ElementRef<HTMLInputElement>>('campo_correo');
  private readonly campoClave = viewChild.required<ElementRef<HTMLInputElement>>('campo_clave');
  private readonly campos = { nombre: this.campoNombre, correo: this.campoCorreo, clave: this.campoClave };

  protected readonly min = MIN_CARACTERES;
  protected readonly valor = valor;
  protected readonly nombre = signal('');
  protected readonly correo = signal('');
  protected readonly clave = signal('');
  protected readonly verClave = signal(false);
  protected readonly enviando = signal(false);
  protected readonly problema = signal<string | null>(null);
  protected readonly correoEnUso = signal(false);
  private readonly tocados = signal<ReadonlySet<CampoRegistro>>(new Set());
  private readonly enviado = signal(false);
  /** Mensajes que mandó el backend, por campo; se borran al cambiar ese campo */
  private readonly delServidor = signal<Partial<Record<CampoRegistro, string>>>({});
  private bloqueadoHasta = 0;

  /** Errores de cada campo (solo los que toca enseñar: tras salir del campo con algo escrito, o tras enviar). */
  protected readonly err = computed(() => {
    const todos = this.errores();
    const servidor = this.delServidor();
    const ver = (c: CampoRegistro) => this.enviado() || (this.tocados().has(c) && this.valorDe(c) !== '');
    return {
      nombre: (ver('nombre') && todos.nombre) || servidor.nombre || null,
      correo: (ver('correo') && todos.correo) || servidor.correo || null,
      clave: (ver('clave') && todos.clave) || servidor.clave || null,
    };
  });

  /** "Llevas 5 de 12 caracteres" mientras falta; aviso cerca del límite de bytes. */
  protected readonly cuenta = computed(() => {
    const c = this.clave();
    const n = caracteres(c);
    if (n < MIN_CARACTERES) return `Llevas ${n} de ${MIN_CARACTERES} caracteres.`;
    const quedan = MAX_BYTES - bytes(c);
    return quedan <= 12 ? `Longitud correcta. Te quedan ${quedan} bytes de ${MAX_BYTES}.` : 'Longitud correcta.';
  });

  protected readonly volverParam = computed(() => (this.volver() ? { volver: this.volver() } : {}));

  private errores(): Record<CampoRegistro, string | null> {
    const nombre = this.nombre().trim();
    return {
      nombre: !nombre ? 'Escribe tu nombre.' : nombre.length > 80 ? 'El nombre puede tener hasta 80 caracteres.' : null,
      correo: errorCorreo(this.correo()),
      clave: errorClaveNueva(this.clave(), this.correo()),
    };
  }

  private valorDe(c: CampoRegistro): string {
    return { nombre: this.nombre, correo: this.correo, clave: this.clave }[c]();
  }

  protected cambiar(c: CampoRegistro, v: string): void {
    ({ nombre: this.nombre, correo: this.correo, clave: this.clave })[c].set(v);
    if (this.delServidor()[c]) this.delServidor.update((s) => ({ ...s, [c]: undefined }));
    if (c === 'correo') this.correoEnUso.set(false);
  }

  protected tocar(c: CampoRegistro): void {
    this.tocados.update((s) => new Set(s).add(c));
  }

  protected async enviar(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.enviando()) return;
    this.enviado.set(true);
    const errores = this.errores();
    const primero = (['nombre', 'correo', 'clave'] as const).find((c) => errores[c]);
    if (primero) return this.enfocar(this.campos[primero]());

    const espera = Math.ceil((this.bloqueadoHasta - Date.now()) / 1000);
    if (espera > 0) return this.avisar(mensajeEspera(espera));

    this.enviando.set(true);
    this.problema.set(null);
    this.correoEnUso.set(false);
    try {
      await this.sesion.registrar({ nombre: this.nombre().trim(), correo: this.correo().trim(), clave: this.clave() });
      await this.router.navigateByUrl(destinoSeguro(this.volver(), this.sesion.usuario()?.rol));
    } catch (e) {
      const p = leerProblema(e);
      if (p.estado === 409) {
        this.delServidor.set({ correo: 'Ya existe una cuenta con ese correo.' });
        this.correoEnUso.set(true);
        this.avisar('Ya existe una cuenta con ese correo.');
      } else if (p.estado === 400 && Object.keys(p.campos).length) {
        const deCampos = p.campos as Partial<Record<CampoRegistro, string>>;
        this.delServidor.set(deCampos);
        const c = (['nombre', 'correo', 'clave'] as const).find((k) => deCampos[k]);
        if (c) this.enfocar(this.campos[c]());
        else this.avisar(p.mensaje);
      } else {
        if (p.estado === 429 && p.espera) this.bloqueadoHasta = Date.now() + p.espera * 1000;
        this.avisar(p.mensaje);
      }
    } finally {
      this.enviando.set(false);
    }
  }

  private avisar(mensaje: string): void {
    this.problema.set(mensaje);
    this.enfocar(this.aviso());
  }

  private enfocar(el: ElementRef<HTMLElement>): void {
    afterNextRender(() => el.nativeElement.focus(), { injector: this.injector });
  }
}
