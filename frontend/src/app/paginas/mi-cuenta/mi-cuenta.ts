import { ChangeDetectionStrategy, Component, ElementRef, Injector, OnInit, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { Sesion } from '../../sesion/sesion';
import { NOMBRES_ROL } from '../admin/admin-api';
import { MAX_BYTES, MIN_CARACTERES, bytes, caracteres, errorClaveNueva, leerProblema, mensajeEspera, valor } from '../cuenta/formulario';

type Campo = 'claveActual' | 'claveNueva';

/**
 * /mi-cuenta (con sesión): datos de la cuenta y cambio de contraseña. Al cambiarla, el backend cierra
 * todas las sesiones de la cuenta y abre una nueva para este navegador; los demás dispositivos tendrán que
 * volver a ingresar. Las cuentas creadas con Google no tienen contraseña: se explica y no hay formulario.
 */
@Component({
  selector: 'app-mi-cuenta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../cuenta/cuenta.css',
  template: `
    <section class="pagina">
      <div class="cuenta">
        <div class="cabeza">
          <p class="etiqueta">Cuenta</p>
          <h1 class="titulo-gigante">Mi cuenta</h1>
          @if (usuario(); as u) {
            <dl class="datos">
              <div><dt>Nombre</dt><dd>{{ u.nombre }}</dd></div>
              <div><dt>Correo</dt><dd>{{ u.correo }}</dd></div>
              <div><dt>Tipo de cuenta</dt><dd>{{ roles[u.rol] }}</dd></div>
            </dl>
          }
        </div>

        @if (usuario()?.tieneClave === false) {
          <div class="formulario superficie">
            <h2 class="subtitulo">Contraseña</h2>
            <p class="aviso info">
              Entras con Google, así que tu cuenta no tiene contraseña y no hay ninguna que cambiar. Para proteger
              tu acceso, cuida tu cuenta de Google.
            </p>
          </div>
        } @else {
          <form class="formulario superficie" novalidate (submit)="enviar($event)" aria-labelledby="titulo-clave">
            <h2 id="titulo-clave" class="subtitulo">Cambiar la contraseña</h2>
            <p class="ayuda">Al cambiarla se cierra tu sesión en los demás dispositivos.</p>
            <p #hecho class="aviso info" role="status" tabindex="-1" [hidden]="!exito()">{{ exito() }}</p>
            <p #aviso class="aviso" role="alert" tabindex="-1" [hidden]="!problema()">
              <span class="marca" aria-hidden="true">!</span><span>{{ problema() }}</span>
            </p>

            <div class="campo" [class.invalido]="err().claveActual">
              <label for="clave-actual">Contraseña actual</label>
              <div class="con-boton">
                <input #c_actual id="clave-actual" [type]="ver().claveActual ? 'text' : 'password'"
                       autocomplete="current-password" autocapitalize="none" spellcheck="false" required
                       [value]="actual()" (input)="cambiar('claveActual', valor($event))" (blur)="tocar('claveActual')"
                       [attr.aria-invalid]="err().claveActual ? true : null"
                       [attr.aria-describedby]="err().claveActual ? 'clave-actual-error' : null" />
                <button type="button" class="ver" aria-controls="clave-actual" (click)="alternar('claveActual')">
                  {{ ver().claveActual ? 'Ocultar' : 'Mostrar' }}<span class="sr-only"> contraseña actual</span>
                </button>
              </div>
              @if (err().claveActual; as e) {
                <p class="error" id="clave-actual-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
              }
            </div>

            <div class="campo" [class.invalido]="err().claveNueva">
              <label for="clave-nueva">Contraseña nueva</label>
              <p class="ayuda" id="clave-nueva-ayuda">
                Al menos {{ min }} caracteres; una frase que recuerdes sirve. Sin reglas de mayúsculas ni símbolos.
              </p>
              <div class="con-boton">
                <input #c_nueva id="clave-nueva" [type]="ver().claveNueva ? 'text' : 'password'"
                       autocomplete="new-password" autocapitalize="none" spellcheck="false" required
                       [value]="nueva()" (input)="cambiar('claveNueva', valor($event))" (blur)="tocar('claveNueva')"
                       [attr.aria-invalid]="err().claveNueva ? true : null"
                       [attr.aria-describedby]="err().claveNueva ? 'clave-nueva-ayuda clave-nueva-error' : 'clave-nueva-ayuda clave-nueva-cuenta'" />
                <button type="button" class="ver" aria-controls="clave-nueva" (click)="alternar('claveNueva')">
                  {{ ver().claveNueva ? 'Ocultar' : 'Mostrar' }}<span class="sr-only"> contraseña nueva</span>
                </button>
              </div>
              @if (err().claveNueva; as e) {
                <p class="error" id="clave-nueva-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
              } @else {
                <p class="contador" id="clave-nueva-cuenta">{{ cuenta() }}</p>
              }
            </div>

            <button type="submit" class="boton-principal" [attr.aria-disabled]="enviando()">
              {{ enviando() ? 'Cambiando…' : 'Cambiar la contraseña' }}
            </button>
          </form>
        }
      </div>
    </section>
  `,
  styles: `
    .datos {
      display: grid;
      gap: 10px;
      margin: 12px 0 0;
    }
    .datos div {
      display: flex;
      flex-wrap: wrap;
      gap: 0 12px;
    }
    .datos dt {
      font-weight: 600;
    }
    .datos dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .subtitulo {
      margin: 0;
      font-weight: 800;
      font-size: 28px;
      line-height: 1.15;
    }
  `,
})
export class MiCuenta implements OnInit {
  private readonly sesion = inject(Sesion);
  private readonly injector = inject(Injector);
  private readonly aviso = viewChild<ElementRef<HTMLElement>>('aviso');
  private readonly hecho = viewChild<ElementRef<HTMLElement>>('hecho');
  private readonly cActual = viewChild<ElementRef<HTMLInputElement>>('c_actual');
  private readonly cNueva = viewChild<ElementRef<HTMLInputElement>>('c_nueva');

  protected readonly usuario = this.sesion.usuario;
  protected readonly roles = NOMBRES_ROL;
  protected readonly min = MIN_CARACTERES;
  protected readonly valor = valor;
  protected readonly actual = signal('');
  protected readonly nueva = signal('');
  protected readonly ver = signal<Record<Campo, boolean>>({ claveActual: false, claveNueva: false });
  protected readonly enviando = signal(false);
  protected readonly problema = signal<string | null>(null);
  protected readonly exito = signal<string | null>(null);
  private readonly tocados = signal<ReadonlySet<Campo>>(new Set());
  private readonly enviado = signal(false);
  private readonly delServidor = signal<Partial<Record<Campo, string>>>({});
  private bloqueadoHasta = 0;

  protected readonly err = computed(() => {
    const todos = this.errores();
    const servidor = this.delServidor();
    const mostrar = (c: Campo) => this.enviado() || (this.tocados().has(c) && this.valorDe(c) !== '');
    return {
      claveActual: (mostrar('claveActual') && todos.claveActual) || servidor.claveActual || null,
      claveNueva: (mostrar('claveNueva') && todos.claveNueva) || servidor.claveNueva || null,
    };
  });

  protected readonly cuenta = computed(() => {
    const n = caracteres(this.nueva());
    if (n < MIN_CARACTERES) return `Llevas ${n} de ${MIN_CARACTERES} caracteres.`;
    const quedan = MAX_BYTES - bytes(this.nueva());
    return quedan <= 12 ? `Longitud correcta. Te quedan ${quedan} bytes de ${MAX_BYTES}.` : 'Longitud correcta.';
  });

  ngOnInit(): void {
    // tieneClave al día (p. ej. sesión abierta antes de este cambio); un fallo deja los datos de la sesión
    this.sesion.refrescarUsuario().catch(() => undefined);
  }

  private errores(): Record<Campo, string | null> {
    const nueva = this.nueva();
    return {
      claveActual: this.actual() ? null : 'Escribe tu contraseña actual.',
      claveNueva: !nueva
        ? 'Escribe la contraseña nueva.'
        : errorClaveNueva(nueva, this.usuario()?.correo ?? '') ??
        (nueva && nueva === this.actual() ? 'La contraseña nueva tiene que ser distinta de la actual.' : null),
    };
  }

  private valorDe(c: Campo): string {
    return c === 'claveActual' ? this.actual() : this.nueva();
  }

  protected cambiar(c: Campo, v: string): void {
    (c === 'claveActual' ? this.actual : this.nueva).set(v);
    if (this.delServidor()[c]) this.delServidor.update((s) => ({ ...s, [c]: undefined }));
  }

  protected tocar(c: Campo): void {
    this.tocados.update((s) => new Set(s).add(c));
  }

  protected alternar(c: Campo): void {
    this.ver.update((v) => ({ ...v, [c]: !v[c] }));
  }

  protected async enviar(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.enviando()) return;
    this.enviado.set(true);
    this.exito.set(null);
    const errores = this.errores();
    const primero = (['claveActual', 'claveNueva'] as const).find((c) => errores[c]);
    if (primero) return this.enfocar(primero === 'claveActual' ? this.cActual() : this.cNueva());

    const espera = Math.ceil((this.bloqueadoHasta - Date.now()) / 1000);
    if (espera > 0) return this.avisar(mensajeEspera(espera));

    this.enviando.set(true);
    this.problema.set(null);
    try {
      await this.sesion.cambiarClave({ claveActual: this.actual(), claveNueva: this.nueva() });
      this.actual.set('');
      this.nueva.set('');
      this.ver.set({ claveActual: false, claveNueva: false });
      this.enviado.set(false);
      this.tocados.set(new Set());
      this.exito.set('Contraseña cambiada. Hemos cerrado tu sesión en los demás dispositivos.');
      this.enfocar(this.hecho());
    } catch (e) {
      const p = leerProblema(e);
      if (p.estado === 401) {
        this.sesion.cerrarYPedirIngreso();
      } else if (p.estado === 400 && Object.keys(p.campos).length) {
        const campos = p.campos as Partial<Record<Campo, string>>;
        this.delServidor.set(campos);
        if (campos.claveActual) this.enfocar(this.cActual());
        else if (campos.claveNueva) this.enfocar(this.cNueva());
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

  private enfocar(el: ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => el?.nativeElement.focus(), { injector: this.injector });
  }
}
