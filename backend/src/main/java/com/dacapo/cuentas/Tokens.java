package com.dacapo.cuentas;

import com.dacapo.seguridad.SeguridadPropiedades;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Component;

/** Token de acceso (JWT HS256: sub = id, roles) y token de renovación (aleatorio; se guarda su SHA-256). */
@Component
class Tokens {

    record Acceso(String token, Instant expira) {}

    private final JwtEncoder codificador;
    private final SeguridadPropiedades.Jwt jwt;
    private final SecureRandom azar = new SecureRandom();

    Tokens(JwtEncoder codificador, SeguridadPropiedades p) {
        this.codificador = codificador;
        this.jwt = p.jwt();
    }

    Acceso acceso(Usuario u, Instant ahora) {
        Instant expira = ahora.plus(jwt.acceso());
        var claims = JwtClaimsSet.builder()
                .issuer(jwt.emisor())
                .subject(u.id().toString())
                .issuedAt(ahora)
                .expiresAt(expira)
                .claim("roles", List.of(u.rol().name()))
                .build();
        var cabecera = JwsHeader.with(MacAlgorithm.HS256).type("JWT").build();
        return new Acceso(codificador.encode(JwtEncoderParameters.from(cabecera, claims)).getTokenValue(), expira);
    }

    /** 32 bytes aleatorios en base64url: es lo que viaja en la cookie. */
    String renovacion() {
        byte[] b = new byte[32];
        azar.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    static String huella(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
