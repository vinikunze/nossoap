// Formato dos dados que a API devolve. Usado pela tela e pela API.

export type Prioridade = 'essencial' | 'logo' | 'um_dia';

export const PRIORIDADES: { valor: Prioridade; nome: string; dica: string }[] = [
  { valor: 'essencial', nome: 'Essencial', dica: 'Antes de mudar' },
  { valor: 'logo', nome: 'Logo', dica: 'No primeiro mês' },
  { valor: 'um_dia', nome: 'Um dia', dica: 'Sem pressa' },
];

export const nomeDaPrioridade = (p: Prioridade) => PRIORIDADES.find((x) => x.valor === p)?.nome ?? '';

export interface Comodo {
  id: number;
  nome: string;
  icone: string;
  ordem: number;
  ativo: number;
  /** Cômodo da planta 3D (ver shared/planta.ts). null = sem maquete. */
  area: string | null;
  /** Quanto querem gastar neste cômodo (total). null = sem orçamento. */
  orcamento_centavos: number | null;
}

export interface Item {
  id: number;
  comodo_id: number;
  nome: string;
  quantidade: number;
  prioridade: Prioridade;
  /** Por unidade. */
  estimado_centavos: number | null;
  /** Total pago (todas as unidades). */
  pago_centavos: number | null;
  link: string | null;
  obs: string | null;
  comprado: number;
  comprado_em: string | null;
  criado_em: string;
  /** Medidas reais do produto, em centímetros (null = não informada). */
  largura_cm: number | null;
  altura_cm: number | null;
  profundidade_cm: number | null;
  /** Versão da foto (data da última troca) ou null se não tem foto. */
  foto: string | null;
  /** Opção sendo provada na maquete (ver Opcao). null = o próprio item. */
  opcao_ativa: number | null;
  /** Última vez que o preço na loja foi lido (e o erro, se não deu). */
  conferido_em: string | null;
  conferido_erro: string | null;
  /** Id do lançamento no Nossas Finanças, se a compra já foi lançada lá. */
  financas_id: number | null;
  /** 1 = aparece no link da lista de presentes. */
  presente: number;
  /** Armário, gaveta ou bancada escolhido (id do módulo da planta). null = automático, pelo nome. */
  guardar_em?: string | null;
  /** Só na tela: a maquete mostra a foto desta outra origem (a da opção provada). */
  foto_url?: string | null;
}

/** Um candidato para o mesmo item (o sofá A, o B…), para comparar antes de comprar. */
export interface Opcao {
  id: number;
  item_id: number;
  nome: string;
  /** Por unidade. */
  preco_centavos: number | null;
  link: string | null;
  largura_cm: number | null;
  altura_cm: number | null;
  profundidade_cm: number | null;
  obs: string | null;
  criado_em: string;
  foto: string | null;
  conferido_em: string | null;
  conferido_erro: string | null;
}

/** Um preço lido na página da loja. Só se grava quando muda. */
export interface Preco {
  item_id: number | null;
  opcao_id: number | null;
  preco_centavos: number;
  lido_em: string;
}

/** Alguém do link de presentes disse "eu dou esse". */
export interface Reserva {
  item_id: number;
  nome: string;
  recado: string | null;
  criado_em: string;
  /** O presente chegou. */
  recebido_em: string | null;
  /** Vocês já agradeceram. */
  agradecido_em: string | null;
  /** 1 = reservado pelo link; 0 = anotado por vocês ao marcar como recebido. */
  pelo_link: 0 | 1;
}

/** O que o link público de presentes mostra de cada item: sem preço, sem observação. */
export interface Presente {
  id: number;
  nome: string;
  quantidade: number;
  link: string | null;
  comodo: string;
  icone: string;
  foto: string | null;
  reservado: number;
}

/** Categorias e cartões do Nossas Finanças, para o formulário de lançar. */
export interface OpcoesFinancas {
  categorias: { id: number; nome: string; icone: string }[];
  cartoes: { id: number; nome: string; titular: string | null; final: string | null; principal: number }[];
  hoje: string;
}

/** O que a API conseguiu ler da página de um produto. */
export interface ProdutoDoLink {
  nome: string | null;
  preco_centavos: number | null;
  imagem: string | null;
  largura_cm: number | null;
  altura_cm: number | null;
  profundidade_cm: number | null;
  link: string;
  /** A loja bloqueou ou a página não tinha os dados: o que dizer a vocês. */
  aviso?: string | null;
  /** O nome saiu do próprio endereço (sem acento): melhor conferir. */
  nome_do_link?: boolean;
}

/** Posição de um móvel ou item arrastado na maquete. */
export interface Layout {
  chave: string;
  area: string;
  /** Centro, em metros da planta. */
  x: number;
  z: number;
  /** Quartos de volta (0 a 3). */
  rot: number;
}
