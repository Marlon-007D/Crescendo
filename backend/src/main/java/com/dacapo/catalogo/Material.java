package com.dacapo.catalogo;

import jakarta.persistence.Embeddable;

/** Un elemento del material de una clase (fila de la tabla material). */
@Embeddable
public class Material {

    private String titulo;
    private String tipo;
    private String descripcion;

    protected Material() {}

    public String getTitulo() { return titulo; }
    public String getTipo() { return tipo; }
    public String getDescripcion() { return descripcion; }
}
