<script lang="ts">
  // Orçamento do cômodo: quanto querem gastar, contra o pago + o estimado
  // do que falta. Editável aqui mesmo.
  import { PiggyBank } from '@lucide/svelte';
  import type { Comodo } from '../../shared/tipos';
  import { orcamentoDo } from '../../shared/resumo';
  import { formatar } from '../../shared/dinheiro';
  import { estado } from './estado.svelte';
  import { api } from './api';
  import CampoValor from './CampoValor.svelte';

  let { comodo }: { comodo: Comodo } = $props();

  const o = $derived(orcamentoDo(comodo, estado.itens));
  const pct = $derived(o && o.orcamento_centavos > 0 ? Math.min(100, Math.round((o.previsto_centavos / o.orcamento_centavos) * 100)) : 0);
  let editando = $state(false);
  let valor = $state<number | null>(null);
  let salvando = $state(false);

  function abrir() {
    valor = comodo.orcamento_centavos;
    editando = true;
  }

  async function salvar(novo: number | null) {
    salvando = true;
    try {
      estado.guardarComodo(await api.editarComodo(comodo.id, { orcamento_centavos: novo }));
      editando = false;
    } catch (e) {
      estado.erro(e);
    } finally {
      salvando = false;
    }
  }
</script>

<div class="orcamento">
  {#if editando}
    <CampoValor bind:valor rotulo="Orçamento de {comodo.nome} (total)" dica="Quanto querem gastar com tudo deste cômodo." />
    <div class="acoes">
      <button class="botao" onclick={() => salvar(valor)} disabled={salvando}>Salvar</button>
      {#if comodo.orcamento_centavos !== null}
        <button class="botao secundario" onclick={() => salvar(null)} disabled={salvando}>Tirar orçamento</button>
      {/if}
      <button class="link" onclick={() => (editando = false)}>Cancelar</button>
    </div>
  {:else if o}
    <div class="linha">
      <p>
        <PiggyBank size={16} aria-hidden="true" />
        Previsto <strong class="num">{formatar(o.previsto_centavos)}</strong> de <span class="num">{formatar(o.orcamento_centavos)}</span>
      </p>
      <button class="link" onclick={abrir}>Mudar</button>
    </div>
    <div class="barra" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Orçamento usado">
      <i class:estourou={o.sobra_centavos < 0} style:width="{pct}%"></i>
    </div>
    <p class="situacao" class:acima={o.sobra_centavos < 0}>
      {#if o.sobra_centavos < 0}
        {formatar(-o.sobra_centavos)} acima do orçamento
      {:else}
        Cabe: sobram {formatar(o.sobra_centavos)}
      {/if}
      {#if o.sem_preco}<span class="obs"> · {o.sem_preco} {o.sem_preco === 1 ? 'item sem preço fica' : 'itens sem preço ficam'} de fora</span>{/if}
    </p>
  {:else}
    <button class="link" onclick={abrir}><PiggyBank size={16} aria-hidden="true" /> Definir orçamento do cômodo</button>
  {/if}
</div>

<style>
  .orcamento { display: grid; gap: var(--esp-2); padding-top: var(--esp-3); border-top: 1px solid var(--borda); }
  .linha { display: flex; align-items: center; justify-content: space-between; gap: var(--esp-2); }
  .linha p, .orcamento > .link { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: var(--fs-300); }
  .orcamento > .link { justify-self: start; }
  .barra > i.estourou { background: var(--vermelho); }
  .situacao { font-size: var(--fs-200); color: var(--verde); font-weight: var(--fw-medium); }
  .situacao.acima { color: var(--vermelho); }
  .obs { color: var(--texto-3); font-weight: var(--fw-normal); }
  .acoes { display: flex; flex-wrap: wrap; align-items: center; gap: var(--esp-2); }
</style>
