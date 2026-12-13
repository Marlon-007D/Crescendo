package com.dacapo.web;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;

/**
 * Error que la API devuelve tal cual (problem+json): estado, título y detalle en castellano,
 * más propiedades y cabeceras opcionales (Retry-After, borrar la cookie de renovación…).
 */
public class ErrorApi extends RuntimeException {

    private final HttpStatus estado;
    private final String titulo;
    private final Map<String, Object> propiedades = new LinkedHashMap<>();
    private final HttpHeaders cabeceras = new HttpHeaders();

    public ErrorApi(HttpStatus estado, String titulo, String detalle) {
        super(detalle, null, false, false); // sin traza: es una respuesta prevista, no un fallo
        this.estado = estado;
        this.titulo = titulo;
    }

    public ErrorApi con(String propiedad, Object valor) {
        propiedades.put(propiedad, valor);
        return this;
    }

    public ErrorApi cabecera(String nombre, String valor) {
        cabeceras.add(nombre, valor);
        return this;
    }

    public HttpStatus estado() { return estado; }
    public String titulo() { return titulo; }
    public Map<String, Object> propiedades() { return propiedades; }
    public HttpHeaders cabeceras() { return cabeceras; }
}
