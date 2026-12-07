<script lang="ts">
  // Presentes que chegaram: quem deu o quê, e se vocês já agradeceram.
  // Os que faltam agradecer vêm primeiro.
  import { Heart } from '@lucide/svelte';
  import { estado } from './estado.svelte';
  import { api } from './api';

  const recebidos = $derived(
    estado.reservas
      .filter((r) => r.recebido_em)
      .map((r) => ({ r, item: estado.itens.find((i) => i.id === r.item_id) }))
      .filter((x) => x.item)
      .sort((a, b) => Number(!!a.r.agradecido_em) - Number(!!b.r.agradecido_em) || b.r.recebido_em!.localeCompare(a.r.recebido_em!)),
  );
  const faltam = $derived(recebidos.filter((x) => !x.r.agradecido_em).length);
  let mexendo = $state<number | null>(null);

  const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });

  async function marcar(itemId: number, agradecido: boolean) {
    mexendo = itemId;
    try {
      estado.trocarReserva(itemId, await api.agradecer(itemId, agradecido));
    } catch (e) {
      estado.erro(e);
    } finally {
      mexendo = null;
    }
  }
</script>

<div class="cartao agradecimentos">
  <h3><Heart size={16} aria-hidden="true" /> Presentes recebidos</h3>
  {#if recebidos.length === 0}
    <p class="obs">
      Quando chegar um presente, marquem o item como comprado e escolham <strong>“Ganhamos de presente”</strong>. Ele aparece aqui,
      com quem deu, para vocês não esquecerem de agradecer.
    </p>
  {:else}
    <p class="num contagem">
      {recebidos.length} {recebidos.length === 1 ? 'recebido' : 'recebidos'} ·
      {faltam === 0 ? 'todos agradecidos' : `${faltam} ${faltam === 1 ? 'falta agradecer' : 'faltam agradecer'}`}
    </p>
    <ul>
      {#each recebidos as { r, item } (r.item_id)}
        <li class:feito={r.agradecido_em}>
          <label>
            <input type="checkbox" checked={!!r.agradecido_em} disabled={mexendo === r.item_id}
              onchange={(e) => marcar(r.item_id, e.currentTarget.checked)} aria-label="Já agradecemos {r.nome} por {item!.nome}" />
            <span class="texto">
              <span class="quem"><strong>{r.nome}</strong> deu {item!.nome}</span>
              <small class="num">chegou {data(r.recebido_em!)}{r.agradecido_em ? ` · agradecido ${data(r.agradecido_em)}` : ''}{r.recado ? ` · “${r.recado}”` : ''}</small>
            </span>
          </label>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .agradecimentos { display: grid; gap: var(--esp-3); }
  h3 { display: flex; align-items: center; gap: 6px; font-size: var(--fs-300); font-weight: var(--fw-semi); }
  h3 :global(svg) { color: var(--dourado-texto); }
  .obs { font-size: var(--fs-200); color: var(--texto-3); }
  .contagem { font-size: var(--fs-200); color: var(--texto-3); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; }
  li { border-bottom: 1px solid var(--borda); }
  li:last-child { border-bottom: 0; }
  label { display: flex; align-items: flex-start; gap: var(--esp-3); padding: var(--esp-2) 0; min-height: 48px; cursor: pointer; }
  input { width: 20px; height: 20px; margin-top: 2px; flex: none; accent-color: var(--marinho); }
  .texto { display: grid; gap: 2px; font-size: var(--fs-300); }
  .texto small { font-size: var(--fs-200); color: var(--texto-3); }
  .feito .quem { color: var(--texto-3); }
</style>
