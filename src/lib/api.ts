import type { MedidasReais } from '../../shared/planta';
import type { Projeto } from '../../shared/projeto';
import type { Comodo, Item, Layout, Opcao, OpcoesFinancas, Preco, Presente, Prioridade, ProdutoDoLink, Reserva } from '../../shared/tipos';

export class ErroApi extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const RECARREGOU = 'nossoap:recarregou';
/** Evento disparado quando a API pede login (sessão acabou ou nunca existiu). */
export const PRECISA_ENTRAR = 'nossoap:precisa-entrar';

async function pedir<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  let r: Response;
  // Foto vai como bytes, com o tipo dela; o resto vai como JSON.
  const binario = corpo instanceof Blob;
  try {
    r = await fetch(`/api/${caminho}`, {
      method: metodo,
      headers: corpo === undefined ? {} : { 'content-type': binario ? corpo.type : 'application/json' },
      body: corpo === undefined ? undefined : binario ? corpo : JSON.stringify(corpo),
      credentials: 'same-origin',
      // O Access redireciona para a tela de login quando a sessão expira.
      redirect: 'manual',
    });
  } catch {
    throw new ErroApi(0, 'Sem conexão. Confira a internet e tente de novo.');
  }
  const dados = await r.json().catch(() => ({})) as { erro?: string; codigo?: string };
  if (r.status === 401 && dados.codigo === 'login') {
    // Sem sessão: a tela de login aparece (App.svelte escuta este aviso).
    window.dispatchEvent(new Event(PRECISA_ENTRAR));
    throw new ErroApi(401, dados.erro ?? 'Entre com seu usuário e senha.');
  }
  if (r.type === 'opaqueredirect' || (r.status === 401 && caminho !== 'entrar')) {
    // Sessão do Access expirou: recarregar leva para o login. Uma vez só por
    // minuto: se o login não chega na API, recarregar de novo viraria um laço
    // sem fim (foi o que aconteceu na primeira publicação, em 08/11/2026).
    const ultima = Number(sessionStorage.getItem(RECARREGOU) ?? 0);
    if (Date.now() - ultima > 60_000) {
      sessionStorage.setItem(RECARREGOU, String(Date.now()));
      location.reload();
      throw new ErroApi(401, 'Entrando de novo…');
    }
    throw new ErroApi(401, 'Não deu para confirmar o seu login. Toque em Sair e entre de novo com o código do e-mail.');
  }
  if (!r.ok) throw new ErroApi(r.status, dados.erro ?? 'Algo deu errado.');
  return dados as T;
}

export interface DadosItem {
  comodo_id: number;
  nome: string;
  quantidade: number;
  prioridade: Prioridade;
  estimado_centavos: number | null;
  pago_centavos?: number | null;
  link: string | null;
  obs: string | null;
  largura_cm?: number | null;
  altura_cm?: number | null;
  profundidade_cm?: number | null;
  presente?: number;
  guardar_em?: string | null;
}

export interface DadosLancamento {
  quem: 'vinicius' | 'sofia';
  valor_centavos: number;
  data: string;
  categoria_id: number | null;
  forma: string;
  cartao_id: number | null;
  parcelas: number;
  descricao?: string;
}

export interface DadosOpcao {
  nome: string;
  preco_centavos: number | null;
  link: string | null;
  largura_cm: number | null;
  altura_cm: number | null;
  profundidade_cm: number | null;
  obs: string | null;
}

