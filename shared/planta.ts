// A planta do apartamento (Apartamento Padrão, 48,29 m², pé-direito 2,80 m),
// redesenhada em metros a partir da imagem que o Vini mandou em 08/11/2026.
//
// Eixos: x para a direita, z para baixo na imagem (a "frente" do prédio).
// Origem no canto de cima, à esquerda, da cozinha. As medidas são as da
// planta arredondadas: servem para a maquete ficar parecida, não para obra.
//
// Cada cômodo tem:
// - PEÇAS: móveis e eletros com um lugar fixo. Peça "fixa" já vem com o
//   apartamento (pia, vaso, box, tanque, tampo da cozinha). As outras mudam
//   de cor conforme a lista: comprada (cor de verdade), falta comprar
//   (fantasma azul) ou fora da lista (decoração, cor de maquete branca).
//   "Geladeira Brastemp" vai para o lugar da geladeira.
// - MÓDULOS: os móveis planejados (armários, gavetas, bancadas), pedidos pelo
//   Vini em 09/11/2026. Abrem com um toque e mostram dentro as coisas da lista
//   que vão ali: "Talheres" na gaveta de talheres, "Pano de prato" na gaveta de
//   panos, "Escorredor de louça" ao lado da pia.
// Item que não é peça nem cabe num módulo vai para o módulo padrão do cômodo
// ou, se não houver, vira um pacotinho no APOIO.

import type { Item, Layout } from './tipos';
import { normalizar } from './texto';

export type AreaId = 'cozinha' | 'servico' | 'sala' | 'bwc' | 'quarto1' | 'quarto2';

