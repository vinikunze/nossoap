// Estado compartilhado entre as telas. A lista inteira fica na memória:
// cada mudança atualiza aqui na hora, sem recarregar tudo do servidor.

import type { Comodo, Item, Layout, Opcao, Preco, Reserva } from '../../shared/tipos';
import { api } from './api';
import { aplicarMedidas, area, type Area, type AreaId, type AvisoMedida, type MedidasReais } from '../../shared/planta';
import { comProjeto, type Projeto, type ProjetoArea } from '../../shared/projeto';

class Estado {
  email = $state('');
  /** Entrou com usuário e senha (e não pelo código do e-mail do Access). */
  porSenha = $state(false);
  /** A ligação com o Nossas Finanças está ligada no servidor. Desligada, o app esconde os botões de lançar. */
  financas = $state(false);
  comodos = $state<Comodo[]>([]);
  itens = $state<Item[]>([]);
  /** Móveis que vocês arrastaram na maquete: chave → posição. */
  layout = $state<Record<string, Layout>>({});
  /** Candidatos de cada item (o provador). */
  opcoes = $state<Opcao[]>([]);
  /** Preços lidos nas lojas (só as mudanças), do mais antigo para o mais novo. */
  precos = $state<Preco[]>([]);
  /** Presentes que alguém do link disse que vai dar. */
  reservas = $state<Reserva[]>([]);
  /** Medidas de trena dos cômodos. A planta já está esticada para elas. */
  medidas = $state<MedidasReais | null>(null);
  /** Medidas que não bateram com os vizinhos. */
  avisosMedidas = $state<AvisoMedida[]>([]);
  /** Planejados que vocês desenharam, por cômodo (shared/projeto.ts). */
  projeto = $state<Projeto>({});
  /** Muda a cada aplicarMedidas: quem desenha a planta redesenha. */
  versaoPlanta = $state(0);

  /** Gaveta aberta. Só uma por vez. */
  gaveta = $state<
    | { tipo: 'novo'; comodo_id?: number; link?: string }
    | { tipo: 'editar'; item: Item }
    | { tipo: 'comprar'; item: Item }
    | null
  >(null);

  aviso = $state<{ texto: string; acao?: { rotulo: string; fazer: () => void }; erro?: boolean } | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;

  get ativos(): Comodo[] {
    return this.comodos.filter((c) => c.ativo);
  }

  comodo(id: number): Comodo | undefined {
    return this.comodos.find((c) => c.id === id);
  }

  async carregar() {
    const [eu, dados] = await Promise.all([api.eu(), api.dados()]);
    this.email = eu.email;
    this.porSenha = eu.porSenha;
    this.financas = !!eu.financas;
    this.comodos = dados.comodos;
    this.itens = dados.itens;
    this.layout = Object.fromEntries((dados.layout ?? []).map((l) => [l.chave, l]));
    this.opcoes = dados.opcoes ?? [];
    this.precos = dados.precos ?? [];
    this.reservas = dados.reservas ?? [];
    this.trocarMedidas(dados.medidas ?? null);
    this.projeto = dados.projeto ?? {};
  }

  /** O lugar da planta com os planejados de vocês (se desenharam). */
  areaDe(id: string | null | undefined): Area | undefined {
    const a = area(id);
    return a && comProjeto(a, this.projeto[a.id]);
  }

  private filaProjeto: Promise<unknown> = Promise.resolve();

  /** Troca os planejados de um cômodo (null = volta ao projeto original). Na tela na hora; se o servidor recusar, volta. */
  async salvarProjeto(id: AreaId, p: ProjetoArea | null) {
    const antes = this.projeto;
    const { [id]: _, ...resto } = this.projeto;
    this.projeto = p ? { ...resto, [id]: p } : resto;
    // Em fila: mexidas rápidas chegam ao servidor na ordem em que foram feitas.
    const envio = $state.snapshot(this.projeto) as Projeto;
    const vez = this.filaProjeto.then(() => api.salvarProjeto(envio));
    this.filaProjeto = vez.catch(() => {});
    try {
      await vez;
    } catch (e) {
      this.projeto = antes;
      this.erro(e);
    }
  }

  trocarMedidas(m: MedidasReais | null) {
    if (JSON.stringify(m) === JSON.stringify(this.medidas) && this.versaoPlanta) return;
    this.medidas = m;
    this.avisosMedidas = aplicarMedidas(m);
    this.versaoPlanta++;
  }

  precosDo(tipo: 'item' | 'opcao', id: number): Preco[] {
    return this.precos.filter((p) => (tipo === 'item' ? p.item_id : p.opcao_id) === id);
  }

  /** Troca o histórico de um item ou opção pelo que o servidor devolveu. */
  trocarPrecos(tipo: 'item' | 'opcao', id: number, novos: Preco[]) {
    this.precos = [...this.precos.filter((p) => (tipo === 'item' ? p.item_id : p.opcao_id) !== id), ...novos];
  }

