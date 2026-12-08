<script lang="ts">
  // Passeio em 1ª pessoa pelo apartamento, em tela cheia (pedido do Vini em
  // 08/12/2026: "como se fosse o Google Street View, que eu conseguisse andar
  // dentro do ap"). O desenho e os gestos estão em planta3d.ts (modo
  // "passeio"); aqui a moldura: onde estou, ir para outro cômodo, sair.
  import { onMount } from 'svelte';
  import { X, Check, Footprints } from '@lucide/svelte';
  import { AREAS, type AreaId } from '../../shared/planta';
  import { nomeDaPrioridade } from '../../shared/tipos';
  import { estado } from './estado.svelte';
  import type { InfoArea, ModuloAberto, Planta } from './planta3d';

  let { infos, inicio, aoFechar }: { infos: InfoArea[]; inicio?: AreaId; aoFechar: () => void } = $props();

  let host: HTMLDivElement;
  let planta: Planta | null = null;
  let pronta = $state(false);
  let lugar = $state<AreaId | null>(null);
  let aberto = $state<ModuloAberto | null>(null);
  const toque = matchMedia('(pointer: coarse)').matches;

  const nomeDe = (id: AreaId | null) =>
    id ? (estado.comodos.find((c) => c.area === id && c.ativo)?.nome ?? AREAS.find((a) => a.id === id)!.nome) : 'Corredor';

  function abrirItem(id: number) {
    const atual = estado.itens.find((i) => i.id === id);
    if (atual) estado.gaveta = { tipo: 'editar', item: atual };
  }

  function aoTeclar(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented || aberto) return;
    if (document.querySelector('[role="dialog"]:not([data-passeio])')) return;
    aoFechar();
  }

  onMount(() => {
    // O cômodo de partida vale só na abertura; depois quem diz é onde a câmera está.
    lugar = inicio ?? null;
    let cancelado = false;
    // Atrás do passeio, a página não rola.
    const rolagem = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    import('./planta3d').then(({ criarPlanta }) => {
      if (cancelado) return;
      planta = criarPlanta(host, {
        modo: 'passeio',
        inicio,
        areas: $state.snapshot(infos) as InfoArea[],
        layout: $state.snapshot(estado.layout),
        projeto: $state.snapshot(estado.projeto),
        aoEscolherItem: (item) => abrirItem(item.id),
        aoAbrirModulo: (m) => (aberto = m),
        aoLugar: (id) => (lugar = id),
      });
      pronta = true;
    });
    window.addEventListener('keydown', aoTeclar);
    return () => {
      cancelado = true;
      planta?.destruir();
      planta = null;
      document.documentElement.style.overflow = rolagem;
      window.removeEventListener('keydown', aoTeclar);
    };
  });

  // Comprou, mudou um armário: o passeio mostra na hora.
  $effect(() => {
    const dados = $state.snapshot(infos) as InfoArea[];
    const layout = $state.snapshot(estado.layout);
    const projeto = $state.snapshot(estado.projeto);
    if (pronta) planta?.atualizar(dados, layout, projeto);
  });

  const comprados = $derived(aberto ? aberto.itens.filter((i) => i.comprado).length : 0);
</script>

