// Ler a página de um produto (pedido do Vini em 07/12/2026): nome, preço,
// foto e medidas, para preencher o item colando o link da loja.
//
// Ordem de confiança: dados estruturados (JSON-LD "Product", que as lojas
// põem para o Google), depois as etiquetas de compartilhamento (og:), por
// último o texto da página. Medidas quase nunca vêm estruturadas: saem do
// texto ("Largura: 210 cm", "Dimensões (L x A x P): 210 x 88 x 92 cm").
// Funções puras, testadas em tests/link.test.ts.

export interface Produto {
  nome: string | null;
  preco_centavos: number | null;
  imagem: string | null;
  largura_cm: number | null;
  altura_cm: number | null;
  profundidade_cm: number | null;
}

const ENTIDADES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
export function decodificar(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m);
}

/** "2.499,90", "2499.90", "R$ 2.499" → centavos. */
export function centavosDe(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? Math.round(v * 100) : null;
  if (typeof v !== 'string') return null;
  let s = v.replace(/[^\d.,]/g, '');
  if (!s) return null;
  const virgula = s.lastIndexOf(','), ponto = s.lastIndexOf('.');
  if (virgula > ponto) s = s.replace(/\./g, '').replace(',', '.'); // 2.499,90
  else if (ponto > virgula && virgula >= 0) s = s.replace(/,/g, ''); // 2,499.90
  else if (ponto >= 0 && s.length - ponto - 1 === 3 && s.split('.').length >= 2) s = s.replace(/\./g, ''); // 2.499
  const n = Number(s);
  return Number.isFinite(n) && n > 0 && n < 1e9 ? Math.round(n * 100) : null;
}

function meta(html: string, nomes: string[]): string | null {
  for (const nome of nomes) {
    const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${nome.replace(/[:.]/g, '\\$&')}["'][^>]*>`, 'i');
    const tag = html.match(re)?.[0];
    const conteudo = tag?.match(/content=["']([^"']*)["']/i)?.[1];
    if (conteudo?.trim()) return decodificar(conteudo.trim());
  }
  return null;
}

/** Todos os objetos dos blocos JSON-LD, achatados (inclui @graph e listas). */
function jsonLd(html: string): Record<string, unknown>[] {
  const res: Record<string, unknown>[] = [];
  const blocos = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  const juntar = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(juntar);
    else if (v && typeof v === 'object') {
      res.push(v as Record<string, unknown>);
      const g = (v as Record<string, unknown>)['@graph'];
      if (g) juntar(g);
    }
  };
  for (const [, texto] of blocos) {
    try {
      juntar(JSON.parse(texto.trim()));
    } catch {
      /* bloco quebrado: ignora */
    }
  }
  return res;
}

const ehProduto = (o: Record<string, unknown>) => {
  const t = o['@type'];
  return (Array.isArray(t) ? t : [t]).some((x) => typeof x === 'string' && /product/i.test(x));
};

function primeiraImagem(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return primeiraImagem(v[0]);
  if (v && typeof v === 'object') return primeiraImagem((v as Record<string, unknown>).url ?? (v as Record<string, unknown>).contentUrl);
  return null;
}

function precoDaOferta(v: unknown): number | null {
  if (Array.isArray(v)) {
    const precos = v.map(precoDaOferta).filter((x): x is number => x !== null);
    return precos.length ? Math.min(...precos) : null;
  }
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return centavosDe(o.price ?? o.lowPrice ?? (o.priceSpecification as Record<string, unknown> | undefined)?.price) ?? precoDaOferta(o.offers);
}

/** Valor e unidade → cm inteiros, dentro do que o app aceita. */
function emCm(valor: string | number, unidade: string | undefined, max: number): number | null {
  const n = typeof valor === 'number' ? valor : Number(valor.replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return null;
  const u = (unidade ?? 'cm').toLowerCase();
  const cm = u === 'mm' || u === 'mmt' ? n / 10 : u === 'm' || u === 'mtr' ? n * 100 : n;
  const r = Math.round(cm);
  return r >= 1 && r <= max ? r : null;
}

function medidaLd(v: unknown, max: number): number | null {
  if (typeof v === 'number' || typeof v === 'string') {
    const m = String(v).match(/(\d+(?:[.,]\d+)?)\s*(cm|mm|m)?/i);
    return m ? emCm(m[1], m[2], max) : null;
  }
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (o.value !== undefined) return emCm(String(o.value), String(o.unitCode ?? o.unitText ?? 'cm').replace('CMT', 'cm').replace('MTR', 'm').replace('MMT', 'mm'), max);
  }
  return null;
}

