import { describe, it, expect } from 'vitest';
import { lerProduto, lerPreco, centavosDe, medidasDoTexto, enderecoPublico, textoDaPagina } from '../worker/link';

describe('ler a página do produto', () => {
  it('preço em qualquer formato', () => {
    expect(centavosDe('2.499,90')).toBe(249990);
    expect(centavosDe('R$ 2.499')).toBe(249900);
    expect(centavosDe('2499.90')).toBe(249990);
    expect(centavosDe('2,499.90')).toBe(249990);
    expect(centavosDe('89,9')).toBe(8990);
    expect(centavosDe(1299)).toBe(129900);
    expect(centavosDe('')).toBeNull();
    expect(centavosDe('grátis')).toBeNull();
  });

  it('JSON-LD de produto (o que as lojas mandam para o Google)', () => {
    const html = `<html><head><title>Loja X - Sofá</title>
      <meta property="og:image" content="/img/og.jpg">
      <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"BreadcrumbList"},
        {"@type":"Product","name":"Sofá Retrátil Lara 3 Lugares &amp; Puff","image":["https://cdn.loja.com/sofa.jpg"],
         "offers":{"@type":"AggregateOffer","lowPrice":"2399.90","highPrice":"2599.90"},
         "width":{"@type":"QuantitativeValue","value":210,"unitCode":"CMT"},
         "depth":"92 cm"}]}</script></head><body>Altura: 88 cm</body></html>`;
    const p = lerProduto(html, 'https://www.loja.com/p/sofa');
    expect(p.nome).toBe('Sofá Retrátil Lara 3 Lugares & Puff');
    expect(p.preco_centavos).toBe(239990);
    expect(p.imagem).toBe('https://cdn.loja.com/sofa.jpg');
    expect([p.largura_cm, p.altura_cm, p.profundidade_cm]).toEqual([210, 88, 92]);
  });

  it('sem JSON-LD: etiquetas og: e endereço relativo da foto', () => {
    const html = `<meta property="og:title" content="Geladeira Frost Free 375L"/>
      <meta content="https://x.com/a.png" name="twitter:image">
      <meta property="product:price:amount" content="3.199,00">
      <meta property="og:image" content="//cdn.x.com/gel.webp">`;
    const p = lerProduto(html, 'https://x.com/geladeira');
    expect(p.nome).toBe('Geladeira Frost Free 375L');
    expect(p.preco_centavos).toBe(319900);
    expect(p.imagem).toBe('https://cdn.x.com/gel.webp');
  });

  it('medidas no texto: rótulos, trio com letras e unidades', () => {
    expect(medidasDoTexto('Largura: 2,10 m Altura 880 mm Profundidade (cm): 92 cm')).toEqual({ largura_cm: 210, altura_cm: 88, profundidade_cm: 92 });
    expect(medidasDoTexto('Dimensões (L x A x P): 180 x 75 x 90 cm')).toEqual({ largura_cm: 180, altura_cm: 75, profundidade_cm: 90 });
    // C x L x A: comprimento é a largura e "L" vira o fundo.
    expect(medidasDoTexto('Medidas C x L x A: 200 x 95 x 85 cm')).toEqual({ largura_cm: 200, altura_cm: 85, profundidade_cm: 95 });
    // Altura do assento não é a altura do sofá.
    expect(medidasDoTexto('Altura do assento: 45 cm. Altura: 90 cm').altura_cm).toBe(90);
    expect(medidasDoTexto('Sem medidas aqui')).toEqual({ largura_cm: null, altura_cm: null, profundidade_cm: null });
  });

  it('texto visível sem scripts', () => {
    expect(textoDaPagina('<p>Oi</p><script>var a="Largura: 9 cm"</script><b>tchau</b>').trim()).toBe('Oi tchau');
  });

  it('só busca endereço público', () => {
    expect(enderecoPublico('www.tokstok.com.br/sofa')?.href).toBe('https://www.tokstok.com.br/sofa');
    expect(enderecoPublico('http://localhost:8787/x')).toBeNull();
    expect(enderecoPublico('https://127.0.0.1/x')).toBeNull();
    expect(enderecoPublico('https://[::1]/x')).toBeNull();
    expect(enderecoPublico('https://intranet/x')).toBeNull();
    expect(enderecoPublico('ftp://x.com/a')).toBeNull();
    expect(enderecoPublico('https://x.com:8443/a')).toBeNull();
    expect(enderecoPublico(42)).toBeNull();
  });
});

describe('ler só o preço (o acompanhamento)', () => {
  it('pega o preço da oferta no JSON-LD', () => {
    const html = `<script type="application/ld+json">{"@type":"Product","name":"Sofá","offers":{"@type":"Offer","price":"2499.90","priceCurrency":"BRL"}}</script>`;
    expect(lerPreco(html)).toBe(249990);
  });
  it('ou da etiqueta meta', () => {
    expect(lerPreco('<meta property="product:price:amount" content="1.299,00">')).toBe(129900);
  });
  it('não chuta preço solto no texto', () => {
    expect(lerPreco('<p>De R$ 3.000 por R$ 2.500</p>')).toBeNull();
  });
});
