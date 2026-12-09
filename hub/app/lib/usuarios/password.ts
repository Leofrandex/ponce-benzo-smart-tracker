// Contraseñas temporales legibles: "Palabra-Palabra-Palabra-NN". Sin dependencias de Node:
// sirve en el navegador y en el servidor (globalThis.crypto, Node >= 19).
export const PALABRAS: readonly string[] = (
  "arbol barco brisa bruma burbuja caballo cafe calle camino campo canto caracol carta casa " +
  "cedro cerro cielo cobre coral corazon costa cuento dado delta duna escala espejo estrella " +
  "faro flor fuego gato globo grano hielo hoja huerto isla jardin jazmin lago lampara lana " +
  "leche libro limon lluvia lobo luna mango mapa mesa miel monte nube oasis " +
  "oliva palma pato perla piedra pino playa plata puente pulpo queso rama rayo " +
  "roble rosa ruta selva sombra tarde techo tierra tigre tinta torre trigo " +
  "tulipan valle vela verde viento volcan zorro abeto aceite acero agua aire alba alamo " +
  "almendra amapola ancla angel arena arroyo atlas aurora azucar bahia balsa bambu banco " +
  "barro bosque brazo broche cabra cactus campana canoa cascada cesta chispa cima " +
  "clavel cometa copa cuerda cumbre dalia dune enebro escudo espiga fresa fruta gaviota " +
  "geranio girasol glaciar granja grulla guitarra hamaca hierba higo hormiga ibis iris " +
  "jarra jilguero junco ladrillo laguna laurel lavanda lente lila linterna lirio llama " +
  "madera manzana marfil mejilla melon menta mirlo molino mora nardo nevada nogal nutria " +
  "ocaso olivo orilla paloma pantano pelicano pera pinguino pizarra planeta plomo pradera " +
  "puma rocio sauce semilla sendero sierra tambor tomate trebol tucan vereda violin " +
  "abedul acacia agave alerce aliso anemona avena azafran begonia brezo cardo cebada cerezo cipres endrina fresno helecho hinojo jacinto lupino mimosa musgo nispero orquidea romero tomillo yedra"
)
  .split(" ")
  .filter((w) => w.length > 0);

// Entero uniforme en [0, max) con muestreo por rechazo (sin sesgo de módulo).
function randomInt(max: number): number {
  const lim = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < lim) return buf[0] % max;
  }
}

const cap = (w: string) => w[0].toUpperCase() + w.slice(1);

export function generarPassword(rand: (max: number) => number = randomInt): string {
  const palabras = [0, 1, 2].map(() => cap(PALABRAS[rand(PALABRAS.length)]));
  const nn = String(rand(100)).padStart(2, "0");
  return `${palabras.join("-")}-${nn}`;
}
