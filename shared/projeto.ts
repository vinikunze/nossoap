// Planejados desenhados por vocês (pedido do Vini em 08/12/2026: "mudar
// armário, adicionar alguma coisinha, um armário novo, de um jeito simples").
//
// Como funciona: no primeiro toque no editor, o cômodo "congela" do jeito que
// estava na tela (já com o ajuste aos eletros, ver planejar em planta.ts) e
// passa a ter uma lista própria de armários. Daí em diante quem desenha são
// vocês: o app não mexe mais sozinho nos planejados daquele cômodo, só avisa
// quando algo não cabe. "Voltar ao projeto original" apaga a lista e o ajuste
// automático volta.
//
// Tudo em metros da planta, como o resto (planta.ts). As medidas que aparecem
// na tela são em centímetros e do ponto de vista de quem está de frente para
// o armário: largura ao longo da parede, profundidade para dentro dela.

import { AREAS, PAREDE, NOME_PECA, girarFrente, type Area, type AreaId, type Conflito, type Frente, type Modulo, type Ret, type TipoModulo } from './planta';

/** Lugar de uma peça (geladeira, tampo, nicho) no momento em que o cômodo congelou. */
export interface PecaSalva {
  ret: Ret;
  y?: number;
  h: number;
  /** Virada para outro lado (só quando vocês giraram ou arrastaram para outra parede). */
  frente?: Frente;
  /** Tirada por vocês (dá para pôr de volta). */
  fora?: true;
}

export interface ProjetoArea {
  modulos: Modulo[];
  pecas: Record<string, PecaSalva>;
}

export type Projeto = Partial<Record<AreaId, ProjetoArea>>;

/** A área com os planejados de vocês no lugar dos do projeto. Sem projeto, a própria área. */
export function comProjeto(a: Area, p?: ProjetoArea | null): Area {
  if (!p) return a;
  const b: Area = structuredClone(a);
  b.modulos = structuredClone(p.modulos);
  for (const peca of b.pecas) {
    const s = p.pecas[peca.id];
    if (!s) continue;
    peca.ret = { ...s.ret };
    if (s.y !== undefined) peca.y = s.y;
    peca.h = s.h;
    if (s.frente) peca.frente = s.frente;
  }
  b.pecas = b.pecas.filter((peca) => !p.pecas[peca.id]?.fora);
  // Desenhado à mão: o ajuste automático aos eletros não mexe mais.
  delete b.linha;
  delete b.torre;
  if (b.moduloPadrao && !b.modulos.some((m) => m.id === b.moduloPadrao)) delete b.moduloPadrao;
  return b;
}

/** Congela a área como está na tela (passe a área já ajustada aos eletros). */
export function comecarProjeto(a: Area): ProjetoArea {
  return {
    modulos: structuredClone(a.modulos ?? []),
    pecas: Object.fromEntries(a.pecas.map((p) => [p.id, { ret: { ...p.ret }, ...(p.y !== undefined ? { y: p.y } : {}), h: p.h }])),
  };
}

// ---------- medidas do ponto de vista de quem olha o armário ----------

export const deLado = (f: Frente) => f === 'x+' || f === 'x-';

/** Em centímetros: largura (ao longo da parede), profundidade, altura e altura do chão até a base. */
export interface MedidasModulo {
  largura: number;
  profundidade: number;
  altura: number;
  chao: number;
}

const cm = (m: number) => Math.round(m * 100);
const arred = (v: number) => Math.round(v * 1000) / 1000;

export function medidasDe(m: Modulo): MedidasModulo {
  const lado = deLado(m.frente);
  return { largura: cm(lado ? m.ret.d : m.ret.w), profundidade: cm(lado ? m.ret.w : m.ret.d), altura: cm(m.h), chao: cm(m.y) };
}

/** Pegada no chão a partir da largura e da profundidade, com o meio em (cx, cz). */
function pegada(frente: Frente, larg: number, prof: number, cx: number, cz: number): Ret {
  const [w, d] = deLado(frente) ? [prof, larg] : [larg, prof];
  return { x: arred(cx - w / 2), z: arred(cz - d / 2), w: arred(w), d: arred(d) };
}

/**
 * Muda as medidas. A largura cresce a partir do começo do armário (o lado de
 * menor x ou z) e a profundidade cresce para fora da parede: as costas ficam
 * onde estavam.
 */
