// Foto do produto: diminui, tira o fundo e recorta, tudo no aparelho.
//
// Tirar o fundo de verdade (como os apps de recorte) pede um modelo de IA
// pesado ou um serviço pago. Aqui vai um caminho simples que funciona bem na
// foto típica de loja, com o produto sobre fundo branco ou liso: a cor da
// borda é o fundo, e tudo que encosta na borda com essa cor some (como o
// balde de tinta de um editor de imagem). Se a borda não for lisa (foto de
// ambiente), não tira nada e avisa.

const LADO_MAX = 768;
const BYTES_MAX = 900_000; // a API aceita até 1 MB

export interface FotoPronta {
  blob: Blob;
  /** Largura ÷ altura do produto recortado. */
  proporcao: number;
  /** Conseguiu tirar o fundo. */
  semFundo: boolean;
}

async function abrir(arquivo: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch {
    // Safari antigo: sem createImageBitmap para alguns formatos.
    const url = URL.createObjectURL(arquivo);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Distância entre duas cores, ao quadrado. */
function dist2(d: Uint8ClampedArray, i: number, r: number, g: number, b: number): number {
  const dr = d[i] - r, dg = d[i + 1] - g, db = d[i + 2] - b;
  return dr * dr + dg * dg + db * db;
}

/**
 * Apaga o fundo liso que encosta na borda. Devolve false (sem mexer em nada)
 * quando a borda não é lisa ou quando sobraria quase nada da imagem.
 */
export function tirarFundo(dados: ImageData, tolerancia = 42): boolean {
  const { width: w, height: h, data: d } = dados;
  // Cor do fundo: a mediana de cada canal nos pixels da borda.
  const borda: number[] = [];
  for (let x = 0; x < w; x++) borda.push((0 * w + x) * 4, ((h - 1) * w + x) * 4);
  for (let y = 1; y < h - 1; y++) borda.push((y * w + 0) * 4, (y * w + w - 1) * 4);
  const mediana = (c: number) => {
    const v = borda.map((i) => d[i + c]).sort((a, b) => a - b);
    return v[v.length >> 1];
  };
  const [r, g, b] = [mediana(0), mediana(1), mediana(2)];
  const t2 = tolerancia * tolerancia;
  // Borda lisa: a maioria dela parecida com a mediana (e opaca).
  const lisos = borda.filter((i) => d[i + 3] > 200 && dist2(d, i, r, g, b) <= t2).length;
  if (lisos / borda.length < 0.6) return false;

  // Balde de tinta a partir de toda a borda.
  const fundo = new Uint8Array(w * h);
  const pilha: number[] = [];
  for (const i of borda) {
    const p = i >> 2;
    if (!fundo[p] && dist2(d, i, r, g, b) <= t2) {
      fundo[p] = 1;
      pilha.push(p);
    }
  }
  while (pilha.length) {
    const p = pilha.pop()!;
    const x = p % w, y = (p - x) / w;
    const viz = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
    for (const q of viz) {
      if (q < 0 || fundo[q]) continue;
      if (dist2(d, q * 4, r, g, b) <= t2) {
        fundo[q] = 1;
        pilha.push(q);
      }
    }
  }
  let apagados = 0;
  for (let p = 0; p < w * h; p++) apagados += fundo[p];
  const sobra = 1 - apagados / (w * h);
  if (sobra < 0.03) return false; // apagaria o produto junto

  // Apaga, com a beirada suave: pixel do produto vizinho do fundo e ainda
  // parecido com ele fica meio transparente (sem serrilhado branco em volta).
  for (let p = 0; p < w * h; p++) {
    if (fundo[p]) {
      d[p * 4 + 3] = 0;
      continue;
    }
    const x = p % w, y = (p - x) / w;
    const naBeira = (x > 0 && fundo[p - 1]) || (x < w - 1 && fundo[p + 1]) || (y > 0 && fundo[p - w]) || (y < h - 1 && fundo[p + w]);
    if (!naBeira) continue;
    const k = Math.sqrt(dist2(d, p * 4, r, g, b)) / (tolerancia * 2.2);
    d[p * 4 + 3] = Math.round(d[p * 4 + 3] * Math.min(1, Math.max(0.25, k)));
  }
  return true;
}

/** Menor retângulo com tudo que não é transparente. */
export function caixaVisivel(dados: ImageData): { x: number; y: number; w: number; h: number } | null {
  const { width: w, height: h, data: d } = dados;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function paraBlob(c: HTMLCanvasElement, tipo: string, qualidade?: number): Promise<Blob | null> {
  return new Promise((ok) => c.toBlob(ok, tipo, qualidade));
}

export async function prepararFoto(arquivo: Blob, semFundo = true): Promise<FotoPronta> {
  const img = await abrir(arquivo);
  const largura = 'naturalWidth' in img ? img.naturalWidth : img.width;
  const altura = 'naturalHeight' in img ? img.naturalHeight : img.height;
  if (!largura || !altura) throw new Error('Não deu para abrir essa imagem.');
  let escala = Math.min(1, LADO_MAX / Math.max(largura, altura));

  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const w = Math.max(1, Math.round(largura * escala));
    const h = Math.max(1, Math.round(altura * escala));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);
    const dados = ctx.getImageData(0, 0, w, h);
    const tirou = semFundo && tirarFundo(dados);
    let saida = c;
    let caixa = { x: 0, y: 0, w, h };
    if (tirou) {
      ctx.putImageData(dados, 0, 0);
      // Recorta o produto com uma folga de 2%.
      const v = caixaVisivel(dados) ?? caixa;
      const f = Math.round(Math.max(v.w, v.h) * 0.02);
      const x0 = Math.max(0, v.x - f), y0 = Math.max(0, v.y - f);
      caixa = { x: x0, y: y0, w: Math.min(w, v.x + v.w + f) - x0, h: Math.min(h, v.y + v.h + f) - y0 };
      saida = document.createElement('canvas');
      saida.width = caixa.w;
      saida.height = caixa.h;
      saida.getContext('2d')!.drawImage(c, caixa.x, caixa.y, caixa.w, caixa.h, 0, 0, caixa.w, caixa.h);
    }
    // WebP guarda a transparência e é pequeno. Quem não sabe gerar WebP
    // (Safari antigo) devolve PNG; sem fundo para guardar, JPEG basta.
    let blob = await paraBlob(saida, 'image/webp', 0.86);
    if (!blob || blob.type !== 'image/webp') blob = tirou ? await paraBlob(saida, 'image/png') : await paraBlob(saida, 'image/jpeg', 0.86);
    if (!blob) throw new Error('Não deu para preparar a foto.');
    if (blob.size <= BYTES_MAX) {
      if ('close' in img) img.close();
      return { blob, proporcao: caixa.w / caixa.h, semFundo: tirou };
    }
    escala *= 0.7;
  }
  throw new Error('A foto ficou grande demais. Tente outra.');
}