/** Retângulo no chão, em metros: canto (x, z), largura w (em x) e fundo d (em z). */
export interface Ret {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** Para onde a frente do móvel aponta. */
export type Frente = 'x+' | 'x-' | 'z+' | 'z-';

export type Modelo =
  | 'geladeira' | 'fogao' | 'microondas' | 'bancada' | 'armario_aereo' | 'tanque' | 'lavadora' | 'varal'
  | 'sofa' | 'mesa' | 'cadeiras' | 'tapete' | 'rack' | 'tv' | 'mesa_centro' | 'luminaria' | 'cortina' | 'planta'
  | 'quadro' | 'cama_casal' | 'cama_solteiro' | 'criados' | 'guarda_roupa' | 'comoda' | 'escrivaninha' | 'cadeira'
  | 'pia_banheiro' | 'vaso' | 'box' | 'espelho' | 'lixeira'
  | 'forno' | 'cooktop' | 'tampo' | 'cuba' | 'nicho' | 'rodape';

export interface Peca {
  id: string;
  modelo: Modelo;
  ret: Ret;
  /** Altura da peça. */
  h: number;
  /** Altura do chão até a base (armário aéreo, TV na parede). */
  y?: number;
  frente?: Frente;
  /** Já vem com o apartamento: aparece sempre, não depende da lista. */
  fixa?: boolean;
  /** Bancada com a cuba da pia. */
  pia?: boolean;
  /** Palavras que, no começo de uma palavra do nome do item, levam o item a esta peça. */
  chaves?: string[];
  /**
   * Também recebe o item quando a chave aparece em qualquer lugar do nome,
   * mesmo que outra peça tenha ganhado: "Mesa de jantar com 6 cadeiras"
   * acende a mesa E as cadeiras.
   */
  acompanha?: boolean;
}

/** Aberto: nicho ou prateleira sem porta (pedido do Vini, 08/12/2026). */
export type TipoModulo = 'gaveta' | 'porta' | 'superficie' | 'aberto';

/** Pedaço de móvel planejado que guarda coisas: gaveta, armário com porta ou bancada. */
export interface Modulo {
  id: string;
  /** Como aparece para o casal: "Gaveta de talheres". */
  nome: string;
  tipo: TipoModulo;
  ret: Ret;
  /** Altura da base e altura do módulo. */
  y: number;
  h: number;
  frente: Frente;
  /** Porta: lado da dobradiça, olhando de frente. */
  dobradica?: 'esq' | 'dir';
  /** Porta ou aberto: quantas prateleiras dentro. */
  prateleiras?: number;
  /** Tampo de pedra em cima (armário novo de baixo, bancada). */
  tampo?: boolean;
  /** Rodapé recuado embaixo, do chão até a base. */
  rodape?: boolean;
  /**
   * Armário de quina (shared/projeto.ts, formarQuina): a pegada é a caixa em
   * volta do L, o canto da parede fica no lado cx/cz dela (0 = menor x ou z)
   * e tx/tz são as profundidades dos dois braços (o que encosta na parede de
   * x e o que encosta na de z). Embaixo, porta em L; em cima, porta diagonal.
   */
  quina?: { cx: 0 | 1; cz: 0 | 1; tx: number; tz: number };
  chaves: string[];
}

/**
 * Uma coluna da fileira de móveis planejados (ver planejar). Onde ela fica no
 * projeto sai do próprio móvel que a marca, então estica junto com as
 * medidas reais da planta.
 */
export interface Coluna {
  id: string;
  /** Como aparece nos avisos: "gaveteiro". */
  nome: string;
  marca: { modulo?: string; peca?: string };
  /** Eletros que moram nela (ids de peça): o mais largo manda. */
  eletros?: string[];
  /** Quanto a coluna tem além do eletro (folga, laterais do móvel), em metros. */
  folga?: number;
  /** Não sai do lugar: a pia (ponto de água e esgoto). */
  fixa?: boolean;
  /** Fica com o que sobrar (o gaveteiro). */
  flex?: boolean;
  /** Menor largura que ainda é um móvel de verdade, em metros. */
  min: number;
}

export interface Area {
  id: AreaId;
  /** Nome na planta original. */
  nome: string;
  ret: Ret;
  piso: 'madeira' | 'ceramica';
  pecas: Peca[];
  /** Onde ficam os pacotinhos dos itens pequenos, e a que altura. */
  apoio: Ret & { y: number };
  modulos?: Modulo[];
  /** Módulo que recebe o que não combina com nenhum outro. */
  moduloPadrao?: string;
  /** Planejados em fileira numa parede: se ajustam aos eletros (planejar). */
  linha?: { eixo: 'x' | 'z'; colunas: Coluna[] };
  /** Torre quente: forno embaixo, micro-ondas em cima, armário por cima dos dois. */
  torre?: { forno: string; micro: string; nicho: string; acima: string };
}

/** Tamanho total da planta. Muda com as medidas reais (ver aplicarMedidas). */
export let LARGURA = 11.2;
export let FUNDO = 6.15;
/** Espessura das paredes: a linha da planta passa no meio delas. */
export const PAREDE = 0.12;

/**
 * Paredes: segmentos [x1, z1, x2, z2]. Os vãos das portas já estão abertos.
 * Conferido com o Vini em 08/11/2026 sobre a imagem da planta: não existe
 * mureta no alto entre a cozinha e a sala nem bancada (ilha) entre as duas;
 * existe a parede entre a lavanderia e a sala, ao lado do sofá; a porta de
 * entrada fica no alto, ao lado da mesa de jantar.
 */
export const PAREDES: [number, number, number, number][] = [
  // contorno
  [0, 0, 2.5, 0], // cozinha, até a porta de entrada
  [3.45, 0, 8.2, 0], // sala e banheiro (entrada de 2,50 a 3,45)
  [8.2, 0, 8.2, 1.85],
  [8.2, 1.85, 11.2, 1.85],
  [11.2, 1.85, 11.2, 6.15],
  [11.2, 6.15, 5.25, 6.15],
  [5.25, 6.15, 5.25, 4.6],
  [5.25, 4.6, 0, 4.6],
  [0, 4.6, 0, 0],
  // internas
  [2.45, 3.25, 2.45, 4.6], // lavanderia × sala, ao lado do sofá
  [5.25, 0, 5.25, 1.85], // banheiro × sala
  [6.1, 1.85, 8.2, 1.85], // banheiro × circulação (porta de 5,25 a 6,10)
  [6.1, 2.85, 8.2, 2.85], // quarto 02 × circulação (porta de 5,25 a 6,10)
  [5.25, 2.85, 5.25, 4.6], // sala × quarto 02
  [8.2, 2.85, 8.2, 6.15], // quarto 02 × quarto 01 (porta do quarto 01 de 1,85 a 2,85)
];

export interface Porta {
  id: string;
  nome: string;
  /** Parede em que está: 'x' = parede deitada (z fixo), 'z' = parede em pé (x fixo). */
  eixo: 'x' | 'z';
  /** O z (eixo 'x') ou o x (eixo 'z') da parede. */
  linha: number;
  /** Começo e fim do vão, ao longo da parede. */
  de: number;
  ate: number;
  /** A dobradiça fica no começo ou no fim do vão. */
  dobradica: 'inicio' | 'fim';
  /** Para que lado abre: +1 = para +z (ou +x), -1 = para -z (ou -x). */
  abre: 1 | -1;
}

/** Portas, com a folha desenhada aberta e o arco no chão, como na planta. */
export const PORTAS: Porta[] = [
  { id: 'entrada', nome: 'Entrada', eixo: 'x', linha: 0, de: 2.5, ate: 3.45, dobradica: 'inicio', abre: 1 },
  { id: 'bwc', nome: 'Banheiro', eixo: 'x', linha: 1.85, de: 5.28, ate: 6.08, dobradica: 'inicio', abre: -1 },
  { id: 'quarto2', nome: 'Quarto 02', eixo: 'x', linha: 2.85, de: 5.28, ate: 6.08, dobradica: 'inicio', abre: 1 },
  { id: 'quarto1', nome: 'Quarto 01', eixo: 'z', linha: 8.2, de: 1.9, ate: 2.8, dobradica: 'inicio', abre: 1 },
];

export interface Janela {
  /** Trecho de parede [x1, z1, x2, z2] que vira janela. */
  trecho: [number, number, number, number];
  /** Altura do peitoril (do chão até o vidro). */
  peitoril: number;
}

/** Janelas, onde a imagem da planta mostra os traços azul-esverdeados. */
export const JANELAS: Janela[] = [
  { trecho: [0.6, 4.6, 1.7, 4.6], peitoril: 1.1 }, // área de serviço
  { trecho: [3.0, 4.6, 4.5, 4.6], peitoril: 0.9 }, // sala
  { trecho: [8.2, 0.6, 8.2, 1.15], peitoril: 1.5 }, // banheiro
  { trecho: [6.1, 6.15, 7.3, 6.15], peitoril: 1.0 }, // quarto 02
  { trecho: [8.85, 6.15, 10.15, 6.15], peitoril: 1.0 }, // quarto 01
];

/** Corredor entre a sala e os quartos. Não é cômodo da lista. */
export const CIRCULACAO: Ret = { x: 5.25, z: 1.85, w: 2.95, d: 1.0 };

const CORTINA = ['cortina', 'persiana', 'blackout'];
const LUZ = ['luminaria', 'abajur', 'lustre', 'pendente', 'luz'];

export const AREAS: Area[] = [
  {
    id: 'cozinha',
    nome: 'Cozinha',
    ret: { x: 0, z: 0, w: 2.45, d: 3.35 },
    piso: 'ceramica',
    // Cozinha planejada na parede da esquerda, de cima para baixo na planta:
    // geladeira, torre quente (forno e micro-ondas), cooktop com armário de
    // panelas, gaveteiro com bancada livre e a pia. Armários aéreos em cima.
    pecas: [
      { id: 'geladeira', modelo: 'geladeira', ret: { x: 0.06, z: 0.06, w: 0.68, d: 0.7 }, h: 1.85, frente: 'x+', chaves: ['geladeira', 'refrigerador', 'frigobar', 'freezer'] },
      { id: 'nicho', modelo: 'nicho', ret: { x: 0.06, z: 0.78, w: 0.6, d: 0.6 }, y: 0.74, h: 1.12, frente: 'x+', fixa: true },
      { id: 'forno', modelo: 'forno', ret: { x: 0.1, z: 0.82, w: 0.52, d: 0.52 }, y: 0.78, h: 0.48, frente: 'x+', chaves: ['forno'] },
      { id: 'microondas', modelo: 'microondas', ret: { x: 0.12, z: 0.85, w: 0.42, d: 0.48 }, y: 1.4, h: 0.3, frente: 'x+', chaves: ['micro'] },
      { id: 'rodape', modelo: 'rodape', ret: { x: 0.1, z: 0.8, w: 0.5, d: 2.48 }, h: 0.1, frente: 'x+', fixa: true },
      { id: 'tampo', modelo: 'tampo', ret: { x: 0.06, z: 1.4, w: 0.64, d: 1.9 }, y: 0.86, h: 0.04, frente: 'x+', fixa: true },
      { id: 'cooktop', modelo: 'cooktop', ret: { x: 0.12, z: 1.45, w: 0.5, d: 0.5 }, y: 0.9, h: 0.012, frente: 'x+', chaves: ['cooktop', 'fogao'] },
      { id: 'cuba', modelo: 'cuba', ret: { x: 0.12, z: 2.86, w: 0.42, d: 0.4 }, y: 0.9, h: 0.01, frente: 'x+', fixa: true },
    ],
    modulos: [
      // Liquidificador, air fryer e afins ficam guardados aqui, não na bancada
      // (pedido do Vini em 07/12/2026). Quem quiser outro lugar escolhe no item.
      { id: 'formas', nome: 'Armário de eletros e formas', tipo: 'porta', ret: { x: 0.06, z: 0.78, w: 0.6, d: 0.6 }, y: 0.1, h: 0.62, frente: 'x+', dobradica: 'dir', prateleiras: 1,
        chaves: ['forma', 'assadeira', 'marinex', 'refratario', 'travessa', 'tabua', 'bandeja', 'pirex',
          'liquidificador', 'mixer', 'airfryer', 'air fryer', 'fritadeira', 'sanduicheira', 'grill', 'chaleira', 'cafeteira',
          'torradeira', 'batedeira', 'processador', 'panela eletrica', 'panela de pressao eletrica', 'multiprocessador', 'espremedor eletrico', 'pipoqueira', 'iogurteira'] },
      { id: 'diversos', nome: 'Armário de diversos', tipo: 'porta', ret: { x: 0.06, z: 0.78, w: 0.6, d: 0.6 }, y: 1.86, h: 0.44, frente: 'x+', dobradica: 'dir',
        chaves: ['balanca', 'diversos'] },
      { id: 'panelas', nome: 'Armário de panelas', tipo: 'porta', ret: { x: 0.06, z: 1.4, w: 0.6, d: 0.6 }, y: 0.1, h: 0.74, frente: 'x+', dobradica: 'esq', prateleiras: 1,
        chaves: ['panela', 'frigideira', 'cacarola', 'leiteira', 'wok', 'escorredor de macarrao', 'tampa'] },
      { id: 'talheres', nome: 'Gaveta de talheres', tipo: 'gaveta', ret: { x: 0.06, z: 2.02, w: 0.6, d: 0.6 }, y: 0.6, h: 0.24, frente: 'x+',
        chaves: ['talher', 'faca', 'garfo', 'colher', 'abridor', 'saca-rolha', 'cortador', 'organizador de gaveta', 'faqueiro'] },
      { id: 'utensilios', nome: 'Gaveta de utensílios', tipo: 'gaveta', ret: { x: 0.06, z: 2.02, w: 0.6, d: 0.6 }, y: 0.35, h: 0.24, frente: 'x+',
        chaves: ['concha', 'escumadeira', 'espatula', 'pegador', 'colher grande', 'colher de servir', 'fue', 'batedor', 'peneira', 'ralador', 'descascador', 'tesoura', 'espremedor', 'termometro', 'copo medidor', 'medidor', 'pincel', 'rolo'] },
      { id: 'panos', nome: 'Gaveta de panos', tipo: 'gaveta', ret: { x: 0.06, z: 2.02, w: 0.6, d: 0.6 }, y: 0.1, h: 0.24, frente: 'x+',
        chaves: ['pano', 'luva', 'descanso', 'guardanapo', 'toalha de mesa', 'avental', 'jogo americano'] },
      { id: 'pia', nome: 'Armário da pia', tipo: 'porta', ret: { x: 0.06, z: 2.64, w: 0.6, d: 0.66 }, y: 0.1, h: 0.74, frente: 'x+', dobradica: 'dir',
        chaves: ['lixeira', 'lixo', 'produto', 'esponja', 'desengordurante', 'limpeza'] },
      { id: 'bancada', nome: 'Bancada', tipo: 'superficie', ret: { x: 0.1, z: 2.06, w: 0.52, d: 0.52 }, y: 0.9, h: 0.4, frente: 'x+',
        chaves: ['coador', 'garrafa', 'porta-papel', 'porta papel', 'fruteira'] },
      { id: 'lado_pia', nome: 'Ao lado da pia', tipo: 'superficie', ret: { x: 0.1, z: 2.66, w: 0.52, d: 0.2 }, y: 0.9, h: 0.35, frente: 'x+',
        chaves: ['escorredor de louca', 'escorredor de prato', 'porta-detergente', 'porta detergente', 'dispenser', 'rodinho de pia'] },
      { id: 'potes', nome: 'Armário de potes e temperos', tipo: 'porta', ret: { x: 0.06, z: 1.4, w: 0.36, d: 0.6 }, y: 1.5, h: 0.7, frente: 'x+', dobradica: 'esq', prateleiras: 1,
        chaves: ['pote', 'lata', 'hermetic', 'porta-presunto', 'porta presunto', 'porta-frios', 'porta frios', 'porta-tempero', 'porta tempero', 'saleiro', 'acucareiro', 'mantimento'] },
      { id: 'loucas', nome: 'Armário de louças', tipo: 'porta', ret: { x: 0.06, z: 2.02, w: 0.36, d: 0.6 }, y: 1.5, h: 0.7, frente: 'x+', dobradica: 'esq', prateleiras: 1,
        chaves: ['prato', 'tigela', 'bowl', 'sopeira', 'saladeira', 'aparelho de jantar'] },
      { id: 'copos', nome: 'Armário de copos e xícaras', tipo: 'porta', ret: { x: 0.06, z: 2.64, w: 0.36, d: 0.66 }, y: 1.5, h: 0.7, frente: 'x+', dobradica: 'dir', prateleiras: 1,
        chaves: ['copo', 'taca', 'xicara', 'caneca', 'jarra'] },
    ],
    moduloPadrao: 'diversos',
    // Os planejados se ajustam aos eletros de vocês (pedido do Vini em
    // 08/12/2026), sem ferir o projeto: as paredes, a ordem das colunas e a
    // pia (ponto de água) ficam; o gaveteiro absorve a diferença.
    linha: {
      eixo: 'z',
      colunas: [
        { id: 'geladeira', nome: 'vão da geladeira', marca: { peca: 'geladeira' }, eletros: ['geladeira'], folga: 0.05, min: 0.5 },
        { id: 'torre', nome: 'torre do forno', marca: { modulo: 'formas' }, eletros: ['forno', 'microondas'], folga: 0.056, min: 0.45 },
        { id: 'cooktop', nome: 'armário do cooktop', marca: { modulo: 'panelas' }, eletros: ['cooktop'], folga: 0.1, min: 0.45 },
        { id: 'gaveteiro', nome: 'gaveteiro', marca: { modulo: 'talheres' }, flex: true, min: 0.3 },
        { id: 'pia', nome: 'armário da pia', marca: { modulo: 'pia' }, fixa: true, min: 0.5 },
      ],
    },
    torre: { forno: 'forno', micro: 'microondas', nicho: 'nicho', acima: 'diversos' },
    apoio: { x: 1.2, z: 2.3, w: 1.0, d: 0.9, y: 0 },
  },
  {
    id: 'servico',
    nome: 'Á. Serviço',
    ret: { x: 0, z: 3.35, w: 2.45, d: 1.25 },
    piso: 'ceramica',
    pecas: [
      { id: 'tanque', modelo: 'tanque', ret: { x: 0.04, z: 3.42, w: 0.58, d: 0.55 }, h: 0.88, frente: 'x+', fixa: true },
      { id: 'lavadora', modelo: 'lavadora', ret: { x: 0.04, z: 3.99, w: 0.62, d: 0.58 }, h: 0.88, frente: 'x+', chaves: ['maquina de lavar', 'lavadora', 'lava e seca', 'lava-e-seca', 'lava roupa', 'secadora'] },
      { id: 'varal', modelo: 'varal', ret: { x: 0.72, z: 3.5, w: 1.05, d: 0.9 }, y: 2.1, h: 0.05, chaves: ['varal'] },
    ],
    // Armários em cima do tanque e da máquina e um armário alto de limpeza
    // encostado na parede da sala.
    modulos: [
      { id: 'produtos', nome: 'Armário de produtos', tipo: 'porta', ret: { x: 0.06, z: 3.42, w: 0.36, d: 0.57 }, y: 1.55, h: 0.65, frente: 'x+', dobradica: 'esq', prateleiras: 1,
        chaves: ['sabao', 'porta-sabao', 'porta sabao', 'amaciante', 'porta-amaciante', 'alvejante', 'produto', 'tira-manchas'] },
      { id: 'organizadores', nome: 'Armário de organizadores', tipo: 'porta', ret: { x: 0.06, z: 3.99, w: 0.36, d: 0.58 }, y: 1.55, h: 0.65, frente: 'x+', dobradica: 'dir', prateleiras: 1,
        chaves: ['prendedor', 'cesto', 'organizador', 'caixa'] },
      { id: 'limpeza', nome: 'Armário de limpeza', tipo: 'porta', ret: { x: 1.82, z: 3.42, w: 0.56, d: 0.6 }, y: 0.04, h: 2.1, frente: 'x-', dobradica: 'dir',
        chaves: ['vassoura', 'rodo', 'mop', 'pa de lixo', 'balde', 'aspirador', 'ferro', 'mesa de passar', 'tabua de passar', 'cesto de roupa', 'escada', 'pano de chao'] },
    ],
    moduloPadrao: 'limpeza',
    apoio: { x: 0.9, z: 3.65, w: 0.8, d: 0.8, y: 0 },
  },
  {
    id: 'sala',
    nome: 'Sala',
    ret: { x: 2.45, z: 0, w: 2.8, d: 4.6 },
    piso: 'madeira',
    pecas: [
      { id: 'mesa_centro', modelo: 'mesa_centro', ret: { x: 3.75, z: 3.15, w: 0.6, d: 0.6 }, h: 0.42, chaves: ['mesa de centro', 'mesinha', 'mesa lateral'] },
      { id: 'mesa', modelo: 'mesa', ret: { x: 3.85, z: 0.2, w: 0.62, d: 1.3 }, h: 0.76, frente: 'x+', chaves: ['mesa'] },
      { id: 'cadeiras', modelo: 'cadeiras', ret: { x: 3.42, z: 0.25, w: 1.48, d: 1.2 }, h: 0.9, frente: 'x+', chaves: ['cadeira', 'banqueta'], acompanha: true },
      { id: 'sofa', modelo: 'sofa', ret: { x: 2.52, z: 2.55, w: 0.9, d: 1.9 }, h: 0.85, frente: 'x+', chaves: ['sofa', 'poltrona'] },
      { id: 'tapete', modelo: 'tapete', ret: { x: 3.5, z: 2.5, w: 1.45, d: 1.95 }, h: 0.015, chaves: ['tapete'] },
      { id: 'rack', modelo: 'rack', ret: { x: 4.85, z: 3.0, w: 0.36, d: 1.3 }, h: 0.5, frente: 'x-', chaves: ['rack', 'painel', 'aparador', 'estante'] },
      { id: 'tv', modelo: 'tv', ret: { x: 5.05, z: 3.05, w: 0.08, d: 1.2 }, y: 0.55, h: 0.7, frente: 'x-', chaves: ['tv', 'televis', 'smart tv'] },
      { id: 'luminaria', modelo: 'luminaria', ret: { x: 2.58, z: 2.08, w: 0.36, d: 0.36 }, h: 1.6, chaves: LUZ },
      { id: 'cortina', modelo: 'cortina', ret: { x: 2.85, z: 4.48, w: 1.85, d: 0.08 }, h: 2.3, frente: 'z-', chaves: CORTINA },
      { id: 'planta', modelo: 'planta', ret: { x: 4.88, z: 4.31, w: 0.28, d: 0.28 }, h: 0.95, chaves: ['planta', 'vaso de planta'] },
      { id: 'quadro', modelo: 'quadro', ret: { x: 2.51, z: 2.9, w: 0.04, d: 1.1 }, y: 1.35, h: 0.6, frente: 'x+', chaves: ['quadro'] },
    ],
    apoio: { x: 2.6, z: 1.2, w: 0.75, d: 0.75, y: 0 },
  },
  {
    id: 'bwc',
    nome: 'Bwc',
    ret: { x: 5.25, z: 0, w: 2.95, d: 1.85 },
    piso: 'ceramica',
    pecas: [
      { id: 'pia', modelo: 'pia_banheiro', ret: { x: 5.36, z: 0.05, w: 0.65, d: 0.48 }, y: 0.82, h: 0.12, frente: 'z+', fixa: true },
      { id: 'vaso', modelo: 'vaso', ret: { x: 6.55, z: 0.05, w: 0.42, d: 0.66 }, h: 0.78, frente: 'z+', fixa: true },
      { id: 'box', modelo: 'box', ret: { x: 7.25, z: 0.05, w: 0.9, d: 1.05 }, h: 2.0, frente: 'z+', fixa: true },
      { id: 'espelho', modelo: 'espelho', ret: { x: 5.41, z: 0.05, w: 0.55, d: 0.04 }, y: 1.15, h: 0.75, frente: 'z+', chaves: ['espelho'] },
      { id: 'tapete', modelo: 'tapete', ret: { x: 7.3, z: 1.18, w: 0.75, d: 0.45 }, h: 0.015, chaves: ['tapete'] },
      { id: 'lixeira', modelo: 'lixeira', ret: { x: 6.12, z: 0.12, w: 0.25, d: 0.25 }, h: 0.35, chaves: ['lixeira', 'cesto'] },
    ],
    modulos: [
      { id: 'gabinete', nome: 'Gabinete da pia', tipo: 'porta', ret: { x: 5.36, z: 0.05, w: 0.65, d: 0.48 }, y: 0.06, h: 0.76, frente: 'z+', dobradica: 'esq', prateleiras: 1,
        chaves: ['toalha', 'papel', 'sabonete', 'shampoo', 'escova', 'secador', 'produto', 'porta-escova', 'saboneteira'] },
    ],
    moduloPadrao: 'gabinete',
    apoio: { x: 5.45, z: 0.75, w: 0.9, d: 0.8, y: 0 },
  },
  {
    id: 'quarto2',
    nome: 'Quarto 02',
    ret: { x: 5.25, z: 2.85, w: 2.95, d: 3.3 },
    piso: 'madeira',
    pecas: [
      { id: 'estante', modelo: 'guarda_roupa', ret: { x: 6.45, z: 2.92, w: 1.7, d: 0.55 }, h: 2.0, frente: 'z+', chaves: ['guarda-roupa', 'guarda roupa', 'roupeiro', 'armario', 'estante', 'prateleira'] },
      { id: 'cama', modelo: 'cama_solteiro', ret: { x: 5.35, z: 3.98, w: 0.95, d: 2.05 }, h: 0.5, frente: 'z-', chaves: ['cama', 'colchao', 'bicama', 'sofa-cama', 'sofa cama'] },
      { id: 'escrivaninha', modelo: 'escrivaninha', ret: { x: 7.5, z: 3.75, w: 0.62, d: 1.2 }, h: 0.76, frente: 'x-', chaves: ['escrivaninha', 'mesa'] },
      { id: 'cadeira', modelo: 'cadeira', ret: { x: 6.95, z: 4.1, w: 0.5, d: 0.5 }, h: 0.95, frente: 'x+', chaves: ['cadeira', 'poltrona'] },
      { id: 'luminaria', modelo: 'luminaria', ret: { x: 7.7, z: 3.82, w: 0.2, d: 0.2 }, y: 0.76, h: 0.42, chaves: LUZ },
      { id: 'tapete', modelo: 'tapete', ret: { x: 6.45, z: 4.35, w: 0.95, d: 1.35 }, h: 0.015, chaves: ['tapete'] },
      { id: 'cortina', modelo: 'cortina', ret: { x: 5.95, z: 6.03, w: 1.5, d: 0.08 }, h: 2.3, frente: 'z-', chaves: CORTINA },
    ],
    apoio: { x: 6.5, z: 5.25, w: 0.95, d: 0.7, y: 0 },
  },
  {
    id: 'quarto1',
    nome: 'Quarto 01',
    ret: { x: 8.2, z: 1.85, w: 3.0, d: 4.3 },
    piso: 'madeira',
    pecas: [
      { id: 'criados', modelo: 'criados', ret: { x: 10.72, z: 3.08, w: 0.42, d: 2.54 }, h: 0.55, frente: 'x-', chaves: ['cabeceira', 'criado'] },
      { id: 'cama', modelo: 'cama_casal', ret: { x: 9.2, z: 3.55, w: 1.98, d: 1.6 }, h: 0.5, frente: 'x-', chaves: ['cama', 'colchao', 'box'] },
      { id: 'abajur', modelo: 'luminaria', ret: { x: 10.8, z: 3.15, w: 0.25, d: 0.25 }, y: 0.55, h: 0.42, chaves: LUZ },
      { id: 'comoda', modelo: 'comoda', ret: { x: 8.28, z: 3.6, w: 0.45, d: 1.3 }, h: 0.85, frente: 'x+', chaves: ['comoda', 'sapateira', 'aparador'] },
      { id: 'tv', modelo: 'tv', ret: { x: 8.28, z: 3.75, w: 0.06, d: 1.0 }, y: 1.15, h: 0.6, frente: 'x+', chaves: ['tv', 'televis', 'smart tv'] },
      { id: 'tapete', modelo: 'tapete', ret: { x: 8.85, z: 3.4, w: 0.6, d: 1.9 }, h: 0.015, chaves: ['tapete'] },
      { id: 'espelho', modelo: 'espelho', ret: { x: 8.28, z: 5.35, w: 0.04, d: 0.5 }, y: 0.35, h: 1.5, frente: 'x+', chaves: ['espelho'] },
      { id: 'cortina', modelo: 'cortina', ret: { x: 8.7, z: 6.03, w: 1.6, d: 0.08 }, h: 2.3, frente: 'z-', chaves: CORTINA },
    ],
    // Guarda-roupa planejado na parede de cima: cabideiro, roupa de cama,
    // duas gavetas e o maleiro em cima.
    modulos: [
      { id: 'cabideiro', nome: 'Cabideiro', tipo: 'porta', ret: { x: 9.15, z: 1.93, w: 0.95, d: 0.58 }, y: 0.04, h: 1.66, frente: 'z+', dobradica: 'esq',
        chaves: ['roupa', 'cabide', 'camisa', 'vestido', 'casaco', 'calca', 'terno'] },
      { id: 'cama', nome: 'Roupa de cama', tipo: 'porta', ret: { x: 10.1, z: 1.93, w: 1.0, d: 0.58 }, y: 0.6, h: 1.1, frente: 'z+', dobradica: 'dir', prateleiras: 2,
        chaves: ['lencol', 'jogo de cama', 'colcha', 'edredom', 'manta', 'cobertor', 'fronha', 'protetor', 'cobre-leito'] },
      { id: 'gaveta1', nome: 'Gaveta de cima', tipo: 'gaveta', ret: { x: 10.1, z: 1.93, w: 1.0, d: 0.58 }, y: 0.32, h: 0.26, frente: 'z+',
        chaves: ['meia', 'pijama', 'cueca', 'calcinha', 'sutia', 'lingerie'] },
      { id: 'gaveta2', nome: 'Gaveta de baixo', tipo: 'gaveta', ret: { x: 10.1, z: 1.93, w: 1.0, d: 0.58 }, y: 0.04, h: 0.26, frente: 'z+',
        chaves: ['bermuda', 'short', 'roupa de academia'] },
      { id: 'maleiro', nome: 'Maleiro', tipo: 'porta', ret: { x: 9.15, z: 1.93, w: 1.95, d: 0.58 }, y: 1.72, h: 0.4, frente: 'z+', dobradica: 'esq',
        chaves: ['travesseiro', 'almofada', 'mala', 'malas'] },
    ],
    moduloPadrao: 'cama',
    apoio: { x: 9.3, z: 5.35, w: 1.4, d: 0.6, y: 0 },
  },
];

export const area = (id: string | null | undefined): Area | undefined => AREAS.find((a) => a.id === id);

/** Coisas de cama, mesa e banho nunca viram móvel: "Jogo de cama" não é cama. */
const TECIDOS = ['jogo de', 'roupa de', 'lencol', 'edredom', 'travesseiro', 'almofada', 'toalha', 'protetor'];
/** Estas só como palavra inteira: "colcha" não pode pegar "colchão". */
const TECIDOS_PALAVRA = ['colcha', 'colchas', 'manta', 'mantas', 'capa', 'capas'];

/** Posição em que a chave aparece no começo de uma palavra do nome; -1 se não aparece. */
function posicao(nome: string, chave: string): number {
  const n = ` ${nome}`;
  const a = n.indexOf(` ${chave}`);
  const b = n.indexOf(`-${chave}`);
  return a < 0 ? b : b < 0 ? a : Math.min(a, b);
}

/**
 * Entre várias opções com chaves, a que combina com o nome. Vale a palavra
 * que aparece primeiro no nome: "Luminária de mesa" é luminária, não mesa.
 * Empate (mesmo lugar): vence a chave mais longa, então "Mesa de centro" não
 * cai na mesa de jantar e "Colher grande de servir" não cai nos talheres.
 */
function melhor<T extends { chaves?: string[] }>(opcoes: T[], nome: string): T | undefined {
  let achou: { o: T; pos: number; tam: number } | undefined;
  for (const o of opcoes) {
    for (const k of o.chaves ?? []) {
      const pos = posicao(nome, k);
      if (pos < 0) continue;
      if (!achou || pos < achou.pos || (pos === achou.pos && k.length > achou.tam)) achou = { o, pos, tam: k.length };
    }
  }
  return achou?.o;
}

const ehTecido = (nome: string) =>
  TECIDOS.some((t) => posicao(nome, t) >= 0) || nome.split(/[\s-]+/).some((p) => TECIDOS_PALAVRA.includes(p));

/** Peça (móvel ou eletro) do item. Coisas de cama, mesa e banho nunca são peça. */
export function pecaDoItem(a: Area, nomeDoItem: string): Peca | undefined {
  const nome = normalizar(nomeDoItem);
  return ehTecido(nome) ? undefined : melhor(a.pecas, nome);
}

/**
 * O cômodo provável de um item novo, pelo nome que veio da loja: a área cujo
 * móvel ou armário combina mais cedo no nome. Duas áreas empatadas (uma
 * "mesa" que cabe na sala e na varanda): não adivinha.
 */
export function areaProvavel(ids: (string | null | undefined)[], nomeDoItem: string): string | undefined {
  const nome = normalizar(nomeDoItem);
  const tecido = ehTecido(nome);
  let achou: { id: string; pos: number; tam: number } | undefined;
  let empate = false;
  for (const id of new Set(ids)) {
    const a = area(id);
    if (!a) continue;
    const opcoes = [...(tecido ? [] : a.pecas), ...(a.modulos ?? [])];
    let melhorDaArea: { pos: number; tam: number } | undefined;
    for (const o of opcoes) {
      for (const k of o.chaves ?? []) {
        const pos = posicao(nome, k);
        if (pos < 0) continue;
        if (!melhorDaArea || pos < melhorDaArea.pos || (pos === melhorDaArea.pos && k.length > melhorDaArea.tam)) melhorDaArea = { pos, tam: k.length };
      }
    }
    if (!melhorDaArea) continue;
    if (!achou || melhorDaArea.pos < achou.pos || (melhorDaArea.pos === achou.pos && melhorDaArea.tam > achou.tam)) {
      achou = { id: a.id, ...melhorDaArea };
      empate = false;
    } else if (melhorDaArea.pos === achou.pos && melhorDaArea.tam === achou.tam) empate = true;
  }
  return empate ? undefined : achou?.id;
}

/** Módulo (armário, gaveta, bancada) onde o item é guardado. */
export function moduloDoItem(a: Area, nomeDoItem: string): Modulo | undefined {
  const mods = a.modulos ?? [];
  return melhor(mods, normalizar(nomeDoItem)) ?? mods.find((m) => m.id === a.moduloPadrao);
}

export interface Distribuicao {
  /** Itens de cada peça (pelo id da peça). */
  pecas: Map<string, Item[]>;
  /** Itens guardados em cada módulo (pelo id do módulo). */
  modulos: Map<string, Item[]>;
  /** Nem peça nem módulo: viram pacotinhos no apoio. */
  pequenos: Item[];
}

function juntar(m: Map<string, Item[]>, id: string, i: Item) {
  const lista = m.get(id);
  if (lista) lista.push(i);
  else m.set(id, [i]);
}

/** O armário que vocês escolheram para o item, se for deste cômodo. */
export function moduloEscolhido(a: Area, i: Pick<Item, 'guardar_em'>): Modulo | undefined {
  return i.guardar_em ? a.modulos?.find((m) => m.id === i.guardar_em) : undefined;
}

export function distribuir(a: Area, itens: Item[]): Distribuicao {
  const pecas = new Map<string, Item[]>();
  const modulos = new Map<string, Item[]>();
  const pequenos: Item[] = [];
  for (const i of itens) {
    // Escolha de vocês ("Onde guardar") vale mais que o nome.
    const escolhido = moduloEscolhido(a, i);
    if (escolhido) {
      juntar(modulos, escolhido.id, i);
      continue;
    }
    const p = pecaDoItem(a, i.nome);
    if (p) {
      juntar(pecas, p.id, i);
      const nome = normalizar(i.nome);
      for (const outra of a.pecas) {
        if (outra !== p && outra.acompanha && outra.chaves?.some((k) => posicao(nome, k) >= 0)) juntar(pecas, outra.id, i);
      }
      continue;
    }
    const m = moduloDoItem(a, i.nome);
    if (m) juntar(modulos, m.id, i);
    else pequenos.push(i);
  }
  return { pecas, modulos, pequenos };
}

/** Comprado só quando todos os itens da peça foram comprados (cama E colchão). */
export function situacao(itens: Item[] | undefined): 'vazio' | 'falta' | 'comprado' {
  if (!itens?.length) return 'vazio';
  return itens.every((i) => i.comprado) ? 'comprado' : 'falta';
}

export type Miniatura =
  | 'prato' | 'tigela' | 'copo' | 'xicara' | 'talher' | 'utensilio' | 'pano' | 'panela' | 'forma' | 'pote'
  | 'eletro' | 'garrafa' | 'cabo' | 'balde' | 'produto' | 'textil' | 'travesseiro' | 'caixa';

const MINIATURAS: [Miniatura, string[]][] = [
  ['travesseiro', ['travesseiro', 'almofada']],
  ['textil', ['lencol', 'jogo de cama', 'colcha', 'edredom', 'manta', 'cobertor', 'toalha', 'fronha', 'roupa']],
  ['pano', ['pano', 'luva', 'guardanapo', 'avental', 'descanso']],
  ['xicara', ['xicara', 'caneca']],
  ['copo', ['copo', 'taca', 'jarra']],
  ['prato', ['prato']],
  ['tigela', ['tigela', 'bowl', 'saladeira', 'sopeira']],
  ['garrafa', ['garrafa']],
  ['panela', ['panela', 'frigideira', 'cacarola', 'leiteira', 'escorredor de macarrao', 'chaleira']],
  ['forma', ['forma', 'assadeira', 'marinex', 'travessa', 'tabua', 'refratario', 'mesa de passar', 'tabua de passar']],
  ['talher', ['talher', 'faca', 'garfo', 'colher', 'faqueiro']],
  ['utensilio', ['concha', 'escumadeira', 'espatula', 'pegador', 'fue', 'batedor', 'peneira', 'ralador', 'descascador', 'tesoura', 'espremedor', 'termometro', 'abridor', 'cortador', 'medidor']],
  ['cabo', ['vassoura', 'rodo', 'mop', 'pa de lixo', 'aspirador']],
  ['balde', ['balde', 'lixeira', 'cesto']],
  ['produto', ['sabao', 'amaciante', 'detergente', 'produto', 'saleiro', 'alvejante']],
  ['pote', ['pote', 'lata', 'porta-presunto', 'porta presunto', 'organizador', 'prendedor', 'porta']],
  ['eletro', ['liquidificador', 'mixer', 'airfryer', 'air fryer', 'sanduicheira', 'cafeteira', 'coador', 'torradeira', 'batedeira', 'balanca', 'ferro', 'escorredor']],
];

/** Que miniatura desenhar para o item dentro de um armário ou gaveta. */
export function miniaturaDo(nomeDoItem: string): Miniatura {
  const nome = normalizar(nomeDoItem);
  const achou = melhor(MINIATURAS.map(([m, chaves]) => ({ m, chaves })), nome);
  return achou?.m ?? 'caixa';
}

// ---------- arrumar a maquete (pedido do Vini, 07/12/2026) ----------
//
// Os móveis soltos podem ser arrastados e girados. A posição escolhida fica
// na tabela `layout` (chave → meio do móvel e voltas de 90°), igual para os
// dois. Sem posição gravada, o móvel fica no lugar desenhado na planta.

/** Coisas presas na parede ou no alto não saem do lugar (TV, quadro, aéreo…). */
const PRESOS = new Set<Modelo>(['cortina', 'quadro', 'espelho', 'tv', 'armario_aereo', 'guarda_roupa']);

export const pecaMovel = (p: Peca): boolean => !p.fixa && !(p.y && p.y > 0) && !PRESOS.has(p.modelo);

export const chavePeca = (a: AreaId, p: Peca) => `peca:${a}:${p.id}`;
export const chaveItem = (i: Pick<Item, 'id'>) => `item:${i.id}`;

const GIRO: Frente[] = ['z+', 'x+', 'z-', 'x-'];
export const girarFrente = (f: Frente, voltas: number): Frente => GIRO[(GIRO.indexOf(f) + voltas) % 4];

/** Meio do retângulo. */
export const meio = (r: Ret): [number, number] => [r.x + r.w / 2, r.z + r.d / 2];

/** Põe o meio do móvel (de pegada w × d) de volta para dentro do cômodo. */
export function prenderNaArea(a: Area, x: number, z: number, w: number, d: number): [number, number] {
  const r = a.ret;
  const solto = (v: number, ini: number, tam: number, meia: number) =>
    tam <= 2 * meia ? ini + tam / 2 : Math.min(ini + tam - meia, Math.max(ini + meia, v));
  return [solto(x, r.x, r.w, w / 2), solto(z, r.z, r.d, d / 2)];
}

/** A peça no lugar que o casal escolheu: girada e com o meio em (x, z). */
export function pecaNoLugar(a: Area, p: Peca, l?: Pick<Layout, 'x' | 'z' | 'rot'>): Peca {
  if (!l) return p;
  const impar = l.rot % 2 === 1;
  const w = impar ? p.ret.d : p.ret.w;
  const d = impar ? p.ret.w : p.ret.d;
  const [x, z] = prenderNaArea(a, l.x, l.z, w, d);
  return { ...p, frente: girarFrente(p.frente ?? 'z+', l.rot), ret: { x: x - w / 2, z: z - d / 2, w, d } };
}

/**
 * Item com foto que não é peça nem cabe num módulo: se é grande (40 cm de
 * altura ou 60 de largura), fica de pé no chão e dá para arrastar; se não,
 * vai para o apoio, como os pacotinhos.
 */
export const vaiNoChao = (i: Item): boolean => !!i.foto && ((i.altura_cm ?? 0) >= 40 || (i.largura_cm ?? 0) >= 60);

/** Lugar inicial do k-ésimo item de chão: em volta do meio do cômodo. */
export function lugarPadrao(a: Area, k: number): [number, number] {
  const passos: [number, number][] = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7], [0.7, 0.7], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7]];
  const [dx, dz] = passos[k % passos.length];
  const [cx, cz] = meio(a.ret);
  return prenderNaArea(a, cx + dx, cz + dz, 0.4, 0.4);
}

