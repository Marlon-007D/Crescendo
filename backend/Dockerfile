# syntax=docker/dockerfile:1
# Backend de Da Capo: imagen de producción en dos etapas. Solo se construye en la plataforma de despliegue
# (docs/despliegue.md); no lleva secretos: todo llega por variables de entorno al arrancar.
#
#   docker build -t dacapo-backend ./backend
#
# Conviene fijar las imágenes base por digest (@sha256:...) al publicar.

# --- 1. Compilar con JDK 24 y Maven ------------------------------------------------------------------
FROM maven:3.9-eclipse-temurin-24 AS compilacion
WORKDIR /src
# primero solo el pom: las dependencias quedan en una capa propia y no se bajan en cada cambio de código
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
# las pruebas necesitan PostgreSQL y se ejecutan en CI (GitHub Actions), no aquí
RUN mvn -B -q -DskipTests package \
    && cp target/dacapo-backend-*.jar /src/app.jar

# --- 2. Ejecutar con un JRE mínimo y sin privilegios --------------------------------------------------
FROM eclipse-temurin:24-jre-alpine
WORKDIR /app
RUN addgroup -S dacapo && adduser -S -G dacapo -H -h /app dacapo \
    && mkdir -p /app/almacen && chown dacapo:dacapo /app/almacen
COPY --from=compilacion --chown=root:root --chmod=0444 /src/app.jar /app/app.jar
USER dacapo

ENV SPRING_PROFILES_ACTIVE=prod \
    DACAPO_ARCHIVOS_DIR=/app/almacen \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError -Djava.security.egd=file:/dev/./urandom"
# con DACAPO_ALMACEN=local, monta aquí un volumen persistente; con s3 no hace falta
VOLUME ["/app/almacen"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${PORT:-8080}/actuator/health" || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
