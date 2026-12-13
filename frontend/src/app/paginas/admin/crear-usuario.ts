import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, output, signal, viewChild } from '@angular/core';
import { MAX_BYTES, MIN_CARACTERES, bytes, caracteres, errorClaveNueva, errorCorreo, leerProblema, valor } from '../cuenta/formulario';
import { AdminApi } from './admin-api';

type Campo = 'nombre' | 'correo' | 'rol' | 'clave';
const ORDEN: readonly Campo[] = ['nombre', 'correo', 'rol', 'clave'];

/**
 * "Crear usuario": cuentas de PROFESOR o ADMIN (los estudiantes se registran solos). Mismas reglas y mismo
 * comportamiento que /registro: errores al salir del campo o al enviar, y foco al primero que falle.
 */
@Component({
  selector: 'app-crear-usuario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../cuenta/cuenta.css',
  template: `
    <form class="formulario superficie crear" novalidate (submit)="enviar($event)" aria-labelledby="titulo-crear">
      <h2 id="titulo-crear" class="subtitulo">Crear usuario</h2>
      <p class="ayuda">Para docentes y administración. Los estudiantes crean su cuenta desde el registro.</p>
      <p #aviso class="aviso" role="alert" tabindex="-1" [hidden]="!problema()">
        <span class="marca" aria-hidden="true">!</span><span>{{ problema() }}</span>
      </p>

      <div class="campo" [class.invalido]="err().nombre">
        <label for="nuevo-nombre">Nombre</label>
        <input #c_nombre id="nuevo-nombre" type="text" autocomplete="off" required
               [value]="nombre()" (input)="cambiar('nombre', valor($event))" (blur)="tocar('nombre')"
               [attr.aria-invalid]="err().nombre ? true : null"
               [attr.aria-describedby]="err().nombre ? 'nuevo-nombre-error' : null" />
        @if (err().nombre; as e) {
          <p class="error" id="nuevo-nombre-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        }
      </div>

      <div class="campo" [class.invalido]="err().correo">
        <label for="nuevo-correo">Correo electrónico</label>
        <input #c_correo id="nuevo-correo" type="email" inputmode="email" autocomplete="off" autocapitalize="none"
               spellcheck="false" required
               [value]="correo()" (input)="cambiar('correo', valor($event))" (blur)="tocar('correo')"
               [attr.aria-invalid]="err().correo ? true : null"
               [attr.aria-describedby]="err().correo ? 'nuevo-correo-error' : null" />
        @if (err().correo; as e) {
          <p class="error" id="nuevo-correo-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        }
      </div>

      <fieldset class="campo roles" [class.invalido]="err().rol"
                [attr.aria-describedby]="err().rol ? 'nuevo-rol-error' : null">
        <legend>Rol</legend>
        <label class="opcion-rol">
          <input #c_rol type="radio" name="nuevo-rol" value="PROFESOR" [checked]="rol() === 'PROFESOR'"
                 (change)="cambiar('rol', 'PROFESOR')" />
          <span>Docente <span class="sub">(PROFESOR)</span></span>
        </label>
        <label class="opcion-rol">
          <input type="radio" name="nuevo-rol" value="ADMIN" [checked]="rol() === 'ADMIN'" (change)="cambiar('rol', 'ADMIN')" />
          <span>Administración <span class="sub">(ADMIN)</span></span>
        </label>
        @if (err().rol; as e) {
          <p class="error" id="nuevo-rol-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        }
      </fieldset>

      <div class="campo" [class.invalido]="err().clave">
        <label for="nuevo-clave">Contraseña inicial</label>
        <p class="ayuda" id="nuevo-clave-ayuda">
          Al menos {{ min }} caracteres. Compártela por un canal seguro: la persona podrá cambiarla en «Mi cuenta».
        </p>
        <div class="con-boton">
          <input #c_clave id="nuevo-clave" [type]="verClave() ? 'text' : 'password'" autocomplete="new-password"
                 autocapitalize="none" spellcheck="false" required
                 [value]="clave()" (input)="cambiar('clave', valor($event))" (blur)="tocar('clave')"
                 [attr.aria-invalid]="err().clave ? true : null"
                 [attr.aria-describedby]="err().clave ? 'nuevo-clave-ayuda nuevo-clave-error' : 'nuevo-clave-ayuda nuevo-clave-cuenta'" />
          <button type="button" class="ver" aria-controls="nuevo-clave" (click)="verClave.set(!verClave())">
            {{ verClave() ? 'Ocultar' : 'Mostrar' }}<span class="sr-only"> contraseña</span>
          </button>
        </div>
        @if (err().clave; as e) {
          <p class="error" id="nuevo-clave-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        } @else {
          <p class="contador" id="nuevo-clave-cuenta">{{ cuenta() }}</p>
        }
      </div>

      <div class="botones">
        <button type="submit" class="boton-principal" [attr.aria-disabled]="enviando()">
          {{ enviando() ? 'Creando…' : 'Crear usuario' }}
        </button>
        <button type="button" class="boton-secundario" (click)="cancelado.emit()">Cancelar</button>
      </div>
    </form>
  `,
  styles: `
    .crear {
      max-width: 640px;
    }
    .subtitulo {
      margin: 0;
      font-weight: 800;
      font-size: 28px;
      line-height: 1.15;
    }
    .roles {
      margin: 0;
      padding: 0;
      border: 0;
    }
    .roles legend {
      padding: 0;
      margin-bottom: 8px;
      font-weight: 600;
      font-size: 17px;
    }
    .opcion-rol {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 44px;
      font-size: 17px;
      cursor: pointer;
    }
    .opcion-rol input {
      width: 22px;
      height: 22px;
      margin: 0;
      accent-color: var(--dc-ambar);
    }
    .opcion-rol input:focus-visible {
      outline: 3px solid var(--dc-ambar);
      outline-offset: 3px;
    }
    .sub {
      color: var(--tema-superficie-suave);
      font-size: 15px;
    }
    .botones {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .botones .boton-principal {
      width: auto;
      flex: 1 1 220px;
    }
  `,
})
export class CrearUsuario {
  /** Se creó la cuenta: su nombre, para el aviso */
  readonly creado = output<string>();
  readonly cancelado = output<void>();