/** Texto visível da página, sem tags, scripts nem estilos. */
export function textoDaPagina(html: string): string {
  return decodificar(
    html
      .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ');
}

const NUM = '(\\d+(?:[.,]\\d+)?)';

/** Medidas no texto: rótulos ("Largura: 210 cm") e o trio "210 x 88 x 92 cm". */
export function medidasDoTexto(texto: string): Pick<Produto, 'largura_cm' | 'altura_cm' | 'profundidade_cm'> {
  const r = { largura_cm: null as number | null, altura_cm: null as number | null, profundidade_cm: null as number | null };
  const rotulos: [RegExp, keyof typeof r, number][] = [
    [/\b(?:largura|comprimento)\b/i, 'largura_cm', 600],
    [/\baltura\b/i, 'altura_cm', 300],
    [/\bprofundidade\b/i, 'profundidade_cm', 600],
  ];
  for (const [rotulo, campo, max] of rotulos) {
    // "Altura do assento" não é a altura do produto.
    const re = new RegExp(`${rotulo.source}(?!\\s+(?:do|da)\\s+(?:assento|bra[cç]o|encosto|p[eé]s?))[^0-9]{0,30}?${NUM}\\s*(cm|mm|m)\\b`, 'gi');
    const m = re.exec(texto);
    if (m) r[campo] = emCm(m[1], m[2], max);
  }
  if (r.largura_cm && r.altura_cm && r.profundidade_cm) return r;

  const trio = new RegExp(`${NUM}\\s*(?:cm)?\\s*[x×]\\s*${NUM}\\s*(?:cm)?\\s*[x×]\\s*${NUM}\\s*(cm|mm|m)\\b`, 'i').exec(texto);
  if (trio) {
    // A ordem vem das letras perto do número: "(L x A x P)", "C x L x A"…
    const antes = texto.slice(Math.max(0, trio.index - 80), trio.index);
    const letras = antes.match(/([LACP])\s*[x×]\s*([LACP])\s*[x×]\s*([LACP])/i)?.slice(1).map((l) => l.toUpperCase()) ?? ['L', 'A', 'P'];
    const temC = letras.includes('C');
    const campoDe: Record<string, keyof typeof r> = { C: 'largura_cm', A: 'altura_cm', P: 'profundidade_cm', L: temC ? 'profundidade_cm' : 'largura_cm' };
    letras.forEach((l, i) => {
      const campo = campoDe[l];
      if (campo && r[campo] === null) r[campo] = emCm(trio[i + 1], trio[4], campo === 'altura_cm' ? 300 : 600);
    });
  }
  return r;
}

export function lerProduto(html: string, base: string): Produto {
  const ld = jsonLd(html);
  const p = ld.find(ehProduto);
  const absoluto = (u: string | null) => {
    if (!u) return null;
    try {
      const url = new URL(decodificar(u), base);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch {
      return null;
    }
  };
  const titulo = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  const nome = (typeof p?.name === 'string' ? decodificar(p.name) : null) ?? meta(html, ['og:title', 'twitter:title']) ?? (titulo ? decodificar(titulo) : null);
  const preco = (p ? precoDaOferta(p.offers) : null) ??
    centavosDe(meta(html, ['product:price:amount', 'og:price:amount', 'price']));
  const imagem = absoluto((p ? primeiraImagem(p.image) : null) ?? meta(html, ['og:image', 'og:image:secure_url', 'twitter:image']));
  const doTexto = medidasDoTexto(textoDaPagina(html));
  return {
    nome: nome ? nome.replace(/\s+/g, ' ').trim().slice(0, 120) || null : null,
    preco_centavos: preco,
    imagem,
    largura_cm: medidaLd(p?.width, 600) ?? doTexto.largura_cm,
    altura_cm: medidaLd(p?.height, 300) ?? doTexto.altura_cm,
    profundidade_cm: medidaLd(p?.depth, 600) ?? doTexto.profundidade_cm,
  };
}

/** Endereço que dá para buscar: http(s), sem IP de rede interna. */
export function enderecoPublico(v: unknown): URL | null {
  if (typeof v !== 'string' || v.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(v.trim()) ? v.trim() : `https://${v.trim()}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.port && url.port !== '80' && url.port !== '443') return null;
  const h = url.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || !h.includes('.')) return null;
  if (/^(\d+\.){3}\d+$/.test(h) || h.startsWith('[')) return null; // IP direto: não precisa, e evita rede interna
  return url;
}

/**
 * Só o preço, do jeito mais barato: dados estruturados e etiquetas, sem varrer
 * o texto da página. É o que a conferência automática usa (o plano gratuito
 * dá 10 ms de processador por vez).
 */
export function lerPreco(html: string): number | null {
  const p = jsonLd(html).find(ehProduto);
  return (p ? precoDaOferta(p.offers) : null) ?? centavosDe(meta(html, ['product:price:amount', 'og:price:amount', 'price']));
}

// ---------- quando a página não ajuda ----------
//
// Testado com as lojas de verdade em 07/12/2026: Magalu, Casas Bahia,
// Tok&Stok, Mobly, Leroy Merlin e Amazon recusam leitura vinda de servidor
// (403/503), o Mercado Livre manda para uma tela de "verificação de conta" e
// a Camicado para um desafio anti-robô. Não dá para (nem se deve) furar isso.
// O que dá: o nome do produto quase sempre está no próprio link, e as lojas
// feitas em VTEX (Brastemp, Consul, Electrolux, Americanas…) têm uma consulta
// pública de catálogo com a ficha técnica, onde moram as medidas.

const LOJAS: [RegExp, string][] = [
  [/(^|\.)mercadoli(vre|bre)\.com/, 'O Mercado Livre'],
  [/(^|\.)magazineluiza\.com|(^|\.)magalu\.com/, 'A Magalu'],
  [/(^|\.)amazon\.com/, 'A Amazon'],
  [/(^|\.)casasbahia\.com/, 'A Casas Bahia'],
  [/(^|\.)pontofrio\.com/, 'O Ponto'],
  [/(^|\.)extra\.com\.br/, 'O Extra'],
  [/(^|\.)tokstok\.com/, 'A Tok&Stok'],
  [/(^|\.)mobly\.com/, 'A Mobly'],
  [/(^|\.)leroymerlin\.com/, 'A Leroy Merlin'],
  [/(^|\.)camicado\.com/, 'A Camicado'],
  [/(^|\.)shopee\.com/, 'A Shopee'],
];

/** "O Mercado Livre", "A Magalu"… ou "Essa loja". */
export function nomeDaLoja(url: URL): string {
  const h = url.hostname.toLowerCase();
  return LOJAS.find(([re]) => re.test(h))?.[1] ?? 'Essa loja';
}

/** O endereço final é uma tela de verificação, login ou desafio, não o produto. */
export function ehTelaDeBloqueio(original: URL, final: URL): boolean {
  if (/verification|captcha|challenge|validate|blocked|\/login|\/entrar|\/gz\//i.test(final.pathname + final.hostname)) return true;
  const raiz = (h: string) => h.toLowerCase().split('.').slice(-3).filter((p) => !['www', 'com', 'br'].includes(p)).pop();
  return raiz(original.hostname) !== raiz(final.hostname);
}

const PALAVRAS_PEQUENAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'para', 'em', 'a', 'o', 'p', 'x']);

/**
 * O nome do produto que vem escrito no link:
 * mercadolivre.com.br/cooktop-de-inducao-4-bocas-dako/p/MLB19481428 → "Cooktop de inducao 4 bocas dako".
 * Sem acento (o link não tem), mas melhor que nada.
 */
export function nomeDoEndereco(url: URL): string | null {
  let partes: string[];
  try {
    partes = url.pathname.split('/').map((s) => decodeURIComponent(s));
  } catch {
    partes = url.pathname.split('/');
  }
  const candidatos = partes
    .map((s) => s
      .replace(/\.(html?|aspx?|php)$/i, '')
      .replace(/^MLB-?\d+-?/i, '') // produto.mercadolivre.com.br/MLB-123-nome-_JM
      .replace(/-_jm$/i, '')
      .replace(/(-\d{5,}|-[a-z]{0,3}\d{6,}[a-z0-9]*)+$/i, '') // código no fim
      .replace(/^-+|-+$/g, ''))
    .filter((s) => s.split('-').filter((p) => /[a-z]/i.test(p)).length >= 3);
  if (!candidatos.length) return null;
  const maior = candidatos.reduce((a, b) => (b.length > a.length ? b : a));
  const palavras = maior.split(/[-_]+/).filter(Boolean);
  const texto = palavras.map((p, i) => (i > 0 && PALAVRAS_PEQUENAS.has(p.toLowerCase()) ? p.toLowerCase() : p)).join(' ');
  const nome = texto.charAt(0).toUpperCase() + texto.slice(1);
  return nome.slice(0, 120) || null;
}

/** /nome-do-produto/p (o endereço de produto das lojas VTEX) → "nome-do-produto". */
export function slugVtex(url: URL): string | null {
  return url.pathname.match(/^\/([^/]+)\/p\/?$/)?.[1] ?? null;
}

type Ficha = Record<string, unknown>;

/**
 * Medidas na ficha técnica: "Largura (cm) [Sem Embalagem]": "62,1",
 * "Altura do produto": "40,9 cm", "Dimensões sem Embalagem (AxLxP) (cm)": "185,4x62,1x72,1".
 * Ignora embalagem, nicho de embutir, cabo, faixas de filtro ("55 - 69 cm") e
 * partes do móvel (assento, braço, encosto).
 */
export function medidasDaFicha(ficha: Ficha): Pick<Produto, 'largura_cm' | 'altura_cm' | 'profundidade_cm'> {
  const r = { largura_cm: null as number | null, altura_cm: null as number | null, profundidade_cm: null as number | null };
  const valor = (v: unknown) => (Array.isArray(v) ? v[0] : v);
  const fora = /embalad|com embalagem|nicho|cabo|assento|bra[cç]o|encosto|intern|porta|gaveta|tampo|p[eé]s?\b|mín|max|m[aá]x/i;
  const unidadeDaChave = (k: string) => k.match(/\((cm|mm|m)\)/i)?.[1];
  const campos: [RegExp, keyof typeof r, number][] = [
    [/^(largura|comprimento)\b/i, 'largura_cm', 600],
    [/^altura\b/i, 'altura_cm', 300],
    [/^profundidade\b/i, 'profundidade_cm', 600],
  ];
  for (const [rotulo, campo, max] of campos) {
    // "sem embalagem" e "do produto" vencem a chave solta ("Largura").
    const chaves = Object.keys(ficha).filter((k) => rotulo.test(k.trim()) && !fora.test(k))
      .sort((a, b) => Number(/sem embalagem|do produto/i.test(b)) - Number(/sem embalagem|do produto/i.test(a)));
    for (const k of chaves) {
      const v = String(valor(ficha[k]) ?? '').trim();
      if (/\d\s*-\s*\d/.test(v)) continue; // faixa de filtro
      const m = v.match(/^(\d+(?:[.,]\d+)?)\s*(cm|mm|m)?\b/i);
      if (!m) continue;
      const cm = emCm(m[1], m[2] ?? unidadeDaChave(k) ?? 'cm', max);
      if (cm) { r[campo] = cm; break; }
    }
  }
  if (r.largura_cm && r.altura_cm && r.profundidade_cm) return r;
  // O trio numa chave só, com a ordem escrita nela: "(AxLxP)", "(LxAxP)".
  for (const k of Object.keys(ficha)) {
    if (!/dimens/i.test(k) || fora.test(k)) continue;
    const ordem = k.match(/\(([LACP])\s*x\s*([LACP])\s*x\s*([LACP])\)/i)?.slice(1).map((l) => l.toUpperCase());
    const nums = String(valor(ficha[k]) ?? '').match(/(\d+(?:[.,]\d+)?)\s*(?:cm)?\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:cm)?\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(cm|mm|m)?/i);
    if (!ordem || !nums) continue;
    const campoDe: Record<string, keyof typeof r> = { L: 'largura_cm', C: 'largura_cm', A: 'altura_cm', P: 'profundidade_cm' };
    ordem.forEach((l, i) => {
      const campo = campoDe[l];
      if (r[campo] === null) r[campo] = emCm(nums[i + 1], nums[4] ?? unidadeDaChave(k) ?? 'cm', campo === 'altura_cm' ? 300 : 600);
    });
    break;
  }
  return r;
}

/** A resposta da consulta pública de catálogo da VTEX (/api/catalog_system/pub/products/search/…). */
export function lerVtex(dados: unknown, url: URL): Produto | null {
  const p = Array.isArray(dados) ? (dados[0] as Record<string, unknown> | undefined) : undefined;
  if (!p || typeof p !== 'object') return null;
  const itens = (Array.isArray(p.items) ? p.items : []) as Record<string, unknown>[];
  const sku = url.searchParams.get('idsku') ?? url.searchParams.get('skuId') ?? url.searchParams.get('sku');
  const item = itens.find((i) => String(i.itemId) === sku) ?? itens[0];
  const ofertas = ((item?.sellers ?? []) as Record<string, unknown>[]).map((s) => s.commertialOffer as Record<string, unknown> | undefined);
  const oferta = ofertas.find((o) => Number(o?.AvailableQuantity) > 0 && Number(o?.Price) > 0) ?? ofertas.find((o) => Number(o?.Price) > 0);
  const imagem = ((item?.images ?? []) as Record<string, unknown>[])[0]?.imageUrl;
  const nomes = Array.isArray(p.allSpecifications) ? (p.allSpecifications as string[]) : [];
  const ficha: Ficha = Object.fromEntries(nomes.map((k) => [k, p[k]]));
  const nome = typeof p.productName === 'string' ? p.productName : null;
  return {
    nome: nome ? decodificar(nome).replace(/\s+/g, ' ').trim().slice(0, 120) || null : null,
    preco_centavos: centavosDe(oferta?.Price ?? null),
    imagem: typeof imagem === 'string' && /^https?:\/\//.test(imagem) ? imagem : null,
    ...medidasDaFicha(ficha),
  };
}