export const api = {
  eu: () => pedir<{ email: string; porSenha: boolean; financas?: boolean }>('GET', 'eu'),
  entrar: (usuario: string, senha: string) => pedir<{ usuario: string }>('POST', 'entrar', { usuario, senha }),
  sair: () => pedir<{ ok: true }>('POST', 'sair'),
  dados: () =>
    pedir<{ comodos: Comodo[]; itens: Item[]; layout: Layout[]; opcoes: Opcao[]; precos: Preco[]; reservas: Reserva[]; medidas: MedidasReais | null; projeto: Projeto | null }>('GET', 'dados'),
  salvarMedidas: (m: MedidasReais) => pedir<{ medidas: MedidasReais | null }>('PUT', 'medidas', m),
  salvarProjeto: (p: Projeto) => pedir<{ projeto: Projeto | null }>('PUT', 'projeto', p),
  conferirPreco: (tipo: 'itens' | 'opcoes', id: number) =>
    pedir<{ item?: Item; opcao?: Opcao; precos: Preco[] }>('POST', `${tipo}/${id}/conferir-preco`),
  opcoesFinancas: () => pedir<OpcoesFinancas>('GET', 'financas'),
  lancarNasFinancas: (id: number, d: DadosLancamento) => pedir<Item>('POST', `itens/${id}/financas`, d),
  linkPresentes: () => pedir<{ codigo: string | null }>('GET', 'presentes/link'),
  novoLinkPresentes: () => pedir<{ codigo: string }>('POST', 'presentes/link'),
  fecharLinkPresentes: () => pedir<{ codigo: null }>('DELETE', 'presentes/link'),
  tirarReserva: (itemId: number) => pedir('DELETE', `itens/${itemId}/reserva`),
  // O link público (sem login).
  convite: (codigo: string) => pedir<{ itens: Presente[] }>('GET', `convite/${encodeURIComponent(codigo)}`),
  reservar: (codigo: string, item_id: number, nome: string, recado: string | null) =>
    pedir<{ codigo: string }>('POST', `convite/${encodeURIComponent(codigo)}/reservar`, { item_id, nome, recado }),
  desfazerReserva: (codigo: string, item_id: number, codigoReserva: string) =>
    pedir<{ ok: true }>('POST', `convite/${encodeURIComponent(codigo)}/desfazer`, { item_id, codigo: codigoReserva }),
  criarOpcao: (itemId: number, o: DadosOpcao) => pedir<Opcao>('POST', `itens/${itemId}/opcoes`, o),
  editarOpcao: (id: number, o: DadosOpcao) => pedir<Opcao>('PUT', `opcoes/${id}`, o),
  apagarOpcao: (id: number) => pedir('DELETE', `opcoes/${id}`),
  salvarFotoOpcao: (id: number, foto: Blob) => pedir<Opcao>('PUT', `opcoes/${id}/foto`, foto),
  apagarFotoOpcao: (id: number) => pedir<Opcao>('DELETE', `opcoes/${id}/foto`),
  provar: (itemId: number, opcao_id: number | null) => pedir<Item>('POST', `itens/${itemId}/provar`, { opcao_id }),
  escolherOpcao: (id: number) => pedir<Item>('POST', `opcoes/${id}/escolher`),
  lerLink: (url: string) => pedir<ProdutoDoLink>('POST', 'ler-link', { url }),
  salvarFoto: (id: number, foto: Blob) => pedir<Item>('PUT', `itens/${id}/foto`, foto),
  apagarFoto: (id: number) => pedir<Item>('DELETE', `itens/${id}/foto`),
  salvarLayout: (l: Layout) => pedir<Layout>('PUT', 'layout', l),
  apagarLayout: (chave: string) => pedir('DELETE', `layout/${encodeURIComponent(chave)}`),
  criarItem: (i: DadosItem & { chave: string }) => pedir<Item>('POST', 'itens', i),
  editarItem: (id: number, i: DadosItem) => pedir<Item>('PUT', `itens/${id}`, i),
  apagarItem: (id: number) => pedir('DELETE', `itens/${id}`),
  comprar: (id: number, pago_centavos: number | null, presente_de?: string) =>
    pedir<Item & { reserva?: Reserva | null }>('POST', `itens/${id}/comprar`, { pago_centavos, ...(presente_de ? { presente_de } : {}) }),
  desfazer: (id: number) => pedir<Item & { reserva?: Reserva | null }>('POST', `itens/${id}/desfazer`),
  agradecer: (id: number, agradecido: boolean) => pedir<Reserva>('POST', `itens/${id}/agradecer`, { agradecido }),
  criarComodo: (nome: string, icone: string) => pedir<Comodo>('POST', 'comodos', { nome, icone }),
  editarComodo: (id: number, c: Partial<Pick<Comodo, 'nome' | 'icone' | 'ativo' | 'area' | 'orcamento_centavos'>>) => pedir<Comodo>('PATCH', `comodos/${id}`, c),
  ordenarComodos: (ids: number[]) => pedir('POST', 'comodos/ordem', { ids }),
  apagarComodo: (id: number) => pedir('DELETE', `comodos/${id}`),
};

export function novaChave(): string {
  return crypto.randomUUID();
}

/** Endereço da foto de um item (a versão no endereço deixa o navegador guardar). */
export const enderecoFoto = (i: Pick<Item, 'id' | 'foto'> & { foto_url?: string | null }) =>
  i.foto_url !== undefined ? i.foto_url : i.foto ? `/api/fotos/${i.id}?v=${encodeURIComponent(i.foto)}` : null;

export const enderecoFotoOpcao = (o: Pick<Opcao, 'id' | 'foto'>) =>
  o.foto ? `/api/opcoes/${o.id}/foto?v=${encodeURIComponent(o.foto)}` : null;

/** Baixa a foto achada na página da loja (pela API, para o navegador deixar recortar). */
export async function baixarImagemDoLink(url: string): Promise<Blob> {
  const r = await fetch(`/api/link-imagem?url=${encodeURIComponent(url)}`, { credentials: 'same-origin' });
  if (!r.ok) {
    const d = await r.json().catch(() => ({})) as { erro?: string };
    throw new ErroApi(r.status, d.erro ?? 'Não deu para baixar a foto.');
  }
  return r.blob();
}
