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
