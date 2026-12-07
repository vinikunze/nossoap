<script lang="ts">
  // Cadastrar ou editar um item. Só nome e cômodo são obrigatórios: o resto
  // dá para completar depois, quando pesquisarem preço.
  import { untrack } from 'svelte';
  import { onDestroy } from 'svelte';
  import { Minus, Plus, Trash, Undo2, ImagePlus, Ruler, Eraser } from '@lucide/svelte';
  import type { Item, Prioridade } from '../../shared/tipos';
  import { PRIORIDADES } from '../../shared/tipos';
  import { linkValido } from '../../shared/texto';
  import { formatar } from '../../shared/dinheiro';
  import { estado } from '../lib/estado.svelte';
  import { api, novaChave, enderecoFoto } from '../lib/api';
  import { prepararFoto } from '../lib/imagem';
  import CampoValor from '../lib/CampoValor.svelte';
  import Icone from '../lib/Icone.svelte';

  let { editar, comodoInicial, fechar }: { editar?: Item; comodoInicial?: number; fechar: () => void } = $props();

  // Valores iniciais: lidos uma vez ao abrir. A gaveta é recriada a cada item.
  const base = untrack(() => editar);
  const chave = novaChave(); // a mesma em todas as tentativas deste cadastro
  let nome = $state(base?.nome ?? '');
  let comodoId = $state<number | null>(base?.comodo_id ?? untrack(() => comodoInicial) ?? estado.ativos[0]?.id ?? null);
  let quantidade = $state(base?.quantidade ?? 1);
  let prioridade = $state<Prioridade>(base?.prioridade ?? 'logo');
  let estimado = $state<number | null>(base?.estimado_centavos ?? null);
  let pago = $state<number | null>(base?.pago_centavos ?? null);
  let link = $state(base?.link ?? '');
  let obs = $state(base?.obs ?? '');
  // Tamanho real, em cm: é o tamanho que o produto ganha na maquete.
  let largura = $state<number | null>(base?.largura_cm ?? null);
  let altura = $state<number | null>(base?.altura_cm ?? null);
  let profundidade = $state<number | null>(base?.profundidade_cm ?? null);

  // Foto: escolhida aqui, enviada só ao salvar. 'tirar' = apagar a que existe.
  let arquivo: File | null = null;
  let fotoNova = $state<{ blob: Blob; url: string; semFundo: boolean } | null>(null);
  let tirarFoto = $state(false);
  let comFundo = $state(false);
  let preparando = $state(false);
  let avisoFoto = $state('');
  const fotoAtual = $derived(fotoNova?.url ?? (tirarFoto || !base ? null : enderecoFoto(base)));
  onDestroy(() => fotoNova && URL.revokeObjectURL(fotoNova.url));

  async function processar() {
    if (!arquivo) return;
    preparando = true;
    avisoFoto = '';
    try {
      const f = await prepararFoto(arquivo, !comFundo);
      if (fotoNova) URL.revokeObjectURL(fotoNova.url);
      fotoNova = { blob: f.blob, url: URL.createObjectURL(f.blob), semFundo: f.semFundo };
      tirarFoto = false;
      if (!comFundo && !f.semFundo) avisoFoto = 'O fundo dessa foto não é liso, então ficou como está. Foto de loja, com fundo branco, sai recortada.';
    } catch (e) {
      avisoFoto = e instanceof Error ? e.message : 'Não deu para usar essa foto.';
    } finally {
      preparando = false;
    }
  }

  function escolher(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    arquivo = input.files?.[0] ?? null;
    input.value = '';
    comFundo = false;
    processar();
  }

  function alternarFundo() {
    comFundo = !comFundo;
    processar();
  }

  function removerFoto() {
    if (fotoNova) URL.revokeObjectURL(fotoNova.url);
    fotoNova = null;
    arquivo = null;
    tirarFoto = !!base?.foto;
    avisoFoto = '';
  }

  const cm = (v: number | null) => (v === null || Number.isNaN(v) ? null : Math.round(v));
  let salvando = $state(false);
  let erro = $state('');
  let confirmarApagar = $state(false);

  // O cômodo atual aparece mesmo se estiver arquivado, para não sumir da escolha.
  const opcoes = $derived(estado.comodos.filter((c) => c.ativo || c.id === base?.comodo_id));
  const linkRuim = $derived(link.trim() !== '' && linkValido(link) === null);
  const totalEstimado = $derived(estimado !== null && quantidade > 1 ? estimado * quantidade : null);

  async function salvar(e: SubmitEvent) {
    e.preventDefault();
    erro = '';
    if (!nome.trim()) return (erro = 'Dê um nome ao item.');
    if (comodoId === null) return (erro = 'Escolha um cômodo.');
    if (linkRuim) return (erro = 'Esse link não parece um endereço de site.');
    salvando = true;
    const dados = {
      comodo_id: comodoId,
      nome: nome.trim(),
      quantidade,
      prioridade,
      estimado_centavos: estimado,
      pago_centavos: pago,
      link: link.trim() || null,
      obs: obs.trim() || null,
      largura_cm: cm(largura),
      altura_cm: cm(altura),
      profundidade_cm: cm(profundidade),
    };
    try {
      let item = base ? await api.editarItem(base.id, dados) : await api.criarItem({ ...dados, chave });
      estado.guardar(item);
      if (fotoNova) item = await api.salvarFoto(item.id, fotoNova.blob);
      else if (tirarFoto) item = await api.apagarFoto(item.id);
      estado.guardar(item);
      estado.avisar(base ? 'Item salvo.' : `“${item.nome}” entrou na lista.`);
      fechar();
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para salvar.';
    } finally {
      salvando = false;
    }
  }

  async function apagar() {
    if (!base) return;
    if (!confirmarApagar) return (confirmarApagar = true);
    salvando = true;
    try {
      await api.apagarItem(base.id);
      estado.tirar(base.id);
      estado.avisar(`“${base.nome}” foi apagado.`);
      fechar();
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para apagar.';
      salvando = false;
    }
  }

  async function desmarcar() {
    if (!base) return;
    await estado.desfazer(base);
    fechar();
  }

  const dataCompra = (iso: string) =>
    new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' });