export function comMedidas(m: Modulo, n: Partial<MedidasModulo>): Modulo {
  const r = { ...m.ret };
  const lado = deLado(m.frente);
  if (n.largura !== undefined) {
    if (lado) r.d = n.largura / 100;
    else r.w = n.largura / 100;
  }
  if (n.profundidade !== undefined) {
    const p = n.profundidade / 100;
    if (m.frente === 'x+') r.w = p;
    else if (m.frente === 'x-') { r.x = r.x + r.w - p; r.w = p; }
    else if (m.frente === 'z+') r.d = p;
    else { r.z = r.z + r.d - p; r.d = p; }
  }
  const out: Modulo = { ...m, ret: { x: arred(r.x), z: arred(r.z), w: arred(r.w), d: arred(r.d) } };
  if (n.altura !== undefined) out.h = arred(n.altura / 100);
  if (n.chao !== undefined) out.y = arred(n.chao / 100);
  return out;
}

const mesmoRet = (a: Ret, b: Ret) =>
  Math.abs(a.x - b.x) < 0.005 && Math.abs(a.z - b.z) < 0.005 && Math.abs(a.w - b.w) < 0.005 && Math.abs(a.d - b.d) < 0.005;

/**
 * A coluna do armário: tudo que está empilhado na mesma pegada (as três
 * gavetas do gaveteiro, o armário em cima do forno). Andar, girar e mudar
 * largura ou profundidade levam a coluna inteira.
 */
export function pilha(mods: Modulo[], id: string): string[] {
  const m = mods.find((x) => x.id === id);
  if (!m) return [];
  return mods.filter((x) => x.frente === m.frente && mesmoRet(x.ret, m.ret)).map((x) => x.id);
}

// ---------- peças da obra no editor (tampo, torre, rodapé, cuba...) ----------
//
// Pedido do Vini em 08/12/2026, com foto: "algumas partes eu não consigo
// mexer nem nada". O tampo de pedra, a estrutura da torre do forno, o rodapé
// e a cuba vinham do projeto como peças fixas, fora do editor. Agora o editor
// as pega "vestidas de armário" (id com o prefixo peca:): mesmas medidas,
// mesmo arrasto, mesmo girar. Só não têm tipo, prateleira nem porta, e em
// vez de apagar, saem (e dá para pôr de volta).

export const PREFIXO_PECA = 'peca:';
export const ehPeca = (id: string) => id.startsWith(PREFIXO_PECA);
const idDaPeca = (id: string) => id.slice(PREFIXO_PECA.length);

const NOME_FIXA: Record<string, string> = {
  nicho: 'Estrutura da torre do forno', rodape: 'Rodapé', tampo: 'Tampo de pedra', cuba: 'Cuba da pia',
  tanque: 'Tanque', vaso: 'Vaso sanitário', box: 'Box', pia_banheiro: 'Pia do banheiro', guarda_roupa: 'Guarda-roupa',
};

/** As peças fixas do cômodo, com cara de armário para o editor e a maquete. */
export function pecasComoModulos(a: Area): Modulo[] {
  return a.pecas
    .filter((p) => p.fixa)
    .map((p) => ({
      id: PREFIXO_PECA + p.id, nome: NOME_FIXA[p.modelo] ?? NOME_PECA[p.modelo] ?? p.id, tipo: 'aberto' as TipoModulo,
      ret: { ...p.ret }, y: p.y ?? 0, h: p.h, frente: p.frente ?? 'z+', chaves: [],
    }));
}

/** Armários e peças fixas, tudo o que o editor pega. */
function todos(a: Area, p: ProjetoArea): Modulo[] {
  return [...p.modulos, ...pecasComoModulos(comProjeto(a, p))];
}

/** As peças que vocês tiraram do cômodo (para pôr de volta). */
export function pecasTiradas(a: Area, p: ProjetoArea | null | undefined): { id: string; nome: string }[] {
  if (!p) return [];
  return a.pecas
    .filter((x) => x.fixa && p.pecas[x.id]?.fora)
    .map((x) => ({ id: x.id, nome: NOME_FIXA[x.modelo] ?? NOME_PECA[x.modelo] ?? x.id }));
}