/** Nome para mostrar de cada tipo de móvel (decoração e avisos). */
export const NOME_PECA: Partial<Record<Modelo, string>> = {
  geladeira: 'Geladeira', fogao: 'Fogão', bancada: 'Bancada', lavadora: 'Máquina de lavar', varal: 'Varal',
  sofa: 'Sofá', mesa: 'Mesa', cadeiras: 'Cadeiras', tapete: 'Tapete', rack: 'Rack', mesa_centro: 'Mesa de centro',
  luminaria: 'Luminária', planta: 'Planta', cama_casal: 'Cama de casal', cama_solteiro: 'Cama de solteiro',
  criados: 'Criados-mudos', comoda: 'Cômoda', escrivaninha: 'Escrivaninha', cadeira: 'Cadeira', lixeira: 'Lixeira',
  tanque: 'Tanque', vaso: 'Vaso sanitário', box: 'Box', guarda_roupa: 'Guarda-roupa', rodape: 'Armário da cozinha',
};

type Medidas = Pick<Item, 'largura_cm' | 'altura_cm' | 'profundidade_cm'>;

/** Largura (ao longo da frente) e fundo do lugar desenhado da peça, em metros. */
export function espacoDaPeca(p: Peca): { largura: number; fundo: number } {
  const deLado = p.frente === 'x+' || p.frente === 'x-';
  return deLado ? { largura: p.ret.d, fundo: p.ret.w } : { largura: p.ret.w, fundo: p.ret.d };
}

