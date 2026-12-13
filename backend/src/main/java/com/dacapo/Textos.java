package com.dacapo;

/** Utilidades de texto pequeñas, sin expresiones regulares. */
public final class Textos {

    private Textos() {}

    /**
     * Quita todas las barras "/" del final ("https://a.example//" → "https://a.example"). Mismo resultado que
     * {@code replaceAll("/+$", "")} sobre un texto ya recortado, pero con un bucle: tiempo lineal y sin vuelta atrás.
     */
    public static String sinBarrasFinales(String s) {
        int fin = s.length();
        while (fin > 0 && s.charAt(fin - 1) == '/') fin--;
        return s.substring(0, fin);
    }
}