export function porDeVolta(p: ProjetoArea, pecaId: string): ProjetoArea {
  const s = p.pecas[pecaId];
  if (!s?.fora) return p;
  const { fora: _, ...resto } = s;
  return { ...p, pecas: { ...p.pecas, [pecaId]: resto } };
}

/** Grava medidas, lugar e lado de uma peça fixa (vinda vestida de armário). */
function gravarPeca(a: Area, p: ProjetoArea, m: Modulo): ProjetoArea {
  const pid = idDaPeca(m.id);
  const original = a.pecas.find((x) => x.id === pid);
  if (!original) return p;
  const antes = p.pecas[pid] ?? { ret: original.ret, h: original.h, ...(original.y !== undefined ? { y: original.y } : {}) };
  const s: PecaSalva = { ...antes, ret: { ...m.ret }, h: m.h, frente: m.frente };
  if (original.y !== undefined || m.y) s.y = m.y;
  return { ...p, pecas: { ...p.pecas, [pid]: s } };
}

// Para levar junto o que está dentro de um armário: a direção "ao longo" (u)
// e "para a frente" (v) de cada lado, como uma rotação de verdade (girar o
// armário gira o que está dentro).
const EIXOS: Record<Frente, { u: [number, number]; v: [number, number] }> = {
  'z+': { u: [1, 0], v: [0, 1] },
  'x+': { u: [0, -1], v: [1, 0] },
  'z-': { u: [-1, 0], v: [0, -1] },
  'x-': { u: [0, 1], v: [-1, 0] },
};

/**
 * O que está dentro da coluna (forno e micro na torre, cooktop e cuba no
 * tampo) vai junto quando ela anda ou gira. "Dentro" é caber na pegada e na
 * altura da coluna, com 5 cm de folga em cima: o cooktop no tampo vai junto
 * com o tampo, mas não com o armário embaixo dele (fica na pedra).
 */
function levarJunto(a: Area, p: ProjetoArea, ids: string[], de: { frente: Frente; ret: Ret }, para: { frente: Frente; ret: Ret }): ProjetoArea {
  const b = comProjeto(a, p);
  const col = todos(a, p).filter((m) => ids.includes(m.id));
  if (!col.length) return p;
  const y0 = Math.min(...col.map((m) => (m.rodape ? 0 : m.y))) - 0.02;
  const y1 = Math.max(...col.map((m) => m.y + m.h + (m.tampo ? 0.03 : 0))) + 0.05;
  const dentro = (r: Ret) =>
    r.x >= de.ret.x - 0.02 && r.z >= de.ret.z - 0.02 && r.x + r.w <= de.ret.x + de.ret.w + 0.02 && r.z + r.d <= de.ret.z + de.ret.d + 0.02;
  const [cx0, cz0] = [de.ret.x + de.ret.w / 2, de.ret.z + de.ret.d / 2];
  const [cx1, cz1] = [para.ret.x + para.ret.w / 2, para.ret.z + para.ret.d / 2];
  const e0 = EIXOS[de.frente], e1 = EIXOS[para.frente];
  const trocaLado = deLado(de.frente) !== deLado(para.frente);
  const pecas = { ...p.pecas };
  for (const peca of b.pecas) {
    if (ids.includes(PREFIXO_PECA + peca.id)) continue;
    const py = peca.y ?? 0;
    if (!dentro(peca.ret) || py < y0 || py + peca.h > y1) continue;
    const mx = peca.ret.x + peca.ret.w / 2 - cx0, mz = peca.ret.z + peca.ret.d / 2 - cz0;
    const u = mx * e0.u[0] + mz * e0.u[1], v = mx * e0.v[0] + mz * e0.v[1];
    const nx = cx1 + u * e1.u[0] + v * e1.v[0], nz = cz1 + u * e1.u[1] + v * e1.v[1];
    const [w, d] = trocaLado ? [peca.ret.d, peca.ret.w] : [peca.ret.w, peca.ret.d];
    const voltas = (GIRO_LADOS.indexOf(para.frente) - GIRO_LADOS.indexOf(de.frente) + 4) % 4;
    const antes = pecas[peca.id] ?? { ret: peca.ret, h: peca.h, ...(peca.y !== undefined ? { y: peca.y } : {}) };
    pecas[peca.id] = {
      ...antes, ret: { x: arred(nx - w / 2), z: arred(nz - d / 2), w: arred(w), d: arred(d) },
      ...(voltas ? { frente: girarFrente(peca.frente ?? 'z+', voltas) } : {}),
    };
  }
  return { ...p, pecas };
}
const GIRO_LADOS: Frente[] = ['z+', 'x+', 'z-', 'x-'];

