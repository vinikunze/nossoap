<script lang="ts">
  // Moldura da maquete 3D. Carrega o Three.js só aqui (import dinâmico) e
  // repassa a lista a cada mudança: marcar um item como comprado deixa o
  // móvel sólido na hora.
  import { onMount } from 'svelte';
  import { Plus, Minus, RotateCcw, X, Check, Move, RotateCw, Undo2, TriangleAlert, Shapes, Ruler, PencilRuler, Footprints } from '@lucide/svelte';
  import EditorPlanejados from './EditorPlanejados.svelte';
  import Passeio from './Passeio.svelte';
  import type { AreaId, Conflito, Ajuste } from '../../shared/planta';
  import { AREAS, area } from '../../shared/planta';
  import { encaixarTudo, sobrepostos, comProjeto, type ProjetoArea } from '../../shared/projeto';
  import { totais, orcamentoDo, diferencaDaOpcao } from '../../shared/resumo';
  import { estado } from './estado.svelte';
  import type { InfoArea, Medicao, ModuloAberto, ModuloEscolhido, MovelEscolhido, Planta } from './planta3d';
  import { nomeDaPrioridade, type Item } from '../../shared/tipos';
  import { formatar } from '../../shared/dinheiro';
  import { enderecoFotoOpcao } from './api';

  let { modo }: { modo: 'geral' | AreaId } = $props();

  let host: HTMLDivElement;
  let planta = $state.raw<Planta | null>(null);
  let situacao = $state<'carregando' | 'pronta' | 'sem3d'>('carregando');
  // Armário ou gaveta aberto na maquete: a lista do que vai dentro aparece embaixo.
  let moduloAberto = $state<ModuloAberto | null>(null);
  // Modo arrumar: arrastar e girar os móveis (só dentro de um cômodo).
  let arrumando = $state(false);
  let escolhido = $state<MovelEscolhido | null>(null);
  function alternarArrumar() {
    arrumando = !arrumando;
    if (arrumando) medindo = editando = false;
    planta?.arrumar(arrumando);
  }
  // Passeio em 1ª pessoa, em tela cheia (Passeio.svelte).
  let passeando = $state(false);
  // Editar os planejados: mudar, criar e apagar armários (EditorPlanejados).
  let editando = $state(false);
  let moduloEscolhido = $state<ModuloEscolhido | null>(null);
  let editor = $state<EditorPlanejados | undefined>();
  function alternarEditar() {
    editando = !editando;
    if (editando) medindo = arrumando = false;
    planta?.editar(editando);
  }
  // Fita métrica: tocar em dois pontos.
  let medindo = $state(false);
  let medicao = $state<Medicao>({ pontos: 0, cm: null });
  function alternarMedir() {
    medindo = !medindo;
    if (medindo) arrumando = editando = false;
    planta?.medir(medindo);
  }
  const emMetros = (cm: number) => (cm >= 100 ? `${(cm / 100).toFixed(2).replace('.', ',')} m` : `${cm} cm`);
  const comprados = $derived(moduloAberto ? moduloAberto.itens.filter((i) => i.comprado).length : 0);

  function abrirItem(id: number) {
    const atual = estado.itens.find((i) => i.id === id);
    if (atual) estado.gaveta = { tipo: 'editar', item: atual };
  }

  function novoAqui() {
    const c = moduloAberto && estado.comodos.find((x) => x.area === moduloAberto!.area && x.ativo);
    estado.gaveta = { tipo: 'novo', comodo_id: c?.id };
  }
  // Toque (celular) ou mouse: a explicação dos gestos muda.
  const toque = matchMedia('(pointer: coarse)').matches;
  // Com zoom, um dedo anda e dois giram (ver ajustarToque em planta3d.ts).
  let perto = $state(false);
  // A barra de cima (Medir, Planejados, Arrumar) fica por cima da maquete: a
  // vista se enquadra embaixo dela (8 px da margem + 8 de folga).
  let alturaBarra = $state(0);
  $effect(() => {
    planta?.reservarTopo(medindo || editando || arrumando ? alturaBarra + 16 : 0);
  });
  // Arrastar o chão: o que faz, conforme o zoom e o aparelho.
  const arrastarChao = $derived(
    perto ? (toque ? 'andar' : 'andar · botão direito gira') : toque ? 'girar' : 'girar · botão direito anda',
  );
  const dica = $derived(
    medindo
      ? `${toque ? 'Toque' : 'Clique'} na parede, no móvel ou no chão · arraste para ${arrastarChao}`
      : editando
      ? `Arraste um armário até a parede: ele encosta e emenda no vizinho · arraste o chão para ${arrastarChao}`
      : arrumando
      ? escolhido
        ? `Arraste para mudar de lugar${toque ? '' : ' · Esc solta'}`
        : `Arraste um móvel: perto da parede ele encosta e vira de costas para ela · arraste o chão para ${arrastarChao}`
      : (toque ? 'Toque' : 'Clique') +
      (modo === 'geral' ? ' num cômodo para entrar' : ' num armário, gaveta ou móvel para abrir') +
      (toque
        ? perto
          ? ' · um dedo anda · dois dedos giram e afastam'
          : ' · arraste de lado para girar · dois dedos aproximam e passeiam'
        : perto
          ? ' · arraste para andar · botão direito gira · Ctrl + rodinha aproxima'
          : ' · arraste para girar · botão direito anda · Ctrl + rodinha aproxima onde está o mouse'),
  );

  /** O item como a maquete deve mostrar: com a opção que está sendo provada no lugar dele. */
  function naMaquete(i: Item): Item {
    const o = i.opcao_ativa ? estado.opcoes.find((x) => x.id === i.opcao_ativa) : undefined;
    if (!o) return i;
    return {
      ...i, foto: o.foto, foto_url: enderecoFotoOpcao(o),
      largura_cm: o.largura_cm, altura_cm: o.altura_cm, profundidade_cm: o.profundidade_cm,
      estimado_centavos: o.preco_centavos ?? i.estimado_centavos,
    };
  }

  const infos = $derived<InfoArea[]>(
    AREAS.map((a) => {
      const c = estado.comodos.find((x) => x.area === a.id && x.ativo);
      const itens = c ? estado.itens.filter((i) => i.comodo_id === c.id).map(naMaquete) : [];
      return { id: a.id, rotulo: c?.nome ?? a.nome, progresso: totais(itens).progresso, itens, temComodo: !!c };
    }),
  );

  // Provador: itens deste cômodo que têm opções para comparar.
  const provador = $derived(
    modo === 'geral'
      ? []
      : (infos.find((x) => x.id === modo)?.itens ?? [])
          .filter((i) => !i.comprado)
          .map((i) => ({ item: estado.itens.find((x) => x.id === i.id)!, opcoes: estado.opcoesDo(i.id) }))
          .filter((x) => x.item && x.opcoes.length),
  );

  // "Não cabe": o que a maquete achou (só os do cômodo, fora da vista geral).
  let avisos = $state<Conflito[]>([]);
  let ajustes = $state<Ajuste[]>([]);
  const avisosDoEscolhido = $derived(escolhido ? avisos.filter((a) => a.id === escolhido!.chave) : []);

  // Armário entrando em outro (projeto salvo antes da regra de não invadir):
  // o botão "Encaixar tudo" fica no próprio quadro dos avisos, o primeiro que
  // aparece embaixo da maquete (Vini, 08/12/2026: "aonde está?").
  const invasoes = $derived.by(() => {
    if (modo === 'geral') return 0;
    const p = estado.projeto[modo];
    const a = area(modo);
    return p && a ? sobrepostos(comProjeto(a, $state.snapshot(p) as ProjetoArea)).length : 0;
  });
  let antesDoEncaixe = $state<{ modo: AreaId; projeto: ProjetoArea } | null>(null);
  async function encaixarOsArmarios() {
    if (modo === 'geral') return;
    const a = area(modo);
    const p = estado.projeto[modo];
    if (!a || !p) return;
    const antes = $state.snapshot(p) as ProjetoArea;
    const r = encaixarTudo(a, antes, planta?.obstaculos([]) ?? []);
    if (!r.mudaram) {
      estado.avisar('Não achei como encaixar sem invadir. Arrastem nos Planejados.', { erro: true });
      return;
    }
    antesDoEncaixe = { modo, projeto: antes };
    await estado.salvarProjeto(modo, r.projeto);
    estado.avisar('Pronto: nenhum armário entra em outro, e os da quina viraram armário de quina.');
  }
  async function desfazerEncaixe() {
    if (!antesDoEncaixe) return;
    const { modo: m, projeto } = antesDoEncaixe;
    antesDoEncaixe = null;
    await estado.salvarProjeto(m, projeto);
  }
  // Mudou de cômodo: o desfazer era do outro.
  $effect(() => {
    if (antesDoEncaixe && antesDoEncaixe.modo !== modo) antesDoEncaixe = null;
  });

  function temWebGL(): boolean {
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  }

  onMount(() => {
    let cancelado = false;
    if (!temWebGL()) {
      situacao = 'sem3d';
      return;
    }
    import('./planta3d')
      .then(({ criarPlanta }) => {
        if (cancelado) return;
        planta = criarPlanta(host, {
          modo,
          areas: $state.snapshot(infos) as InfoArea[],
          aoEscolherArea: (id) => {
            const c = estado.comodos.find((x) => x.area === id && x.ativo);
            if (c) location.hash = `comodo/${c.id}`;
          },
          aoEscolherItem: (item) => abrirItem(item.id),
          aoAbrirModulo: (m) => (moduloAberto = m),
          layout: $state.snapshot(estado.layout),
          aoMoverMovel: (l) => estado.moverMovel(l),
          aoVoltarMovel: (chave) => estado.voltarMovel(chave),
          aoSelecionar: (m) => (escolhido = m),
          aoAvisos: (a) => (avisos = a),
          aoAjustes: (a) => (ajustes = a),
          aoMedir: (m) => (medicao = m),
          aoAproximar: (v) => (perto = v),
          projeto: $state.snapshot(estado.projeto),
          aoEscolherModulo: (m) => (moduloEscolhido = m),
          aoMoverModulos: (_, ids, frente, ret) => editor?.mover(ids, frente, ret),
        });
        situacao = 'pronta';
      })
      .catch(() => (situacao = 'sem3d'));
    return () => {
      cancelado = true;
      planta?.destruir();
      planta = null;
    };
  });

  // Mudou a lista: redesenha os móveis.
  $effect(() => {
    const dados = $state.snapshot(infos) as InfoArea[];
    const layout = $state.snapshot(estado.layout);
    const projeto = $state.snapshot(estado.projeto);
    if (situacao === 'pronta') planta?.atualizar(dados, layout, projeto);
  });