</script>

<form onsubmit={salvar} novalidate>
  <label class="campo">
    <span>Nome</span>
    <input class="entrada" bind:value={nome} maxlength="120" placeholder="Ex.: Jogo de talheres 24 peças" autocomplete="off" />
  </label>

  <section class="foto">
    <div class="moldura" class:vazia={!fotoAtual}>
      {#if fotoAtual}
        <img src={fotoAtual} alt="Foto de {nome || 'item'}" />
      {:else}
        <ImagePlus size={28} />
      {/if}
      {#if preparando}<span class="processando">Recortando…</span>{/if}
    </div>
    <div class="acoes-foto">
      <strong>Foto do produto</strong>
      <small>Aparece na lista e, no tamanho de verdade, dentro da maquete.</small>
      <div class="botoes-foto">
        <label class="botao secundario pequeno">
          <ImagePlus size={16} /> {fotoAtual ? 'Trocar' : 'Escolher foto'}
          <input type="file" accept="image/*" onchange={escolher} hidden />
        </label>
        {#if fotoNova}
          <button type="button" class="botao secundario pequeno" onclick={alternarFundo} disabled={preparando} aria-pressed={!comFundo}>
            <Eraser size={16} /> {comFundo ? 'Tirar o fundo' : 'Manter o fundo'}
          </button>
        {/if}
        {#if fotoAtual}
          <button type="button" class="link" onclick={removerFoto}>Remover</button>
        {/if}
      </div>
      {#if avisoFoto}<small class="aviso-foto">{avisoFoto}</small>{/if}
    </div>
  </section>

  <fieldset>
    <legend>Cômodo</legend>
    <div class="opcoes">
      {#each opcoes as c (c.id)}
        <button type="button" class="chip" aria-pressed={comodoId === c.id} onclick={() => (comodoId = c.id)}>
          <Icone nome={c.icone} tamanho={16} /> {c.nome}
        </button>
      {/each}
    </div>
  </fieldset>

  <fieldset>
    <legend>Prioridade</legend>
    <div class="opcoes tres">
      {#each PRIORIDADES as p (p.valor)}
        <button type="button" class="chip prio" aria-pressed={prioridade === p.valor} onclick={() => (prioridade = p.valor)}>
          <strong>{p.nome}</strong><small>{p.dica}</small>
        </button>
      {/each}
    </div>
  </fieldset>

  <div class="dupla">
    <div class="campo">
      <span id="rot-qtd">Quantidade</span>
      <div class="passo" role="group" aria-labelledby="rot-qtd">
        <button type="button" onclick={() => (quantidade = Math.max(1, quantidade - 1))} disabled={quantidade <= 1} aria-label="Menos um">
          <Minus size={18} />
        </button>
        <input class="num" type="number" min="1" max="999" inputmode="numeric" bind:value={quantidade} aria-labelledby="rot-qtd"
          onblur={() => (quantidade = Math.min(999, Math.max(1, Math.round(Number(quantidade) || 1))))} />
        <button type="button" onclick={() => (quantidade = Math.min(999, quantidade + 1))} aria-label="Mais um">
          <Plus size={18} />
        </button>
      </div>
    </div>
    <CampoValor bind:valor={estimado} rotulo="Preço estimado (cada)"
      dica={totalEstimado !== null ? `Total: ${formatar(totalEstimado)}` : ''} />
  </div>

  <fieldset class="medidas">
    <legend><Ruler size={14} /> Tamanho real (cm) <small>opcional · é o tamanho na maquete</small></legend>
    <div class="tres-medidas">
      <label><span>Largura</span><input class="entrada num" type="number" inputmode="numeric" min="1" max="600" bind:value={largura} placeholder="—" /></label>
      <label><span>Altura</span><input class="entrada num" type="number" inputmode="numeric" min="1" max="300" bind:value={altura} placeholder="—" /></label>
      <label><span>Profund.</span><input class="entrada num" type="number" inputmode="numeric" min="1" max="600" bind:value={profundidade} placeholder="—" /></label>
    </div>
  </fieldset>

  <label class="campo">
    <span>Link da loja</span>
    <input class="entrada" type="url" inputmode="url" bind:value={link} placeholder="Cole o link do produto" autocomplete="off" aria-invalid={linkRuim} />
    {#if linkRuim}<small class="ruim">Esse link não parece um endereço de site.</small>{/if}
  </label>

  <label class="campo">
    <span>Observação</span>
    <textarea class="entrada" bind:value={obs} maxlength="500" placeholder="Cor, medida, modelo…"></textarea>
  </label>

  {#if base?.comprado}
    <section class="comprado">
      <p><strong>Comprado</strong>{#if base.comprado_em} em {dataCompra(base.comprado_em)}{/if}</p>
      <CampoValor bind:valor={pago} rotulo="Quanto pagaram (total)" />
      <button type="button" class="botao secundario" onclick={desmarcar} disabled={salvando}>
        <Undo2 size={18} /> Desmarcar comprado
      </button>
    </section>
  {/if}

  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}

  <div class="acoes">
    <button class="botao bloco" type="submit" disabled={salvando}>{salvando ? 'Salvando…' : base ? 'Salvar' : 'Adicionar à lista'}</button>
    {#if base}
      <button type="button" class="botao perigo bloco" onclick={apagar} disabled={salvando}>
        <Trash size={18} /> {confirmarApagar ? 'Toque de novo para apagar' : 'Apagar item'}
      </button>
    {/if}
  </div>
</form>

<style>
  form { display: grid; gap: var(--esp-4); }
  fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: 6px; min-width: 0; }
  legend { font-size: var(--fs-200); color: var(--texto-2); font-weight: var(--fw-medium); padding: 0; margin-bottom: 6px; }
  .opcoes { display: flex; flex-wrap: wrap; gap: var(--esp-2); }
  .opcoes :global(svg) { flex: none; }
  .tres { display: grid; grid-template-columns: repeat(3, 1fr); }
  .prio { display: grid; justify-items: center; gap: 0; padding: var(--esp-2); min-height: 56px; white-space: normal; text-align: center; }
  .prio small { font-size: var(--fs-100); opacity: 0.85; font-weight: var(--fw-normal); }

  .dupla { display: grid; grid-template-columns: auto 1fr; gap: var(--esp-3); align-items: start; }
  .passo {
    display: flex;
    align-items: center;
    height: 48px;
    border: 1px solid var(--borda);
    border-radius: var(--r-1);
    background: var(--superficie);
  }
  .passo button { display: grid; place-items: center; width: 44px; height: 100%; border: 0; background: none; color: var(--marinho); }
  .passo button:disabled { color: var(--texto-3); opacity: 0.5; }
  .passo input {
    width: 3.5ch;
    border: 0;
    background: none;
    text-align: center;
    font-weight: var(--fw-semi);
    -moz-appearance: textfield;
    appearance: textfield;
  }
  .passo input::-webkit-inner-spin-button, .passo input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }

  .comprado { display: grid; gap: var(--esp-3); padding: var(--esp-4); border-radius: var(--r-2); background: var(--verde-suave); }
  .comprado p { color: var(--verde); }

  .ruim, .erro { font-size: var(--fs-200); color: var(--vermelho); }
  .erro { padding: var(--esp-3); border-radius: var(--r-1); background: var(--vermelho-suave); }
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
  .medidas legend { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .medidas legend small { font-weight: var(--fw-normal); color: var(--texto-3); font-size: var(--fs-100); }
  .tres-medidas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--esp-2); }
  .tres-medidas label { display: grid; gap: 4px; font-size: var(--fs-100); color: var(--texto-3); }
  .tres-medidas input { min-width: 0; text-align: center; -moz-appearance: textfield; appearance: textfield; }
  .acoes { display: grid; gap: var(--esp-2); margin-top: var(--esp-2); }
</style>
