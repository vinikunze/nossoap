<script lang="ts" module>
  import type { OpcoesFinancas } from '../../shared/tipos';
  import { api } from './api';

  export interface Lancamento {
    quem: 'vinicius' | 'sofia' | null;
    forma: string;
    cartao_id: number | null;
    parcelas: number;
    categoria_id: number | null;
    data: string;
  }

  export const FORMAS = [
    { valor: 'pix', nome: 'Pix' },
    { valor: 'credito', nome: 'Crédito' },
    { valor: 'debito', nome: 'Débito' },
    { valor: 'dinheiro', nome: 'Dinheiro' },
    { valor: 'boleto', nome: 'Boleto' },
  ];

  // Categorias e cartões mudam pouco: busca uma vez por abertura do app.
  let pedido: Promise<OpcoesFinancas> | null = null;
  export function opcoesDasFinancas(): Promise<OpcoesFinancas> {
    pedido ??= api.opcoesFinancas().catch((e) => {
      pedido = null; // falhou: tenta de novo na próxima
      throw e;
    });
    return pedido;
  }

  /** Quem está usando o app, pelo e-mail do login (o primeiro da lista é o Vini). */
  export function quemSou(email: string): 'vinicius' | 'sofia' | null {
    const e = email.toLowerCase();
    if (e.startsWith('vini')) return 'vinicius';
    if (e.startsWith('sluise') || e.startsWith('sophia') || e.startsWith('sofia')) return 'sofia';
    return null;
  }

  const QUEM = 'nossoap:quem-pagou';
  export function ultimoQuem(): 'vinicius' | 'sofia' | null {
    const q = localStorage.getItem(QUEM);
    return q === 'vinicius' || q === 'sofia' ? q : null;
  }
  export function lembrarQuem(q: 'vinicius' | 'sofia') {
    localStorage.setItem(QUEM, q);
  }

  /** Categoria que mais combina com compra de casa, se existir. */
  export function categoriaPadrao(o: OpcoesFinancas): number | null {
    const casa = o.categorias.find((c) => /casa|moradia|lar|m[oó]veis/i.test(c.nome));
    return casa?.id ?? o.categorias[0]?.id ?? null;
  }
</script>

<script lang="ts">
  // Os campos do lançamento no Nossas Finanças: quem pagou, como, em qual
  // cartão e quantas vezes, categoria e data. O valor vem de fora (o pago).
  import { onMount } from 'svelte';
  import { estado } from './estado.svelte';

  let { l = $bindable(), pronto = $bindable(false) }: { l: Lancamento; pronto?: boolean } = $props();

  let opcoes = $state<OpcoesFinancas | null>(null);
  let erro = $state('');
  const uid = $props.id();

  onMount(async () => {
    try {
      const o = await opcoesDasFinancas();
      opcoes = o;
      if (!l.data) l.data = o.hoje;
      if (l.categoria_id === null) l.categoria_id = categoriaPadrao(o);
      if (l.cartao_id === null) l.cartao_id = o.cartoes[0]?.id ?? null;
      // O login por senha é um só para os dois: aí vale quem lançou da última vez.
      if (l.quem === null) l.quem = quemSou(estado.email) ?? ultimoQuem();
    } catch (e) {
      erro = e instanceof Error ? e.message : 'O Nossas Finanças não respondeu.';
    }
  });

  $effect(() => {
    pronto = !!opcoes && !!l.quem && !!l.data && l.categoria_id !== null && (l.forma !== 'credito' || !!l.cartao_id);
  });
</script>

{#if erro}
  <p class="erro" role="alert">{erro}</p>
{:else if !opcoes}
  <p class="carregando">Buscando categorias e cartões…</p>
{:else}
  <div class="campos">
    <fieldset>
      <legend>Quem pagou</legend>
      <div class="segmentos">
        <label><input type="radio" bind:group={l.quem} value="vinicius" /> Vinícius</label>
        <label><input type="radio" bind:group={l.quem} value="sofia" /> Sophia</label>
      </div>
    </fieldset>
    <fieldset>
      <legend>Como</legend>
      <div class="segmentos">
        {#each FORMAS as f (f.valor)}
          <label><input type="radio" bind:group={l.forma} value={f.valor} /> {f.nome}</label>
        {/each}
      </div>
    </fieldset>
    {#if l.forma === 'credito'}
      {#if opcoes.cartoes.length}
        <div class="lado">
          <label class="campo">
            <span>Cartão</span>
            <select class="entrada" bind:value={l.cartao_id}>
              {#each opcoes.cartoes as c (c.id)}
                <option value={c.id}>{c.nome}{c.final ? ` •••• ${c.final}` : ''}{c.titular ? ` (${c.titular})` : ''}</option>
              {/each}
            </select>
          </label>
          <label class="campo">
            <span>Parcelas</span>
            <select class="entrada" bind:value={l.parcelas}>
              {#each Array.from({ length: 24 }, (_, i) => i + 1) as n (n)}<option value={n}>{n}×</option>{/each}
            </select>
          </label>
        </div>
      {:else}
        <p class="erro">Nenhum cartão cadastrado no Nossas Finanças. Cadastre lá ou escolha outra forma.</p>
      {/if}
    {/if}
    <div class="lado">
      <label class="campo">
        <span>Categoria</span>
        <select class="entrada" bind:value={l.categoria_id}>
          {#each opcoes.categorias as c (c.id)}<option value={c.id}>{c.nome}</option>{/each}
        </select>
      </label>
      <label class="campo" for="{uid}-data">
        <span>{l.forma === 'credito' ? 'Dia da compra' : 'Data'}</span>
        <input id="{uid}-data" type="date" class="entrada" bind:value={l.data} max={opcoes.hoje} />
      </label>
    </div>
  </div>
{/if}

<style>
  .campos { display: grid; gap: var(--esp-3); }
  fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: var(--esp-1); }
  legend { font-size: var(--fs-200); font-weight: var(--fw-medium); color: var(--texto-2); padding: 0; margin-bottom: 4px; }
  .segmentos { display: flex; flex-wrap: wrap; gap: var(--esp-1); }
  .segmentos label {
    display: inline-flex; align-items: center; min-height: 40px; padding: 0 var(--esp-3);
    border: 1px solid var(--borda); border-radius: var(--r-1); cursor: pointer; font-size: var(--fs-300);
  }
  .segmentos label:has(input:checked) { border-color: var(--marinho); background: var(--superficie-2); font-weight: var(--fw-semi); }
  .segmentos input { position: absolute; opacity: 0; pointer-events: none; }
  .segmentos label:has(input:focus-visible) { outline: 2px solid var(--marinho); outline-offset: 2px; }
  .lado { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: var(--esp-3); }
  .carregando { font-size: var(--fs-200); color: var(--texto-3); }
  .erro { font-size: var(--fs-200); color: var(--vermelho); padding: var(--esp-3); border-radius: var(--r-1); background: var(--vermelho-suave); }
</style>
