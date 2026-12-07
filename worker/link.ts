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
