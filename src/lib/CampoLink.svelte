<script lang="ts">
  // Link da loja. Colou um link novo: a API lê a página do produto sozinha e
  // devolve nome, preço, foto e medidas (pedido do Vini em 07/12/2026: "subisse
  // o link e ele já puxasse automaticamente"). O botão fica para ler de novo.
  // Muitas lojas grandes bloqueiam leitura automática; aí vem só o nome, tirado
  // do próprio link, e um aviso.
  import { untrack } from 'svelte';
  import { Wand } from '@lucide/svelte';
  import type { ProdutoDoLink } from '../../shared/tipos';
  import { linkValido } from '../../shared/texto';
  import { api, baixarImagemDoLink } from './api';

  let {
    link = $bindable(''),
    aoLer,
    rotulo = 'Link da loja',
    dica = '',
    focar = false,
    lerAoAbrir = false,
  }: {
    link: string;
    aoLer: (p: ProdutoDoLink, foto: Blob | null) => Promise<string[]> | string[];
    rotulo?: string;
    dica?: string;
    focar?: boolean;
    /** Veio de "Compartilhar" da loja: lê o link assim que abre. */
    lerAoAbrir?: boolean;
  } = $props();

  const uid = $props.id();
  let lendo = $state(false);
  let resposta = $state<{ texto: string; ruim?: boolean; aviso?: boolean } | null>(null);
  const linkRuim = $derived(link.trim() !== '' && linkValido(link) === null);

  // O link que veio salvo não é lido de novo ao abrir: só um link novo.
  let lidoPorUltimo = untrack(() => (lerAoAbrir ? '' : link.trim()));
  let espera: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const l = link.trim();
    clearTimeout(espera);
    if (!l || l === lidoPorUltimo || linkValido(l) === null) return;
    // Espera parar de digitar; colar dispara quase na hora.
    espera = setTimeout(() => preencher(), 500);
    return () => clearTimeout(espera);
  });

  function focarSe(el: HTMLInputElement) {
    if (focar && matchMedia('(pointer: fine)').matches) el.focus();
  }

  async function preencher() {
    const pedido = link.trim();
    if (!pedido || linkRuim || lendo) return;
    lidoPorUltimo = pedido;
    lendo = true;
    resposta = null;
    try {
      const p = await api.lerLink(pedido);
      if (link.trim() !== pedido) return; // trocaram o link enquanto lia
      lidoPorUltimo = p.link;
      let foto: Blob | null = null;
      let semFoto = '';
      if (p.imagem) {
        try {
          foto = await baixarImagemDoLink(p.imagem);
        } catch {
          semFoto = 'a foto não baixou';
        }
      }
      const achou = await aoLer(p, foto);
      const faltou = [
        !p.nome && 'nome',
        !p.preco_centavos && 'preço',
        semFoto || (!p.imagem && 'foto'),
        !p.largura_cm && !p.altura_cm && !p.profundidade_cm && 'medidas',
      ].filter(Boolean);
      const feito = achou.length ? `Preenchi: ${achou.join(', ')}.` : 'Não mudei nada.';
      resposta = p.aviso
        ? { texto: `${p.aviso} ${feito}`, aviso: true }
        : { texto: feito + (faltou.length ? ` Não achei na página: ${faltou.join(', ')}.` : '') + ' Confiram antes de salvar.' };
    } catch (e) {
      resposta = { texto: e instanceof Error ? e.message : 'Não deu para ler essa página.', ruim: true };
    } finally {
      lendo = false;
    }
  }
</script>

<div class="campo">
  <label for="link-{uid}">{rotulo}</label>
  <div class="linha">
    <input id="link-{uid}" class="entrada" type="url" inputmode="url" bind:value={link} placeholder="Cole o link do produto" autocomplete="off" aria-invalid={linkRuim} use:focarSe />
    <button type="button" class="botao secundario" onclick={preencher} disabled={lendo || !link.trim() || linkRuim}
      title="Ler a página da loja e preencher nome, preço, foto e medidas">
      <Wand size={16} /> {lendo ? 'Lendo…' : resposta ? 'Ler de novo' : 'Ler'}
    </button>
  </div>
  {#if linkRuim}
    <small class="ruim">Esse link não parece um endereço de site.</small>
  {:else if lendo}
    <small class="resposta" role="status">Lendo a página da loja…</small>
  {:else if resposta}
    <small class:ruim={resposta.ruim} class:aviso={resposta.aviso} class="resposta" role="status">{resposta.texto}</small>
  {:else if dica}
    <small class="resposta">{dica}</small>
  {/if}
</div>

<style>
  .campo > label { font-size: var(--fs-200); color: var(--texto-2); font-weight: var(--fw-medium); }
  .linha { display: flex; gap: var(--esp-2); }
  .linha input { flex: 1; min-width: 0; }
  .linha .botao { flex: none; min-height: 48px; padding: 0 var(--esp-3); }
  .resposta { font-size: var(--fs-100); color: var(--texto-2); }
  .resposta.aviso { color: var(--dourado-texto); font-weight: var(--fw-medium); }
  .ruim { font-size: var(--fs-200); color: var(--vermelho); }
</style>
