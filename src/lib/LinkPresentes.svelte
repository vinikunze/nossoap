<script lang="ts">
  // O link da lista de presentes: criar, copiar, trocar ou desligar. E quem
  // já disse que vai dar o quê.
  import { onMount } from 'svelte';
  import { Gift, Copy, RefreshCw, Link2Off, Share2 } from '@lucide/svelte';
  import { estado } from './estado.svelte';
  import { api } from './api';

  let codigo = $state<string | null | undefined>(undefined);
  let ocupado = $state(false);
  let confirmarTroca = $state(false);

  const endereco = $derived(codigo ? `${location.origin}/presentes/${codigo}` : '');
  const marcados = $derived(estado.itens.filter((i) => i.presente && !i.comprado));
  const reservas = $derived(
    estado.reservas
      .map((r) => ({ r, item: estado.itens.find((i) => i.id === r.item_id) }))
      .filter((x) => x.item && !x.item.comprado),
  );

  onMount(async () => {
    try {
      codigo = (await api.linkPresentes()).codigo;
    } catch (e) {
      codigo = null;
      estado.erro(e);
    }
  });

  async function fazer(f: () => Promise<{ codigo: string | null }>, aviso: string) {
    ocupado = true;
    try {
      codigo = (await f()).codigo;
      confirmarTroca = false;
      estado.avisar(aviso);
    } catch (e) {
      estado.erro(e);
    } finally {
      ocupado = false;
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(endereco);
      estado.avisar('Link copiado.');
    } catch {
      estado.avisar('Não deu para copiar. Segure o link para copiar.', { erro: true });
    }
  }

  async function compartilhar() {
    try {
      await navigator.share({ title: 'Lista de presentes do nosso ap.', url: endereco });
    } catch {
      /* cancelou */
    }
  }
</script>

<div class="cartao presentes">
  <p class="explica">
    <Gift size={18} aria-hidden="true" />
    <span>
      Quem abre o link vê só os itens marcados como <strong>“pode ser presente”</strong> que ainda não foram comprados:
      nome, foto, cômodo e o link da loja. <strong>Não vê preços</strong>, observações nem o resto da lista, e escolhe “eu dou esse”.
    </span>
  </p>
  <p class="num contagem">
    {marcados.length} {marcados.length === 1 ? 'item marcado' : 'itens marcados'} · {reservas.length} {reservas.length === 1 ? 'reservado' : 'reservados'}
  </p>

  {#if codigo === undefined}
    <p class="obs">Carregando…</p>
  {:else if codigo}
    <input class="entrada endereco" readonly value={endereco} aria-label="Link da lista de presentes" onfocus={(e) => e.currentTarget.select()} />
    <div class="botoes">
      <button class="botao" onclick={copiar}><Copy size={18} /> Copiar link</button>
      {#if 'share' in navigator}
        <button class="botao contorno" onclick={compartilhar}><Share2 size={18} /> Enviar</button>
      {/if}
      <a class="botao contorno" href={endereco} target="_blank" rel="noopener">Ver como a família vê</a>
    </div>
    <div class="botoes">
      <button class="link" disabled={ocupado} onclick={() => (confirmarTroca ? fazer(api.novoLinkPresentes, 'Link trocado. O antigo parou de funcionar.') : (confirmarTroca = true))}>
        <RefreshCw size={14} /> {confirmarTroca ? 'Toque de novo: o link antigo para de funcionar' : 'Trocar o link'}
      </button>
      <button class="link perigo" disabled={ocupado} onclick={() => fazer(api.fecharLinkPresentes, 'Link desligado. Ninguém mais abre a lista.')}>
        <Link2Off size={14} /> Desligar
      </button>
    </div>
  {:else}
    <button class="botao" disabled={ocupado} onclick={() => fazer(api.novoLinkPresentes, 'Link criado.')}>
      <Gift size={18} /> Criar link da lista de presentes
    </button>
  {/if}

  {#if reservas.length}
    <h3 class="sobretitulo">Quem vai dar o quê</h3>
    <ul>
      {#each reservas as { r, item } (r.item_id)}
        <li>
          <strong>{item!.nome}</strong> — {r.nome}{#if r.recado}<small>“{r.recado}”</small>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .presentes { display: grid; gap: var(--esp-3); }
  .explica { display: flex; gap: var(--esp-2); font-size: var(--fs-200); color: var(--texto-2); }
  .explica :global(svg) { flex: none; color: var(--dourado-texto); margin-top: 2px; }
  .contagem { font-size: var(--fs-200); color: var(--texto-3); }
  .endereco { font-size: var(--fs-200); }
  .botoes { display: flex; flex-wrap: wrap; align-items: center; gap: var(--esp-2); }
  .botoes .link { display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-200); }
  .link.perigo { color: var(--vermelho); }
  .obs { font-size: var(--fs-200); color: var(--texto-3); }
  ul { margin: 0; padding-left: 1.2em; display: grid; gap: 4px; font-size: var(--fs-200); }
  li small { display: block; color: var(--texto-3); }
</style>
