/** Temas de la portada (docs/plan.md, "Tabla final de temas"). */

export type InstrumentoId = 'guitarra' | 'violin' | 'piano';

export interface Foto {
  /** nombre base en /fotos: {base}-{ancho}.avif|webp */
  base: string;
  anchos: readonly number[];
  /** relación ancho / alto del recorte */
  ratio: number;
}

export interface Adorno {
  id: string;
  foto: Foto;
  /** posición dentro de la portada (CSS) */
  pos: Partial<Record<'top' | 'left' | 'right' | 'bottom', string>>;
  /** ancho del adorno (CSS) */
  ancho: string;
  giro: number;
  /** atributo sizes de la imagen */
  sizes: string;
}

export interface Tema {
  id: InstrumentoId;
  nombre: string;
  alt: string;
  foto: Foto;
  mini: { ancho: number; alto: number };
  /** alto del instrumento en pantalla (CSS), cada uno a su escala */
  alto: string;
  sizes: string;
  /** desplazamiento horizontal del instrumento respecto al centro */
  x: string;
  /** escala horizontal de la peana (1 = 44vw) */
  peana: number;
  /** escala vertical de la peana: más profundidad para objetos con fondo (piano) */
  peanaAlto: number;
  /** cuánto baja la peana, en % de su alto */
  peanaBajar: number;
  /** cuánto se hunde el instrumento respecto al suelo común, para que apoye */
  apoyo: string;
  /** sombra de contacto: distancia al borde inferior y alto */
  sombra: { bottom: string; alto: string };
  /** fondo de la miniatura del selector: el que más contrasta con su madera */
  miniFondo: string;
  giroEntrada: number;
  colores: {
    '--hero-bg': string;
    '--hero-letras': string;
    '--hero-texto': string;
    '--hero-forma': string;
    '--hero-forma-claro': string;
    '--barra-bg': string;
    '--barra-texto': string;
    '--boton-bg': string;
    '--boton-texto': string;
    '--punto': string;
  };
  adornos: readonly Adorno[];
}

const C = {
  bosque: '#284E3C',
  bosqueProfundo: '#1F3E2F',
  tinta: '#14281D',
  crema: '#F8F4E9',
  cremaSuave: '#C9D6CB',
  terracota: '#C4763A',
  ambar: '#D8843F',
  terracotaSombra: '#8E4C22',
} as const;

const BARRA_CLARA = {
  '--barra-bg': C.crema,
  '--barra-texto': C.tinta,
  '--boton-bg': C.tinta,
  '--boton-texto': C.crema,
};
const BARRA_OSCURA = {
  '--barra-bg': C.bosqueProfundo,
  '--barra-texto': C.crema,
  '--boton-bg': C.crema,
  '--boton-texto': C.tinta,
};

const f = (base: string, anchos: number[], ratio: number): Foto => ({ base, anchos, ratio });

export const FOTOS = {
  guitarra: f('guitarra', [480, 800, 854], 0.3957),
  violin: f('violin', [640, 1000, 1600], 1.455),
  piano: f('piano', [640, 1000, 1600], 1.0722),
  metronomo: f('metronomo', [240, 480], 0.6575),
  cejilla: f('cejilla', [160, 320], 1.4851),
  arco: f('arco', [480, 960], 1.5624),
  colofonia: f('colofonia', [320, 640], 1.2432),
  diapason: f('diapason', [160, 320], 0.2919),
  puaTerracota: f('pua-terracota', [160, 320], 1.0953),
  puaCrema: f('pua-crema', [160, 320], 1.0865),
  puaVerde: f('pua-verde', [160, 320], 1.1043),
} as const;

