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
  /** posición (en % de la escena, entre letras y pie) y ancho en celular y tableta (< 1280 px); sin esto, no se muestra ahí */
  movil?: { pos: Partial<Record<'top' | 'left' | 'right' | 'bottom', string>>; ancho: string };
}

/**
 * Escena en celular y tableta (< 1280 px): el instrumento ocupa el alto libre entre las letras
 * y el pie, sin pasar de `ancho`. Las medidas de sombra y apoyo son fracciones del alto de la peana.
 */
export interface EscenaMovil {
  /** ancho máximo del instrumento (CSS) */
  ancho: string;
  /** centro de la sombra sobre el suelo y alto de la sombra */
  sombraCentro: number;
  sombraAlto: number;
  apoyo: number;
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
  movil: EscenaMovil;
  colores: {
    '--tema-bg': string;
    '--tema-letras': string;
    '--tema-texto': string;
    '--tema-forma': string;
    '--tema-forma-claro': string;
    '--barra-bg': string;
    '--barra-texto': string;
    '--boton-bg': string;
    '--boton-texto': string;
    '--punto': string;
    '--tema-superficie': string;
    '--tema-superficie-texto': string;
    '--tema-superficie-suave': string;
    '--tema-linea': string;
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
  musgo: '#416E5A',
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
    sizes: '(max-width: 1279px) 36vw, 30vh',
    x: '0vw',
    peana: 0.5,
    peanaAlto: 1,
    peanaBajar: 0,
    apoyo: '0vh',
    sombra: { bottom: '11.2vh', alto: '2.2vh' },
    miniFondo: C.tinta,
    giroEntrada: 5,
    movil: { ancho: '60vw', sombraCentro: 0, sombraAlto: 0.26, apoyo: 0 },
    colores: {
      '--tema-bg': C.bosque,
      '--tema-letras': C.crema,
      '--tema-texto': C.crema,
      '--tema-forma': C.terracota,
      '--tema-forma-claro': C.ambar,
      ...BARRA_CLARA,
      '--punto': C.ambar,
      '--tema-superficie': C.bosqueProfundo,
      '--tema-superficie-texto': C.crema,
      '--tema-superficie-suave': C.cremaSuave,
      '--tema-linea': C.musgo,
    },
    // sobre bosque: púa terracota y crema (la verde se perdería), diapasón de acero
    adornos: [
      { id: 'g-pua-t', foto: FOTOS.puaTerracota, pos: { top: '17vh', left: '13vw' }, ancho: '5.6vw', giro: -22, sizes: '(max-width: 1279px) 12vw, 6vw', movil: { pos: { top: '46%', left: '9%' }, ancho: '11vw' } },
      { id: 'g-pua-c', foto: FOTOS.puaCrema, pos: { top: '66vh', right: '17vw' }, ancho: '4.6vw', giro: 28, sizes: '(max-width: 1279px) 10vw, 5vw', movil: { pos: { top: '74%', right: '12%' }, ancho: '9vw' } },
      { id: 'g-diap', foto: FOTOS.diapason, pos: { top: '13vh', right: '11vw' }, ancho: '4.2vw', giro: 16, sizes: '(max-width: 1279px) 8vw, 5vw', movil: { pos: { top: '16%', right: '14%' }, ancho: '6vw' } },
    ],
  },
  {
    id: 'violin',
    nombre: 'Violín',
    alt: 'Violín de madera rojiza con sus cuatro cuerdas, tumbado',
    foto: FOTOS.violin,
    mini: { ancho: 163, alto: 112 },
    alto: '40vh',
    sizes: '(max-width: 1279px) 84vw, 42vw',
    x: '0vw',
    peana: 0.8,
    peanaAlto: 1,
    peanaBajar: 0,
    apoyo: '0vh',
    sombra: { bottom: '11.2vh', alto: '2.2vh' },
    miniFondo: C.crema,
    giroEntrada: -6,
    movil: { ancho: 'min(84vw, 520px)', sombraCentro: 0, sombraAlto: 0.26, apoyo: 0 },
    colores: {
      '--tema-bg': C.crema,
      '--tema-letras': C.bosque,
      '--tema-texto': C.tinta,
      '--tema-forma': C.terracota,
      '--tema-forma-claro': C.ambar,
      ...BARRA_OSCURA,
      '--punto': C.terracota,
      '--tema-superficie': C.bosque,
      '--tema-superficie-texto': C.crema,
      '--tema-superficie-suave': C.cremaSuave,
      '--tema-linea': C.musgo,
    },
    // sobre crema: arco y colofonia. Las púas son de guitarra: la verde no se usa en la portada
    adornos: [
      { id: 'v-arco', foto: FOTOS.arco, pos: { top: '11vh', right: '5vw' }, ancho: '27vw', giro: 0, sizes: '(max-width: 1279px) 46vw, 28vw', movil: { pos: { top: '4%', right: '6%' }, ancho: '44vw' } },
      { id: 'v-colo', foto: FOTOS.colofonia, pos: { top: '15vh', left: '9vw' }, ancho: '11vw', giro: -8, sizes: '(max-width: 1279px) 22vw, 12vw', movil: { pos: { top: '12%', left: '7%' }, ancho: '20vw' } },
    ],
  },
  {
    id: 'piano',
    nombre: 'Piano',
    alt: 'Piano vertical de madera de nogal con teclado y pedales dorados',
    foto: FOTOS.piano,
    mini: { ancho: 120, alto: 112 },
    alto: '47vh',
    sizes: '(max-width: 1279px) 68vw, 48vw',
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
    movil: { ancho: 'min(68vw, 470px)', sombraCentro: 0.3, sombraAlto: 0.54, apoyo: 0.1 },
    colores: {
      '--tema-bg': C.cremaSuave,
      '--tema-letras': C.tinta,
      '--tema-texto': C.tinta,
      '--tema-forma': C.terracotaSombra,
      '--tema-forma-claro': C.terracota,
      ...BARRA_OSCURA,
      '--punto': C.terracotaSombra,
      '--tema-superficie': C.crema,
      '--tema-superficie-texto': C.tinta,
      '--tema-superficie-suave': C.musgo,
      '--tema-linea': C.cremaSuave,
    },
    // metrónomo y diapasón: los dos sirven para afinar y llevar el tiempo al piano
    adornos: [
      { id: 'p-metro', foto: FOTOS.metronomo, pos: { top: '13vh', left: '10vw' }, ancho: '7.5vw', giro: -6, sizes: '(max-width: 1279px) 14vw, 8vw', movil: { pos: { top: '4%', left: '4%' }, ancho: '11vw' } },
      { id: 'p-diap', foto: FOTOS.diapason, pos: { top: '58vh', right: '12vw' }, ancho: '3.8vw', giro: -18, sizes: '(max-width: 1279px) 8vw, 4vw', movil: { pos: { top: '8%', right: '6%' }, ancho: '5vw' } },
    ],
  },
];

/** Tema de quien llega por primera vez: el piano, el instrumento con el que se lanza (lanzamiento.ts). */
export const TEMA_INICIAL: InstrumentoId = 'piano';

export function esInstrumento(v: unknown): v is InstrumentoId {
  return v === 'guitarra' || v === 'violin' || v === 'piano';
}

export function temaDe(id: InstrumentoId): Tema {
  return TEMAS.find((t) => t.id === id)!;
}

export function srcset(foto: Foto, ext: 'avif' | 'webp'): string {
  return foto.anchos.map((w) => `fotos/${foto.base}-${w}.${ext} ${w}w`).join(', ');
}
