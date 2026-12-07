<script lang="ts">
  // Link da loja, com "Preencher": a API lê a página do produto e devolve
  // nome, preço, foto e medidas. Muitas lojas grandes bloqueiam leitura
  // automática ou montam a página só no navegador; aí avisa e segue à mão.
  import { Wand } from '@lucide/svelte';
  import type { ProdutoDoLink } from '../../shared/tipos';
  import { linkValido } from '../../shared/texto';
  import { api, baixarImagemDoLink } from './api';

  let {
    link = $bindable(''),
    aoLer,
  }: { link: string; aoLer: (p: ProdutoDoLink, foto: Blob | null) => Promise<string[]> | string[] } = $props();

  const uid = $props.id();
  let lendo = $state(false);
  let resposta = $state<{ texto: string; ruim?: boolean } | null>(null);
  const linkRuim = $derived(link.trim() !== '' && linkValido(link) === null);

  async function preencher() {
    if (!link.trim() || linkRuim) return;
    lendo = true;
    resposta = null;
    try {
      const p = await api.lerLink(link.trim());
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
      resposta = {
        texto: (achou.length ? `Preenchi: ${achou.join(', ')}.` : 'Não mudei nada.') +
          (faltou.length ? ` Não achei na página: ${faltou.join(', ')}.` : '') + ' Confiram antes de salvar.',
      };
    } catch (e) {
      resposta = { texto: e instanceof Error ? e.message : 'Não deu para ler essa página.', ruim: true };
    } finally {
      lendo = false;
    }
  }
</script>

<div class="campo">
  <label for="link-{uid}">Link da loja</label>
  <div class="linha">
    <input id="link-{uid}" class="entrada" type="url" inputmode="url" bind:value={link} placeholder="Cole o link do produto" autocomplete="off" aria-invalid={linkRuim} />
    <button type="button" class="botao secundario" onclick={preencher} disabled={lendo || !link.trim() || linkRuim}
      title="Ler a página da loja e preencher nome, preço, foto e medidas">
      <Wand size={16} /> {lendo ? 'Lendo…' : 'Preencher'}
    </button>
  </div>
  {#if linkRuim}<small class="ruim">Esse link não parece um endereço de site.</small>{/if}
  {#if resposta}<small class:ruim={resposta.ruim} class="resposta" role="status">{resposta.texto}</small>{/if}
</div>

<style>
  .campo > label { font-size: var(--fs-200); color: var(--texto-2); font-weight: var(--fw-medium); }
  .linha { display: flex; gap: var(--esp-2); }
  .linha input { flex: 1; min-width: 0; }
  .linha .botao { flex: none; min-height: 48px; padding: 0 var(--esp-3); }
  .resposta { font-size: var(--fs-100); color: var(--texto-2); }
  .ruim { font-size: var(--fs-200); color: var(--vermelho); }
</style>
