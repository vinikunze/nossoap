import { describe, expect, it } from 'vitest';
import { AREAS, area, planejar, distribuir, type Area } from '../shared/planta';
import {
  comProjeto, comecarProjeto, medidasDe, editar, pilha, encaixar, porNoLugar, girar, adicionar, duplicar, apagar,
  interior, validarProjeto, sobrepostos, pecasComoModulos, pecasTiradas, porDeVolta, andar, vaoLivre, formarQuina, separarQuina,
} from '../shared/projeto';
import type { Item } from '../shared/tipos';

const cozinha = area('cozinha')!;
const item = (nome: string, extra: Partial<Item> = {}): Item => ({
  id: Math.floor(Math.random() * 1e6), comodo_id: 1, nome, quantidade: 1, prioridade: 'logo', estimado_centavos: null, pago_centavos: null,
  link: null, obs: null, comprado: 0, comprado_em: null, criado_em: '', largura_cm: null, altura_cm: null, profundidade_cm: null,
  opcao_ativa: null, conferido_em: null, conferido_erro: null, financas_id: null, presente: 0, guardar_em: null, foto: null, ...extra,
} as Item);

describe('planejados desenhados por vocês', () => {
  it('congela a cozinha do jeito que estava, com o ajuste aos eletros', () => {
    const plan = planejar(cozinha, [item('Geladeira', { largura_cm: 80 })]);
    const p = comecarProjeto(plan.area);
    const a = comProjeto(cozinha, p);
    expect(a.linha).toBeUndefined();
    expect(a.torre).toBeUndefined();
    // O gaveteiro continua estreito como no ajuste (46 cm de caixa), e não volta aos 60.
    expect(medidasDe(a.modulos!.find((m) => m.id === 'talheres')!).largura).toBe(46);
    expect(a.pecas.find((x) => x.id === 'geladeira')!.ret).toEqual(plan.area.pecas.find((x) => x.id === 'geladeira')!.ret);
    // A área original não muda.
    expect(cozinha.linha).toBeDefined();
    expect(medidasDe(cozinha.modulos!.find((m) => m.id === 'talheres')!).largura).toBe(60);
  });

  it('sem projeto, a área é a mesma', () => {
    expect(comProjeto(cozinha, undefined)).toBe(cozinha);
  });

  it('medidas do ponto de vista de quem olha o armário', () => {
    // Armário da pia: frente para x+, então a largura é o d da planta.
    expect(medidasDe(cozinha.modulos!.find((m) => m.id === 'pia')!)).toEqual({ largura: 66, profundidade: 60, altura: 74, chao: 10 });
  });

  it('largura e profundidade valem para a coluna inteira; altura só para o armário', () => {
    const p = comecarProjeto(cozinha);
    expect(pilha(p.modulos, 'talheres').sort()).toEqual(['panos', 'talheres', 'utensilios']);
    const q = editar(cozinha, p, 'talheres', { largura: 50, altura: 20, nome: 'Gaveta de talheres e facas' });
    for (const id of ['talheres', 'utensilios', 'panos']) expect(medidasDe(q.modulos.find((m) => m.id === id)!).largura).toBe(50);
    expect(medidasDe(q.modulos.find((m) => m.id === 'talheres')!).altura).toBe(20);
    expect(medidasDe(q.modulos.find((m) => m.id === 'panos')!).altura).toBe(24);
    expect(q.modulos.find((m) => m.id === 'talheres')!.nome).toBe('Gaveta de talheres e facas');
    // A largura cresce a partir do começo: o começo fica.
    expect(q.modulos.find((m) => m.id === 'talheres')!.ret.z).toBe(p.modulos.find((m) => m.id === 'talheres')!.ret.z);
  });

  it('profundidade cresce para fora da parede: as costas ficam', () => {
    const p = comecarProjeto(cozinha);
    const q = editar(cozinha, p, 'pia', { profundidade: 45 });
    const m = q.modulos.find((x) => x.id === 'pia')!;
    expect(m.ret.x).toBe(0.06);
    expect(m.ret.w).toBe(0.45);
  });

  it('trocar de tipo limpa o que não vale mais', () => {
    const p = comecarProjeto(cozinha);
    const m = editar(cozinha, p, 'pia', { tipo: 'gaveta' }).modulos.find((x) => x.id === 'pia')!;
    expect(m.tipo).toBe('gaveta');
    expect(m.dobradica).toBeUndefined();
    expect(m.prateleiras).toBeUndefined();
  });

  it('armário mais largo que o cômodo não atravessa a parede', () => {
    const p = comecarProjeto(cozinha);
    const q = editar(cozinha, p, 'pia', { largura: 200 });
    const r = q.modulos.find((x) => x.id === 'pia')!.ret;
    expect(r.z + r.d).toBeLessThanOrEqual(interior(cozinha).z1 + 1e-9);
  });

  it('armário novo nasce no meio do cômodo e encosta na parede ao ser arrastado', () => {
    const p = comecarProjeto(cozinha);
    const { projeto, id } = adicionar(cozinha, p, 'aereo', 1);
    const m = projeto.modulos.find((x) => x.id === id)!;
    expect(m.nome).toBe('Armário aéreo');
    expect(m.chaves).toEqual([]);
    expect(medidasDe(m)).toMatchObject({ largura: 80, profundidade: 35, chao: 150 });
    const { x1 } = interior(cozinha);
    // Arrastado para perto da parede da direita: vira de frente para o cômodo (x-) e encosta.
    const e = encaixar(cozinha, projeto.modulos, [id], x1 - 0.3, 1.0);
    expect(e.parede).toBe(true);
    expect(e.frente).toBe('x-');
    expect(e.ret.x + e.ret.w).toBeCloseTo(x1, 3);
    expect(e.ret.d).toBeCloseTo(0.8, 3);
    // Longe de tudo: fica solto, virado como estava.
    const solto = encaixar(cozinha, projeto.modulos, [id], 1.2, 1.6);
    expect(solto.parede).toBe(false);
    expect(solto.frente).toBe('z+');
  });

  it('emenda no vizinho da mesma parede', () => {
    // Dois armários de baixo na parede da direita: o segundo, solto a 2 cm do primeiro, emenda.
    const { x1 } = interior(cozinha);
    let { projeto, id: a } = adicionar(cozinha, comecarProjeto(cozinha), 'baixo', 1);
    let e = encaixar(cozinha, projeto.modulos, [a], x1 - 0.3, 1.0);
    projeto = porNoLugar(cozinha, projeto, [a], e.frente, e.ret);
    const primeiro = e.ret;
    const r2 = adicionar(cozinha, projeto, 'baixo', 50);
    expect(r2.projeto.modulos.find((m) => m.id === r2.id)!.nome).toBe('Armário de baixo 2');
    e = encaixar(cozinha, r2.projeto.modulos, [r2.id], x1 - 0.3, primeiro.z + primeiro.d + 0.3 + 0.02);
    expect(e.frente).toBe('x-');
    expect(e.ret.z).toBeCloseTo(primeiro.z + primeiro.d, 3);
  });

  it('o gaveteiro novo anda junto', () => {
    const p = comecarProjeto(cozinha);
    const { projeto, id } = adicionar(cozinha, p, 'gaveteiro', 1);
    const ids = pilha(projeto.modulos, id);
    expect(ids).toHaveLength(3);
    const e = encaixar(cozinha, projeto.modulos, ids, 2.2, 1.0);
    const q = porNoLugar(cozinha, projeto, ids, e.frente, e.ret);
    for (const i of ids) expect(q.modulos.find((m) => m.id === i)!.frente).toBe('x-');
    expect(q.modulos.filter((m) => m.tampo)).toHaveLength(1);
  });

  it('girar troca a frente e mantém o tamanho', () => {
    const p = comecarProjeto(cozinha);
    const { projeto, id } = adicionar(cozinha, p, 'bancada', 1);
    const q = girar(cozinha, projeto, id);
    const m = q.modulos.find((x) => x.id === id)!;
    expect(m.frente).toBe('x+');
    expect(medidasDe(m).largura).toBe(100);
  });

  it('duplicar põe uma coluna igual ao lado, com nome e id novos', () => {
    const p = comecarProjeto(cozinha);
    const { projeto, id } = duplicar(cozinha, p, 'potes', 1);
    const novo = projeto.modulos.find((x) => x.id === id)!;
    const potes = p.modulos.find((x) => x.id === 'potes')!;
    expect(novo.nome).toBe('Armário de potes e temperos 2');
    expect(novo.frente).toBe('x+');
    expect(medidasDe(novo).largura).toBe(medidasDe(potes).largura);
    // Ao lado caía em cima do armário de louças: escorregou para um vão livre.
    expect(sobrepostos(comProjeto(cozinha, projeto)).filter((x) => x.id === `modulo:${id}`)).toEqual([]);
  });

  it('apagar o armário padrão: os itens sem lugar viram pacotinhos, nada quebra', () => {
    let p = comecarProjeto(cozinha);
    p = apagar(p, 'diversos');
    p = apagar(p, 'panelas');
    const a = comProjeto(cozinha, p);
    expect(a.moduloPadrao).toBeUndefined();
    const d = distribuir(a, [item('Panela de pressão'), item('Coisa sem lugar'), item('Talheres', { guardar_em: 'panelas' })]);
    expect(d.modulos.get('panelas')).toBeUndefined();
    expect(d.pequenos.map((i) => i.nome)).toContain('Coisa sem lugar');
  });

  it('o projeto original não tem armário invadindo outro', () => {
    for (const a of AREAS) expect(sobrepostos(comProjeto(a, comecarProjeto(planejar(a, []).area))), a.id).toEqual([]);
  });

  it('armário alargado que invade o vizinho avisa, com quanto', () => {
    const a = comProjeto(cozinha, editar(cozinha, comecarProjeto(cozinha), 'panelas', { largura: 70 }));
    const s = sobrepostos(a);
    expect(s.map((x) => x.texto)).toContain('Armário de panelas invade Gaveta de talheres em 8 cm');
    expect(s.every((x) => x.id === 'modulo:panelas')).toBe(true);
  });

  it('armário novo de baixo solto na fileira escorrega para fora do tampo da obra', () => {
    let { projeto, id } = adicionar(cozinha, comecarProjeto(cozinha), 'baixo', 1);
    const e = encaixar(cozinha, [...projeto.modulos, ...pecasComoModulos(cozinha)], [id], 0.3, 2.2);
    projeto = porNoLugar(cozinha, projeto, [id], e.frente, e.ret);
    const textos = sobrepostos(comProjeto(cozinha, projeto)).map((x) => x.texto).join(' / ');
    expect(textos).not.toMatch(/Armário de baixo invade/);
  });

  it('largura aumentada à mão continua avisando (quem ajusta é o arrasto)', () => {
    const a = comProjeto(cozinha, editar(cozinha, comecarProjeto(cozinha), 'panelas', { largura: 70 }));
    expect(sobrepostos(a).length).toBeGreaterThan(0);
  });

  it('confere o que chega do aparelho', () => {
    const p = adicionar(cozinha, comecarProjeto(cozinha), 'nicho', 1).projeto;
    const ida = JSON.parse(JSON.stringify({ cozinha: p }));
    expect(validarProjeto(ida).cozinha!.modulos).toHaveLength(p.modulos.length);
    const ruim = (f: (x: any) => void) => {
      const c = JSON.parse(JSON.stringify(ida));
      f(c);
      return () => validarProjeto(c);
    };
    expect(ruim((c) => (c.garagem = c.cozinha))).toThrow(/Cômodo/);
    expect(ruim((c) => (c.cozinha.modulos[0].ret.w = -1))).toThrow(/Medida/);
    expect(ruim((c) => (c.cozinha.modulos[0].nome = ''))).toThrow(/Nome/);
    expect(ruim((c) => (c.cozinha.modulos[0].tipo = 'mesa'))).toThrow(/Tipo/);
    expect(ruim((c) => (c.cozinha.modulos[1].id = c.cozinha.modulos[0].id))).toThrow(/identificação/);
    expect(ruim((c) => (c.cozinha.modulos[0].id = '<script>'))).toThrow(/identificação/);
    expect(() => validarProjeto([])).toThrow();
    expect(validarProjeto({ cozinha: null })).toEqual({});
  });
});