export interface Mudanca extends Partial<MedidasModulo> {
  nome?: string;
  tipo?: TipoModulo;
  prateleiras?: number;
  dobradica?: 'esq' | 'dir';
  tampo?: boolean;
}

/** Põe a pegada de volta para dentro do cômodo (sem mudar o tamanho). */
export function prenderDentro(a: Area, r: Ret): Ret {
  const { x0, x1, z0, z1 } = interior(a);
  const prender = (ini: number, tam: number, lo: number, hi: number) => (tam >= hi - lo ? lo + (hi - lo - tam) / 2 : Math.min(hi - tam, Math.max(lo, ini)));
  return { ...r, x: arred(prender(r.x, r.w, x0, x1)), z: arred(prender(r.z, r.d, z0, z1)) };
}

/** Edita um armário. Largura e profundidade valem para a coluna inteira e não atravessam a parede. */
export function editar(a: Area, p: ProjetoArea, id: string, mud: Mudanca): ProjetoArea {
  const lista = todos(a, p);
  const coluna = new Set(pilha(lista, id));
  const { largura, profundidade, altura, chao, ...resto } = mud;
  let out: ProjetoArea = {
    ...p,
    modulos: p.modulos.map((m) => {
      let n = m;
      if (coluna.has(m.id) && (largura !== undefined || profundidade !== undefined)) {
        n = comMedidas(n, { largura, profundidade });
        n = { ...n, ret: prenderDentro(a, n.ret) };
      }
      if (m.id === id) {
        n = comMedidas(n, { altura, chao });
        n = { ...n, ...Object.fromEntries(Object.entries(resto).filter(([, v]) => v !== undefined)) };
        if (n.tipo !== 'porta') delete n.dobradica;
        if (n.tipo === 'gaveta' || n.tipo === 'superficie') delete n.prateleiras;
      }
      return n;
    }),
  };
  // Peças fixas: a escolhida, ou as da coluna (a estrutura da torre muda de
  // largura junto com os armários dela).
  for (const m of lista) {
    if (!ehPeca(m.id) || !coluna.has(m.id)) continue;
    let n = m;
    if (largura !== undefined || profundidade !== undefined) {
      n = comMedidas(n, { largura, profundidade });
      n = { ...n, ret: prenderDentro(a, n.ret) };
    }
    if (m.id === id) n = comMedidas(n, { altura, chao });
    if (n !== m) out = gravarPeca(a, out, n);
  }
  return out;
}

/** Apaga um armário. Peça fixa não se apaga: sai do cômodo e dá para pôr de volta. */
export function apagar(p: ProjetoArea, id: string): ProjetoArea {
  if (ehPeca(id)) {
    const pid = idDaPeca(id);
    const s = p.pecas[pid];
    return s ? { ...p, pecas: { ...p.pecas, [pid]: { ...s, fora: true } } } : p;
  }
  return { ...p, modulos: p.modulos.filter((m) => m.id !== id) };
}

/** Por dentro das paredes: a linha da planta passa no meio delas. */
export function interior(a: Area) {
  const e = PAREDE / 2;
  return { x0: a.ret.x + e, x1: a.ret.x + a.ret.w - e, z0: a.ret.z + e, z1: a.ret.z + a.ret.d - e };
}

/** Distância (até onde ainda puxa para a parede). */
export const IMA = 0.35;
/** Encosta no vizinho quando passa a menos disto. */
const IMA_VIZINHO = 0.04;

/**
 * Onde o armário fica com o meio em (cx, cz): perto de uma parede, ele
 * encosta e vira de frente para o cômodo; perto da beirada de outro armário
 * na mesma parede, emenda nele. Longe de tudo, fica solto (ilha), virado como
 * estava. Nunca sai do cômodo.
 */
