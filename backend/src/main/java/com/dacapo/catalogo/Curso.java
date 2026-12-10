package com.dacapo.catalogo;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import java.util.List;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
public class Curso {

    @Id
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "instrumento_slug")
    private Instrumento instrumento;

    private String titulo;
    private String nivel;
    private String descripcion;
    private int orden;

    @OneToMany(mappedBy = "curso")
    @OrderBy("orden")
    private List<Clase> clases;

    protected Curso() {}

    public String getId() { return id; }
    public Instrumento getInstrumento() { return instrumento; }
    public String getTitulo() { return titulo; }
    public String getNivel() { return nivel; }
    public String getDescripcion() { return descripcion; }
    public List<Clase> getClases() { return clases; }
}
