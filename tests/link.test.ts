import { describe, it, expect } from 'vitest';
import {
  lerProduto, lerPreco, centavosDe, medidasDoTexto, enderecoPublico, textoDaPagina,
  nomeDoEndereco, ehTelaDeBloqueio, slugVtex, medidasDaFicha, lerVtex, nomeDaLoja,
} from '../worker/link';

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

// Casos tirados das lojas de verdade em 07/12/2026.
describe('quando a loja não deixa ler', () => {
  const u = (s: string) => new URL(s);

  it('o nome vem do próprio link', () => {
    expect(nomeDoEndereco(u('https://www.mercadolivre.com.br/cooktop-de-inducao-4-bocas-dako-supreme-com-trava-de-seguranca-e-painel-touch-screen/p/MLB19481428?pdp_filters=x')))
      .toBe('Cooktop de inducao 4 bocas dako supreme com trava de seguranca e painel touch screen');
    expect(nomeDoEndereco(u('https://produto.mercadolivre.com.br/MLB-3456789012-sofa-retratil-3-lugares-cinza-_JM')))
      .toBe('Sofa retratil 3 lugares cinza');
    expect(nomeDoEndereco(u('https://www.magazineluiza.com.br/liquidificador-arno-power-mix-limpa-facil-lq31-550w-2-velocidades/p/011384700/ep/epli/')))
      .toBe('Liquidificador arno power mix limpa facil lq31 550w 2 velocidades');
    expect(nomeDoEndereco(u('https://www.amazon.com.br/Air-Fryer-Mondial-Family-AFN-40-BI/dp/B07YQGLM4J')))
      .toBe('Air Fryer Mondial Family AFN 40 BI');
    expect(nomeDoEndereco(u('https://www.tokstok.com.br/'))).toBeNull();
    expect(nomeDoEndereco(u('https://loja.com/p/12345678'))).toBeNull();
  });

  it('reconhece a tela anti-robô em vez do produto', () => {
    const ml = u('https://www.mercadolivre.com.br/cooktop/p/MLB19481428');
    expect(ehTelaDeBloqueio(ml, u('https://www.mercadolivre.com.br/gz/account-verification?go=x'))).toBe(true);
    expect(ehTelaDeBloqueio(u('https://www.camicado.com.br/p/x'), u('https://validate.perfdrive.com/abc/?ssa=1'))).toBe(true);
    expect(ehTelaDeBloqueio(ml, u('https://www.mercadolivre.com.br/cooktop/p/MLB19481428'))).toBe(false);
    expect(ehTelaDeBloqueio(u('https://www.americanas.com.br/busca/x'), u('https://www.americanas.com.br/s?q=x'))).toBe(false);
    expect(nomeDaLoja(ml)).toBe('O Mercado Livre');
    expect(nomeDaLoja(u('https://www.lojinha.com.br/x'))).toBe('Essa loja');
  });
});

describe('lojas VTEX (Brastemp, Consul, Electrolux…)', () => {
  it('reconhece o endereço de produto', () => {
    expect(slugVtex(new URL('https://www.brastemp.com.br/geladeira-brastemp-frost-free-duplex-415-litros-inox-brm51mk/p?idsku=326199549')))
      .toBe('geladeira-brastemp-frost-free-duplex-415-litros-inox-brm51mk');
    expect(slugVtex(new URL('https://www.mercadolivre.com.br/cooktop/p/MLB19481428'))).toBeNull();
  });

  it('medidas da ficha: sem embalagem, nunca a caixa, o nicho nem a faixa de filtro', () => {
    // Geladeira Brastemp BRM51MK.
    expect(medidasDaFicha({
      'Dimensões com Embalagem (LxAxP) (cm)': ['65,2x188,8x74,7'],
      'Dimensões Internas do Nicho de Embutir (AxLxP)': ['195x80x82'],
      Altura: ['185 - 186 cm'], Largura: ['55 - 69 cm'], Profundidade: ['71 - 75 cm'],
      'Altura (cm) [sem Embalagem]': ['185,4'], 'Largura (cm) [Sem Embalagem]': ['62,1'], 'Profundidade (cm) [sem Embalagem]': ['72,1'],
      'Altura com Embalagem': ['188,8'], 'Largura do Nicho Externo': ['80'],
    })).toEqual({ largura_cm: 62, altura_cm: 185, profundidade_cm: 72 });
    // Air fryer Electrolux EAF85.
    expect(medidasDaFicha({
      'Altura do produto embalado': ['41,5 cm'], 'Largura do produto embalado': ['36,8 cm'],
      'Altura do produto': ['40,9 cm'], 'Largura do produto': ['32,2 cm'], 'Profundidade do produto': ['37,6 cm'],
      'Comprimento do cabo elétrico (m)': ['0.8m'], Altura: ['40-49 cm'],
    })).toEqual({ largura_cm: 32, altura_cm: 41, profundidade_cm: 38 });
    // Só o trio, com a ordem escrita na chave.
    expect(medidasDaFicha({ 'Dimensões sem Embalagem (AxLxP) (cm)': ['185,4x62,1x72,1'] }))
      .toEqual({ largura_cm: 62, altura_cm: 185, profundidade_cm: 72 });
    expect(medidasDaFicha({ Cor: ['Inox'] })).toEqual({ largura_cm: null, altura_cm: null, profundidade_cm: null });
  });

  it('lê a resposta do catálogo e escolhe o SKU do link', () => {
    const resposta = [{
      productName: 'Geladeira Frost Free Duplex 415 Litros cor Inox Brastemp - BRM51MK',
      allSpecifications: ['Largura sem Embalagem', 'Altura sem Embalagem', 'Profundidade sem Embalagem'],
      'Largura sem Embalagem': ['62,1'], 'Altura sem Embalagem': ['185,4'], 'Profundidade sem Embalagem': ['72,1'],
      items: [
        { itemId: '111', images: [{ imageUrl: 'https://x.vteximg.com.br/110v.jpg' }], sellers: [{ commertialOffer: { Price: 2999, AvailableQuantity: 0 } }] },
        { itemId: '326199549', images: [{ imageUrl: 'https://x.vteximg.com.br/220v.jpg' }], sellers: [{ commertialOffer: { Price: 2937.0, AvailableQuantity: 76 } }] },
      ],
    }];
    const p = lerVtex(resposta, new URL('https://www.brastemp.com.br/geladeira/p?idsku=326199549'));
    expect(p).toEqual({
      nome: 'Geladeira Frost Free Duplex 415 Litros cor Inox Brastemp - BRM51MK', preco_centavos: 293700,
      imagem: 'https://x.vteximg.com.br/220v.jpg', largura_cm: 62, altura_cm: 185, profundidade_cm: 72,
    });
    // Sem SKU no link: o primeiro.
    expect(lerVtex(resposta, new URL('https://www.brastemp.com.br/geladeira/p'))?.imagem).toBe('https://x.vteximg.com.br/110v.jpg');
    expect(lerVtex([], new URL('https://x.com/a/p'))).toBeNull();
  });
});
