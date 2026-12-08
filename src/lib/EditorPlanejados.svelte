<script lang="ts">
  // Editor dos planejados (pedido do Vini em 08/12/2026: "mudar armário,
  // adicionar alguma coisinha, um armário novo, de um jeito mais simples").
  // Fica embaixo da maquete no modo "Planejados". As contas estão em
  // shared/projeto.ts; aqui só a tela. Cada mexida grava na hora e dá para
  // desfazer.
  import { tick } from 'svelte';
  import { ArrowLeft, ArrowRight, Copy, RotateCw, Trash2, Undo2, X, Plus, LogOut, RotateCcw } from '@lucide/svelte';
  import { area, type Area, type AreaId, type Frente, type Ret, type TipoModulo } from '../../shared/planta';
  import {
    comecarProjeto, editar, apagar, girar, duplicar, adicionar, porNoLugar, medidasDe, andar as andarColuna,
    ehPeca, pecasTiradas, porDeVolta, formarQuina, separarQuina, encaixarTudo, sobrepostos, comProjeto, MODELOS_NOVOS, type ProjetoArea, type ModeloNovo, type Mudanca,
  } from '../../shared/projeto';
  import { estado } from './estado.svelte';
  import type { ModuloEscolhido, Planta } from './planta3d';

  let { modo, escolhido, planta }: { modo: AreaId; escolhido: ModuloEscolhido | null; planta: Planta | null } = $props();

  // Para desfazer (só nesta visita à tela).
  let historico = $state<(ProjetoArea | null)[]>([]);
  const desenhado = $derived(!!estado.projeto[modo]);
  const nomeComodo = $derived((estado.comodos.find((c) => c.area === modo && c.ativo)?.nome ?? area(modo)?.nome ?? '').toLowerCase());

  /** O cômodo como está agora: o projeto de vocês ou, na primeira mexida, a tela congelada. */
  function atual(): ProjetoArea | null {
    const p = estado.projeto[modo];
    if (p) return $state.snapshot(p) as ProjetoArea;
    const a = planta?.areaNaTela(modo);
    return a ? comecarProjeto(a) : null;
  }

  async function mudar(f: (a: Area, p: ProjetoArea) => ProjetoArea, escolher?: string | null | (() => string | null)) {
    const a = area(modo);
    const p = atual();
    if (!a || !p) return;
    historico = [...historico.slice(-29), estado.projeto[modo] ? ($state.snapshot(estado.projeto[modo]) as ProjetoArea) : null];
    const salvo = estado.salvarProjeto(modo, f(a, p));
    // A maquete redesenha no próximo quadro; aí escolhe o armário novo.
    await tick();
    if (escolher !== undefined) planta?.escolherModulo(typeof escolher === 'function' ? escolher() : escolher);
    await salvo;
  }

  async function desfazer() {
    const antes = historico.at(-1);
    if (antes === undefined) return;
    historico = historico.slice(0, -1);
    const id = escolhido?.modulo.id ?? null;
    estado.salvarProjeto(modo, antes);
    await tick();
    planta?.escolherModulo(id);
  }

  /** A maquete soltou a coluna arrastada num lugar novo. */
  // Se encostou num vizinho da outra parede, na quina, os dois viram um
  // armário de quina (formarQuina) e ele fica escolhido.
  export function mover(ids: string[], frente: Frente, ret: Ret) {
    let escolher = ids.includes(id) ? id : ids[0];
    let formou = false;
    mudar((a, p) => {
      const q = formarQuina(a, porNoLugar(a, p, ids, frente, ret), ids);
      if (q.id) {
        escolher = q.id;
        formou = true;
      }
      return q.projeto;
    }, () => escolher).then(() => {
      if (formou) estado.avisar('Os dois viraram um armário de quina. Dá para separar de novo.');
    });
  }

  function voltarAoOriginal() {
    if (!confirm(`Voltar ${nomeComodo} ao projeto original? Os armários que vocês mudaram ou criaram aqui somem (dá para desfazer enquanto estiverem nesta tela).`)) return;
    historico = [...historico, $state.snapshot(estado.projeto[modo]) as ProjetoArea];
    estado.salvarProjeto(modo, null);
  }

  // ---------- o armário escolhido ----------

  const m = $derived(escolhido?.modulo);
  const id = $derived(m?.id ?? '');
  let campos = $state({ nome: '', largura: 0, profundidade: 0, altura: 0, chao: 0, prateleiras: 0 });
  // Escolheu outro armário (ou o mesmo mudou): os campos mostram o que está na maquete.
  $effect(() => {
    if (!m) return;
    campos = { nome: m.nome, ...medidasDe(m), prateleiras: m.prateleiras ?? 0 };
  });

  const LIMITES = { largura: [10, 400], profundidade: [10, 120], altura: [5, 280], chao: [0, 270], prateleiras: [0, 8] } as const;
  function numero(campo: keyof typeof LIMITES) {
    const v = Math.round(Number(campos[campo]));
    const [min, max] = LIMITES[campo];
    if (!Number.isFinite(v) || v < min || v > max) {
      estado.avisar(`Use de ${min} a ${max}${campo === 'prateleiras' ? '' : ' cm'}.`, { erro: true });
      if (m) campos = { nome: campos.nome, ...medidasDe(m), prateleiras: m.prateleiras ?? 0 };
      return;
    }
    mexer({ [campo]: v });
  }
  /** Geladeira, forno, máquina: os armários não entram neles. */
  const eletros = (ids: string[] = [id]) => planta?.obstaculos(ids) ?? [];
  const mexer = (mud: Mudanca) => mudar((a, p) => editar(a, p, id, mud, eletros()), id);

  function nomear() {
    const n = campos.nome.trim().replace(/\s+/g, ' ');
    if (!n || n.length > 60 || n === m?.nome) {
      campos.nome = m?.nome ?? '';
      return;
    }
    mexer({ nome: n });
  }

  /** Anda 5 cm para a direita (+1) ou esquerda (−1) de quem olha o armário de frente. */
  const andar = (sentido: 1 | -1) => mudar((a, p) => {
    const q = andarColuna(a, p, id, sentido, eletros());
    if (q === p) estado.avisar('Não dá para andar mais para esse lado: encostou no vizinho ou na parede.');
    return q;
  }, id);

  // Peça da obra (tampo, torre, rodapé, cuba): sem tipo, porta nem nome; sai em vez de apagar.
  const fixa = $derived(!!m && ehPeca(m.id));
  const tiradas = $derived(pecasTiradas(area(modo)!, estado.projeto[modo]));

  function novo(modelo: ModeloNovo) {
    let novoId = '';
    mudar((a, p) => {
      const r = adicionar(a, p, modelo, Date.now(), eletros([]));
      novoId = r.id;
      return r.projeto;
    }, () => novoId);
  }

  function copiar() {
    let novoId = '';
    mudar((a, p) => {
      const r = duplicar(a, p, id, Date.now(), eletros([]));
      novoId = r.id;
      return r.projeto;
    }, () => novoId);
  }

  // Projeto salvo antes de existir a regra de não invadir: um toque arruma
  // o cômodo inteiro (encaixarTudo) e dá para desfazer.
  const invasoes = $derived.by(() => {
    const p = estado.projeto[modo];
    const a = area(modo);
    return p && a ? sobrepostos(comProjeto(a, $state.snapshot(p) as ProjetoArea)).length : 0;
  });

  function encaixarOsArmarios() {
    let mudaram = 0;
    mudar((a, p) => {
      const r = encaixarTudo(a, p, eletros([]));
      mudaram = r.mudaram;
      return r.projeto;
    }, null).then(() => {
      estado.avisar(mudaram
        ? 'Pronto: nenhum armário entra em outro. Os que estavam na quina viraram armário de quina. Dá para desfazer.'
        : 'Nada para mudar: não achei como encaixar sem invadir.');
    });
  }

  const TIPOS: { id: TipoModulo; nome: string }[] = [
    { id: 'porta', nome: 'Porta' },
    { id: 'gaveta', nome: 'Gaveta' },
    { id: 'aberto', nome: 'Aberto' },
  ];
  const coluna = $derived(escolhido?.pilha.length ?? 0);
  // Armário de quina: a medida é de dois braços, não se gira nem se arrasta.
  const quina = $derived(!!m?.quina);