export function encaixar(a: Area, mods: Modulo[], ids: string[], cx: number, cz: number): { frente: Frente; ret: Ret; parede: boolean } {
  const m = mods.find((x) => x.id === ids[0])!;
  const larg = deLado(m.frente) ? m.ret.d : m.ret.w;
  const prof = deLado(m.frente) ? m.ret.w : m.ret.d;
  const { x0, x1, z0, z1 } = interior(a);
  const opcoes: { frente: Frente; dist: number; cx: number; cz: number }[] = [
    { frente: 'x+', dist: Math.abs(cx - prof / 2 - x0), cx: x0 + prof / 2, cz },
    { frente: 'x-', dist: Math.abs(x1 - (cx + prof / 2)), cx: x1 - prof / 2, cz },
    { frente: 'z+', dist: Math.abs(cz - prof / 2 - z0), cx, cz: z0 + prof / 2 },
    { frente: 'z-', dist: Math.abs(z1 - (cz + prof / 2)), cx, cz: z1 - prof / 2 },
  ];
  const perto = opcoes.sort((p, q) => p.dist - q.dist)[0];
  const parede = perto.dist <= IMA;
  const frente = parede ? perto.frente : m.frente;
  let ret = pegada(frente, larg, prof, parede ? perto.cx : cx, parede ? perto.cz : cz);
  ret = prenderDentro(a, ret);
  if (parede) {
    // Emenda no vizinho da mesma parede (ou no canto).
    const eixoX = !deLado(frente);
    const ini = eixoX ? ret.x : ret.z;
    const tam = eixoX ? ret.w : ret.d;
    const bordas = [eixoX ? x0 : z0, eixoX ? x1 : z1];
    const fora = new Set(ids);
    for (const o of mods) {
      if (fora.has(o.id) || o.frente !== frente) continue;
      bordas.push(eixoX ? o.ret.x : o.ret.z, eixoX ? o.ret.x + o.ret.w : o.ret.z + o.ret.d);
    }
    let melhor = 0, menor = IMA_VIZINHO;
    for (const b of bordas) {
      for (const desloc of [b - ini, b - (ini + tam)]) {
        if (Math.abs(desloc) < menor) { menor = Math.abs(desloc); melhor = desloc; }
      }
    }
    if (eixoX) ret.x = arred(ret.x + melhor);
    else ret.z = arred(ret.z + melhor);
  }
  return { frente, ret, parede };
}

/**
 * Grava o lugar novo da coluna (armários e peças fixas). O que está dentro
 * dela vai junto (levarJunto), a não ser que levar seja false (cópia nova,
 * que não tem nada dentro).
 */
export function porNoLugar(a: Area, p: ProjetoArea, ids: string[], frente: Frente, ret: Ret, levar = true): ProjetoArea {
  const lista = todos(a, p);
  const coluna = new Set(ids);
  const m0 = lista.find((m) => coluna.has(m.id));
  let out = levar && m0 ? levarJunto(a, p, ids, { frente: m0.frente, ret: m0.ret }, { frente, ret }) : p;
  out = { ...out, modulos: out.modulos.map((m) => (coluna.has(m.id) ? { ...m, frente, ret: { ...ret } } : m)) };
  for (const m of lista) if (ehPeca(m.id) && coluna.has(m.id)) out = gravarPeca(a, out, { ...m, frente, ret: { ...ret } });
  return out;
}

/** Anda 5 cm para a direita (+1) ou a esquerda (−1) de quem olha de frente. */
export function andar(a: Area, p: ProjetoArea, id: string, sentido: 1 | -1): ProjetoArea {
  const lista = todos(a, p);
  const x = lista.find((o) => o.id === id);
  if (!x) return p;
  const [ux, uz] = EIXOS[x.frente].u;
  const r = prenderDentro(a, { ...x.ret, x: arred(x.ret.x + ux * 0.05 * sentido), z: arred(x.ret.z + uz * 0.05 * sentido) });
  return porNoLugar(a, p, pilha(lista, id), x.frente, r);
}

/** Gira a coluna um quarto de volta no lugar (para um armário solto, de ilha). */
export function girar(a: Area, p: ProjetoArea, id: string): ProjetoArea {
  const lista = todos(a, p);
  const ids = pilha(lista, id);
  const m = lista.find((x) => x.id === id);
  if (!m) return p;
  const larg = deLado(m.frente) ? m.ret.d : m.ret.w;
  const prof = deLado(m.frente) ? m.ret.w : m.ret.d;
  const frente = girarFrente(m.frente, 1);
  return porNoLugar(a, p, ids, frente, prenderDentro(a, pegada(frente, larg, prof, m.ret.x + m.ret.w / 2, m.ret.z + m.ret.d / 2)));
}

