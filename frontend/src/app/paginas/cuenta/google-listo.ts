import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Sesion, destinoSeguro } from '../../sesion/sesion';
import { tomarVolverGoogle } from './boton-google';

/**
 * /auth/google/listo: el backend acaba de poner la cookie de renovación tras Google. Se renueva para abrir
 * la sesión y se va a la ruta guardada (o al inicio del módulo de su rol). Si no hay sesión, a /ingresar con aviso.
 */
@Component({
  selector: 'app-google-listo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="pagina">
      <p class="estado" role="status">Entrando con Google…</p>
    </section>
  `,
  styles: `
    .estado {
      margin: 0;
      min-height: 40vh;
      font-size: 20px;
    }
  `,
})
export class GoogleListo implements OnInit {
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);

  ngOnInit(): void {
    void this.entrar();
  }

  private async entrar(): Promise<void> {
    const volver = tomarVolverGoogle();
    const dentro = await this.sesion.entrarTrasGoogle();
    if (dentro) await this.router.navigateByUrl(destinoSeguro(volver, this.sesion.usuario()?.rol), { replaceUrl: true });
    else {
      const params = { error: 'google', volver: volver && destinoSeguro(volver, null) === volver ? volver : null };
      await this.router.navigate(['/ingresar'], { queryParams: params, replaceUrl: true });
    }
  }
}
