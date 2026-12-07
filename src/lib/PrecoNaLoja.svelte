<script lang="ts">
  // O preço lido na página da loja, de tempos em tempos. Mostra o último, se
  // baixou, as mudanças e dá para conferir na hora ou usar como estimado.
  import { RefreshCw, TrendingDown, TrendingUp } from '@lucide/svelte';
  import { formatar } from '../../shared/dinheiro';
  import { quedaDePreco } from '../../shared/resumo';
  import { estado } from './estado.svelte';
  import { api } from './api';

  let {
    tipo, id, conferidoEm, erroLeitura, estimado, usar,
  }: {
    tipo: 'item' | 'opcao';
    id: number;
    conferidoEm: string | null;
    erroLeitura: string | null;
    /** O preço que vocês anotaram (para dizer se a loja está acima ou abaixo). */
    estimado: number | null;
    usar: (centavos: number) => void;
  } = $props();

  const historico = $derived(estado.precosDo(tipo, id));
  const atual = $derived(historico.at(-1));
  const queda = $derived(quedaDePreco(historico));
  let conferindo = $state(false);

  async function conferir() {
    conferindo = true;
    try {
      const r = await api.conferirPreco(tipo === 'item' ? 'itens' : 'opcoes', id);
      estado.trocarPrecos(tipo, id, r.precos);
      if (r.item) estado.guardar(r.item);
      if (r.opcao) estado.guardarOpcao(r.opcao);
      const novo = r.item ?? r.opcao;
      if (novo?.conferido_erro) estado.avisar(novo.conferido_erro, { erro: true });
    } catch (e) {
      estado.erro(e);
    } finally {
      conferindo = false;
    }
  }

  const quando = (iso: string) => {
    const d = new Date(iso);
    const dias = Math.floor((Date.now() - d.getTime()) / 86_400_000);
    if (dias <= 0) return 'hoje';
    if (dias === 1) return 'ontem';
    if (dias < 7) return `há ${dias} dias`;
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });
  };
</script>

<section class="loja" aria-live="polite">
  <header>
    <h3>Preço na loja</h3>
    <button type="button" class="link" onclick={conferir} disabled={conferindo}>
      <RefreshCw size={14} class={conferindo ? 'girando' : ''} /> {conferindo ? 'Conferindo…' : 'Conferir agora'}
    </button>
  </header>

  {#if atual}
    <p class="atual">
      <strong class="num">{formatar(atual.preco_centavos)}</strong>
      {#if queda}
        <span class="selo baixou"><TrendingDown size={13} aria-hidden="true" /> baixou {formatar(queda.baixou_centavos)}{queda.menor ? ' · o menor até agora' : ''}</span>
      {:else if historico.length > 1 && atual.preco_centavos > historico[historico.length - 2].preco_centavos}
        <span class="selo subiu"><TrendingUp size={13} aria-hidden="true" /> subiu {formatar(atual.preco_centavos - historico[historico.length - 2].preco_centavos)}</span>
      {/if}
    </p>
    {#if estimado !== atual.preco_centavos}
      <button type="button" class="botao secundario usar" onclick={() => usar(atual.preco_centavos)}>
        Usar como preço{tipo === 'item' ? ' estimado' : ''}
        {#if estimado !== null}<small>(vocês anotaram {formatar(estimado)})</small>{/if}
      </button>
    {/if}
    {#if historico.length > 1}
      <ol class="historico">
        {#each historico.slice(-6).reverse() as p (p.lido_em)}
          <li><span>{quando(p.lido_em)}</span> <span class="num">{formatar(p.preco_centavos)}</span></li>
        {/each}
      </ol>
    {/if}
  {/if}

  <small class="rodape">
    {#if erroLeitura}
      <span class="falhou">Última tentativa: {erroLeitura}</span>
    {:else if conferidoEm}
      Conferido {quando(conferidoEm)}. O app confere sozinho cerca de uma vez por dia, quando vocês abrem.
    {:else}
      Ainda não conferido. O app confere sozinho cerca de uma vez por dia, quando vocês abrem.
    {/if}
  </small>
</section>

<style>
  .loja { display: grid; gap: var(--esp-2); padding: var(--esp-3); border-radius: var(--r-2); border: 1px solid var(--borda); }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--esp-2); }
  h3 { font-size: var(--fs-300); font-weight: var(--fw-semi); color: var(--marinho-forte); }
  header .link { display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-200); min-height: 36px; }
  .atual { display: flex; flex-wrap: wrap; align-items: center; gap: var(--esp-2); }
  .atual strong { font-size: var(--fs-500); }
  .selo.baixou { background: var(--verde-suave); color: var(--verde); }
  .selo.subiu { background: var(--vermelho-suave); color: var(--vermelho); }
  .usar { justify-self: start; min-height: 40px; flex-wrap: wrap; }
  .usar small { font-weight: var(--fw-normal); color: var(--texto-3); }
  .historico { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; font-size: var(--fs-200); color: var(--texto-2); }
  .historico li { display: flex; justify-content: space-between; max-width: 260px; }
  .historico li:first-child { font-weight: var(--fw-semi); color: var(--texto); }
  .rodape { font-size: var(--fs-100); color: var(--texto-3); }
  .falhou { color: var(--vermelho); }
  :global(.girando) { animation: girar 0.8s linear infinite; }
  @keyframes girar { to { transform: rotate(360deg); } }
</style>
