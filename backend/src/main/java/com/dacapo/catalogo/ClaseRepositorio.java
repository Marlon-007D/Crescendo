package com.dacapo.catalogo;

import java.util.Optional;
import org.springframework.data.repository.Repository;

interface ClaseRepositorio extends Repository<Clase, String> {

    Optional<Clase> findById(String id);
}
