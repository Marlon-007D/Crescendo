package com.dacapo.web;

import com.dacapo.archivos.ArchivosPropiedades;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Todos los errores salen como application/problem+json (RFC 9457) con el texto en castellano:
 * {"type","title","status","detail","instance"}.
 */
@RestControllerAdvice
class ManejoErrores extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ManejoErrores.class);

    private final ArchivosPropiedades archivos;

    ManejoErrores(ArchivosPropiedades archivos) {
        this.archivos = archivos;
    }

    @ExceptionHandler(NoEncontrado.class)
    ProblemDetail noEncontrado(NoEncontrado e, HttpServletRequest request) {
        return conRuta(problema(HttpStatus.NOT_FOUND, "No encontrado", e.getMessage()), request);
    }

    /** Errores previstos de la API (cuentas, límites…): estado, cabeceras y propiedades tal cual. */
    @ExceptionHandler(ErrorApi.class)
    ResponseEntity<ProblemDetail> api(ErrorApi e, HttpServletRequest request) {
        ProblemDetail p = conRuta(problema(e.estado(), e.titulo(), e.getMessage()), request);
        e.propiedades().forEach(p::setProperty);
        return ResponseEntity.status(e.estado()).headers(e.cabeceras()).contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(p);
    }

    /**
     * Cualquier fallo no previsto: 500 sin detalles internos. En el registro queda la traza; si viene de la
     * base, sin su mensaje, que puede llevar datos de la fila (p. ej. «Key (correo)=(…) already exists»).
     */
    @ExceptionHandler(Exception.class)
    ProblemDetail inesperado(Exception e, HttpServletRequest request) {
        log.error("Error no previsto en {} {}", request.getMethod(), request.getRequestURI(), paraElRegistro(e));
        return conRuta(problema(HttpStatus.INTERNAL_SERVER_ERROR, "Error interno", "Ha fallado algo en el servidor."),
                request);
    }

    @Override
    protected @Nullable ResponseEntity<Object> handleNoHandlerFoundException(
            NoHandlerFoundException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return respuesta(problema(HttpStatus.NOT_FOUND, "No encontrado",
                "No existe la ruta %s.".formatted(ruta(request))), headers, status, request, e);
    }

    /** Cuerpo con campos no válidos: 400 con un mensaje por campo en "errores". */
    @Override
    protected @Nullable ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        var errores = new LinkedHashMap<String, String>();
        e.getBindingResult().getFieldErrors().forEach(f -> errores.putIfAbsent(f.getField(), f.getDefaultMessage()));
        ProblemDetail p = problema(HttpStatus.BAD_REQUEST, "Datos no válidos",
                "Revisa los datos: " + String.join(" ", errores.values()));
        p.setProperty("errores", errores);
        return respuesta(p, headers, status, request, e);
    }

    @Override
    protected @Nullable ResponseEntity<Object> handleHttpMessageNotReadable(
            HttpMessageNotReadableException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return respuesta(problema(HttpStatus.BAD_REQUEST, "Datos no válidos", "El cuerpo de la petición no es JSON válido."),
                headers, status, request, e);
    }

    @Override
    protected @Nullable ResponseEntity<Object> handleHttpRequestMethodNotSupported(
            HttpRequestMethodNotSupportedException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return respuesta(problema(HttpStatus.METHOD_NOT_ALLOWED, "Método no permitido",
                "%s no está permitido en %s.".formatted(e.getMethod(), ruta(request))),
                headers, status, request, e);
    }

    /** Un parámetro con el tipo equivocado (p. ej. ?pagina=dos). */
    @Override
    protected @Nullable ResponseEntity<Object> handleTypeMismatch(
            TypeMismatchException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        String nombre = e.getPropertyName() == null ? "un parámetro" : "«" + e.getPropertyName() + "»";
        return respuesta(problema(HttpStatus.BAD_REQUEST, "Petición no válida", "El valor de %s no es válido.".formatted(nombre)),
                headers, status, request, e);
    }

    @Override
    protected @Nullable ResponseEntity<Object> handleHandlerMethodValidationException(
            HandlerMethodValidationException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        String detalle = e.getParameterValidationResults().stream()
                .flatMap(r -> r.getResolvableErrors().stream()
                        .map(err -> "«%s» %s.".formatted(r.getArgument(), err.getDefaultMessage())))
                .findFirst().orElse("Petición no válida.");
        return respuesta(problema(HttpStatus.BAD_REQUEST, "Petición no válida", detalle), headers, status, request, e);
    }

    /** Un archivo que pasa del límite de subida (spring.servlet.multipart). */
    @Override
    protected @Nullable ResponseEntity<Object> handleMaxUploadSizeExceededException(
            MaxUploadSizeExceededException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        String detalle = "El archivo puede ocupar como máximo %d MB.".formatted(archivos.maximo().toMegabytes());
        ProblemDetail p = problema(HttpStatus.PAYLOAD_TOO_LARGE, "Archivo demasiado grande", detalle);
        p.setProperty("errores", Map.of("archivo", detalle));
        return respuesta(p, headers, HttpStatus.PAYLOAD_TOO_LARGE, request, e);
    }

    @Override
    protected @Nullable ResponseEntity<Object> handleHttpMediaTypeNotSupported(
            HttpMediaTypeNotSupportedException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return respuesta(problema(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Formato no admitido",
                "La petición no tiene el formato que espera esta ruta."), headers, status, request, e);
    }

    private ResponseEntity<Object> respuesta(ProblemDetail cuerpo, HttpHeaders headers, HttpStatusCode status,
            WebRequest request, Exception e) {
        cuerpo.setInstance(URI.create(ruta(request)));
        return handleExceptionInternal(e, cuerpo, headers, status, request);
    }

    /** La excepción tal cual, salvo las de la base: su clase y su traza, sin mensajes. */
    static Throwable paraElRegistro(Throwable e) {
        boolean deLaBase = false;
        for (Throwable t = e; t != null && !deLaBase; t = t.getCause()) {
            deLaBase = t instanceof DataAccessException || t instanceof SQLException;
        }
        return deLaBase ? sinMensajes(e) : e;
    }

    private static Throwable sinMensajes(Throwable e) {
        var copia = new RuntimeException(e.getClass().getName() + " (mensaje de la base omitido)",
                e.getCause() == null ? null : sinMensajes(e.getCause()));
        copia.setStackTrace(e.getStackTrace());
        return copia;
    }

    private static ProblemDetail conRuta(ProblemDetail p, HttpServletRequest request) {
        p.setInstance(URI.create(request.getRequestURI()));
        return p;
    }

    private static ProblemDetail problema(HttpStatus estado, String titulo, String detalle) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(estado, detalle);
        p.setTitle(titulo);
        return p;
    }

    private static String ruta(WebRequest request) {
        return request instanceof ServletWebRequest s ? s.getRequest().getRequestURI() : "";
    }
}