</script>

<section class="editor" aria-label="Planejados de {nomeComodo}">
  {#if invasoes}
    <div class="invasao" role="status">
      <p><b>{invasoes === 1 ? 'Um armário está entrando' : `${invasoes} armários estão entrando`} em outro.</b> Foram colocados antes desta regra. Um toque encaixa todos: cada um vai para o vão livre do lado (ou encolhe para caber), e os da quina viram armário de quina.</p>
      <button onclick={encaixarOsArmarios}>Encaixar tudo</button>
    </div>
  {/if}
  {#if m}
    <header>
      <div>
        <h3>{m.nome}</h3>
        {#if coluna > 1}<p>Largura, profundidade e lugar valem para as {coluna} peças empilhadas.</p>{/if}
      </div>
      <button class="fechar" onclick={() => planta?.escolherModulo(null)} aria-label="Soltar {m.nome}"><X size={18} /></button>
    </header>

    {#if fixa}
      <p class="nota">Peça que veio no projeto do apartamento. Dá para mudar medida e lugar, ou tirar.</p>
    {:else}
      <label class="campo nome">
        <span>Nome</span>
        <input bind:value={campos.nome} onchange={nomear} maxlength="60" />
      </label>
    {/if}

    {#if quina}
      <p class="nota">Armário de quina: {m.y >= 1.2 ? 'porta na diagonal' : 'porta em L, dobrando a quina'}. Para mexer na largura ou mudar de lugar, separem de novo.</p>
    {/if}

    {#if m.tipo !== 'superficie' && !fixa && !quina}
      <div class="segmento" role="group" aria-label="Tipo">
        {#each TIPOS as t (t.id)}
          <button aria-pressed={m.tipo === t.id} onclick={() => m.tipo !== t.id && mexer({ tipo: t.id })}>{t.nome}</button>
        {/each}
      </div>
    {/if}

    <div class="medidas">
      {#if !quina}
        <label class="campo"><span>Largura</span><input type="number" inputmode="numeric" bind:value={campos.largura} onchange={() => numero('largura')} /><i>cm</i></label>
        <label class="campo"><span>Profundidade</span><input type="number" inputmode="numeric" bind:value={campos.profundidade} onchange={() => numero('profundidade')} /><i>cm</i></label>
      {/if}
      {#if m.tipo !== 'superficie'}
        <label class="campo"><span>Altura</span><input type="number" inputmode="numeric" bind:value={campos.altura} onchange={() => numero('altura')} /><i>cm</i></label>
      {/if}
      <label class="campo"><span>{m.tipo === 'superficie' ? 'Altura do tampo' : 'Do chão até a base'}</span><input type="number" inputmode="numeric" bind:value={campos.chao} onchange={() => numero('chao')} /><i>cm</i></label>
      {#if !fixa && (m.tipo === 'porta' || m.tipo === 'aberto')}
        <label class="campo"><span>Prateleiras</span><input type="number" inputmode="numeric" bind:value={campos.prateleiras} onchange={() => numero('prateleiras')} /></label>
      {/if}
    </div>

    <div class="opcoes" hidden={fixa}>
      {#if m.tipo === 'porta' && !quina}
        <div class="segmento pequeno" role="group" aria-label="Lado da dobradiça">
          <button aria-pressed={m.dobradica !== 'dir'} onclick={() => m.dobradica === 'dir' && mexer({ dobradica: 'esq' })}>Abre pela esquerda</button>
          <button aria-pressed={m.dobradica === 'dir'} onclick={() => m.dobradica !== 'dir' && mexer({ dobradica: 'dir' })}>pela direita</button>
        </div>
      {/if}
      {#if m.tipo !== 'superficie'}
        <label class="marcar"><input type="checkbox" checked={!!m.tampo} onchange={(e) => mexer({ tampo: e.currentTarget.checked })} /> Tampo de pedra em cima</label>
      {/if}
    </div>

    <div class="acoes">
      {#if quina}
        <button onclick={() => mudar((_, p) => separarQuina(p, id), id)}>Separar a quina</button>
        <button class="perigo" onclick={() => mudar((_, p) => apagar(p, id), null)}><Trash2 size={16} /> Apagar</button>
      {:else}
      <button onclick={() => andar(-1)} aria-label="Andar 5 cm para a esquerda"><ArrowLeft size={16} /> 5 cm</button>
      <button onclick={() => andar(1)} aria-label="Andar 5 cm para a direita">5 cm <ArrowRight size={16} /></button>
      <button onclick={() => mudar((a, p) => girar(a, p, id, eletros()), id)}><RotateCw size={16} /> Girar</button>
      {#if fixa}
        <button class="perigo" onclick={() => mudar((_, p) => apagar(p, id), null)}><LogOut size={16} /> Tirar</button>
      {:else}
        <button onclick={copiar}><Copy size={16} /> Duplicar</button>
        <button class="perigo" onclick={() => mudar((_, p) => apagar(p, id), null)}><Trash2 size={16} /> Apagar</button>
      {/if}
      {/if}
    </div>
    <small>Os lados são de quem olha o armário de frente. Arrastem na maquete para mudar de parede: perto dela, ele encosta e emenda no vizinho; se bater em outro armário, escorrega para o vão livre ao lado (ou encolhe para caber), e nada entra em nada: nem andando 5 cm, nem mudando a largura; na quina, chegando até 6 cm do vizinho da outra parede, os dois viram um armário de quina, com a altura e o tampo da fileira. O que está dentro (forno na torre, cooktop no tampo) vai junto.</small>
  {:else}
    <h3>Planejados {nomeComodo.startsWith('cozinha') ? 'da' : 'de'} {nomeComodo}</h3>
    <p>Toquem num armário ou numa peça da maquete (tampo, torre do forno, rodapé, cuba) para mudar medida ou lugar. Para um armário novo:</p>
    {#if tiradas.length}
      <div class="tiradas">
        {#each tiradas as t (t.id)}
          <span>{t.nome} <em>tirado</em></span>
          <button onclick={() => mudar((_, p) => porDeVolta(p, t.id), 'peca:' + t.id)}><RotateCcw size={14} /> Pôr de volta</button>
        {/each}
      </div>
    {/if}
    <div class="novos">
      {#each MODELOS_NOVOS as n (n.id)}
        <button onclick={() => novo(n.id)}><Plus size={16} /><span><b>{n.nome}</b><small>{n.descricao}</small></span></button>
      {/each}
    </div>
    <small>
      {desenhado
        ? 'Desenhado por vocês: o app não ajusta mais estes planejados sozinho aos eletros, só avisa se algo não cabe.'
        : 'Na primeira mudança, os planejados ficam como estão agora (já com o ajuste aos eletros) e passam a ser de vocês.'}
    </small>
  {/if}
  {#if historico.length || desenhado}
    <div class="rodape">
      {#if historico.length}<button onclick={desfazer}><Undo2 size={16} /> Desfazer</button>{/if}
      {#if desenhado}<button class="link" onclick={voltarAoOriginal}>Voltar ao projeto original</button>{/if}
    </div>
  {/if}
</section>

<style>
  .nota { color: var(--texto-3); font-size: var(--fs-200); }
  .invasao { display: flex; flex-wrap: wrap; align-items: center; gap: var(--esp-2) var(--esp-3); padding: var(--esp-3); border-radius: var(--r-2); border: 1px solid var(--vermelho); background: var(--superficie-2); }
  .invasao p { flex: 1 1 240px; }
  .invasao b { color: var(--vermelho); font-weight: var(--fw-semi); }
  .invasao button { min-height: 40px; padding: 0 var(--esp-4); border: 0; border-radius: 999px; background: var(--marinho); color: #fff; font-size: var(--fs-200); font-weight: var(--fw-semi); }
  .tiradas { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: var(--esp-2) var(--esp-3); font-size: var(--fs-200); }
  .tiradas em { color: var(--texto-3); font-style: normal; }
  .tiradas button { display: inline-flex; align-items: center; gap: 4px; min-height: 36px; padding: 0 var(--esp-3); border-radius: 999px; border: 1px solid var(--borda); background: var(--superficie); color: var(--marinho-forte); font-weight: var(--fw-semi); }
  .opcoes[hidden] { display: none; }
  .editor { border-top: 1px solid var(--borda); background: var(--superficie); padding: var(--esp-3) var(--esp-4) var(--esp-4); display: grid; gap: var(--esp-3); }
  h3 { font-size: var(--fs-300); font-weight: var(--fw-semi); color: var(--marinho-forte); }
  p, small { font-size: var(--fs-200); color: var(--texto-2); }
  small { font-size: var(--fs-100); }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--esp-3); }
  header p { margin-top: 2px; font-size: var(--fs-100); }
  .fechar { display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 50%; background: var(--superficie-2); color: var(--texto-2); flex: none; }
  .campo { display: grid; gap: 4px; font-size: var(--fs-100); color: var(--texto-2); position: relative; }
  .campo input { min-height: 44px; width: 100%; padding: 0 var(--esp-3); border: 1px solid var(--borda); border-radius: var(--r-2); background: var(--superficie); font-size: var(--fs-300); color: var(--texto); }
  .campo i { position: absolute; right: var(--esp-3); bottom: 13px; font-style: normal; color: var(--texto-3); pointer-events: none; }
  .medidas { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: var(--esp-2); }
  .medidas input { padding-right: 34px; }
  .segmento { display: flex; gap: 4px; padding: 3px; border-radius: 999px; background: var(--superficie-2); width: fit-content; max-width: 100%; }
  .segmento button { min-height: 38px; padding: 0 var(--esp-3); border: 0; border-radius: 999px; background: none; color: var(--texto-2); font-size: var(--fs-200); font-weight: var(--fw-semi); }
  .segmento button[aria-pressed='true'] { background: var(--marinho); color: #fff; }
  .opcoes { display: flex; flex-wrap: wrap; align-items: center; gap: var(--esp-3); }
  .marcar { display: inline-flex; align-items: center; gap: var(--esp-2); min-height: 44px; font-size: var(--fs-200); }
  .marcar input { width: 20px; height: 20px; accent-color: var(--marinho); }
  .acoes, .rodape { display: flex; flex-wrap: wrap; gap: var(--esp-2); }
  .acoes button, .rodape button:not(.link) {
    display: inline-flex; align-items: center; gap: 4px; min-height: 40px; padding: 0 var(--esp-3);
    border: 1px solid var(--borda); border-radius: 999px; background: var(--superficie); color: var(--marinho);
    font-size: var(--fs-200); font-weight: var(--fw-semi);
  }
  .acoes .perigo { color: var(--vermelho); }
  .rodape { justify-content: space-between; align-items: center; }
  .link { border: 0; background: none; color: var(--marinho); font-size: var(--fs-200); text-decoration: underline; min-height: 40px; }
  .novos { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: var(--esp-2); }
  .novos button {
    display: flex; align-items: flex-start; gap: var(--esp-2); text-align: left; padding: var(--esp-3);
    border: 1px solid var(--borda); border-radius: var(--r-2); background: var(--superficie); color: var(--marinho);
  }
  .novos button :global(svg) { flex: none; margin-top: 2px; color: var(--dourado-texto); }
  .novos span { display: grid; gap: 2px; }
  .novos b { font-size: var(--fs-200); font-weight: var(--fw-semi); color: var(--marinho-forte); }
  .novos small { color: var(--texto-3); }
</style>