// Garante que o tipo Area segue aceitando os campos novos.
const _a: Area | undefined = cozinha;
void _a;

describe('peças da obra no editor (tampo, torre, rodapé, cuba)', () => {
  const p0 = () => comecarProjeto(cozinha);
  const peca = (p: ReturnType<typeof p0>, id: string) => comProjeto(cozinha, p).pecas.find((x) => x.id === id);

  it('as peças fixas aparecem como armários, com nome', () => {
    const nomes = pecasComoModulos(cozinha).map((m) => `${m.id}=${m.nome}`);
    expect(nomes).toEqual(expect.arrayContaining([
      'peca:tampo=Tampo de pedra', 'peca:nicho=Estrutura da torre do forno', 'peca:rodape=Rodapé', 'peca:cuba=Cuba da pia',
    ]));
    // A estrutura da torre faz coluna com os armários dela.
    expect(pilha([...cozinha.modulos!, ...pecasComoModulos(cozinha)], 'formas').sort()).toEqual(['diversos', 'formas', 'peca:nicho']);
  });

  it('muda a largura do tampo', () => {
    const p = editar(cozinha, p0(), 'peca:tampo', { largura: 150 });
    expect(medidasDe(pecasComoModulos(comProjeto(cozinha, p)).find((m) => m.id === 'peca:tampo')!).largura).toBe(150);
  });

  it('tirar e pôr de volta', () => {
    let p = apagar(p0(), 'peca:tampo');
    expect(peca(p, 'tampo')).toBeUndefined();
    expect(pecasTiradas(cozinha, p)).toEqual([{ id: 'tampo', nome: 'Tampo de pedra' }]);
    p = porDeVolta(p, 'tampo');
    expect(peca(p, 'tampo')).toBeDefined();
    expect(pecasTiradas(cozinha, p)).toEqual([]);
  });

  it('a torre anda com o forno e o micro dentro', () => {
    const p = p0();
    const ids = pilha([...p.modulos, ...pecasComoModulos(cozinha)], 'formas');
    const forno0 = peca(p, 'forno')!.ret;
    const e = encaixar(cozinha, [...p.modulos, ...pecasComoModulos(cozinha)], ids, 2.0, 0.6);
    const q = porNoLugar(cozinha, p, ids, e.frente, e.ret);
    expect(e.frente).not.toBe('x+');
    expect(peca(q, 'nicho')!.ret).toEqual(e.ret);
    expect(peca(q, 'nicho')!.frente).toBe(e.frente);
    const forno = peca(q, 'forno')!;
    expect(forno.frente).toBe(e.frente);
    // Continua dentro da torre, com o mesmo tamanho (girado).
    expect(forno.ret.x).toBeGreaterThanOrEqual(e.ret.x - 0.001);
    expect(forno.ret.x + forno.ret.w).toBeLessThanOrEqual(e.ret.x + e.ret.w + 0.001);
    expect(forno.ret.w * forno.ret.d).toBeCloseTo(forno0.w * forno0.d, 5);
    expect(peca(q, 'microondas')!.frente).toBe(e.frente);
  });

  it('o cooktop fica na pedra quando o armário de baixo anda, e vai junto com o tampo', () => {
    const p = p0();
    const cook0 = peca(p, 'cooktop')!.ret;
    const q = andar(cozinha, p, 'panelas', 1);
    expect(peca(q, 'cooktop')!.ret).toEqual(cook0);
    const r = andar(cozinha, p, 'peca:tampo', 1);
    expect(peca(r, 'cooktop')!.ret.z).toBeCloseTo(cook0.z - 0.05, 3);
    expect(peca(r, 'cuba')!.ret.z).toBeCloseTo(peca(p, 'cuba')!.ret.z - 0.05, 3);
  });

  it('o servidor aceita peça tirada e virada, e recusa lado inventado', () => {
    const p = girar(cozinha, apagar(p0(), 'peca:cuba'), 'peca:tampo');
    const v = validarProjeto(JSON.parse(JSON.stringify({ cozinha: p })));
    expect(v.cozinha!.pecas.cuba.fora).toBe(true);
    expect(v.cozinha!.pecas.tampo.frente).toBe('z-');
    const ruim = JSON.parse(JSON.stringify({ cozinha: p }));
    ruim.cozinha.pecas.tampo.frente = 'cima';
    expect(validarProjeto(ruim).cozinha!.pecas.tampo.frente).toBeUndefined();
  });
});

