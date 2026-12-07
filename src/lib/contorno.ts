// Contorno do produto na foto (sem fundo), para virar um sólido na maquete.
//
// A máscara diz, numa grade pequena, onde tem produto (1) e onde é fundo (0).
// "Marching squares" acha as linhas de borda; elas viram polígonos fechados,
// simplificados, e cada um é classificado como contorno de fora ou buraco
// (o vão entre as pernas de uma cadeira, por exemplo). Sem Three.js aqui,
// para dar para testar sozinho.

export type Ponto = [number, number];

export interface Silhueta {
  fora: Ponto[];
  buracos: Ponto[][];
}

// Bordas da célula: T (cima), R (direita), B (baixo), L (esquerda).
// Caso = sup-esq·8 + sup-dir·4 + inf-dir·2 + inf-esq·1.
const CASOS: [string, string][][] = [
  [], [['L', 'B']], [['B', 'R']], [['L', 'R']], [['T', 'R']], [['L', 'B'], ['T', 'R']], [['T', 'B']], [['T', 'L']],
  [['T', 'L']], [['T', 'B']], [['T', 'L'], ['B', 'R']], [['T', 'R']], [['L', 'R']], [['B', 'R']], [['L', 'B']], [],
];

/** Linhas de borda da máscara (w × h), em coordenadas de pixel (0..w, 0..h). Fora da imagem conta como fundo. */
export function contornos(mascara: ArrayLike<number>, w: number, h: number): Ponto[][] {
  const em = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : mascara[y * w + x] ? 1 : 0);
  // Pontos no meio das bordas, em coordenadas dobradas (inteiras) e deslocadas.
  const W = 2 * w + 8;
  const chave = (x2: number, y2: number) => (y2 + 4) * W + (x2 + 4);
  const vizinhos = new Map<number, number[]>();
  const ligar = (a: number, b: number) => {
    (vizinhos.get(a) ?? vizinhos.set(a, []).get(a)!).push(b);
    (vizinhos.get(b) ?? vizinhos.set(b, []).get(b)!).push(a);
  };
  for (let y = -1; y < h; y++) {
    for (let x = -1; x < w; x++) {
      const caso = em(x, y) * 8 + em(x + 1, y) * 4 + em(x + 1, y + 1) * 2 + em(x, y + 1);
      if (caso === 0 || caso === 15) continue;
      const borda: Record<string, number> = {
        T: chave(2 * x + 2, 2 * y + 1),
        R: chave(2 * x + 3, 2 * y + 2),
        B: chave(2 * x + 2, 2 * y + 3),
        L: chave(2 * x + 1, 2 * y + 2),
      };
      for (const [a, b] of CASOS[caso]) ligar(borda[a], borda[b]);
    }
  }
  // Encadeia: cada ponto tem exatamente dois vizinhos, então tudo fecha em laços.
  const visto = new Set<number>();
  const lacos: Ponto[][] = [];
  for (const inicio of vizinhos.keys()) {
    if (visto.has(inicio)) continue;
    const laco: Ponto[] = [];
    let atual = inicio, anterior = -1;
    while (!visto.has(atual)) {
      visto.add(atual);
      laco.push([((atual % W) - 4) / 2, (Math.floor(atual / W) - 4) / 2]);
      const [a, b] = vizinhos.get(atual)!;
      const proximo = a !== anterior ? a : b;
      anterior = atual;
      atual = proximo;
    }
    if (laco.length >= 3) lacos.push(laco);
  }
  return lacos;
}

/** Área com sinal (fórmula do laço). */
export function area(p: Ponto[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}

export function dentro([x, y]: Ponto, p: Ponto[]): boolean {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Douglas–Peucker num laço fechado: tira os pontos que quase não mudam a forma. */
export function simplificar(p: Ponto[], eps: number): Ponto[] {
  if (p.length <= 4) return p;
  const dist = ([x, y]: Ponto, [x1, y1]: Ponto, [x2, y2]: Ponto) => {
    const dx = x2 - x1, dy = y2 - y1;
    const l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l)) : 0;
    return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
  };
  const reduzir = (pts: Ponto[]): Ponto[] => {
    let maior = 0, k = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = dist(pts[i], pts[0], pts[pts.length - 1]);
      if (d > maior) { maior = d; k = i; }
    }
    if (maior <= eps) return [pts[0], pts[pts.length - 1]];
    const a = reduzir(pts.slice(0, k + 1));
    return [...a.slice(0, -1), ...reduzir(pts.slice(k))];
  };
  // Corta o laço no ponto mais longe do primeiro e simplifica as duas metades.
  let longe = 0;
  for (let i = 1; i < p.length; i++) if (Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]) > Math.hypot(p[longe][0] - p[0][0], p[longe][1] - p[0][1])) longe = i;
  const ida = reduzir(p.slice(0, longe + 1));
  const volta = reduzir([...p.slice(longe), p[0]]);
  const r = [...ida.slice(0, -1), ...volta.slice(0, -1)];
  return r.length >= 3 ? r : p;
}

/**
 * Silhuetas da máscara: cada pedaço do produto com os buracos dele. Pedaços e
 * buracos minúsculos (sujeira do recorte) são ignorados.
 */
export function silhuetas(mascara: ArrayLike<number>, w: number, h: number, eps = 0.7): Silhueta[] {
  const lacos = contornos(mascara, w, h)
    .map((l) => simplificar(l, eps))
    .map((l) => ({ l, a: Math.abs(area(l)) }));
  const maior = Math.max(0, ...lacos.map((x) => x.a));
  const uteis = lacos.filter((x) => x.a >= Math.max(1.5, maior * 0.004));
  // Profundidade: em quantos outros laços este está. Par = fora, ímpar = buraco.
  const nivel = uteis.map((x) => uteis.filter((y) => y !== x && y.a > x.a && dentro(x.l[0], y.l)).length);
  const fora = uteis.map((x, i) => ({ ...x, i })).filter((x) => nivel[x.i] % 2 === 0);
  const res: Silhueta[] = fora.map((x) => ({ fora: x.l, buracos: [] }));
  uteis.forEach((x, i) => {
    if (nivel[i] % 2 === 0) return;
    // Vai para o menor contorno de fora que o contém.
    let dono = -1;
    fora.forEach((f, k) => {
      if (f.a > x.a && dentro(x.l[0], f.l) && (dono < 0 || f.a < fora[dono].a)) dono = k;
    });
    if (dono >= 0) res[dono].buracos.push(x.l);
  });
  return res;
}
