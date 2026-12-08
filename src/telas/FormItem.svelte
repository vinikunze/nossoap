<script lang="ts">
  // Cadastrar ou editar um item. Só nome e cômodo são obrigatórios: o resto
  // dá para completar depois, quando pesquisarem preço.
  import { untrack } from 'svelte';
  import { Minus, Plus, Trash, Undo2, Eye, ChevronRight, Shapes, Gift, Wallet, Check } from '@lucide/svelte';
  import type { Item, Opcao, Prioridade, ProdutoDoLink } from '../../shared/tipos';
  import { PRIORIDADES } from '../../shared/tipos';
  import { linkValido } from '../../shared/texto';
  import { formatar } from '../../shared/dinheiro';
  import { pecaDoItem, moduloDoItem, espacoDaPeca, areaProvavel, planejar, chavePeca, conflitos, caixasDe, montar, NOME_PECA } from '../../shared/planta';
  import { orcamentoDo, diferencaDaOpcao } from '../../shared/resumo';
  import { estado } from '../lib/estado.svelte';
  import { api, novaChave, enderecoFoto, enderecoFotoOpcao } from '../lib/api';
  import CampoValor from '../lib/CampoValor.svelte';
  import CampoFoto from '../lib/CampoFoto.svelte';
  import CampoMedidas from '../lib/CampoMedidas.svelte';
  import CampoLink from '../lib/CampoLink.svelte';
  import Icone from '../lib/Icone.svelte';
  import PrecoNaLoja from '../lib/PrecoNaLoja.svelte';
  import CamposFinancas, { lembrarQuem, type Lancamento } from '../lib/CamposFinancas.svelte';
  import FormOpcao from './FormOpcao.svelte';

  let { editar, comodoInicial, linkInicial, fechar }: { editar?: Item; comodoInicial?: number; linkInicial?: string; fechar: () => void } = $props();

  // Valores iniciais: lidos uma vez ao abrir. A gaveta é recriada a cada item.
  const base = untrack(() => editar);
  const chave = novaChave(); // a mesma em todas as tentativas deste cadastro
  let nome = $state(base?.nome ?? '');
  let comodoId = $state<number | null>(base?.comodo_id ?? untrack(() => comodoInicial) ?? estado.ativos[0]?.id ?? null);
  // Escolheram o cômodo (ou abriram o item de dentro dele): o link não troca.
  let comodoEscolhido = !!(base || untrack(() => comodoInicial));
  let quantidade = $state(base?.quantidade ?? 1);
  let prioridade = $state<Prioridade>(base?.prioridade ?? 'logo');
  let estimado = $state<number | null>(base?.estimado_centavos ?? null);
  let pago = $state<number | null>(base?.pago_centavos ?? null);
  let link = $state(base?.link ?? untrack(() => linkInicial) ?? '');
  let obs = $state(base?.obs ?? '');
  // Tamanho real, em cm: é o tamanho que o produto ganha na maquete.
  let largura = $state<number | null>(base?.largura_cm ?? null);
  let altura = $state<number | null>(base?.altura_cm ?? null);
  let profundidade = $state<number | null>(base?.profundidade_cm ?? null);
  let presente = $state(!!base?.presente);
  // Onde guardar na maquete: '' = automático, pelo nome.
  let guardar = $state(base?.guardar_em ?? '');

  // Foto: escolhida aqui, enviada só ao salvar. 'tirar' = apagar a que existe.
  let fotoNova = $state<Blob | null>(null);
  let tirarFoto = $state(false);
  let campoFoto: CampoFoto;

  /**
   * O que a página da loja trouxe: completa o que dá, sem apagar o nome que
   * vocês deram. Item novo pelo link: adivinha o cômodo pelo nome e já entra
   * na lista de presentes (pedido do Vini em 07/12/2026); dá para desmarcar.
   */
  async function lido(p: ProdutoDoLink, foto: Blob | null): Promise<string[]> {
    const feito: string[] = [];
    if (p.nome && !nome.trim()) { nome = p.nome; feito.push(p.nome_do_link ? 'nome (pelo link, confiram)' : 'nome'); }
    if (p.preco_centavos) { estimado = p.preco_centavos; feito.push('preço'); }
    if (p.largura_cm || p.altura_cm || p.profundidade_cm) {
      largura = p.largura_cm ?? largura;
      altura = p.altura_cm ?? altura;
      profundidade = p.profundidade_cm ?? profundidade;
      feito.push('medidas');
    }
    link = p.link;
    if (foto) {
      await campoFoto.receber(foto);
      feito.push('foto');
    }
    if (!base) {
      if (!comodoEscolhido && nome.trim()) {
        const id = areaProvavel(estado.ativos.map((c) => c.area), nome);
        const c = id ? estado.ativos.find((x) => x.area === id) : undefined;
        if (c && c.id !== comodoId) { comodoId = c.id; feito.push(`cômodo (${c.nome})`); }
      }
      if (!presente) { presente = true; feito.push('lista de presentes'); }
    }
    return feito;
  }

  // Provador: as opções deste item. Abrir uma esconde o formulário do item
  // (sem perder o que já foi digitado nele).
  let abertaOpcao = $state<Opcao | 'nova' | null>(null);
  const opcoesDoItem = $derived(base ? estado.opcoesDo(base.id) : []);
  const itemAtual = $derived(base ? estado.itens.find((i) => i.id === base.id) ?? base : undefined);
  const ativa = $derived(itemAtual?.opcao_ativa ?? null);

  // Lugar dele na maquete: o espaço desenhado, para comparar com a medida.
  const espaco = $derived.by(() => {
    const c = comodoId === null ? undefined : estado.comodo(comodoId);
    // Com os planejados que vocês desenharam, se desenharam (estado.areaDe).
    const a = estado.areaDe(c?.area);
    const p = a && nome.trim() && !guardar ? pecaDoItem(a, nome) : undefined;
    if (!p || p.fixa) return null;
    const e = espacoDaPeca(p);
    const larg = Math.round(e.largura * 100), fundo = Math.round(e.fundo * 100);
    const maior = !!((largura && largura > larg + 1) || (profundidade && profundidade > fundo + 1));
    // Cômodo medido com a trena: a planta já está no tamanho de verdade.
    const medido = !!(a && (estado.medidas?.[a.id]?.largura_cm || estado.medidas?.[a.id]?.fundo_cm));
    // Eletro que mora nos planejados (geladeira, forno, cooktop…): eles se
    // ajustam. Diz o que muda, ou quanto falta se não couber nem assim.
    let planejado: { cabe: boolean; texto: string } | null = null;
    const naLinha = a?.linha?.colunas.some((col) => col.eletros?.includes(p.id)) || (a?.torre && [a.torre.forno, a.torre.micro].includes(p.id));
    const desenhado = !!(a && estado.projeto[a.id]);
    const esteItem = { ...(base ?? {}), id: base?.id ?? -1, nome, largura_cm: cm(largura), altura_cm: cm(altura), profundidade_cm: cm(profundidade), guardar_em: null } as Item;
    const outros = a ? estado.itens.filter((i) => i.comodo_id === comodoId && i.id !== base?.id && pecaDoItem(a, i.nome) !== p) : [];
    if (a && desenhado && (largura || altura || profundidade)) {
      // Planejados desenhados por vocês não se ajustam sozinhos: só confere.
      const meus = conflitos(a, caixasDe(a, montar(a, [...outros, esteItem], estado.layout))).filter((x) => x.id === chavePeca(a.id, p));
      planejado = meus.length
        ? { cabe: false, texto: meus.map((x) => x.texto).join('; ') + '.' }
        : { cabe: true, texto: 'Cabe nos planejados que vocês desenharam.' };
    } else if (a && naLinha && (largura || altura)) {
      const plan = planejar(a, [...outros, esteItem], estado.layout);
      const meu = plan.avisos.find((x) => x.id === chavePeca(a.id, p));
      if (meu) planejado = { cabe: false, texto: meu.texto.replace(/^.*?não (cabe|cabem)/, 'Não cabe') + '.' };
      else if (plan.ajustes.length) {
        planejado = { cabe: true, texto: 'Cabe: os planejados se ajustam (' + plan.ajustes.map((x) => `${x.nome} ${x.de_cm} → ${x.para_cm} cm`).join(', ') + ').' };
      } else planejado = { cabe: true, texto: 'Cabe nos planejados como estão no projeto.' };
    }
    return { nome: (NOME_PECA[p.modelo] ?? 'móvel').toLowerCase(), larg, fundo, maior, medido, planejado };
  });

  // Armários, gavetas e bancadas do cômodo, e para onde o nome mandaria o item.
  const areaDoItem = $derived(estado.areaDe(comodoId === null ? undefined : estado.comodo(comodoId)?.area));
  const modulosDaArea = $derived(areaDoItem?.modulos ?? []);
  const automatico = $derived.by(() => {
    if (!areaDoItem || !nome.trim()) return '';
    const p = pecaDoItem(areaDoItem, nome);
    if (p) return NOME_PECA[p.modelo] ?? 'móvel da planta';
    return moduloDoItem(areaDoItem, nome)?.nome ?? '';
  });
  // Mudou de cômodo: o armário escolhido pode não existir no novo.
  $effect(() => {
    if (guardar && !modulosDaArea.some((m) => m.id === guardar)) guardar = '';
  });

  const cm = (v: number | null) => (v === null || Number.isNaN(v) ? null : Math.round(v));
  let salvando = $state(false);
  let erro = $state('');
  let confirmarApagar = $state(false);

  // O cômodo atual aparece mesmo se estiver arquivado, para não sumir da escolha.
  const opcoes = $derived(estado.comodos.filter((c) => c.ativo || c.id === base?.comodo_id));
  const linkRuim = $derived(link.trim() !== '' && linkValido(link) === null);
  const totalEstimado = $derived(estimado !== null && quantidade > 1 ? estimado * quantidade : null);

  async function salvar(e: SubmitEvent) {
    e.preventDefault();
    erro = '';
    if (!nome.trim()) return (erro = 'Dê um nome ao item.');
    if (comodoId === null) return (erro = 'Escolha um cômodo.');
    if (linkRuim) return (erro = 'Esse link não parece um endereço de site.');
    salvando = true;
    const dados = {
      comodo_id: comodoId,
      nome: nome.trim(),
      quantidade,
      prioridade,
      estimado_centavos: estimado,
      pago_centavos: pago,
      link: link.trim() || null,
      obs: obs.trim() || null,
      largura_cm: cm(largura),
      altura_cm: cm(altura),
      profundidade_cm: cm(profundidade),
      presente: presente ? 1 : 0,
      guardar_em: guardar || null,
    };
    try {
      let item = base ? await api.editarItem(base.id, dados) : await api.criarItem({ ...dados, chave });
      estado.guardar(item);
      if (fotoNova) item = await api.salvarFoto(item.id, fotoNova);
      else if (tirarFoto) item = await api.apagarFoto(item.id);
      estado.guardar(item);
      estado.avisar(base ? 'Item salvo.' : `“${item.nome}” entrou na lista.`);
      fechar();
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para salvar.';
    } finally {
      salvando = false;
    }
  }

  async function apagar() {
    if (!base) return;
    if (!confirmarApagar) return (confirmarApagar = true);
    salvando = true;
    try {
      await api.apagarItem(base.id);
      estado.tirar(base.id);
      estado.avisar(`“${base.nome}” foi apagado.`);
      fechar();
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para apagar.';
      salvando = false;
    }
  }

  async function desmarcar() {
    if (!base) return;
    await estado.desfazer(base);
    fechar();
  }

  // Quanto cada opção muda o total do cômodo, e como fica o orçamento.
  const orcamento = $derived(itemAtual ? (() => {
    const c = estado.comodo(itemAtual.comodo_id);
    return c ? orcamentoDo(c, estado.itens) : null;
  })() : null);
  const reserva = $derived(base ? estado.reservaDo(base.id) : undefined);

  async function tirarReserva() {
    if (!base) return;
    try {
      await api.tirarReserva(base.id);
      estado.reservas = estado.reservas.filter((r) => r.item_id !== base.id);
      estado.avisar('Reserva tirada. O item voltou a aparecer livre no link.');
    } catch (e) {
      estado.erro(e);
    }
  }

  // Lançar no Nossas Finanças um item que já estava comprado.
  let lancarAberto = $state(false);
  let lanc = $state<Lancamento>({ quem: null, forma: 'pix', cartao_id: null, parcelas: 1, categoria_id: null, data: '' });
  let lancPronto = $state(false);
  let lancando = $state(false);

  async function lancar() {
    if (!base || !lanc.quem || !pago) return;
    lancando = true;
    erro = '';
    try {
      const item = await api.lancarNasFinancas(base.id, {
        quem: lanc.quem, valor_centavos: pago, data: lanc.data, categoria_id: lanc.categoria_id,
        forma: lanc.forma, cartao_id: lanc.forma === 'credito' ? lanc.cartao_id : null,
        parcelas: lanc.forma === 'credito' ? lanc.parcelas : 1,
      });
      lembrarQuem(lanc.quem);
      estado.guardar(item);
      lancarAberto = false;
      estado.avisar('Lançado no Nossas Finanças.');
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para lançar.';
    } finally {
      lancando = false;
    }
  }

  const dataCompra = (iso: string) =>
    new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' });
