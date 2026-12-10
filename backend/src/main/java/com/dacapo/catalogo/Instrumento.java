package com.dacapo.catalogo;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import java.util.List;
import org.hibernate.annotations.Immutable;

/** Instrumento del catálogo. Solo lectura: los datos llegan por migraciones de Flyway. */
@Entity
@Immutable
public class Instrumento {

    @Id
    private String slug;
    private String nombre;
    private String resumen;
    private int orden;

    @OneToMany(mappedBy = "instrumento")
    @OrderBy("orden")
    private List<Curso> cursos;

    protected Instrumento() {}

    public String getSlug() { return slug; }
    public String getNombre() { return nombre; }
    public String getResumen() { return resumen; }
    public List<Curso> getCursos() { return cursos; }
}