/**
 * A peça no tamanho real do item (largura ao longo da frente), com o mesmo
 * meio, puxada para dentro do cômodo se passar da parede. Sem medida, o
 * tamanho desenhado na planta.
 */
export function pecaComMedidas(a: Area, p: Peca, i?: Medidas | null): Peca {
  if (!i || (!i.largura_cm && !i.altura_cm && !i.profundidade_cm)) return p;
  const deLado = p.frente === 'x+' || p.frente === 'x-';
  const esp = espacoDaPeca(p);
  const larg = i.largura_cm ? i.largura_cm / 100 : esp.largura;
  const fundo = i.profundidade_cm ? i.profundidade_cm / 100 : esp.fundo;
  const w = deLado ? fundo : larg, d = deLado ? larg : fundo;
  const [cx, cz] = prenderNaArea(a, ...meio(p.ret), w, d);
  return { ...p, ret: { x: cx - w / 2, z: cz - d / 2, w, d }, h: i.altura_cm ? i.altura_cm / 100 : p.h };
}

// ---------- "não cabe" (pedido do Vini em 07/12/2026) ----------
//
// Confere o que está no chão: passa do tamanho do cômodo, bate em outro móvel
// ou fica no caminho de uma porta abrindo. A planta é aproximada (medidas
// arredondadas), então o aviso é para olhar com atenção, não uma certeza.