</script>

<div class="planta" class:geral={modo === 'geral'}>
  <div class="palco" bind:this={host}></div>
  {#if situacao === 'carregando'}
    <p class="aviso3d">Montando a maquete…</p>
  {:else if situacao === 'sem3d'}
    <p class="aviso3d">Este aparelho não conseguiu desenhar em 3D. A lista funciona normalmente.</p>
  {/if}
  {#if situacao === 'pronta' && !arrumando && !editando && !medindo}
    <button class="passear" onclick={() => (passeando = true)}><Footprints size={16} /> Passear por dentro</button>
  {/if}
  {#if passeando}
    <Passeio {infos} inicio={modo === 'geral' ? undefined : modo} aoFechar={() => (passeando = false)} />
  {/if}
  {#if moduloAberto && !arrumando}
    <!-- Sair da gaveta: sempre à vista, em cima da maquete. Tocar no chão ou Esc também fecha. -->
    <button class="sair3d" onclick={() => planta?.fecharModulo()}><X size={16} /> Fechar {moduloAberto.nome.toLowerCase()}</button>
  {/if}
  {#if medindo}
    <div class="arrumar3d" role="group" aria-label="Fita métrica" bind:offsetHeight={alturaBarra} aria-live="polite">
      {#if medicao.cm !== null}
        <strong class="num">{emMetros(medicao.cm)}</strong>
        <span>Toque de novo para outra medida</span>
      {:else}
        <span>{medicao.pontos === 1 ? 'Agora o segundo ponto' : 'Toque no primeiro ponto'}</span>
      {/if}
      <button class="pronto" onclick={alternarMedir}><Check size={16} /> Pronto</button>
    </div>
  {:else if editando}
    <div class="arrumar3d" role="group" aria-label="Editar os planejados" bind:offsetHeight={alturaBarra}>
      {#if moduloEscolhido}
        <strong title={moduloEscolhido.modulo.nome}>{moduloEscolhido.modulo.nome}</strong>
        <span class="so-largo">{moduloEscolhido.modulo.quina ? 'para mudar de lugar, separem a quina' : 'arraste para mudar de lugar'}</span>
      {:else}
        <span>{toque ? 'Toque' : 'Clique'} num armário para editar</span>
      {/if}
      <button class="pronto" onclick={alternarEditar}><Check size={16} /> Pronto</button>
    </div>
  {:else if arrumando}
    <div class="arrumar3d" role="group" aria-label="Arrumar os móveis" bind:offsetHeight={alturaBarra}>
      {#if escolhido}
        <strong title={escolhido.nome}>{escolhido.nome}</strong>
        {#if avisosDoEscolhido.length}
          <em class="aviso-escolhido"><TriangleAlert size={14} /> {avisosDoEscolhido.map((a) => a.texto.replace(escolhido!.nome + ' ', '')).join(' · ')}</em>
        {/if}
        <button onclick={() => planta?.girarEscolhido()}><RotateCw size={16} /> Girar</button>
        {#if escolhido.movido}
          <button onclick={() => planta?.voltarEscolhido()}><Undo2 size={16} /> Lugar original</button>
        {/if}
      {:else}
        <span>Toque num móvel para escolher</span>
      {/if}
      <button class="pronto" onclick={alternarArrumar}><Check size={16} /> Pronto</button>
    </div>
  {:else if situacao === 'pronta'}
    <div class="legenda" aria-hidden="true">
      <span><i class="solido"></i> comprado</span>
      <span><i class="vazado"></i> falta comprar</span>
      <span><i class="argila"></i> decoração</span>
    </div>
  {/if}
  <!-- Botões à esquerda: no celular, o botão + (novo item) fica no canto direito da tela. -->
  <div class="barra3d">
    {#if situacao === 'pronta'}
      <div class="botoes3d">
        <button class="zoom" onclick={() => planta?.aproximar(1.25)} aria-label="Afastar a maquete"><Minus size={18} /></button>
        <button class="zoom" onclick={() => planta?.aproximar(0.8)} aria-label="Aproximar a maquete"><Plus size={18} /></button>
        <button onclick={() => planta?.recentrar()} aria-label="Voltar para a vista inicial"><RotateCcw size={17} /></button>
        {#if modo !== 'geral'}
          <button class="arrumar" onclick={alternarArrumar} aria-pressed={arrumando}><Move size={17} /> {arrumando ? 'Arrumando' : 'Arrumar'}</button>
          <button class="arrumar" onclick={alternarEditar} aria-pressed={editando}><PencilRuler size={17} /> Planejados</button>
        {/if}
        <button class="arrumar medir" class:so-icone={modo !== 'geral'} onclick={alternarMedir} aria-pressed={medindo} aria-label="Fita métrica" title="Fita métrica"><Ruler size={17} /><span class="rot">Medir</span></button>
      </div>
    {/if}
    <p class="como">{situacao === 'pronta' ? dica : ''}</p>
  </div>
  {#if avisos.length && situacao === 'pronta'}
    <section class="avisos3d" aria-live="polite">
      <h3><TriangleAlert size={16} /> {avisos.length === 1 ? 'Um aviso' : `${avisos.length} avisos`} de espaço</h3>
      <ul>
        {#each avisos as a (a.id + a.tipo + a.texto)}<li>{a.texto}.</li>{/each}
      </ul>
      {#if invasoes}
        <div class="encaixar">
          <p>{invasoes === 1 ? 'Um armário está entrando' : `${invasoes} armários estão entrando`} em outro. Um toque encaixa todos: cada um vai para o vão livre do lado (ou encolhe para caber), e os da quina viram armário de quina.</p>
          <button onclick={encaixarOsArmarios}>Encaixar tudo</button>
        </div>
      {/if}
      <small>
        Marcado em vermelho no chão da maquete.
        {modo !== 'geral' && (estado.medidas?.[modo]?.largura_cm || estado.medidas?.[modo]?.fundo_cm)
          ? 'Usando as medidas que vocês tiraram do cômodo.'
          : 'A planta é aproximada: na dúvida, meçam (dá para pôr as medidas reais em Ajustes).'}
      </small>
    </section>
  {/if}
  {#if antesDoEncaixe && !invasoes && situacao === 'pronta'}
    <section class="encaixado" aria-live="polite">
      <p><Check size={16} /> Armários encaixados: nenhum entra em outro.</p>
      <button onclick={desfazerEncaixe}><Undo2 size={16} /> Desfazer</button>
    </section>
  {/if}
  {#if editando && modo !== 'geral' && situacao === 'pronta'}
    <EditorPlanejados bind:this={editor} {modo} escolhido={moduloEscolhido} {planta} />
  {/if}
  {#if ajustes.length && situacao === 'pronta'}
    <section class="ajustes3d" aria-live="polite">
      <h3><Ruler size={16} /> Planejados ajustados aos eletros de vocês</h3>
      <ul>
        {#each ajustes as a (a.nome)}
          <li><span>{a.nome[0].toUpperCase() + a.nome.slice(1)}</span> <span class="num">{a.de_cm} → {a.para_cm} cm</span></li>
        {/each}
      </ul>
      <small>As paredes, a ordem dos móveis e a pia ficam como no projeto. Levem estas medidas para o marceneiro conferir.</small>
    </section>
  {/if}
  {#if provador.length && situacao === 'pronta'}
    <section class="provador3d">
      <h3><Shapes size={16} /> Provador</h3>
      {#each provador as { item, opcoes } (item.id)}
        {@const c = estado.comodo(item.comodo_id)}
        {@const orc = c ? orcamentoDo(c, estado.itens) : null}
        {@const provada = opcoes.find((o) => o.id === item.opcao_ativa)}
        {@const difAtiva = provada ? diferencaDaOpcao(item, provada.preco_centavos) : null}
        <div class="provar" role="group" aria-label="Opções de {item.nome}">
          <button class="qual" onclick={() => abrirItem(item.id)}>{item.nome}</button>
          <div class="fichas">
            <button aria-pressed={!item.opcao_ativa} onclick={() => estado.provar(item, null)}>
              Atual{#if item.estimado_centavos}<small class="num">{formatar(item.estimado_centavos)}</small>{/if}
            </button>
            {#each opcoes as o (o.id)}
              {@const dif = diferencaDaOpcao(item, o.preco_centavos)}
              <button aria-pressed={item.opcao_ativa === o.id} onclick={() => estado.provar(item, o.id)} title={o.nome}>
                <span class="o">{o.nome}</span>{#if o.preco_centavos}<small class="num">{formatar(o.preco_centavos)}</small>{/if}{#if dif}<small class="num dif">{`${dif > 0 ? '+' : '−'}${formatar(Math.abs(dif))} no cômodo`}</small>{/if}
              </button>
            {/each}
          </div>
          {#if provada && difAtiva !== null && c}
            <small class="efeito" class:acima={orc !== null && orc.sobra_centavos - difAtiva < 0}>
              {#if orc}
                {orc.sobra_centavos - difAtiva < 0
                  ? `Escolhendo “${provada.nome}”, ${c.nome} fica ${formatar(difAtiva - orc.sobra_centavos)} acima do orçamento.`
                  : `Escolhendo “${provada.nome}”, ${c.nome} ainda tem ${formatar(orc.sobra_centavos - difAtiva)} de folga no orçamento.`}
              {:else if difAtiva !== 0}
                Escolhendo “{provada.nome}”, {c.nome} fica {formatar(Math.abs(difAtiva))} {difAtiva > 0 ? 'mais cara' : 'mais barata'}. Definam um orçamento no cômodo para ver se cabe.
              {/if}
            </small>
          {/if}
        </div>
      {/each}
    </section>
  {/if}
  {#if moduloAberto}
    <section class="dentro" aria-live="polite">
      <header>
        <div>
          <h3>{moduloAberto.nome}</h3>
          <p class="num">
            {moduloAberto.itens.length === 0
              ? 'Vazio por enquanto'
              : `${moduloAberto.itens.length} ${moduloAberto.itens.length === 1 ? 'item' : 'itens'} · ${comprados} ${comprados === 1 ? 'comprado' : 'comprados'}`}
          </p>
        </div>
        <button class="fechar" onclick={() => planta?.fecharModulo()} aria-label="Fechar {moduloAberto.nome}"><X size={18} /></button>
      </header>
      {#if moduloAberto.itens.length}
        <ul>
          {#each moduloAberto.itens as item (item.id)}
            <li>
              <button onclick={() => abrirItem(item.id)}>
                <span class="marca" class:ok={item.comprado}>{#if item.comprado}<Check size={14} strokeWidth={3} />{/if}</span>
                <span class="nome-item">{#if item.quantidade > 1}<b class="num">{item.quantidade}×&nbsp;</b>{/if}{item.nome}</span>
                <span class="estado">{item.comprado ? 'comprado' : nomeDaPrioridade(item.prioridade)}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      <button class="link" onclick={novoAqui}>+ Adicionar item neste cômodo</button>
    </section>
  {/if}
</div>

<style>
  .planta {
    position: relative;
    border-radius: var(--r-3);
    border: 1px solid var(--borda);
    background:
      radial-gradient(ellipse at 50% 40%, #ffffff 0%, #f3f0e8 70%, #ebe7dd 100%);
    overflow: hidden;
    box-shadow: var(--sombra);
  }
  .palco {
    position: relative;
    height: clamp(260px, 42vh, 420px);
    overflow: hidden;
    /* Segurar o dedo na maquete não abre menu nem seleciona texto. */
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
  .geral .palco { height: clamp(300px, 52vh, 520px); }
  @media (max-width: 700px) { .geral .palco { height: clamp(380px, 62vh, 560px); } }
  .aviso3d {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    padding: var(--esp-5);
    text-align: center;
    color: var(--texto-3);
    font-size: var(--fs-300);
  }
  .legenda {
    position: absolute;
    top: var(--esp-3);
    left: var(--esp-3);
    display: flex;
    gap: var(--esp-3);
    padding: 6px 10px;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.85);
    font-size: var(--fs-100);
    color: var(--texto-2);
    pointer-events: none;
  }
  .legenda span { display: inline-flex; align-items: center; gap: 6px; }
  .legenda i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; }
  .legenda .solido { background: var(--dourado); }
  .legenda .vazado { background: rgb(27 45 85 / 0.16); border: 1.5px solid var(--dourado-barra); }
  .legenda .argila { background: #e6e1d6; border: 1px solid #c9c3b6; }

  /* Botão grande para sair da gaveta, em cima da maquete. */
  .sair3d {
    position: absolute;
    top: var(--esp-3);
    left: 50%;
    transform: translateX(-50%);
    z-index: 3;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: calc(100% - 2 * var(--esp-3));
    min-height: 40px;
    padding: 0 var(--esp-4);
    border: 0;
    border-radius: 999px;
    background: var(--marinho);
    color: #fff;
    font-size: var(--fs-200);
    font-weight: var(--fw-semi);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    box-shadow: 0 6px 18px rgb(20 33 61 / 0.3);
    animation: descer 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .sair3d :global(svg) { color: var(--dourado-claro); flex: none; }
  @keyframes descer { from { opacity: 0; transform: translate(-50%, -8px); } }

  /* Faixa do modo arrumar, em cima da maquete. */
  .arrumar3d {
    position: absolute;
    top: var(--esp-2);
    left: var(--esp-2);
    right: var(--esp-2);
    z-index: 3;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--esp-2);
    padding: 6px 6px 6px var(--esp-3);
    border-radius: 16px;
    background: rgb(255 255 255 / 0.94);
    border: 1px solid var(--dourado-barra);
    box-shadow: 0 6px 18px rgb(20 33 61 / 0.15);
    font-size: var(--fs-200);
  }
  .arrumar3d strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--marinho-forte); }
  .arrumar3d span { flex: 1; color: var(--texto-3); }
  .arrumar3d button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 36px;
    padding: 0 var(--esp-3);
    border: 1px solid var(--borda);
    border-radius: 999px;
    background: var(--superficie);
    color: var(--marinho);
    font-size: var(--fs-200);
    font-weight: var(--fw-semi);
  }
  .arrumar3d .pronto { background: var(--marinho); border-color: var(--marinho); color: #fff; }
  .arrumar3d .pronto :global(svg) { color: var(--dourado-claro); }
  .botoes3d .arrumar { width: auto; padding: 0 var(--esp-3); gap: 6px; display: inline-flex; font-size: var(--fs-200); font-weight: var(--fw-semi); }
  /* No cômodo, ao lado do Arrumar, o celular estreito não tem espaço para o texto. */
  /* No celular estreito, os botões de zoom saem (os dois dedos fazem isso) para caber Planejados. */
  @media (max-width: 420px) and (pointer: coarse) { .botoes3d .zoom { display: none; } }
  @media (max-width: 420px) { .arrumar3d .so-largo { display: none; } }
  @media (max-width: 420px) {
    .botoes3d .medir.so-icone { width: 40px; padding: 0; justify-content: center; }
    .botoes3d .medir.so-icone .rot { display: none; }
  }
  .botoes3d .arrumar[aria-pressed='true'] { background: var(--marinho); border-color: var(--marinho); color: #fff; }

  .aviso-escolhido { flex-basis: 100%; order: 5; display: flex; align-items: center; gap: 4px; font-style: normal; font-size: var(--fs-100); color: var(--vermelho); }
  .aviso-escolhido :global(svg) { flex: none; }

  /* Avisos de espaço e provador, embaixo da maquete. */
  .avisos3d, .provador3d { border-top: 1px solid var(--borda); background: var(--superficie); padding: var(--esp-3) var(--esp-4); display: grid; gap: var(--esp-2); }
  .avisos3d { background: var(--vermelho-suave); }
  .encaixar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--esp-2) var(--esp-3); padding: var(--esp-2) 0; }
  .encaixar p { flex: 1 1 240px; font-size: var(--fs-200); color: var(--texto); }
  .encaixar button { min-height: 44px; padding: 0 var(--esp-4); border: 0; border-radius: 999px; background: var(--marinho); color: #fff; font-size: var(--fs-200); font-weight: var(--fw-semi); }
  .encaixado { border-top: 1px solid var(--borda); background: var(--superficie); padding: var(--esp-3) var(--esp-4); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--esp-2); }
  .encaixado p { display: flex; align-items: center; gap: 6px; font-size: var(--fs-200); color: var(--texto-2); }
  .encaixado button { display: inline-flex; align-items: center; gap: 4px; min-height: 40px; padding: 0 var(--esp-3); border: 1px solid var(--borda); border-radius: 999px; background: var(--superficie); color: var(--marinho); font-size: var(--fs-200); font-weight: var(--fw-semi); }
  .ajustes3d { border-top: 1px solid var(--borda); background: var(--dourado-suave); padding: var(--esp-3) var(--esp-4); display: grid; gap: var(--esp-2); }
  .ajustes3d h3 { display: flex; align-items: center; gap: 6px; font-size: var(--fs-300); font-weight: var(--fw-semi); }
  .ajustes3d ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 2px; font-size: var(--fs-200); }
  .ajustes3d li { display: flex; justify-content: space-between; gap: var(--esp-3); }
  .ajustes3d small { font-size: var(--fs-100); color: var(--texto-2); }
  .avisos3d h3, .provador3d h3 { display: flex; align-items: center; gap: 6px; font-size: var(--fs-300); font-weight: var(--fw-semi); }
  .avisos3d h3 { color: var(--vermelho); }
  .provador3d h3 { color: var(--marinho-forte); }
  .avisos3d ul { margin: 0; padding-left: 1.2em; font-size: var(--fs-200); color: var(--texto); display: grid; gap: 2px; }
  .avisos3d small { font-size: var(--fs-100); color: var(--texto-2); }
  .provar { display: grid; gap: 6px; }
  .qual { justify-self: start; border: 0; background: none; padding: 0; font-size: var(--fs-200); color: var(--texto-2); font-weight: var(--fw-medium); text-decoration: underline; text-decoration-color: var(--borda); text-underline-offset: 3px; }
  .fichas { display: flex; gap: var(--esp-2); overflow-x: auto; padding-bottom: 2px; scrollbar-width: thin; }
  .fichas button {
    flex: none; display: grid; justify-items: start; gap: 0; max-width: 180px; min-height: 44px; padding: 4px var(--esp-3);
    border: 1px solid var(--borda); border-radius: var(--r-1); background: var(--superficie); color: var(--marinho);
    font-size: var(--fs-200); font-weight: var(--fw-semi); text-align: left;
  }
  .fichas .o { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fichas small { font-size: var(--fs-100); color: var(--texto-3); font-weight: var(--fw-normal); }
  .fichas button[aria-pressed='true'] { background: var(--marinho); border-color: var(--marinho); color: #fff; }
  .fichas button[aria-pressed='true'] small { color: var(--dourado-claro); }
  .fichas small { white-space: nowrap; }
  .efeito { font-size: var(--fs-200); color: var(--verde); font-weight: var(--fw-medium); }
  .efeito.acima { color: var(--vermelho); }

  /* O que tem dentro do armário ou gaveta aberto. */
  .dentro { border-top: 1px solid var(--borda); background: var(--superficie); padding: var(--esp-3) var(--esp-4) var(--esp-4); display: grid; gap: var(--esp-2); }
  .dentro header { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--esp-3); }
  .dentro h3 { font-size: var(--fs-400); font-weight: var(--fw-semi); }
  .dentro header p { font-size: var(--fs-200); color: var(--texto-3); }
  .dentro .fechar { display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 50%; background: var(--superficie-2); color: var(--texto-2); flex: none; }
  .dentro ul { list-style: none; margin: 0; padding: 0; display: grid; }
  .dentro li + li { border-top: 1px solid var(--borda); }
  .dentro li button { display: flex; align-items: center; gap: var(--esp-3); width: 100%; min-height: 44px; border: 0; background: none; text-align: left; padding: var(--esp-1) 0; }
  .marca { flex: none; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--texto-3); color: #fff; }
  .marca.ok { background: var(--verde); border-color: var(--verde); }
  .nome-item { flex: 1; font-size: var(--fs-300); }
  .nome-item b { color: var(--dourado-texto); }
  .estado { font-size: var(--fs-100); color: var(--texto-3); white-space: nowrap; }
  .dentro .link { justify-self: start; }
  /* Faixa embaixo da maquete: a explicação dos gestos e os botões de zoom.
     Fica fora da área do 3D para nunca cobrir o desenho. */
  .barra3d {
    display: flex;
    align-items: center;
    gap: var(--esp-3);
    min-height: 52px;
    padding: var(--esp-1) var(--esp-4) var(--esp-1) var(--esp-2);
    border-top: 1px solid var(--borda);
    background: rgb(255 255 255 / 0.7);
  }
  /* No celular, a explicação desce para a linha de baixo em vez de virar uma coluna estreita. */
  .barra3d { flex-wrap: wrap; row-gap: 0; }
  .como { flex: 1 1 200px; font-size: var(--fs-100); color: var(--texto-3); line-height: 1.35; }
  .botoes3d { display: flex; gap: var(--esp-1); flex: none; }
  .botoes3d button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 1px solid var(--borda);
    border-radius: var(--r-1);
    background: var(--superficie);
    color: var(--marinho);
  }
  .botoes3d button:hover { background: var(--superficie-2); }
  .botoes3d button:active { transform: scale(0.95); }

  /* Elementos criados pelo planta3d.ts. */
  .palco :global(.fita3d) {
    position: absolute;
    left: 0;
    top: 0;
    z-index: 2;
    padding: 3px 9px;
    border-radius: 999px;
    background: var(--marinho);
    color: var(--dourado-claro);
    font-size: var(--fs-200);
    font-weight: var(--fw-bold);
    white-space: nowrap;
    pointer-events: none;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
  }
  .palco :global(.rotulos3d) { position: absolute; inset: 0; pointer-events: none; }
  .palco :global(.rotulo3d) {
    position: absolute;
    top: 0;
    left: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: 0;
    border-radius: 999px;
    background: var(--marinho);
    color: #fff;
    font-size: var(--fs-100);
    white-space: nowrap;
    max-width: 150px;
    box-shadow: 0 4px 12px rgb(20 33 61 / 0.25);
    pointer-events: auto;
    transition: background var(--mov);
  }
  .palco :global(.rotulo3d strong) { overflow: hidden; text-overflow: ellipsis; font-weight: var(--fw-semi); }
  .palco :global(.rotulo3d span) { color: var(--dourado-claro); font-weight: var(--fw-bold); }
  .palco :global(.rotulo3d:hover:not(:disabled)) { background: var(--marinho-forte); }
  /* No toque, o nome do cômodo deixa o dedo passar para a maquete: um dedo da
     pinça que caía nele não chegava, e o zoom virava giro (08/12/2026). Tocar
     no cômodo continua entrando nele, pelo toque no chão. */
  @media (pointer: coarse) {
    .palco :global(.rotulo3d) { pointer-events: none; }
  }
  .palco :global(.rotulo3d.entrada3d) { background: var(--dourado-claro); color: var(--marinho-forte); font-weight: var(--fw-bold); pointer-events: none; }
    .palco :global(.rotulo3d:disabled) { background: rgb(255 255 255 / 0.9); color: var(--texto-3); box-shadow: none; cursor: default; }
  .passear {
    position: absolute;
    right: var(--esp-3);
    top: calc(clamp(260px, 42vh, 420px) - 52px);
    z-index: 3;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 40px;
    padding: 0 var(--esp-3);
    border-radius: 999px;
    border: 1px solid var(--marinho);
    background: var(--marinho);
    color: #fff;
    font-size: var(--fs-200);
    font-weight: var(--fw-semi);
    box-shadow: 0 6px 18px rgb(20 33 61 / 0.2);
  }
  .passear :global(svg) { color: var(--dourado-claro); }
  .geral .passear { top: calc(clamp(300px, 52vh, 520px) - 52px); }
  @media (max-width: 700px) { .geral .passear { top: calc(clamp(380px, 62vh, 560px) - 52px); } }
  .palco :global(.dica3d) {
    position: absolute;
    top: 0;
    left: 0;
    max-width: 240px;
    padding: 6px 10px;
    border-radius: var(--r-1);
    background: var(--marinho-forte);
    color: #fff;
    font-size: var(--fs-200);
    pointer-events: none;
    z-index: 2;
  }
</style>
