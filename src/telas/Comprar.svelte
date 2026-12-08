<script lang="ts">
  // Marcar como comprado. Já vem com o estimado preenchido: se pagaram isso
  // mesmo, é um toque só. Dá para marcar sem informar o preço. E, se
  // quiserem, a compra já entra no Nossas Finanças junto. Se ganharam de
  // presente, anota quem deu (para a lista de agradecimentos) e não lança nada.
  import { untrack } from 'svelte';
  import { Wallet, Gift } from '@lucide/svelte';
  import type { Item } from '../../shared/tipos';
  import { estimadoTotal } from '../../shared/resumo';
  import { estado } from '../lib/estado.svelte';
  import { api } from '../lib/api';
  import CampoValor from '../lib/CampoValor.svelte';
  import CamposFinancas, { lembrarQuem, type Lancamento } from '../lib/CamposFinancas.svelte';

  let { item, fechar }: { item: Item; fechar: () => void } = $props();

  const LANCAR = 'nossoap:lancar-financas';
  const original = untrack(() => item);
  let pago = $state<number | null>(estimadoTotal(original));
  let salvando = $state(false);
  let erro = $state('');

  // Lembra a escolha: quem lança sempre não precisa marcar toda vez.
  // Comprado, desfeito e comprado de novo: o lançamento antigo continua lá.
  let lancar = $state(estado.financas && !original.financas_id && localStorage.getItem(LANCAR) === '1');
  let lanc = $state<Lancamento>({ quem: null, forma: 'pix', cartao_id: null, parcelas: 1, categoria_id: null, data: '' });
  let lancPronto = $state(false);

  // Reservado pelo link: o mais provável é que tenha chegado de presente.
  const reserva = untrack(() => estado.reservaDo(original.id));
  let ganhou = $state(!!reserva);
  let quemDeu = $state(reserva?.nome ?? '');

  function mudarLancar(e: Event) {
    lancar = (e.currentTarget as HTMLInputElement).checked;
    localStorage.setItem(LANCAR, lancar ? '1' : '0');
  }

  async function receber() {
    if (!quemDeu.trim()) return (erro = 'Digite quem deu o presente.');
    salvando = true;
    erro = '';
    try {
      const atualizado = estado.guardarComReserva(await api.comprar(original.id, null, quemDeu.trim()));
      fechar();
      estado.avisar(`“${original.nome}” chegou! Está na lista de agradecimentos, em Ajustes.`, {
        acao: { rotulo: 'Desfazer', fazer: () => estado.desfazer(atualizado) },
      });
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para marcar.';
      salvando = false;
    }
  }

  async function confirmar(comPreco: boolean) {
    salvando = true;
    erro = '';
    try {
      let atualizado = estado.guardarComReserva(await api.comprar(original.id, comPreco ? pago : null));
      let aviso = `“${original.nome}” comprado!`;
      let falhou = false;
      if (comPreco && lancar && pago && lanc.quem) {
        try {
          atualizado = await api.lancarNasFinancas(original.id, {
            quem: lanc.quem, valor_centavos: pago, data: lanc.data, categoria_id: lanc.categoria_id,
            forma: lanc.forma, cartao_id: lanc.forma === 'credito' ? lanc.cartao_id : null,
            parcelas: lanc.forma === 'credito' ? lanc.parcelas : 1,
          });
          lembrarQuem(lanc.quem);
          estado.guardar(atualizado);
          aviso = `“${original.nome}” comprado e lançado no Nossas Finanças!`;
        } catch (e) {
          // A compra ficou marcada; só o lançamento falhou. Dá para lançar depois pelo item.
          falhou = true;
          aviso = `Comprado, mas não entrou no Nossas Finanças: ${e instanceof Error ? e.message : 'erro'} Abra o item para lançar de novo.`;
        }
      }
      fechar();
      const final = atualizado;
      estado.avisar(aviso, falhou ? { erro: true } : { acao: { rotulo: 'Desfazer', fazer: () => estado.desfazer(final) } });
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para marcar.';
      salvando = false;
    }
  }

  const podeConfirmar = $derived(pago !== null && (!lancar || lancPronto));
</script>

<div class="corpo">
  <p class="nome">{#if original.quantidade > 1}<span class="num">{`${original.quantidade}× `}</span>{/if}{original.nome}</p>

  <section class="financas" class:aberta={ganhou}>
    <label class="interruptor">
      <input type="checkbox" bind:checked={ganhou} />
      <span><Gift size={16} aria-hidden="true" /> Ganhamos de presente</span>
    </label>
    {#if ganhou}
      <label class="campo">
        <span>Quem deu</span>
        <input class="entrada" bind:value={quemDeu} maxlength="60" autocomplete="off" placeholder="Ex.: Tia Lúcia" />
      </label>
      {#if reserva}
        <small class="dica">Reservado pelo link por <strong>{reserva.nome}</strong>{reserva.recado ? `: “${reserva.recado}”` : '.'}</small>
      {/if}
    {/if}
  </section>

  {#if ganhou}
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    <button class="botao bloco" onclick={receber} disabled={salvando || !quemDeu.trim()}>
      {salvando ? 'Salvando…' : 'Marcar como recebido'}
    </button>
  {:else}
  <CampoValor bind:valor={pago} rotulo="Quanto pagaram (total)"
    dica={original.estimado_centavos !== null ? 'Preenchido com o preço estimado. Ajuste se foi diferente.' : ''} />

  {#if !estado.financas}
    <!-- Ligação com o Nossas Finanças desligada: nada a mostrar. -->
  {:else if original.financas_id}
    <p class="ja-lancado"><Wallet size={16} aria-hidden="true" /> Já foi lançado no Nossas Finanças antes. Não lança de novo.</p>
  {:else}
  <section class="financas" class:aberta={lancar}>
    <label class="interruptor">
      <input type="checkbox" checked={lancar} onchange={mudarLancar} />
      <span><Wallet size={16} aria-hidden="true" /> Lançar também no Nossas Finanças</span>
    </label>
    {#if lancar}
      <CamposFinancas bind:l={lanc} bind:pronto={lancPronto} />
    {/if}
  </section>
  {/if}

  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <button class="botao bloco" onclick={() => confirmar(true)} disabled={salvando || !podeConfirmar}>
    {salvando ? 'Salvando…' : lancar ? 'Marcar como comprado e lançar' : 'Marcar como comprado'}
  </button>
  <button class="botao secundario bloco" onclick={() => confirmar(false)} disabled={salvando}>
    Comprado, sem informar o preço{lancar ? ' (não lança)' : ''}
  </button>
  {/if}
</div>

<style>
  .corpo { display: grid; gap: var(--esp-4); }
  .nome { font-size: var(--fs-500); font-weight: var(--fw-semi); }
  .erro { font-size: var(--fs-200); color: var(--vermelho); padding: var(--esp-3); border-radius: var(--r-1); background: var(--vermelho-suave); }
  .ja-lancado { display: flex; align-items: center; gap: 6px; font-size: var(--fs-200); color: var(--texto-2); }
  .financas { display: grid; gap: var(--esp-3); }
  .financas.aberta { padding: var(--esp-3); border-radius: var(--r-2); border: 1px solid var(--borda); }
  .interruptor { display: inline-flex; align-items: center; gap: var(--esp-2); min-height: 44px; cursor: pointer; font-weight: var(--fw-medium); }
  .interruptor input { width: 20px; height: 20px; accent-color: var(--marinho); }
  .interruptor span { display: inline-flex; align-items: center; gap: 6px; }
  .dica { font-size: var(--fs-200); color: var(--texto-2); }
</style>