// ---------- um armário em cima do outro ----------

/** De onde a onde vai o armário na altura, com tampo e rodapé. A bancada é só o tampo. */
function alturas(m: Modulo): [number, number] {
  if (m.tipo === 'superficie') return [m.y - 0.03, m.y];
  return [m.rodape ? 0 : m.y, m.y + m.h + (m.tampo ? 0.03 : 0)];
}

/**
 * Armário que invade outro armário ou uma peça da obra (tampo, tanque,
 * nicho). Só para os cômodos desenhados por vocês: o projeto original já
 * encaixa. Menos de 2 cm não conta (é a folga de desenho).
 */
export function sobrepostos(a: Area): Conflito[] {
  const mods = (a.modulos ?? []).filter((m) => m.tipo !== 'superficie' || m.tampo);
  const fixas = a.pecas.filter((p) => p.fixa);
  const caixas = [
    ...mods.map((m) => ({ id: `modulo:${m.id}`, nome: m.nome, ret: m.ret, alt: alturas(m), mod: true })),
    ...fixas.map((p) => ({ id: `peca:${a.id}:${p.id}`, nome: NOME_PECA[p.modelo] ?? p.id, ret: p.ret, alt: [p.y ?? 0, (p.y ?? 0) + p.h] as [number, number], mod: false })),
  ];
  const out: Conflito[] = [];
  const ja = new Set<string>();
  for (const c of caixas) {
    if (!c.mod) continue;
    for (const o of caixas) {
      if (o === c || (o.mod && ja.has(o.id))) continue;
      const ix = Math.min(c.ret.x + c.ret.w, o.ret.x + o.ret.w) - Math.max(c.ret.x, o.ret.x);
      const iz = Math.min(c.ret.z + c.ret.d, o.ret.z + o.ret.d) - Math.max(c.ret.z, o.ret.z);
      const iy = Math.min(c.alt[1], o.alt[1]) - Math.max(c.alt[0], o.alt[0]);
      if (ix > 0.02 && iz > 0.02 && iy > 0.02) {
        const nomeO = o.mod ? o.nome : o.nome.toLowerCase();
        out.push({ id: c.id, nome: c.nome, tipo: 'planejado', texto: `${c.nome} invade ${o.mod ? '' : 'o '}${nomeO} em ${Math.round(Math.min(ix, iz, iy) * 100)} cm` });
      }
    }
    ja.add(c.id);
  }
  return out;
}

// ---------- armários novos ----------

export type ModeloNovo = 'baixo' | 'gaveteiro' | 'aereo' | 'alto' | 'nicho' | 'bancada';

export const MODELOS_NOVOS: { id: ModeloNovo; nome: string; descricao: string }[] = [
  { id: 'baixo', nome: 'Armário de baixo', descricao: 'Porta, prateleira e tampo · 60 cm' },
  { id: 'gaveteiro', nome: 'Gaveteiro', descricao: '3 gavetas e tampo · 40 cm' },
  { id: 'aereo', nome: 'Armário aéreo', descricao: 'Preso na parede, em cima · 80 cm' },
  { id: 'alto', nome: 'Armário alto', descricao: 'Do chão até em cima: despensa, vassouras · 60 cm' },
  { id: 'nicho', nome: 'Nicho aberto', descricao: 'Prateleira sem porta · 60 cm' },
  { id: 'bancada', nome: 'Bancada', descricao: 'Tampo de apoio preso na parede · 1 m' },
];

/** O nome, sem repetir: "Armário de baixo 2". */
function nomeLivre(nome: string, mods: Modulo[]): string {
  const usados = new Set(mods.map((m) => m.nome));
  if (!usados.has(nome)) return nome;
  for (let k = 2; ; k++) if (!usados.has(`${nome} ${k}`)) return `${nome} ${k}`;
}