/** Uma coisa no chão, para conferir. */
export interface Caixa {
  id: string;
  nome: string;
  ret: Ret;
  y: number;
  h: number;
  modelo?: Modelo;
  /** Da lista de vocês (é o que o aviso aponta). O resto só atrapalha. */
  sujeito: boolean;
}

export type TipoConflito = 'tamanho' | 'movel' | 'porta' | 'planejado';

export interface Conflito {
  id: string;
  nome: string;
  tipo: TipoConflito;
  texto: string;
}

/** Pares que se encostam de propósito: cadeira embaixo da mesa, cama na cabeceira. */
const JUNTOS: [Modelo, Modelo][] = [['cadeiras', 'mesa'], ['cadeira', 'escrivaninha'], ['cama_casal', 'criados']];
/** Encostar até 1 cm não conta: as medidas da planta são arredondadas. */
const FOLGA = 0.01;

const DA_PORTA: Record<string, string> = { entrada: 'da entrada', bwc: 'do banheiro', quarto1: 'do quarto 01', quarto2: 'do quarto 02' };

function cruza(a: Ret, b: Ret): Ret | null {
  const x = Math.max(a.x, b.x), z = Math.max(a.z, b.z);
  const w = Math.min(a.x + a.w, b.x + b.w) - x, d = Math.min(a.z + a.d, b.z + b.d) - z;
  return w > FOLGA && d > FOLGA ? { x, z, w, d } : null;
}

/** O móvel entra no quarto de círculo que a folha da porta varre ao abrir. */
export function bateNaPorta(r: Ret, p: Porta): boolean {
  const l = p.ate - p.de;
  const ao = p.dobradica === 'inicio' ? p.de : p.ate;
  const [cx, cz] = p.eixo === 'x' ? [ao, p.linha] : [p.linha, ao];
  const fora = p.abre > 0 ? p.linha : p.linha - l;
  const quadrado: Ret = p.eixo === 'x' ? { x: p.de, z: fora, w: l, d: l } : { x: fora, z: p.de, w: l, d: l };
  const c = cruza(r, quadrado);
  if (!c) return false;
  // Ponto do pedaço que cruza mais perto da dobradiça: dentro do arco?
  const px = Math.max(c.x, Math.min(cx, c.x + c.w)), pz = Math.max(c.z, Math.min(cz, c.z + c.d));
  return Math.hypot(px - cx, pz - cz) < l - 0.02;
}

