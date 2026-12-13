package com.dacapo.web;

/** Lo pedido no existe: se responde 404 con un mensaje claro (ver ManejoErrores). */
public class NoEncontrado extends RuntimeException {

    public NoEncontrado(String mensaje) {
        super(mensaje);
    }
}