/** Id curto e que não repete (vira o "Onde guardar" dos itens). */
function idLivre(mods: Modulo[], semente: number): string {
  const usados = new Set(mods.map((m) => m.id));
  for (let k = 0; ; k++) {
    const id = `n${(semente + k).toString(36).slice(-7)}`;
    if (!usados.has(id)) return id;
  }
}

/**
 * Armário novo no meio do cômodo, virado para a frente do cômodo. Quem
 * escolhe a parede é o arrasto (encaixar). Devolve o projeto e o id do
 * armário principal, que já fica escolhido.
 */
export function adicionar(a: Area, p: ProjetoArea, modelo: ModeloNovo, semente = Date.now()): { projeto: ProjetoArea; id: string } {
  const { x0, x1, z0, z1 } = interior(a);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const mods = [...p.modulos];
  const novo = (nome: string, tipo: TipoModulo, larg: number, prof: number, y: number, h: number, extra: Partial<Modulo> = {}): Modulo => {
    const m: Modulo = {
      id: idLivre(mods, semente + mods.length), nome: nomeLivre(nome, mods), tipo,
      ret: pegada('z+', larg, prof, cx, cz), y, h, frente: 'z+', chaves: [], ...extra,
    };
    mods.push(m);
    return m;
  };
  let principal: Modulo;
  switch (modelo) {
    case 'baixo':
      principal = novo('Armário de baixo', 'porta', 0.6, 0.58, 0.1, 0.76, { dobradica: 'esq', prateleiras: 1, tampo: true, rodape: true });
      break;
    case 'gaveteiro':
      novo('Gaveta de baixo', 'gaveta', 0.4, 0.58, 0.1, 0.24, { rodape: true });
      novo('Gaveta do meio', 'gaveta', 0.4, 0.58, 0.35, 0.24);
      principal = novo('Gaveta de cima', 'gaveta', 0.4, 0.58, 0.6, 0.26, { tampo: true });
      break;
    case 'aereo':
      principal = novo('Armário aéreo', 'porta', 0.8, 0.35, 1.5, 0.7, { dobradica: 'esq', prateleiras: 1 });
      break;
    case 'alto':
      principal = novo('Armário alto', 'porta', 0.6, 0.58, 0.04, 2.1, { dobradica: 'esq', prateleiras: 4 });
      break;
    case 'nicho':
      principal = novo('Nicho', 'aberto', 0.6, 0.3, 1.5, 0.35, { prateleiras: 0 });
      break;
    case 'bancada':
      principal = novo('Bancada', 'superficie', 1.0, 0.5, 0.9, 0.4, { tampo: true });
      break;
  }
  return { projeto: { ...p, modulos: mods }, id: principal.id };
}

/** Uma coluna igual, logo ao lado (na mesma parede). */
export function duplicar(a: Area, p: ProjetoArea, id: string, semente = Date.now()): { projeto: ProjetoArea; id: string } {
  if (ehPeca(id)) return { projeto: p, id };
  const ids = pilha(p.modulos, id);
  if (!ids.length) return { projeto: p, id };
  const mods = [...p.modulos];
  const m0 = mods.find((x) => x.id === id)!;
  const lado = deLado(m0.frente);
  const passo = lado ? m0.ret.d : m0.ret.w;
  const { x0, x1, z0, z1 } = interior(a);
  // Para o lado em que há mais espaço.
  const depois = lado ? z1 - (m0.ret.z + m0.ret.d) : x1 - (m0.ret.x + m0.ret.w);
  const antes = lado ? m0.ret.z - z0 : m0.ret.x - x0;
  const sinal = depois >= antes ? 1 : -1;
  let principal = id;
  for (const oid of ids) {
    const o = mods.find((x) => x.id === oid)!;
    const ret = { ...o.ret };
    if (lado) ret.z = arred(ret.z + sinal * passo);
    else ret.x = arred(ret.x + sinal * passo);
    const c: Modulo = { ...structuredClone(o), id: idLivre(mods, semente + mods.length), nome: nomeLivre(o.nome, mods), ret, chaves: [] };
    mods.push(c);
    if (oid === id) principal = c.id;
  }
  const novos = mods.slice(p.modulos.length);
  const r = novos.find((x) => x.id === principal)!.ret;
  const e = encaixar(a, mods, novos.map((x) => x.id), r.x + r.w / 2, r.z + r.d / 2);
  return { projeto: porNoLugar(a, { ...p, modulos: mods }, novos.map((x) => x.id), e.frente, e.ret, false), id: principal };
}