const noChao = (c: Caixa) => c.y < 0.3 && c.h >= 0.1 && c.modelo !== 'tapete';
const juntos = (a: Caixa, b: Caixa) =>
  JUNTOS.some(([m, n]) => (a.modelo === m && b.modelo === n) || (a.modelo === n && b.modelo === m));
const emCm = (m: number) => `${Math.round(m * 100)} cm`;
/** "Cadeiras batem", "Sofá + Poltrona batem", "Mesa bate". */
const plural = (nome: string) => nome.includes(' + ') || /s$/i.test(nome.split(' ')[0]);

export function conflitos(a: Area, caixas: Caixa[]): Conflito[] {
  const res: Conflito[] = [];
  const chao = caixas.filter(noChao);
  chao.forEach((c, k) => {
    if (!c.sujeito) return;
    const add = (tipo: TipoConflito, texto: string) => res.push({ id: c.id, nome: c.nome, tipo, texto });
    const p = plural(c.nome);
    // O cômodo por dentro: a linha da planta passa no meio da parede.
    const larg = a.ret.w - PAREDE, fundo = a.ret.d - PAREDE;
    if (c.ret.w > larg + FOLGA || c.ret.d > fundo + FOLGA) {
      const [mov, lado] = c.ret.w > larg + FOLGA ? [c.ret.w, larg] : [c.ret.d, fundo];
      add('tamanho', `${c.nome} ${p ? 'têm' : 'tem'} ${emCm(mov)} e o cômodo, ${emCm(lado)}`);
      return;
    }
    const porta = PORTAS.find((p) => bateNaPorta(c.ret, p));
    if (porta) add('porta', `${c.nome} ${p ? 'ficam' : 'fica'} no caminho da porta ${DA_PORTA[porta.id] ?? porta.nome}`);
    // Entre duas coisas da lista, o aviso sai uma vez só.
    const outro = chao.find((o, j) => o !== c && !(o.sujeito && j < k) && !juntos(c, o) && cruza(c.ret, o.ret));
    if (outro) add('movel', `${c.nome} ${p ? 'batem' : 'bate'} em ${outro.sujeito ? outro.nome : outro.nome.toLowerCase()}`);
  });
  return res;
}

// ---------- móveis que se ajeitam ao arrastar (pedido do Vini em 08/12/2026) ----------
//
// "Conforme a gente for colocando, eles vão ajustando automaticamente." No
// Arrumar, o móvel arrastado perto de uma parede encosta nela; o que tem
// costas (sofá, cama, geladeira, rack, cômoda) também vira de costas para a
// parede. E não entra em outro móvel: escorrega para o lado livre mais
// perto. Tapete passa por baixo de tudo; cadeira e mesa podem se juntar.

/** Viram de costas para a parede quando encostam nela. */
const ENCOSTA = new Set<Modelo>(['geladeira', 'lavadora', 'sofa', 'rack', 'cama_solteiro', 'cama_casal', 'escrivaninha', 'criados', 'comoda']);
/** Não procuram parede (vão no meio, ou junto de outro móvel). */
const SOLTOS = new Set<Modelo>(['tapete', 'cadeiras', 'cadeira', 'mesa_centro', 'mesa']);
/** Até onde a parede puxa o móvel. */
export const IMA_MOVEL = 0.25;

export interface MovelArrastado {
  chave: string;
  /** Sem modelo: item com foto que fica de pé no chão (tem frente, como um eletro). */
  modelo?: Modelo;
  /** A frente sem giro (a da planta); sem frente, não vira. */
  frente?: Frente;
  rot: number;
  /** Medidas no giro atual. */
  w: number;
  d: number;
}

export function ajeitarMovel(a: Area, caixas: Caixa[], m: MovelArrastado, x: number, z: number): { x: number; z: number; rot: number; w: number; d: number } {
  const x0 = a.ret.x + PAREDE / 2, x1 = a.ret.x + a.ret.w - PAREDE / 2;
  const z0 = a.ret.z + PAREDE / 2, z1 = a.ret.z + a.ret.d - PAREDE / 2;
  // Medidas sem giro: girar um quarto troca largura e fundo.
  const bw = m.rot % 2 ? m.d : m.w, bd = m.rot % 2 ? m.w : m.d;
  const medidas = (r: number): [number, number] => (r % 2 ? [bd, bw] : [bw, bd]);
  let rot = m.rot;
  let [w, d] = medidas(rot);
  const prender = () => {
    x = x1 - x0 <= w ? (x0 + x1) / 2 : Math.min(x1 - w / 2, Math.max(x0 + w / 2, x));
    z = z1 - z0 <= d ? (z0 + z1) / 2 : Math.min(z1 - d / 2, Math.max(z0 + d / 2, z));
  };
  if (m.modelo === 'tapete') {
    prender();
    return { x, z, rot, w, d };
  }

  // Parede: a mais perto, se está a menos de IMA_MOVEL.
  // A parede das costas: o móvel escorrega ao longo dela.
  let parede: 'x' | 'z' | null = null;
  if (!m.modelo || !SOLTOS.has(m.modelo)) {
    const vaos: { f: Frente; vao: number }[] = [
      { f: 'x+', vao: x - w / 2 - x0 }, { f: 'x-', vao: x1 - (x + w / 2) },
      { f: 'z+', vao: z - d / 2 - z0 }, { f: 'z-', vao: z1 - (z + d / 2) },
    ];
    const perto = vaos.filter((v) => v.vao < IMA_MOVEL).sort((p, q) => p.vao - q.vao);
    const vira = m.frente && (!m.modelo || ENCOSTA.has(m.modelo));
    if (perto.length && vira) {
      const quer = perto[0].f;
      rot = (GIRO.indexOf(quer) - GIRO.indexOf(m.frente!) + 4) % 4;
      [w, d] = medidas(rot);
    }
    const encostar = (f: Frente) => {
      if (f === 'x+') x = x0 + w / 2;
      else if (f === 'x-') x = x1 - w / 2;
      else if (f === 'z+') z = z0 + d / 2;
      else z = z1 - d / 2;
    };
    if (perto.length) {
      encostar(perto[0].f);
      parede = perto[0].f[0] as 'x' | 'z';
    }
    // Na quina, encosta também na outra parede (sem virar de novo).
    const outra = perto.find((v) => v.f[0] !== perto[0]?.f[0]);
    if (outra) {
      const vao = outra.f === 'x+' ? x - w / 2 - x0 : outra.f === 'x-' ? x1 - (x + w / 2) : outra.f === 'z+' ? z - d / 2 - z0 : z1 - (z + d / 2);
      if (vao < IMA_MOVEL) encostar(outra.f);
    }
  }
  prender();

  // Não entra em outro móvel.
  const outros = caixas.filter((c) => c.id !== m.chave && c.y < 0.3 && c.h >= 0.1 && c.modelo !== 'tapete'
    && !JUNTOS.some(([p, q]) => (m.modelo === p && c.modelo === q) || (m.modelo === q && c.modelo === p)));
  const livre = (cx: number, cz: number) => {
    const r = { x: cx - w / 2, z: cz - d / 2, w, d };
    return cx - w / 2 >= x0 - 0.001 && cx + w / 2 <= x1 + 0.001 && cz - d / 2 >= z0 - 0.001 && cz + d / 2 <= z1 + 0.001
      && !outros.some((o) => cruza(r, o.ret));
  };
  if (livre(x, z) || !outros.length) return { x, z, rot, w, d };
  // Primeiro, ao longo da parede em que encostou; depois, em volta.
  const passo = 0.05;
  for (let k = 1; k <= 60; k++) {
    for (const s of [1, -1]) {
      if (!parede) break;
      const dx = parede === 'z' ? s * k * passo : 0, dz = parede === 'x' ? s * k * passo : 0;
      if (livre(x + dx, z + dz)) return { x: x + dx, z: z + dz, rot, w, d };
    }
  }
  let melhor: [number, number] | null = null, dist = Infinity;
  for (let k = 1; k <= 30 && !melhor; k++) {
    for (let i = -k; i <= k; i++) {
      for (const [dx, dz] of [[i, -k], [i, k], [-k, i], [k, i]]) {
        const cx = x + dx * passo, cz = z + dz * passo, dd = Math.hypot(dx, dz);
        if (dd < dist && livre(cx, cz)) {
          melhor = [cx, cz];
          dist = dd;
        }
      }
    }
  }
  return melhor ? { x: melhor[0], z: melhor[1], rot, w, d } : { x, z, rot, w, d };
}

// ---------- onde cada coisa da lista fica no chão ----------
// Usado pela maquete (para desenhar) e pelo "não cabe" (para conferir): os
// dois precisam ver o mesmo lugar, senão o aviso aponta um móvel fantasma.

export interface PecaMontada {
  peca: Peca;
  /** No lugar escolhido e no tamanho real do item. */
  lugar: Peca;
  itens?: Item[];
  /** O item da peça (não um que só "acompanha"): dá a foto e as medidas. */
  principal?: Item;
  situacao: 'vazio' | 'falta' | 'comprado';
  chave: string;
  movel: boolean;
}

export interface ItemMontado {
  item: Item;
  /** Pegada no chão já girada, com o meio no lugar. */
  ret: Ret;
  largura: number;
  fundo: number;
  rot: number;
  chave: string;
}

export interface Montagem {
  pecas: PecaMontada[];
  noChao: ItemMontado[];
  distribuicao: Distribuicao;
}

/** O item que dá a foto e as medidas da peça (não um que só "acompanha"). */
function principalDa(a: Area, p: Peca, its: Item[] | undefined): Item | undefined {
  const proprios = its?.filter((i) => pecaDoItem(a, i.nome) === p) ?? [];
  return proprios.find((i) => i.foto) ?? proprios.find((i) => i.largura_cm || i.profundidade_cm || i.altura_cm);
}