<div class="passeio" role="dialog" aria-modal="true" aria-label="Passeio pelo apartamento" data-passeio>
  <div class="palco" bind:this={host}></div>
  {#if !pronta}<p class="carregando">Abrindo a porta…</p>{/if}

  <header>
    <span class="onde"><Footprints size={16} /> {nomeDe(lugar)}</span>
    <button class="sair" onclick={aoFechar}><X size={18} /> Sair do passeio</button>
  </header>

  <footer>
    {#if aberto}
      <section class="dentro" aria-live="polite">
        <div class="topo">
          <div>
            <h3>{aberto.nome}</h3>
            <p class="num">
              {aberto.itens.length === 0
                ? 'Vazio por enquanto'
                : `${aberto.itens.length} ${aberto.itens.length === 1 ? 'item' : 'itens'} · ${comprados} ${comprados === 1 ? 'comprado' : 'comprados'}`}
            </p>
          </div>
          <button class="fechar" onclick={() => planta?.fecharModulo()} aria-label="Fechar {aberto.nome}"><X size={18} /></button>
        </div>
        {#if aberto.itens.length}
          <ul>
            {#each aberto.itens as item (item.id)}
              <li>
                <button onclick={() => abrirItem(item.id)}>
                  <span class="marca" class:ok={item.comprado}>{#if item.comprado}<Check size={12} strokeWidth={3} />{/if}</span>
                  <span class="nome-item">{item.nome}</span>
                  <span class="estado">{item.comprado ? 'comprado' : nomeDaPrioridade(item.prioridade)}</span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}
    <nav aria-label="Ir para outro cômodo">
      {#each AREAS as a (a.id)}
        <button aria-pressed={lugar === a.id} onclick={() => planta?.irPara(a.id)}>{nomeDe(a.id)}</button>
      {/each}
    </nav>
    <p class="como">
      {toque
        ? 'Arraste para olhar · toque no chão para andar · toque num armário para abrir · dois dedos aproximam'
        : 'Arraste para olhar · clique no chão para andar (ou setas e W A S D) · clique num armário para abrir · rodinha aproxima'}
    </p>
  </footer>
</div>

<style>
  .passeio { position: fixed; inset: 0; z-index: 35; background: #e9e5dc; display: grid; }
  .palco { position: absolute; inset: 0; overflow: hidden; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  .carregando { position: absolute; inset: 0; display: grid; place-items: center; color: var(--texto-2); font-size: var(--fs-300); }
  header {
    position: absolute; top: 0; left: 0; right: 0; display: flex; align-items: center; justify-content: space-between; gap: var(--esp-2);
    padding: max(var(--esp-3), env(safe-area-inset-top)) var(--esp-3) var(--esp-3); pointer-events: none;
  }
  header > * { pointer-events: auto; }
  .onde, .sair {
    display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 var(--esp-3); border-radius: 999px;
    background: rgb(255 255 255 / 0.94); border: 1px solid var(--dourado-barra); box-shadow: 0 6px 18px rgb(20 33 61 / 0.15);
    font-size: var(--fs-200); font-weight: var(--fw-semi); color: var(--marinho-forte);
  }
  .onde :global(svg) { color: var(--dourado-texto); }
  .sair { background: var(--marinho); border-color: var(--marinho); color: #fff; }
  .sair :global(svg) { color: var(--dourado-claro); }
  footer {
    position: absolute; left: 0; right: 0; bottom: 0; display: grid; gap: var(--esp-2);
    padding: var(--esp-3) var(--esp-3) max(var(--esp-3), env(safe-area-inset-bottom)); pointer-events: none;
    background: linear-gradient(to top, rgb(20 33 61 / 0.35), transparent);
  }
  footer > * { pointer-events: auto; }
  nav { display: flex; gap: var(--esp-2); overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
  nav button {
    flex: none; min-height: 40px; padding: 0 var(--esp-3); border-radius: 999px; border: 1px solid var(--borda);
    background: rgb(255 255 255 / 0.94); color: var(--marinho); font-size: var(--fs-200); font-weight: var(--fw-semi);
  }
  nav button[aria-pressed='true'] { background: var(--marinho); border-color: var(--marinho); color: #fff; }
  .como { font-size: var(--fs-100); color: #fff; text-shadow: 0 1px 3px rgb(0 0 0 / 0.5); pointer-events: none; }
  .dentro {
    max-height: 40vh; overflow: auto; background: var(--superficie); border-radius: var(--r-3); padding: var(--esp-3) var(--esp-4);
    box-shadow: var(--sombra-alta); display: grid; gap: var(--esp-2); max-width: 520px;
  }
  .topo { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--esp-3); }
  h3 { font-size: var(--fs-300); font-weight: var(--fw-semi); }
  .topo p { font-size: var(--fs-100); color: var(--texto-3); }
  .fechar { display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 50%; background: var(--superficie-2); color: var(--texto-2); flex: none; }
  ul { margin: 0; padding: 0; list-style: none; }
  li button { display: flex; align-items: center; gap: var(--esp-3); width: 100%; min-height: 44px; border: 0; background: none; text-align: left; }
  .marca { flex: none; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--texto-3); color: #fff; }
  .marca.ok { background: var(--verde); border-color: var(--verde); }
  .nome-item { flex: 1; font-size: var(--fs-200); }
  .estado { font-size: var(--fs-100); color: var(--texto-3); }
  /* As dicas de nome (passar o mouse) e o canvas vêm do planta3d.ts. */
  .palco :global(.dica3d) {
    position: absolute; top: 0; left: 0; pointer-events: none; padding: 4px 8px; border-radius: 8px;
    background: rgb(20 33 61 / 0.9); color: #fff; font-size: var(--fs-100); white-space: nowrap;
  }
</style>
