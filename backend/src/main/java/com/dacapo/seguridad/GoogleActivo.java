package com.dacapo.seguridad;

import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.type.AnnotatedTypeMetadata;

/** Hay credenciales de Google (las dos con valor). Con una vacía, el ingreso con Google no se configura. */
class GoogleActivo implements Condition {

    @Override
    public boolean matches(ConditionContext ctx, AnnotatedTypeMetadata metadata) {
        return conValor(ctx.getEnvironment().getProperty("dacapo.google.client-id"))
                && conValor(ctx.getEnvironment().getProperty("dacapo.google.client-secret"));
    }

    private static boolean conValor(String v) {
        return v != null && !v.isBlank();
    }
}
