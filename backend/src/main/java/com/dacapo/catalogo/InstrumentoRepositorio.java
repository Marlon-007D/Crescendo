package com.dacapo.catalogo;

import java.util.List;
import org.springframework.data.repository.Repository;

interface InstrumentoRepositorio extends Repository<Instrumento, String> {

    List<Instrumento> findAllByOrderByOrdenAsc();

    java.util.Optional<Instrumento> findBySlug(String slug);
}
