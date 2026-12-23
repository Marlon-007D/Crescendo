package com.dacapo.demo;

import java.util.List;

/** El curso de demostración: textos propios, cortos y sin material de terceros. */
final class CursoDemo {

    private CursoDemo() {}

    record Unidad(String titulo, String descripcion, List<Clase> clases) {}

    /** video: identificador de YouTube, o null si la clase no lleva. */
    record Clase(String titulo, String texto, String objetivos, String video) {}

    static final String ID = "demo-piano-desde-cero";
    static final String TITULO = "Piano desde cero";
    static final String DESCRIPCION = "[Datos de prueba] Curso de demostración para empezar a tocar sin conocimientos previos: "
            + "conocer el teclado, tocar las primeras notas y juntar las dos manos.";

    /** Con la forma de un enlace de Meet, pero no es una sala que hayamos creado. */
    static final String REUNION_URL = "https://meet.google.com/xxx-xxxx-xxx";
    static final String REUNION_HORARIO = "Jueves, 19:00 [reunión de ejemplo]";
    static final String REUNION_ZONA = "America/Guayaquil";

    /** El mismo video de prueba que las clases de V2 (Big Buck Bunny, de licencia libre). */
    private static final String VIDEO_DE_PRUEBA = "aqz-KE-bpKQ";

    static final List<Unidad> UNIDADES = List.of(
            new Unidad("Conocer el piano", "Cómo sentarte, cómo se ordenan las teclas y qué número tiene cada dedo.", List.of(
                    new Clase("Siéntate bien frente al piano", """
                            [Video de prueba: aquí irá el del profesor.]

                            Siéntate en la mitad delantera de la banqueta, con los dos pies apoyados en el suelo. Ajusta la altura hasta que los antebrazos queden más o menos paralelos al suelo.

                            Deja caer los brazos a los lados y suelta los hombros. Después lleva las manos al teclado sin subirlos. Los dedos quedan curvados, como si sostuvieras una pelota pequeña.

                            Antes de tocar, comprueba tres cosas: pies apoyados, hombros sueltos y muñecas a la altura de las teclas.""",
                            "Encontrar la altura y la distancia adecuadas.\nColocar las manos sin tensión.", VIDEO_DE_PRUEBA),
                    new Clase("El mapa del teclado", """
                            Las teclas negras se agrupan de dos en dos y de tres en tres. Ese dibujo se repite por todo el teclado y sirve para orientarse.

                            La tecla blanca que está justo a la izquierda de un grupo de dos negras es siempre un Do. A partir de ella, hacia la derecha, siguen Re, Mi, Fa, Sol, La y Si. Después vuelve a empezar otro Do.

                            Ejercicio: toca todos los Do que encuentres, del más grave al más agudo, diciendo el nombre en voz alta.""",
                            "Reconocer los grupos de dos y tres teclas negras.\nEncontrar cualquier Do sin contar teclas.", null),
                    new Clase("Un número para cada dedo", """
                            En el piano los dedos se numeran igual en las dos manos: el pulgar es el 1, el índice el 2, el corazón el 3, el anular el 4 y el meñique el 5.

                            Apoya las manos en una mesa y levanta el dedo que te toque: 1, 3, 5, 2, 4. Primero con la derecha, luego con la izquierda y al final con las dos.

                            Ve despacio. Importa más que se mueva solo el dedo que quieres que hacerlo rápido.""",
                            "Recordar el número de cada dedo.\nMover un dedo sin arrastrar a los demás.", null))),
            new Unidad("Las primeras notas", "Cinco notas con cada mano y un pulso estable.", List.of(
                    new Clase("De Do a Sol con la mano derecha", """
                            Coloca el pulgar derecho en el Do que está cerca del centro del teclado. Los otros dedos caen solos sobre Re, Mi, Fa y Sol: un dedo por tecla.

                            Toca las cinco notas hacia arriba y hacia abajo. Suelta cada tecla justo cuando suena la siguiente, para que no quede silencio entre ellas ni se mezclen.

                            Repite cinco veces, siempre a la misma velocidad.""",
                            "Tocar cinco notas seguidas con la mano derecha.\nUnir una nota con la siguiente.", null),
                    new Clase("Contar el pulso", """
                            El pulso es el latido regular de la música. Cuenta en voz alta «uno, dos, tres, cuatro» y da una palmada en cada número, siempre a la misma distancia.

                            Una negra dura un pulso, una blanca dura dos y una redonda dura cuatro. Toca un Do con cada duración sin dejar de contar.

                            Si te pierdes, para, cuenta un compás completo en voz alta y vuelve a empezar.""",
                            "Mantener un pulso regular.\nDistinguir negra, blanca y redonda.", null),
                    new Clase("Llega la mano izquierda", """
                            Busca el Do que está una octava más abajo del que usaste con la derecha y pon en él el meñique izquierdo. Ahora el dedo 5 toca Do y el pulgar toca Sol.

                            Sube y baja por las cinco notas, igual que con la otra mano. Es normal que esta mano vaya más lenta al principio.

                            Alterna: una vuelta con la derecha y otra con la izquierda, sin cambiar la velocidad.""",
                            "Colocar la mano izquierda en su posición de cinco notas.\nIgualar la velocidad de las dos manos.", null))),
            new Unidad("Tocar con las dos manos", "Coordinar las manos y llegar a una pieza corta.", List.of(
                    new Clase("Las dos manos a la vez", """
                            Empieza con notas largas: toca Do con las dos manos y cuenta cuatro pulsos. Haz lo mismo con Re, Mi, Fa y Sol.

                            Fíjate en que los dedos no coinciden: en el Do, la izquierda usa el 5 y la derecha el 1. En el Mi se encuentran, los dos con el 3.

                            Cuando salga sin parar, pasa a dos pulsos por nota.""",
                            "Tocar la misma nota con las dos manos.\nMantener el pulso al coordinarlas.", null),
                    new Clase("Tu primera pieza: Paseo corto", """
                            Esta pieza está escrita para el curso y tiene cuatro compases de cuatro pulsos.

                            Mano derecha, una nota por pulso:
                            Do Re Mi Re | Mi Fa Sol Sol | Sol Fa Mi Re | Do Do Do (y un pulso de silencio)

                            Mano izquierda, una nota larga por compás:
                            Do | Do | Sol | Do

                            Aprende primero cada mano por separado. Únelas de compás en compás y, al final, toca la pieza entera despacio.""",
                            "Tocar una pieza completa con las dos manos.\nEstudiar por partes antes de unirlas.", null))));

    static String idClase(int unidad, int orden) {
        return "demo-piano-" + unidad + "-" + orden;
    }
}
