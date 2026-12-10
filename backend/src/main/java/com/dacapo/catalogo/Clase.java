package com.dacapo.catalogo;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OrderColumn;
import java.util.List;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.ListIndexBase;

@Entity
@Immutable
public class Clase {

    @Id
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "curso_id")
    private Curso curso;

    private String titulo;

    @Column(name = "duracion_min")
    private int duracionMin;

    private String nivel;

    /** El video son dos columnas de la tabla clase. */
    @Column(name = "video_proveedor")
    private String videoProveedor;

    @Column(name = "video_id")
    private String videoId;

    private int orden;

    /** El material es una lista dentro de la clase; su posición es la columna "orden" (desde 1). */
    @ElementCollection
    @CollectionTable(name = "material", joinColumns = @JoinColumn(name = "clase_id"))
    @OrderColumn(name = "orden")
    @ListIndexBase(1)
    private List<Material> material;

    protected Clase() {}

    public String getId() { return id; }
    public Curso getCurso() { return curso; }
    public String getTitulo() { return titulo; }
    public int getDuracionMin() { return duracionMin; }
    public String getNivel() { return nivel; }
    public String getVideoProveedor() { return videoProveedor; }
    public String getVideoId() { return videoId; }
    public List<Material> getMaterial() { return material; }
}