</script>

{#if abertaOpcao && itemAtual}
  {#key abertaOpcao}
    <FormOpcao item={itemAtual} editar={abertaOpcao === 'nova' ? undefined : abertaOpcao} voltar={() => (abertaOpcao = null)} />
  {/key}
{/if}

<form onsubmit={salvar} novalidate hidden={!!abertaOpcao}>
  {#if !base}
    <CampoLink bind:link aoLer={lido} rotulo="Comece pelo link da loja" focar lerAoAbrir={!!linkInicial}
      dica="Colem o link: o app preenche nome, preço, foto e medidas e põe na lista de presentes. Ou preencham à mão." />
  {/if}

  <label class="campo">
    <span>Nome</span>
    <input class="entrada" bind:value={nome} maxlength="120" placeholder="Ex.: Jogo de talheres 24 peças" autocomplete="off" />
  </label>

  <CampoFoto bind:this={campoFoto} atual={base ? enderecoFoto(base) : null} bind:nova={fotoNova} bind:tirar={tirarFoto} {nome} />

  <fieldset>
    <legend>Cômodo</legend>
    <div class="opcoes">
      {#each opcoes as c (c.id)}
        <button type="button" class="chip" aria-pressed={comodoId === c.id} onclick={() => { comodoId = c.id; comodoEscolhido = true; }}>
          <Icone nome={c.icone} tamanho={16} /> {c.nome}
        </button>
      {/each}
    </div>
  </fieldset>

  <fieldset>
    <legend>Prioridade</legend>
    <div class="opcoes tres">
      {#each PRIORIDADES as p (p.valor)}
        <button type="button" class="chip prio" aria-pressed={prioridade === p.valor} onclick={() => (prioridade = p.valor)}>
          <strong>{p.nome}</strong><small>{p.dica}</small>
        </button>
      {/each}
    </div>
  </fieldset>

  <div class="dupla">
    <div class="campo">
      <span id="rot-qtd">Quantidade</span>
      <div class="passo" role="group" aria-labelledby="rot-qtd">
        <button type="button" onclick={() => (quantidade = Math.max(1, quantidade - 1))} disabled={quantidade <= 1} aria-label="Menos um">
          <Minus size={18} />
        </button>
        <input class="num" type="number" min="1" max="999" inputmode="numeric" bind:value={quantidade} aria-labelledby="rot-qtd"
          onblur={() => (quantidade = Math.min(999, Math.max(1, Math.round(Number(quantidade) || 1))))} />
        <button type="button" onclick={() => (quantidade = Math.min(999, quantidade + 1))} aria-label="Mais um">
          <Plus size={18} />
        </button>
      </div>
    </div>
    <CampoValor bind:valor={estimado} rotulo="Preço estimado (cada)"
      dica={totalEstimado !== null ? `Total: ${formatar(totalEstimado)}` : ''} />
  </div>

  {#if modulosDaArea.length}
    <label class="campo">
      <span>Onde guardar na maquete</span>
      <select class="entrada" bind:value={guardar}>
        <option value="">Automático{automatico ? `: ${automatico}` : ''}</option>
        {#each modulosDaArea as m (m.id)}<option value={m.id}>{m.nome}</option>{/each}
      </select>
    </label>
  {/if}

  <CampoMedidas bind:largura bind:altura bind:profundidade>
    {#if espaco?.planejado}
      <small class="espaco" class:maior={!espaco.planejado.cabe}>{espaco.planejado.texto}</small>
    {:else if espaco}
      <small class="espaco" class:maior={espaco.maior}>
        {#if espaco.maior}
          Maior que o espaço desenhado para o {espaco.nome} ({espaco.larg} × {espaco.fundo} cm, largura × fundo). Vejam na maquete se bate em algo{espaco.medido ? '.' : '; a planta é aproximada, então meçam antes de comprar (ou ponham as medidas do cômodo em Ajustes).'}
        {:else}
          Na maquete, vai no lugar do {espaco.nome}: espaço desenhado de {espaco.larg} × {espaco.fundo} cm (largura × fundo).
        {/if}
      </small>
    {/if}
  </CampoMedidas>

  {#if base}<CampoLink bind:link aoLer={lido} />{/if}

  {#if itemAtual && itemAtual.link && !itemAtual.comprado && link.trim() === itemAtual.link}
    <PrecoNaLoja tipo="item" id={itemAtual.id} conferidoEm={itemAtual.conferido_em} erroLeitura={itemAtual.conferido_erro}
      {estimado} usar={(c) => { estimado = c; estado.avisar('Preço estimado atualizado. Toque em Salvar para gravar.'); }} />
  {/if}

  {#if base}
    <section class="provador">
      <header>
        <h3><Shapes size={16} /> Opções para comparar</h3>
        <small>Guardem os candidatos (até 10) e provem cada um na maquete.</small>
      </header>
      {#if opcoesDoItem.length}
        <ul>
          {#each opcoesDoItem as o (o.id)}
            {@const foto = enderecoFotoOpcao(o)}
            {@const dif = itemAtual ? diferencaDaOpcao(itemAtual, o.preco_centavos) : null}
            <li>
              <button type="button" onclick={() => (abertaOpcao = o)}>
                <span class="mini">{#if foto}<img src={foto} alt="" />{/if}</span>
                <span class="o-nome">
                  {o.nome}
                  <small class="num">
                    {o.preco_centavos ? formatar(o.preco_centavos) : 'sem preço'}{#if o.largura_cm || o.profundidade_cm}{` · ${o.largura_cm ?? '—'} × ${o.profundidade_cm ?? '—'} cm`}{/if}
                  </small>
                  {#if dif !== null && dif !== 0}
                    <small class="dif" class:acima={orcamento !== null && orcamento.sobra_centavos - dif < 0}>
                      {dif > 0 ? '+' : '−'}{formatar(Math.abs(dif))} no cômodo{#if orcamento}{orcamento.sobra_centavos - dif < 0
                        ? ` · fica ${formatar(dif - orcamento.sobra_centavos)} acima do orçamento`
                        : ` · ainda sobra ${formatar(orcamento.sobra_centavos - dif)}`}{/if}
                    </small>
                  {/if}
                </span>
                {#if ativa === o.id}<span class="na-maquete"><Eye size={14} /> na maquete</span>{/if}
                <ChevronRight size={16} />
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      <button type="button" class="botao secundario" onclick={() => (abertaOpcao = 'nova')} disabled={opcoesDoItem.length >= 10}>
        <Plus size={16} /> Nova opção
      </button>
    </section>
  {:else}
    <p class="sem-opcoes">Depois de salvar, dá para guardar outras opções deste item e provar cada uma na maquete.</p>
  {/if}

  <section class="presente">
    <label class="interruptor">
      <input type="checkbox" bind:checked={presente} />
      <span><Gift size={16} aria-hidden="true" /> Pode ser presente</span>
    </label>
    <small>Aparece no link da lista de presentes (sem preço). Ver em Ajustes.</small>
    {#if reserva?.recebido_em}
      <p class="reserva">
        Presente de <strong>{reserva.nome}</strong>{#if reserva.recado}{` “${reserva.recado}”`}{/if}.
        {reserva.agradecido_em ? 'Vocês já agradeceram.' : 'Falta agradecer (lista em Ajustes).'}
      </p>
    {:else if reserva}
      <p class="reserva">
        <strong>{reserva.nome}</strong> disse que vai dar este.{#if reserva.recado}{` “${reserva.recado}”`}{/if}
        <button type="button" class="link" onclick={tirarReserva}>Tirar reserva</button>
      </p>
    {/if}
  </section>

  <label class="campo">
    <span>Observação</span>
    <textarea class="entrada" bind:value={obs} maxlength="500" placeholder="Cor, medida, modelo…"></textarea>
  </label>

  {#if base?.comprado}
    <section class="comprado">
      <p><strong>Comprado</strong>{#if base.comprado_em} em {dataCompra(base.comprado_em)}{/if}</p>
      <CampoValor bind:valor={pago} rotulo="Quanto pagaram (total)" />
      {#if itemAtual?.financas_id}
        <p class="lancado"><Check size={16} aria-hidden="true" /> Lançado no Nossas Finanças</p>
      {:else if !estado.financas}
        <!-- Ligação com o Nossas Finanças desligada. -->
      {:else if lancarAberto}
        <div class="lancar">
          <CamposFinancas bind:l={lanc} bind:pronto={lancPronto} />
          <button type="button" class="botao" onclick={lancar} disabled={lancando || !lancPronto || !pago}>
            {lancando ? 'Lançando…' : pago ? `Lançar ${formatar(pago)}` : 'Preencha quanto pagaram'}
          </button>
        </div>
      {:else}
        <button type="button" class="botao contorno" onclick={() => (lancarAberto = true)}>
          <Wallet size={18} /> Lançar no Nossas Finanças
        </button>
      {/if}
      <button type="button" class="botao secundario" onclick={desmarcar} disabled={salvando}>
        <Undo2 size={18} /> Desmarcar comprado
      </button>
    </section>
  {/if}

  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}

  <div class="acoes">
    <button class="botao bloco" type="submit" disabled={salvando}>{salvando ? 'Salvando…' : base ? 'Salvar' : 'Adicionar à lista'}</button>
    {#if base}
      <button type="button" class="botao perigo bloco" onclick={apagar} disabled={salvando}>
        <Trash size={18} /> {confirmarApagar ? 'Toque de novo para apagar' : 'Apagar item'}
      </button>
    {/if}
  </div>
</form>

<style>
  form { display: grid; gap: var(--esp-4); }
  form[hidden] { display: none; }
  fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: 6px; min-width: 0; }
  legend { font-size: var(--fs-200); color: var(--texto-2); font-weight: var(--fw-medium); padding: 0; margin-bottom: 6px; }
  .opcoes { display: flex; flex-wrap: wrap; gap: var(--esp-2); }
  .opcoes :global(svg) { flex: none; }
  .tres { display: grid; grid-template-columns: repeat(3, 1fr); }
  .prio { display: grid; justify-items: center; gap: 0; padding: var(--esp-2); min-height: 56px; white-space: normal; text-align: center; }
  .prio small { font-size: var(--fs-100); opacity: 0.85; font-weight: var(--fw-normal); }

  .dupla { display: grid; grid-template-columns: auto 1fr; gap: var(--esp-3); align-items: start; }
  .passo {
    display: flex;
    align-items: center;
    height: 48px;
    border: 1px solid var(--borda);
    border-radius: var(--r-1);
    background: var(--superficie);
  }
  .passo button { display: grid; place-items: center; width: 44px; height: 100%; border: 0; background: none; color: var(--marinho); }
  .passo button:disabled { color: var(--texto-3); opacity: 0.5; }
  .passo input {
    width: 3.5ch;
    border: 0;
    background: none;
    text-align: center;
    font-weight: var(--fw-semi);
    -moz-appearance: textfield;
    appearance: textfield;
  }
  .passo input::-webkit-inner-spin-button, .passo input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }

  .comprado { display: grid; gap: var(--esp-3); padding: var(--esp-4); border-radius: var(--r-2); background: var(--verde-suave); }
  .comprado p { color: var(--verde); }

  .erro { font-size: var(--fs-200); color: var(--vermelho); }
  .erro { padding: var(--esp-3); border-radius: var(--r-1); background: var(--vermelho-suave); }
  .espaco { font-size: var(--fs-100); color: var(--texto-3); }
  .espaco.maior { color: var(--vermelho); }
  .sem-opcoes { font-size: var(--fs-100); color: var(--texto-3); }
  .provador { display: grid; gap: var(--esp-2); padding: var(--esp-3); border-radius: var(--r-2); border: 1px solid var(--borda); background: var(--superficie-2); }
  .provador h3 { display: flex; align-items: center; gap: 6px; font-size: var(--fs-300); font-weight: var(--fw-semi); color: var(--marinho-forte); }
  .provador header small { font-size: var(--fs-100); color: var(--texto-3); }
  .provador ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  .provador li button {
    display: flex; align-items: center; gap: var(--esp-3); width: 100%; min-height: 52px; padding: 6px var(--esp-2);
    border: 1px solid var(--borda); border-radius: var(--r-1); background: var(--superficie); text-align: left; color: var(--texto);
  }
  .mini { flex: none; width: 40px; height: 40px; border-radius: 8px; background: var(--superficie-2); overflow: hidden; }
  .mini img { width: 100%; height: 100%; object-fit: contain; }
  .o-nome { flex: 1; min-width: 0; display: grid; font-size: var(--fs-200); font-weight: var(--fw-medium); }
  .o-nome small { font-size: var(--fs-100); color: var(--texto-3); font-weight: var(--fw-normal); }
  .na-maquete { display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-100); color: var(--dourado-texto); font-weight: var(--fw-semi); white-space: nowrap; }
  .provador > .botao { justify-self: start; min-height: 40px; }
  .dif { font-size: var(--fs-100); color: var(--texto-2); }
  .dif.acima { color: var(--vermelho); }
  .presente { display: grid; gap: 4px; }
  .presente > small { font-size: var(--fs-100); color: var(--texto-3); }
  .interruptor { display: inline-flex; align-items: center; gap: var(--esp-2); min-height: 44px; cursor: pointer; font-weight: var(--fw-medium); }
  .interruptor input { width: 20px; height: 20px; accent-color: var(--marinho); }
  .interruptor span { display: inline-flex; align-items: center; gap: 6px; }
  .reserva { font-size: var(--fs-200); padding: var(--esp-2) var(--esp-3); border-radius: var(--r-1); background: var(--dourado-suave); color: var(--dourado-texto); }
  .reserva .link { font-size: var(--fs-200); margin-left: var(--esp-2); }
  .lancado { display: inline-flex; align-items: center; gap: 6px; font-weight: var(--fw-semi); }
  .lancar { display: grid; gap: var(--esp-3); padding: var(--esp-3); border-radius: var(--r-1); background: var(--superficie); }
  .acoes { display: grid; gap: var(--esp-2); margin-top: var(--esp-2); }
</style>