  private readonly api = inject(AdminApi);
  private readonly injector = inject(Injector);
  private readonly aviso = viewChild.required<ElementRef<HTMLElement>>('aviso');
  private readonly cNombre = viewChild.required<ElementRef<HTMLInputElement>>('c_nombre');
  private readonly cCorreo = viewChild.required<ElementRef<HTMLInputElement>>('c_correo');
  private readonly cRol = viewChild.required<ElementRef<HTMLInputElement>>('c_rol');
  private readonly cClave = viewChild.required<ElementRef<HTMLInputElement>>('c_clave');

  protected readonly min = MIN_CARACTERES;
  protected readonly valor = valor;
  protected readonly nombre = signal('');
  protected readonly correo = signal('');
  protected readonly rol = signal<'PROFESOR' | 'ADMIN' | ''>('');
  protected readonly clave = signal('');
  protected readonly verClave = signal(false);
  protected readonly enviando = signal(false);
  protected readonly problema = signal<string | null>(null);
  private readonly tocados = signal<ReadonlySet<Campo>>(new Set());
  private readonly enviado = signal(false);
  private readonly delServidor = signal<Partial<Record<Campo, string>>>({});

  protected readonly err = computed(() => {
    const todos = this.errores();
    const servidor = this.delServidor();
    const ver = (c: Campo) => this.enviado() || (this.tocados().has(c) && this.valorDe(c) !== '');
    const uno = (c: Campo) => (ver(c) && todos[c]) || servidor[c] || null;
    return { nombre: uno('nombre'), correo: uno('correo'), rol: uno('rol'), clave: uno('clave') };
  });

  protected readonly cuenta = computed(() => {
    const n = caracteres(this.clave());
    if (n < MIN_CARACTERES) return `Lleva ${n} de ${MIN_CARACTERES} caracteres.`;
    const quedan = MAX_BYTES - bytes(this.clave());
    return quedan <= 12 ? `Longitud correcta. Quedan ${quedan} bytes de ${MAX_BYTES}.` : 'Longitud correcta.';
  });

  private errores(): Record<Campo, string | null> {
    const nombre = this.nombre().trim();
    const correo = errorCorreo(this.correo());
    return {
      nombre: !nombre ? 'Escribe el nombre.' : nombre.length > 80 ? 'El nombre puede tener hasta 80 caracteres.' : null,
      correo: correo === 'Escribe tu correo.' ? 'Escribe el correo.' : correo,
      rol: this.rol() ? null : 'Elige el rol: docente o administración.',
      clave: errorClaveNueva(this.clave(), this.correo())?.replace('tu correo', 'el correo') ?? null,
    };
  }

  private valorDe(c: Campo): string {
    return { nombre: this.nombre, correo: this.correo, rol: this.rol, clave: this.clave }[c]();
  }

  protected cambiar(c: Campo, v: string): void {
    if (c === 'rol') this.rol.set(v as 'PROFESOR' | 'ADMIN');
    else ({ nombre: this.nombre, correo: this.correo, clave: this.clave })[c].set(v);
    if (this.delServidor()[c]) this.delServidor.update((s) => ({ ...s, [c]: undefined }));
  }

  protected tocar(c: Campo): void {
    this.tocados.update((s) => new Set(s).add(c));
  }

  protected async enviar(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.enviando()) return;
    this.enviado.set(true);
    const errores = this.errores();
    const primero = ORDEN.find((c) => errores[c]);
    if (primero) return this.enfocarCampo(primero);

    this.enviando.set(true);
    this.problema.set(null);
    const nombre = this.nombre().trim();
    try {
      await this.api.crear({ nombre, correo: this.correo().trim(), rol: this.rol() as 'PROFESOR' | 'ADMIN', clave: this.clave() });
      this.creado.emit(nombre);
    } catch (e) {
      const p = leerProblema(e);
      if (p.estado === 409) {
        this.delServidor.set({ correo: 'Ya existe una cuenta con ese correo.' });
        this.enfocarCampo('correo');
      } else if (p.estado === 400 && Object.keys(p.campos).length) {
        const campos = p.campos as Partial<Record<Campo, string>>;
        this.delServidor.set(campos);
        const c = ORDEN.find((k) => campos[k]);
        if (c) this.enfocarCampo(c);
        else this.avisar(p.mensaje);
      } else {
        this.avisar(p.estado === 403 ? 'Tu cuenta ya no tiene permiso de administración.' : p.mensaje);
      }
    } finally {
      this.enviando.set(false);
    }
  }

  /** Lleva el foco al formulario (al abrirlo). */
  enfocarInicio(): void {
    this.enfocarCampo('nombre');
  }

  private enfocarCampo(c: Campo): void {
    const el = { nombre: this.cNombre, correo: this.cCorreo, rol: this.cRol, clave: this.cClave }[c]();
    afterNextRender(() => el.nativeElement.focus(), { injector: this.injector });
  }

  private avisar(mensaje: string): void {
    this.problema.set(mensaje);
    afterNextRender(() => this.aviso().nativeElement.focus(), { injector: this.injector });
  }
}
