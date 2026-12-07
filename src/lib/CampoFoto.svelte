<script lang="ts">
  // Foto do produto: escolher, tirar ou manter o fundo, remover. A foto nova
  // fica aqui até quem usa o campo salvar (nova = blob, tirar = apagar a atual).
  import { onDestroy } from 'svelte';
  import { ImagePlus, Eraser } from '@lucide/svelte';
  import { prepararFoto } from './imagem';

  let {
    atual,
    nova = $bindable(null),
    tirar = $bindable(false),
    nome = '',
    dica = 'Aparece na lista e, no tamanho de verdade, dentro da maquete.',
  }: { atual: string | null; nova?: Blob | null; tirar?: boolean; nome?: string; dica?: string } = $props();

  let arquivo: Blob | null = null;
  let url = $state<string | null>(null);
  let comFundo = $state(false);
  let preparando = $state(false);
  let aviso = $state('');
  const mostrada = $derived(url ?? (tirar ? null : atual));
  onDestroy(() => url && URL.revokeObjectURL(url));

  async function processar() {
    if (!arquivo) return;
    preparando = true;
    aviso = '';
    try {
      const f = await prepararFoto(arquivo, !comFundo);
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(f.blob);
      nova = f.blob;
      tirar = false;
      if (!comFundo && !f.semFundo) aviso = 'O fundo dessa foto não é liso, então ficou como está. Foto de loja, com fundo branco, sai recortada.';
    } catch (e) {
      aviso = e instanceof Error ? e.message : 'Não deu para usar essa foto.';
    } finally {
      preparando = false;
    }
  }

  /** Usa uma foto que veio de outro lugar (a página da loja). */
  export function receber(blob: Blob) {
    arquivo = blob;
    comFundo = false;
    return processar();
  }

  function escolher(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (f) receber(f);
  }

  function alternarFundo() {
    comFundo = !comFundo;
    processar();
  }

  function remover() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    nova = null;
    arquivo = null;
    tirar = !!atual;
    aviso = '';
  }
</script>

<section class="foto">
  <div class="moldura" class:vazia={!mostrada}>
    {#if mostrada}
      <img src={mostrada} alt="Foto de {nome || 'item'}" />
    {:else}
      <ImagePlus size={28} />
    {/if}
    {#if preparando}<span class="processando">Recortando…</span>{/if}
  </div>
  <div class="acoes-foto">
    <strong>Foto do produto</strong>
    <small>{dica}</small>
    <div class="botoes-foto">
      <label class="botao secundario pequeno">
        <ImagePlus size={16} /> {mostrada ? 'Trocar' : 'Escolher foto'}
        <input type="file" accept="image/*" onchange={escolher} hidden />
      </label>
      {#if url}
        <button type="button" class="botao secundario pequeno" onclick={alternarFundo} disabled={preparando} aria-pressed={!comFundo}>
          <Eraser size={16} /> {comFundo ? 'Tirar o fundo' : 'Manter o fundo'}
        </button>
      {/if}
      {#if mostrada}
        <button type="button" class="link" onclick={remover}>Remover</button>
      {/if}
    </div>
    {#if aviso}<small class="aviso-foto">{aviso}</small>{/if}
  </div>
</section>

<style>
  .foto { display: flex; gap: var(--esp-3); align-items: center; }
  .moldura {
    position: relative;
    flex: none;
    display: grid;
    place-items: center;
    width: 92px;
    height: 92px;
    border-radius: var(--r-2);
    border: 1px solid var(--borda);
    /* Xadrez claro: mostra onde a foto ficou transparente. */
    background: repeating-conic-gradient(#f2efe8 0 25%, #ffffff 0 50%) 0 0 / 16px 16px;
    color: var(--texto-3);
    overflow: hidden;
  }
  .moldura.vazia { border-style: dashed; background: var(--superficie-2); }
  .moldura img { width: 100%; height: 100%; object-fit: contain; }
  .processando { position: absolute; inset: 0; display: grid; place-items: center; background: rgb(255 255 255 / 0.85); font-size: var(--fs-100); color: var(--marinho); }
  .acoes-foto { display: grid; gap: 4px; min-width: 0; }
  .acoes-foto small { font-size: var(--fs-100); color: var(--texto-3); }
  .acoes-foto .aviso-foto { color: var(--dourado-texto); }
  .botoes-foto { display: flex; flex-wrap: wrap; align-items: center; gap: var(--esp-2); margin-top: 4px; }
  .pequeno { min-height: 36px; padding: 0 var(--esp-3); font-size: var(--fs-200); cursor: pointer; }
</style>
