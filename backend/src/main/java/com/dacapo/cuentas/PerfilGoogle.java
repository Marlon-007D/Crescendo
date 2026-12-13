package com.dacapo.cuentas;

/**
 * Lo que se usa del id_token de Google, ya validado por Spring Security (firma, emisor, audiencia,
 * caducidad, nonce y PKCE). toString no muestra el correo: no debe acabar en los registros.
 */
record PerfilGoogle(String sujeto, String correo, boolean correoVerificado, String nombre) {

    @Override
    public String toString() {
        return "PerfilGoogle[sujeto=***, correo=***, verificado=" + correoVerificado + "]";
    }
}
