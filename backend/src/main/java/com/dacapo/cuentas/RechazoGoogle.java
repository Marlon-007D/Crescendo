package com.dacapo.cuentas;

/** El ingreso con Google no se acepta. El código es solo para los registros (nunca lleva datos personales). */
class RechazoGoogle extends RuntimeException {

    private final String codigo;

    RechazoGoogle(String codigo) {
        super(codigo, null, false, false);
        this.codigo = codigo;
    }

    String codigo() {
        return codigo;
    }
}