  reservaDo(itemId: number): Reserva | undefined {
    return this.reservas.find((r) => r.item_id === itemId);
  }

  /** Troca (ou tira, com null) a reserva de um item pelo que o servidor devolveu. */
  trocarReserva(itemId: number, r: Reserva | null) {
    this.reservas = [...this.reservas.filter((x) => x.item_id !== itemId), ...(r ? [r] : [])];
  }

  /** Guarda o item que veio de comprar/desfazer, que traz a reserva junto. */
  guardarComReserva(resposta: Item & { reserva?: Reserva | null }): Item {
    const { reserva, ...item } = resposta;
    this.guardar(item);
    if (reserva !== undefined) this.trocarReserva(item.id, reserva);
    return item;
  }

  opcoesDo(itemId: number): Opcao[] {
    return this.opcoes.filter((o) => o.item_id === itemId);
  }

  guardarOpcao(o: Opcao) {
    const i = this.opcoes.findIndex((x) => x.id === o.id);
    if (i >= 0) this.opcoes[i] = o;
    else this.opcoes.push(o);
  }

  tirarOpcao(id: number) {
    this.opcoes = this.opcoes.filter((o) => o.id !== id);
    // O banco faz o mesmo (ON DELETE SET NULL).
    for (const i of this.itens) if (i.opcao_ativa === id) i.opcao_ativa = null;
  }

  /** Põe a opção na maquete na hora; se o servidor recusar, volta. */
  async provar(item: Item, opcaoId: number | null) {
    const antes = item.opcao_ativa;
    const atual = this.itens.find((x) => x.id === item.id);
    if (atual) atual.opcao_ativa = opcaoId;
    try {
      this.guardar(await api.provar(item.id, opcaoId));
    } catch (e) {
      if (atual) atual.opcao_ativa = antes;
      this.erro(e);
    }
  }

  /** Muda na tela na hora e grava; se o servidor recusar, volta. */
  async moverMovel(l: Layout) {
    const antes = this.layout[l.chave];
    this.layout = { ...this.layout, [l.chave]: l };
    try {
      await api.salvarLayout(l);
    } catch (e) {
      const { [l.chave]: _, ...resto } = this.layout;
      this.layout = antes ? { ...resto, [l.chave]: antes } : resto;
      this.erro(e);
    }
  }

  async voltarMovel(chave: string) {
    const antes = this.layout[chave];
    if (!antes) return;
    const { [chave]: _, ...resto } = this.layout;
    this.layout = resto;
    try {
      await api.apagarLayout(chave);
    } catch (e) {
      this.layout = { ...this.layout, [chave]: antes };
      this.erro(e);
    }
  }

  /** Põe o item novo ou atualizado na lista. */
  guardar(item: Item) {
    const i = this.itens.findIndex((x) => x.id === item.id);
    if (i >= 0) this.itens[i] = item;
    else this.itens.push(item);
  }

  tirar(id: number) {
    this.itens = this.itens.filter((x) => x.id !== id);
    this.opcoes = this.opcoes.filter((o) => o.item_id !== id);
    const { [`item:${id}`]: _, ...resto } = this.layout;
    this.layout = resto;
  }

  guardarComodo(c: Comodo) {
    const i = this.comodos.findIndex((x) => x.id === c.id);
    if (i >= 0) this.comodos[i] = c;
    else this.comodos.push(c);
  }

  avisar(texto: string, opcoes: { acao?: { rotulo: string; fazer: () => void }; erro?: boolean } = {}) {
    clearTimeout(this.timer);
    this.aviso = { texto, ...opcoes };
    this.timer = setTimeout(() => (this.aviso = null), opcoes.acao ? 6000 : 3500);
  }

  erro(e: unknown) {
    this.avisar(e instanceof Error ? e.message : 'Algo deu errado.', { erro: true });
  }

  /** Desmarca o comprado, com aviso. Usado pela lista e pelo formulário. */
  async desfazer(item: Item) {
    try {
      const lancado = this.itens.find((x) => x.id === item.id)?.financas_id ?? item.financas_id;
      const presente = this.reservaDo(item.id)?.recebido_em;
      this.guardarComReserva(await api.desfazer(item.id));
      // O lançamento no Nossas Finanças não é apagado daqui: dinheiro só se mexe lá.
      this.avisar(lancado
        ? `“${item.nome}” voltou para a lista. O lançamento no Nossas Finanças continua lá: apague por lá se não valeu.`
        : presente
          ? `“${item.nome}” voltou para a lista e saiu dos presentes recebidos.`
          : `“${item.nome}” voltou para a lista.`);
    } catch (e) {
      this.erro(e);
    }
  }
}

export const estado = new Estado();