export function montar(a: Area, itens: Item[], layout: Record<string, Layout>): Montagem {
  const distribuicao = distribuir(a, itens);
  const pecas: PecaMontada[] = a.pecas.filter((p) => !p.fixa).map((p) => {
    const movel = pecaMovel(p);
    const chave = chavePeca(a.id, p);
    const doLugar = movel ? pecaNoLugar(a, p, layout[chave]) : p;
    const its = distribuicao.pecas.get(p.id);
    const principal = principalDa(a, p, its);
    return { peca: p, lugar: pecaComMedidas(a, doLugar, principal), itens: its, principal, situacao: situacao(its), chave, movel };
  });
  const noChao = distribuicao.pequenos.filter(vaiNoChao).map((item, k): ItemMontado => {
    const chave = chaveItem(item);
    const l = layout[chave];
    const rot = l?.rot ?? 0;
    const largura = item.largura_cm ? item.largura_cm / 100 : 0.5;
    const fundo = item.profundidade_cm ? item.profundidade_cm / 100 : Math.min(largura, 0.5);
    const [w, d] = rot % 2 ? [fundo, largura] : [largura, fundo];
    const [x0, z0] = l ? [l.x, l.z] : lugarPadrao(a, k);
    const [x, z] = prenderNaArea(a, x0, z0, w, d);
    return { item, ret: { x: x - w / 2, z: z - d / 2, w, d }, largura, fundo, rot, chave };
  });
  return { pecas, noChao, distribuicao };
}

const nomeDosItens = (its: Item[] | undefined, p: Peca) => its?.length ? its.map((i) => i.nome).join(' + ') : NOME_PECA[p.modelo] ?? 'Móvel';

/** Tudo que ocupa o chão do cômodo, para o conferir() — os da lista marcados. */
/** O chão que o armário ocupa: um retângulo, ou os dois braços do armário de quina. */
export function pegadas(m: Modulo): Ret[] {
  const q = m.quina;
  if (!q) return [m.ret];
  const r = m.ret;
  return [
    { x: q.cx ? r.x + r.w - q.tx : r.x, z: r.z, w: q.tx, d: r.d },
    { x: r.x, z: q.cz ? r.z + r.d - q.tz : r.z, w: r.w, d: q.tz },
  ];
}

export function caixasDe(a: Area, m: Montagem): Caixa[] {
  const caixas: Caixa[] = [];
  for (const p of a.pecas.filter((x) => x.fixa)) {
    caixas.push({ id: chavePeca(a.id, p), nome: NOME_PECA[p.modelo] ?? 'Móvel', ret: p.ret, y: p.y ?? 0, h: p.h, modelo: p.modelo, sujeito: false });
  }
  for (const mod of a.modulos ?? []) {
    for (const ret of pegadas(mod)) caixas.push({ id: `modulo:${mod.id}`, nome: mod.nome, ret, y: mod.y, h: mod.h, sujeito: false });
  }
  for (const pm of m.pecas) {
    caixas.push({
      id: pm.chave, nome: nomeDosItens(pm.itens, pm.peca), ret: pm.lugar.ret, y: pm.lugar.y ?? 0, h: pm.lugar.h,
      modelo: pm.peca.modelo, sujeito: pm.situacao !== 'vazio',
    });
  }
  for (const n of m.noChao) {
    caixas.push({ id: n.chave, nome: n.item.nome, ret: n.ret, y: 0, h: n.item.altura_cm ? n.item.altura_cm / 100 : 0.5, sujeito: true });
  }
  return caixas;
}

// ---------- planejados que se ajustam (pedido do Vini em 08/12/2026) ----------
//
// "Conforme eu for colocando eletrodomésticos, vá alterando para que as coisas
// caibam nos móveis planejados, mas sem ferir o projeto."
//
// O projeto que não se mexe: paredes, portas, a ordem das colunas na parede
// e a pia (ponto de água e esgoto). O que se mexe: a largura de cada coluna.
// A coluna de um eletro com medida fica do tamanho dele mais a folga (a
// geladeira de 62 cm ganha um vão de 67); o gaveteiro fica com o que sobra,
// nunca menos de 30 cm. Não coube nem assim: fica o desenho do projeto e um
// aviso dizendo quanto falta. Na torre, o forno e o micro-ondas empurram o
// armário de cima, que não fica com menos de 20 cm.
// Os móveis vão por faixas, como as medidas reais da planta: tudo dentro de
// uma coluna (armário de baixo, aéreo, tampo, rodapé) estica com ela.

export interface Ajuste {
  /** "gaveteiro", "vão da geladeira". */
  nome: string;
  de_cm: number;
  para_cm: number;
}

export interface Planejado {
  /** O cômodo com os planejados no tamanho certo (cópia; o original não muda). */
  area: Area;
  ajustes: Ajuste[];
  /** O que não coube nem ajustando. */
  avisos: Conflito[];
}

const cm = (m: number) => Math.round(m * 100);

export function planejar(a: Area, itens: Item[], layout: Record<string, Layout> = {}): Planejado {
  if (!a.linha && !a.torre) return { area: a, ajustes: [], avisos: [] };
  const nova: Area = structuredClone(a);
  const ajustes: Ajuste[] = [];
  const avisos: Conflito[] = [];
  const dist = distribuir(a, itens);
  /** O item da peça, se ela não foi arrastada para fora do lugar. */
  const itemDa = (id: string) => {
    const p = a.pecas.find((x) => x.id === id);
    if (!p || layout[chavePeca(a.id, p)]) return undefined;
    return principalDa(a, p, dist.pecas.get(p.id));
  };

  if (a.linha) {
    const { eixo, colunas } = a.linha;
    const ini = (r: Ret) => (eixo === 'z' ? r.z : r.x);
    const tam = (r: Ret) => (eixo === 'z' ? r.d : r.w);
    const marca = (c: Coluna) => (c.marca.modulo ? a.modulos?.find((m) => m.id === c.marca.modulo) : a.pecas.find((p) => p.id === c.marca.peca))!.ret;
    const faixas = colunas.map((c) => [ini(marca(c)), ini(marca(c)) + tam(marca(c))]);
    // Limites contíguos: entre duas colunas, o meio da fresta.
    const b = [faixas[0][0], ...faixas.slice(1).map((f, i) => (faixas[i][1] + f[0]) / 2), faixas[faixas.length - 1][1]];
    const L = colunas.map((_, i) => b[i + 1] - b[i]);
    const precisa = colunas.map((c, i) => {
      if (c.fixa || c.flex || !c.eletros) return L[i];
      const larguras = c.eletros.map((e) => itemDa(e)?.largura_cm).filter((v): v is number => !!v);
      return larguras.length ? Math.max(Math.max(...larguras) / 100 + (c.folga ?? 0), c.min) : L[i];
    });
    const novos = [...L];
    // Trechos entre colunas fixas: em cada um, o flexível fecha a conta.
    let k = 0;
    while (k < colunas.length) {
      if (colunas[k].fixa) { k++; continue; }
      let fim = k;
      while (fim < colunas.length && !colunas[fim].fixa) fim++;
      const trecho = colunas.slice(k, fim).map((c, j) => ({ c, i: k + j }));
      const flex = trecho.find((t) => t.c.flex);
      const total = b[fim] - b[k];
      const fixo = trecho.filter((t) => t !== flex).reduce((s, t) => s + precisa[t.i], 0);
      const sobra = total - fixo;
      const mudou = trecho.some((t) => t !== flex && Math.abs(precisa[t.i] - L[t.i]) > 0.005);
      if (mudou && flex && sobra >= flex.c.min - 0.001) {
        for (const t of trecho) novos[t.i] = t === flex ? sobra : precisa[t.i];
      } else if (mudou) {
        // Não cabe nem ajustando: avisa pelo eletro que mais cresceu.
        const pior = trecho.filter((t) => t !== flex).sort((x, y) => (precisa[y.i] - L[y.i]) - (precisa[x.i] - L[x.i]))[0];
        const eletro = pior.c.eletros!.map((e) => ({ e, i: itemDa(e) })).filter((x) => x.i?.largura_cm)
          .sort((x, y) => y.i!.largura_cm! - x.i!.largura_cm!)[0];
        const falta = flex ? flex.c.min - sobra : fixo - total;
        if (eletro && falta > 0.004) {
          const p = a.pecas.find((x) => x.id === eletro.e)!;
          avisos.push({
            id: chavePeca(a.id, p), nome: eletro.i!.nome, tipo: 'planejado',
            texto: `${eletro.i!.nome} (${eletro.i!.largura_cm} cm) não cabe nos planejados nem ajustando: faltam ${cm(falta)} cm` +
              (flex ? ` (o ${flex.c.nome} ficaria com menos de ${cm(flex.c.min)} cm)` : ''),
          });
        }
      }
      k = fim;
    }
    const nb = [b[0]];
    novos.forEach((l) => nb.push(nb[nb.length - 1] + l));
    if (nb.some((v, i) => Math.abs(v - b[i]) > 0.002)) {
      colunas.forEach((c, i) => {
        if (Math.abs(novos[i] - L[i]) >= 0.01) ajustes.push({ nome: c.nome, de_cm: cm(L[i]), para_cm: cm(novos[i]) });
      });
      // Faixas: um ponto dentro da coluna i vai para o mesmo lugar relativo da coluna nova.
      const mapa = (v: number) => {
        if (v <= b[0]) return v;
        for (let i = 0; i < colunas.length; i++) {
          if (v <= b[i + 1] + 1e-9) return nb[i] + ((v - b[i]) * (nb[i + 1] - nb[i])) / (b[i + 1] - b[i]);
        }
        return v - b[b.length - 1] + nb[nb.length - 1];
      };
      const mover = (r: Ret) => {
        const i0 = ini(r), i1 = i0 + tam(r);
        const n0 = mapa(i0), n1 = mapa(i1);
        if (eixo === 'z') { r.z = n0; r.d = n1 - n0; } else { r.x = n0; r.w = n1 - n0; }
      };
      nova.pecas.forEach((p) => mover(p.ret));
      nova.modulos?.forEach((m) => mover(m.ret));
      // Eletro no meio da sua coluna (a folga sai igual dos dois lados).
      colunas.forEach((c, i) => {
        if (Math.abs(novos[i] - L[i]) < 0.005) return; // coluna que não mudou: fica como no desenho
        for (const e of c.eletros ?? []) {
          const p = nova.pecas.find((x) => x.id === e)!;
          const meioNovo = (nb[i] + nb[i + 1]) / 2;
          if (eixo === 'z') p.ret.z = meioNovo - p.ret.d / 2; else p.ret.x = meioNovo - p.ret.w / 2;
        }
      });
    }
  }

  if (a.torre) {
    const t = a.torre;
    const forno = nova.pecas.find((p) => p.id === t.forno)!;
    const micro = nova.pecas.find((p) => p.id === t.micro)!;
    const nicho = nova.pecas.find((p) => p.id === t.nicho)!;
    const acima = nova.modulos!.find((m) => m.id === t.acima)!;
    const hForno = (itemDa(t.forno)?.altura_cm ?? 0) / 100 || forno.h;
    const hMicro = (itemDa(t.micro)?.altura_cm ?? 0) / 100 || micro.h;
    const yMicro = Math.max(micro.y ?? 0, (forno.y ?? 0) + hForno + 0.04);
    const topo = yMicro + hMicro + 0.04;
    const topoNicho = (nicho.y ?? 0) + nicho.h;
    const teto = acima.y + acima.h;
    if (topo > topoNicho + 0.001 && teto - topo < 0.2) {
      const nomes = [itemDa(t.forno)?.nome, itemDa(t.micro)?.nome].filter(Boolean).join(' e ');
      avisos.push({
        id: chavePeca(a.id, itemDa(t.micro) ? micro : forno), nome: nomes, tipo: 'planejado',
        texto: `${nomes} não ${nomes.includes(' e ') ? 'cabem' : 'cabe'} na torre: faltam ${cm(topo - (teto - 0.2))} cm de altura`,
      });
    } else {
      micro.y = yMicro;
      if (topo > topoNicho + 0.001) {
        ajustes.push({ nome: 'armário em cima da torre', de_cm: cm(acima.h), para_cm: cm(teto - topo) });
        nicho.h = topo - (nicho.y ?? 0);
        acima.y = topo;
        acima.h = teto - topo;
      }
    }
  }
  return { area: nova, ajustes, avisos };
}