// ---------- conferência do que chega do aparelho ----------

const ID = /^[a-z0-9_]{1,24}$/;
const TIPOS: TipoModulo[] = ['gaveta', 'porta', 'superficie', 'aberto'];
const FRENTES: Frente[] = ['x+', 'x-', 'z+', 'z-'];

/** O projeto que o aparelho mandou, conferido campo a campo. Erro com mensagem para mostrar. */
export function validarProjeto(v: unknown): Projeto {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Projeto inválido.');
  const num = (x: unknown, min: number, max: number) => {
    if (typeof x !== 'number' || !Number.isFinite(x) || x < min || x > max) throw new Error('Medida fora do lugar no projeto.');
    return arred(x);
  };
  const ret = (r: unknown): Ret => {
    if (!r || typeof r !== 'object') throw new Error('Medida fora do lugar no projeto.');
    const o = r as Record<string, unknown>;
    return { x: num(o.x, -1, 40), z: num(o.z, -1, 40), w: num(o.w, 0.02, 6), d: num(o.d, 0.02, 6) };
  };
  const out: Projeto = {};
  for (const [area, valor] of Object.entries(v as Record<string, unknown>)) {
    if (!AREAS.some((a) => a.id === area)) throw new Error('Cômodo inválido no projeto.');
    if (valor === null) continue;
    const o = valor as Record<string, unknown>;
    if (!o || typeof o !== 'object' || !Array.isArray(o.modulos) || !o.pecas || typeof o.pecas !== 'object') throw new Error('Projeto inválido.');
    if (o.modulos.length > 80) throw new Error('Armários demais num cômodo (máximo 80).');
    const ids = new Set<string>();
    const modulos = o.modulos.map((x): Modulo => {
      const m = x as Record<string, unknown>;
      if (typeof m.id !== 'string' || !ID.test(m.id) || ids.has(m.id)) throw new Error('Armário sem identificação no projeto.');
      ids.add(m.id);
      const nome = typeof m.nome === 'string' ? m.nome.trim().replace(/\s+/g, ' ') : '';
      if (!nome || nome.length > 60) throw new Error('Nome de armário vazio ou comprido demais (até 60 letras).');
      if (!TIPOS.includes(m.tipo as TipoModulo)) throw new Error('Tipo de armário inválido.');
      if (!FRENTES.includes(m.frente as Frente)) throw new Error('Lado do armário inválido.');
      const chaves = Array.isArray(m.chaves) ? m.chaves.filter((k): k is string => typeof k === 'string' && k.length <= 40).slice(0, 60) : [];
      const mod: Modulo = { id: m.id, nome, tipo: m.tipo as TipoModulo, ret: ret(m.ret), y: num(m.y, 0, 2.8), h: num(m.h, 0.05, 2.8), frente: m.frente as Frente, chaves };
      if (m.dobradica === 'esq' || m.dobradica === 'dir') mod.dobradica = m.dobradica;
      if (m.prateleiras !== undefined) {
        if (!Number.isInteger(m.prateleiras) || (m.prateleiras as number) < 0 || (m.prateleiras as number) > 8) throw new Error('Prateleiras: de 0 a 8.');
        mod.prateleiras = m.prateleiras as number;
      }
      if (m.tampo === true) mod.tampo = true;
      if (m.rodape === true) mod.rodape = true;
      return mod;
    });
    const pecas: Record<string, PecaSalva> = {};
    const entradas = Object.entries(o.pecas as Record<string, unknown>);
    if (entradas.length > 60) throw new Error('Projeto inválido.');
    for (const [id, x] of entradas) {
      if (!ID.test(id)) throw new Error('Projeto inválido.');
      const p = x as Record<string, unknown>;
      pecas[id] = {
        ret: ret(p?.ret), h: num(p?.h, 0, 2.8), ...(p?.y !== undefined ? { y: num(p.y, 0, 2.8) } : {}),
        ...(FRENTES.includes(p?.frente as Frente) ? { frente: p.frente as Frente } : {}),
        ...(p?.fora === true ? { fora: true as const } : {}),
      };
    }
    out[area as AreaId] = { modulos, pecas };
  }
  return out;
}