export const TEMAS: readonly Tema[] = [
  {
    id: 'guitarra',
    nombre: 'Guitarra',
    alt: 'Guitarra acústica de madera natural, de pie',
    foto: FOTOS.guitarra,
    mini: { ancho: 44, alto: 112 },
    alto: '74vh',
    sizes: '30vh',
    x: '0vw',
    peana: 0.5,
    peanaAlto: 1,
    peanaBajar: 0,
    apoyo: '0vh',
    sombra: { bottom: '11.2vh', alto: '2.2vh' },
    miniFondo: C.tinta,
    giroEntrada: 5,
    colores: {
      '--hero-bg': C.bosque,
      '--hero-letras': C.crema,
      '--hero-texto': C.crema,
      '--hero-forma': C.terracota,
      '--hero-forma-claro': C.ambar,
      ...BARRA_CLARA,
      '--punto': C.ambar,
    },
    // sobre bosque: púa terracota y crema (la verde se perdería), diapasón de acero
    adornos: [
      { id: 'g-pua-t', foto: FOTOS.puaTerracota, pos: { top: '17vh', left: '13vw' }, ancho: '5.6vw', giro: -22, sizes: '6vw' },
      { id: 'g-pua-c', foto: FOTOS.puaCrema, pos: { top: '66vh', right: '17vw' }, ancho: '4.6vw', giro: 28, sizes: '5vw' },
      { id: 'g-diap', foto: FOTOS.diapason, pos: { top: '13vh', right: '11vw' }, ancho: '4.2vw', giro: 16, sizes: '5vw' },
    ],
  },
  {
    id: 'violin',
    nombre: 'Violín',
    alt: 'Violín de madera rojiza con sus cuatro cuerdas, tumbado',
    foto: FOTOS.violin,
    mini: { ancho: 163, alto: 112 },
    alto: '40vh',
    sizes: '42vw',
    x: '0vw',
    peana: 0.8,
    peanaAlto: 1,
    peanaBajar: 0,
    apoyo: '0vh',
    sombra: { bottom: '11.2vh', alto: '2.2vh' },
    miniFondo: C.crema,
    giroEntrada: -6,
    colores: {
      '--hero-bg': C.crema,
      '--hero-letras': C.bosque,
      '--hero-texto': C.tinta,
      '--hero-forma': C.terracota,
      '--hero-forma-claro': C.ambar,
      ...BARRA_OSCURA,
      '--punto': C.terracota,
    },
    // sobre crema: arco y colofonia. Las púas son de guitarra: la verde no se usa en la portada
    adornos: [
      { id: 'v-arco', foto: FOTOS.arco, pos: { top: '11vh', right: '5vw' }, ancho: '27vw', giro: 0, sizes: '28vw' },
      { id: 'v-colo', foto: FOTOS.colofonia, pos: { top: '15vh', left: '9vw' }, ancho: '11vw', giro: -8, sizes: '12vw' },
    ],
  },
  {
    id: 'piano',
    nombre: 'Piano',
    alt: 'Piano vertical de madera de nogal con teclado y pedales dorados',
    foto: FOTOS.piano,
    mini: { ancho: 120, alto: 112 },
    alto: '47vh',
    sizes: '48vw',
    x: '0vw',
    peana: 0.82,
    // el piano tiene fondo (la pata derecha queda ~61 px detrás de la rueda delantera):
    // la cara de arriba de la peana se hace más profunda y la peana baja hasta el borde
    peanaAlto: 2.3,
    peanaBajar: 64,
    apoyo: '0.84vh',
    sombra: { bottom: '12.6vh', alto: '4.6vh' },
    miniFondo: C.crema,
    giroEntrada: 3,
    colores: {
      '--hero-bg': C.cremaSuave,
      '--hero-letras': C.tinta,
      '--hero-texto': C.tinta,
      '--hero-forma': C.terracotaSombra,
      '--hero-forma-claro': C.terracota,
      ...BARRA_OSCURA,
      '--punto': C.terracotaSombra,
    },
    // metrónomo y diapasón: los dos sirven para afinar y llevar el tiempo al piano
    adornos: [
      { id: 'p-metro', foto: FOTOS.metronomo, pos: { top: '13vh', left: '10vw' }, ancho: '7.5vw', giro: -6, sizes: '8vw' },
      { id: 'p-diap', foto: FOTOS.diapason, pos: { top: '58vh', right: '12vw' }, ancho: '3.8vw', giro: -18, sizes: '4vw' },
    ],
  },
];

export const TEMA_INICIAL: InstrumentoId = 'guitarra';

export function srcset(foto: Foto, ext: 'avif' | 'webp'): string {
  return foto.anchos.map((w) => `fotos/${foto.base}-${w}.${ext} ${w}w`).join(', ');
}