// ---------- medidas reais (pedido do Vini em 07/12/2026) ----------
//
// A planta veio de uma imagem, com medidas arredondadas. Quando vocês medem
// um cômodo com a trena (de parede a parede, por dentro), a planta inteira
// estica ou encolhe por FAIXAS: a largura da cozinha muda a faixa de x em que
// ela está, e tudo nessa faixa (paredes, portas, janelas, móveis, a área de
// serviço embaixo) acompanha. Assim as paredes continuam se encontrando.
//
// Dois cômodos na mesma faixa (cozinha e área de serviço têm a mesma largura)
// ou uma medida que é a soma de outras (o fundo da sala é o da cozinha mais o
// da área de serviço) podem não bater: vale a medida que cobre menos faixas,
// e a outra vira um aviso dizendo o que a maquete usou.

export interface MedidaReal {
  /** De parede a parede, ←→ na planta, em cm. */
  largura_cm?: number | null;
  /** De parede a parede, ↑↓ na planta, em cm. */
  fundo_cm?: number | null;
}
export type MedidasReais = Partial<Record<AreaId, MedidaReal>>;

export interface AvisoMedida {
  area: AreaId;
  eixo: 'largura' | 'fundo';
  /** O que a maquete acabou usando, de parede a parede. */
  usado_cm: number;
  texto: string;
}

const ORIGINAL = structuredClone({ AREAS, PAREDES, PORTAS, JANELAS, CIRCULACAO, LARGURA, FUNDO });

/** Medida por dentro, de parede a parede, como está desenhada (em cm). */
export function medidaDaPlanta(id: AreaId): { largura_cm: number; fundo_cm: number } {
  const r = ORIGINAL.AREAS.find((a) => a.id === id)!.ret;
  return { largura_cm: Math.round((r.w - PAREDE) * 100), fundo_cm: Math.round((r.d - PAREDE) * 100) };
}

type Mapa = (v: number) => number;

/** Resolve um eixo: devolve a função que leva a coordenada da planta para a real. */
function resolverEixo(
  bordas: number[],
  medidas: { area: AreaId; ini: number; fim: number; valor: number }[],
  eixo: 'largura' | 'fundo',
  avisos: AvisoMedida[],
): Mapa {
  const plano = bordas.slice(1).map((b, i) => b - bordas[i]);
  const real: (number | undefined)[] = plano.map(() => undefined);
  const faixas = (ini: number, fim: number) => {
    const ks: number[] = [];
    for (let k = 0; k < plano.length; k++) if (bordas[k] >= ini - 1e-6 && bordas[k + 1] <= fim + 1e-6) ks.push(k);
    return ks;
  };
  const ordem = medidas.map((m) => ({ ...m, ks: faixas(m.ini, m.fim) })).sort((a, b) => a.ks.length - b.ks.length);
  for (const m of ordem) {
    const presas = m.ks.filter((k) => real[k] !== undefined);
    const livres = m.ks.filter((k) => real[k] === undefined);
    const fixo = presas.reduce((s, k) => s + real[k]!, 0);
    const resto = m.valor - fixo;
    const doPlano = livres.reduce((s, k) => s + plano[k], 0);
    // Sem faixa livre, ou o que sobra é absurdo (menos de 30% do desenho):
    // fica o que já estava decidido.
    if (!livres.length || resto < doPlano * 0.3) {
      const usado = livres.reduce((s, k) => s + plano[k], fixo);
      if (Math.abs(usado - m.valor) > 0.02) {
        const usado_cm = Math.round((usado - PAREDE) * 100);
        const nome = AREAS.find((a) => a.id === m.area)!.nome;
        avisos.push({
          area: m.area, eixo, usado_cm,
          texto: `${eixo === 'largura' ? 'A largura' : 'O fundo'} de ${nome} não bate com os cômodos vizinhos: a maquete usou ${usado_cm} cm.`,
        });
      }
      continue;
    }
    for (const k of livres) real[k] = (plano[k] * resto) / doPlano;
  }
  const novas = [bordas[0]];
  plano.forEach((p, k) => novas.push(novas[k] + (real[k] ?? p)));
  return (v: number) => {
    let k = 0;
    while (k < plano.length - 1 && v > bordas[k + 1]) k++;
    return novas[k] + ((v - bordas[k]) * (novas[k + 1] - novas[k])) / plano[k];
  };
}

/** As duas funções que esticam a planta, e os avisos das medidas que não bateram. */
export function resolverMedidas(m: MedidasReais | null | undefined): { mx: Mapa; mz: Mapa; avisos: AvisoMedida[] } {
  const retas = [...ORIGINAL.AREAS.map((a) => a.ret), ORIGINAL.CIRCULACAO];
  const bordas = (f: (r: Ret) => number[]) => [...new Set(retas.flatMap(f).map((v) => Math.round(v * 1000) / 1000))].sort((a, b) => a - b);
  const bx = bordas((r) => [r.x, r.x + r.w]);
  const bz = bordas((r) => [r.z, r.z + r.d]);
  const lx: Parameters<typeof resolverEixo>[1] = [];
  const lz: Parameters<typeof resolverEixo>[1] = [];
  for (const a of ORIGINAL.AREAS) {
    const med = m?.[a.id];
    if (med?.largura_cm) lx.push({ area: a.id, ini: a.ret.x, fim: a.ret.x + a.ret.w, valor: med.largura_cm / 100 + PAREDE });
    if (med?.fundo_cm) lz.push({ area: a.id, ini: a.ret.z, fim: a.ret.z + a.ret.d, valor: med.fundo_cm / 100 + PAREDE });
  }
  const avisos: AvisoMedida[] = [];
  return { mx: resolverEixo(bx, lx, 'largura', avisos), mz: resolverEixo(bz, lz, 'fundo', avisos), avisos };
}

/**
 * Estica a planta para as medidas reais. Mexe nos objetos exportados no
 * lugar (AREAS, PAREDES, PORTAS...), a partir de uma cópia do desenho
 * original: chamar de novo com outras medidas, ou com null, volta ao certo.
 */
export function aplicarMedidas(m: MedidasReais | null | undefined): AvisoMedida[] {
  const { mx, mz, avisos } = resolverMedidas(m);
  const ret = (o: Ret, alvo: Ret) => {
    const x = mx(o.x), z = mz(o.z);
    alvo.x = x; alvo.z = z; alvo.w = mx(o.x + o.w) - x; alvo.d = mz(o.z + o.d) - z;
  };
  ORIGINAL.AREAS.forEach((o, k) => {
    const a = AREAS[k];
    ret(o.ret, a.ret);
    ret(o.apoio, a.apoio);
    o.pecas.forEach((p, j) => ret(p.ret, a.pecas[j].ret));
    o.modulos?.forEach((p, j) => ret(p.ret, a.modulos![j].ret));
  });
  ORIGINAL.PAREDES.forEach((o, k) => { PAREDES[k] = [mx(o[0]), mz(o[1]), mx(o[2]), mz(o[3])]; });
  ORIGINAL.PORTAS.forEach((o, k) => {
    const [linha, ao] = o.eixo === 'x' ? [mz, mx] : [mx, mz];
    Object.assign(PORTAS[k], { linha: linha(o.linha), de: ao(o.de), ate: ao(o.ate) });
  });
  ORIGINAL.JANELAS.forEach((o, k) => { JANELAS[k].trecho = [mx(o.trecho[0]), mz(o.trecho[1]), mx(o.trecho[2]), mz(o.trecho[3])]; });
  ret(ORIGINAL.CIRCULACAO, CIRCULACAO);
  LARGURA = mx(ORIGINAL.LARGURA);
  FUNDO = mz(ORIGINAL.FUNDO);
  return avisos;
}
