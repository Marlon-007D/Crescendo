package com.dacapo.cuentas;

import java.time.Instant;
import java.util.UUID;

/** Fila de la tabla usuario. El hash nunca sale de este paquete. */
record Usuario(UUID id, String correo, String claveHash, String nombre, Rol rol, boolean activo, Instant creadoEn) {

    @Override
    public String toString() {
        return "Usuario[" + id + ", rol=" + rol + "]";
    }
}
