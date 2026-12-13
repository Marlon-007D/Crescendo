import { ChangeDetectionStrategy, Component, ElementRef, Injector, OnInit, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Sesion, destinoSeguro } from '../../sesion/sesion';
import { VentajasCuenta, type Ventaja } from './ventajas-cuenta';
import { BotonGoogle, tomarVolverGoogle } from './boton-google';
import { errorCorreo, leerProblema, mensajeEspera, valor } from './formulario';

/** ?error= que deja el ingreso con Google. Genéricos: nunca el motivo interno. */
const ERRORES_GOOGLE: Record<string, string> = {
  google: 'No se pudo continuar con Google. Vuelve a intentarlo o ingresa con tu correo.',
  'google-no-disponible': 'El ingreso con Google todavía no está disponible. Ingresa con tu correo y tu contraseña.',
};

/**
 * /ingresar. El error de credenciales es siempre el mismo ("Correo o contraseña incorrectos."), exista o
 * no el correo. Tras un 429 ese correo no se vuelve a enviar hasta que pasa el tiempo de Retry-After.
 */
@Component({
  selector: 'app-ingresar',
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
          <h1 class="titulo-gigante">Ingresar</h1>
          <p class="promesa">Qué bien verte de nuevo. Tus cursos siguen donde los dejaste.</p>
        </div>

        <form class="formulario superficie" novalidate (submit)="enviar($event)" aria-labelledby="titulo-form">
          <h2 id="titulo-form" class="sr-only">Ingresa con Google o con tu correo y tu contraseña</h2>
          @if (motivo() === 'caducada') {
            <p class="aviso info" role="status">Tu sesión ha caducado. Vuelve a ingresar para seguir.</p>
          }
          <p #aviso class="aviso" role="alert" tabindex="-1" [hidden]="!problema()">
            <span class="marca" aria-hidden="true">!</span><span>{{ problema() }}</span>
          </p>
          <app-boton-google [volver]="volver()" />

          <div class="campo" [class.invalido]="errCorreo()">
            <label for="correo">Correo electrónico</label>
            <input #campoCorreo id="correo" name="correo" type="email" inputmode="email" autocomplete="username"
                   autocapitalize="none" spellcheck="false" required
                   [value]="correo()" (input)="correo.set(valor($event))" (blur)="tocado.add('correo'); tocar()"
                   [attr.aria-invalid]="errCorreo() ? true : null"
                   [attr.aria-describedby]="errCorreo() ? 'correo-error' : null" />
            @if (errCorreo(); as e) {
              <p class="error" id="correo-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
            }
          </div>

          <div class="campo" [class.invalido]="errClave()">
            <label for="clave">Contraseña</label>
            <div class="con-boton">
              <input #campoClave id="clave" name="clave" [type]="verClave() ? 'text' : 'password'"
                     autocomplete="current-password" autocapitalize="none" spellcheck="false" required
                     [value]="clave()" (input)="clave.set(valor($event))" (blur)="tocado.add('clave'); tocar()"
                     [attr.aria-invalid]="errClave() ? true : null"
                     [attr.aria-describedby]="errClave() ? 'clave-error' : null" />
              <button type="button" class="ver" aria-controls="clave" (click)="verClave.set(!verClave())">
                {{ verClave() ? 'Ocultar' : 'Mostrar' }}<span class="sr-only"> contraseña</span>
              </button>
            </div>
            @if (errClave(); as e) {
              <p class="error" id="clave-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
            }
          </div>

          <button type="submit" class="boton-principal" [attr.aria-disabled]="enviando()">
            {{ enviando() ? 'Ingresando…' : 'Ingresar' }}
          </button>
          <p class="cambio">¿Aún no tienes cuenta? <a routerLink="/registro" [queryParams]="volverParam()">Crea una</a></p>
        </form>

        <app-ventajas-cuenta [ventajas]="ventajas" etiqueta="Lo que te espera al ingresar" />
      </div>
    </section>
  `,
})
export class Ingresar implements OnInit {
  protected readonly ventajas: readonly Ventaja[] = [
    { icono: 'retomar', texto: 'Retoma la clase donde la dejaste' },
    { icono: 'progreso', texto: 'Mira cuánto llevas de cada curso' },
    { icono: 'materiales', texto: 'Ten a mano los materiales de tus clases' },
  ];

  /** ?volver=/ruta (desde la guarda), ?motivo=caducada (desde el interceptor) y ?error=google (desde Google) */
  readonly volver = input<string>();
  readonly motivo = input<string>();
  readonly error = input<string>();

  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly aviso = viewChild.required<ElementRef<HTMLElement>>('aviso');
  private readonly campoCorreo = viewChild.required<ElementRef<HTMLInputElement>>('campoCorreo');
  private readonly campoClave = viewChild.required<ElementRef<HTMLInputElement>>('campoClave');

  protected readonly valor = valor;
  protected readonly correo = signal('');
  protected readonly clave = signal('');
  protected readonly verClave = signal(false);
  protected readonly enviando = signal(false);
  protected readonly problema = signal<string | null>(null);
  /** Campos que ya perdieron el foco con algo escrito, o todos tras el primer envío */
  protected readonly tocado = new Set<string>();
  private readonly revision = signal(0);
  private readonly enviado = signal(false);
  /** Tras un 429: el correo bloqueado (el límite del backend es por correo y por IP) y hasta cuándo */
  private bloqueo = { correo: '', hasta: 0 };

  protected readonly errCorreo = computed(() => (this.mostrar('correo') ? errorCorreo(this.correo()) : null));
  protected readonly errClave = computed(() =>
    this.mostrar('clave') && !this.clave() ? 'Escribe tu contraseña.' : null,
  );
  protected readonly volverParam = computed(() => (this.volver() ? { volver: this.volver() } : {}));

  ngOnInit(): void {
    const mensaje = ERRORES_GOOGLE[this.error() ?? ''];
    if (!mensaje) return;
    this.avisar(mensaje);
    // se quita ?error de la dirección (al recargar no vuelve a salir) y se recupera la ruta a la que volver
    const volver = this.volver() ?? tomarVolverGoogle();
    void this.router.navigate([], {
      queryParams: { error: null, volver: volver === '/mi-aprendizaje' || volver === '/estudiante' ? null : volver },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected tocar(): void {
    this.revision.update((n) => n + 1);
  }

  private mostrar(campo: 'correo' | 'clave'): boolean {
    this.revision();
    const escrito = campo === 'correo' ? this.correo() : this.clave();
    return this.enviado() || (this.tocado.has(campo) && escrito !== '');
  }

  protected async enviar(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.enviando()) return;
    this.enviado.set(true);
    if (errorCorreo(this.correo())) return this.enfocar(this.campoCorreo());
    if (!this.clave()) return this.enfocar(this.campoClave());

    const correo = this.correo().trim().toLowerCase();
    const espera = Math.ceil((this.bloqueo.hasta - Date.now()) / 1000);
    if (espera > 0 && correo === this.bloqueo.correo) return this.avisar(mensajeEspera(espera));

    this.enviando.set(true);
    this.problema.set(null);
    try {
      await this.sesion.ingresar({ correo: this.correo().trim(), clave: this.clave() });
      await this.router.navigateByUrl(destinoSeguro(this.volver(), this.sesion.usuario()?.rol));
    } catch (e) {
      const p = leerProblema(e);
      if (p.estado === 429 && p.espera) this.bloqueo = { correo, hasta: Date.now() + p.espera * 1000 };
      // 401 y 400 con el mismo texto: no se dice si el correo existe
      this.avisar(p.estado === 401 || p.estado === 400 ? 'Correo o contraseña incorrectos.' : p.mensaje);
    } finally {
      this.enviando.set(false);
    }
  }

  /** Muestra el aviso y lo enfoca para que se lea (también lo anuncia role="alert"). */
  private avisar(mensaje: string): void {
    this.problema.set(mensaje);
    this.enfocar(this.aviso());
  }

  private enfocar(el: ElementRef<HTMLElement>): void {
    afterNextRender(() => el.nativeElement.focus(), { injector: this.injector });
  }
}