describe('armários que se ajustam e armário de quina', () => {
  const { x0, x1, z0, z1 } = interior(cozinha);
  const vazio = () => ({ modulos: [], pecas: {} });

  it('vão livre: escorrega para o mais perto, ou encolhe', () => {
    expect(vaoLivre([[0, 1]], 0, 3, 2, 0.5)).toBeNull(); // já está livre
    expect(vaoLivre([[0, 1], [1.6, 3]], 0, 3, 0.8, 0.5)).toEqual({ ini: 1, tam: 0.5 });
    // Não cabe em vão nenhum: encolhe para o vão do lado.
    expect(vaoLivre([[0, 1], [1.4, 3]], 0, 3, 0.9, 0.6)).toEqual({ ini: 1, tam: expect.closeTo(0.4, 5) });
    // Vão menor que 20 cm: fica onde soltaram.
    expect(vaoLivre([[0, 1], [1.1, 3]], 0, 3, 0.9, 0.6)).toBeNull();
  });

  it('armário solto em cima de outro escorrega para o lado, sem entrar nele', () => {
    let { projeto, id: a } = adicionar(cozinha, vazio(), 'baixo', 1);
    let e = encaixar(cozinha, projeto.modulos, [a], x1 - 0.3, z0 + 1.0);
    projeto = porNoLugar(cozinha, projeto, [a], e.frente, e.ret);
    const r2 = adicionar(cozinha, projeto, 'baixo', 50);
    e = encaixar(cozinha, r2.projeto.modulos, [r2.id], x1 - 0.3, z0 + 1.1);
    expect(e.frente).toBe('x-');
    const p = porNoLugar(cozinha, r2.projeto, [r2.id], e.frente, e.ret);
    expect(sobrepostos(comProjeto(cozinha, p))).toEqual([]);
    // Encostado no primeiro (de um lado ou do outro).
    const r = p.modulos.find((m) => m.id === r2.id)!.ret, r1 = p.modulos.find((m) => m.id === a)!.ret;
    expect(Math.min(Math.abs(r.z - (r1.z + r1.d)), Math.abs(r.z + r.d - r1.z))).toBeLessThan(0.005);
  });

  it('a geladeira também segura: o armário não entra no vão dela', () => {
    const { projeto, id } = adicionar(cozinha, vazio(), 'baixo', 1);
    const gel = cozinha.pecas.find((x) => x.id === 'geladeira')!;
    const e = encaixar(cozinha, projeto.modulos, [id], x0 + 0.3, gel.ret.z + gel.ret.d / 2, [{ ret: gel.ret, y: 0, h: gel.h }]);
    expect(e.ret.z).toBeGreaterThanOrEqual(gel.ret.z + gel.ret.d - 0.005);
  });

  function duasNaQuina(modelo: 'baixo' | 'aereo') {
    let { projeto, id: a } = adicionar(cozinha, vazio(), modelo, 1);
    // O primeiro na parede da lateral, até a quina.
    let e = encaixar(cozinha, projeto.modulos, [a], x1 - (modelo === 'baixo' ? 0.29 : 0.175), z1 - (modelo === 'baixo' ? 0.32 : 0.42));
    expect(e.frente).toBe('x-');
    expect(e.ret.z + e.ret.d).toBeCloseTo(z1, 3);
    projeto = porNoLugar(cozinha, projeto, [a], e.frente, e.ret);
    const r2 = adicionar(cozinha, projeto, modelo, 50);
    // Solto em cima do primeiro, encostado na parede do fundo.
    e = encaixar(cozinha, r2.projeto.modulos, [r2.id], x1 - 0.6, z1 - (modelo === 'baixo' ? 0.29 : 0.17));
    projeto = porNoLugar(cozinha, r2.projeto, [r2.id], e.frente, e.ret);
    return { projeto, a, b: r2.id, e };
  }

  it('dois armários na quina viram um armário de quina em L', () => {
    const { projeto, a, b, e } = duasNaQuina('baixo');
    expect(e.frente).toBe('z-');
    // O segundo escorregou até a frente do primeiro.
    expect(e.ret.x + e.ret.w).toBeCloseTo(x1 - 0.58, 3);
    const { projeto: q, id } = formarQuina(cozinha, projeto, [b]);
    const quina = q.modulos.find((m) => m.id === id)!;
    expect(quina.quina).toEqual({ cx: 1, cz: 1, tx: 0.58, tz: 0.58 });
    expect(quina.nome).toBe('Armário de quina');
    // O primeiro (60 cm) entrou inteiro na quina e empresta o id; o segundo sobrou com 30 cm.
    expect(id).toBe(a);
    expect(q.modulos).toHaveLength(2);
    const sobra = q.modulos.find((m) => m.id === b)!;
    expect(medidasDe(sobra).largura).toBe(30);
    expect(quina.ret.w).toBeCloseTo(0.88, 3);
    expect(sobrepostos(comProjeto(cozinha, q))).toEqual([]);
    expect(validarProjeto(JSON.parse(JSON.stringify({ cozinha: q }))).cozinha!.modulos.find((m) => m.id === id)!.quina).toEqual(quina.quina);
  });

  it('em cima vira aéreo de quina; separar volta a dois retos', () => {
    const { projeto, b } = duasNaQuina('aereo');
    const { projeto: q, id } = formarQuina(cozinha, projeto, [b]);
    const quina = q.modulos.find((m) => m.id === id)!;
    expect(quina.nome).toBe('Aéreo de quina');
    expect(quina.y).toBe(1.5);
    const s = separarQuina(q, id!);
    expect(s.modulos.some((m) => m.quina)).toBe(false);
    expect(s.modulos.map((m) => m.frente).sort()).toEqual(expect.arrayContaining(['x-', 'z-']));
    expect(sobrepostos(comProjeto(cozinha, s))).toEqual([]);
  });

  it('não forma quina com armário que não está encostado', () => {
    let { projeto, id: a } = adicionar(cozinha, vazio(), 'baixo', 1);
    let e = encaixar(cozinha, projeto.modulos, [a], x1 - 0.2, z1 - 0.3);
    projeto = porNoLugar(cozinha, projeto, [a], e.frente, e.ret);
    const r2 = adicionar(cozinha, projeto, 'baixo', 50);
    e = encaixar(cozinha, r2.projeto.modulos, [r2.id], x1 - 1.6, z1 - 0.2);
    projeto = porNoLugar(cozinha, r2.projeto, [r2.id], e.frente, e.ret);
    expect(formarQuina(cozinha, projeto, [r2.id]).id).toBeNull();
  });
});
