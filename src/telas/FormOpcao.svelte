<script lang="ts">
  // Uma opção para o item (o sofá A, o B…): o mesmo que o item tem de
  // produto (preço, link, medidas, foto), para comparar e provar na maquete.
  import { untrack } from 'svelte';
  import { ArrowLeft, Trash, Eye, Check } from '@lucide/svelte';
  import type { Item, Opcao, ProdutoDoLink } from '../../shared/tipos';
  import { linkValido } from '../../shared/texto';
  import { estado } from '../lib/estado.svelte';
  import { api, enderecoFotoOpcao } from '../lib/api';
  import CampoValor from '../lib/CampoValor.svelte';
  import CampoFoto from '../lib/CampoFoto.svelte';
  import CampoMedidas from '../lib/CampoMedidas.svelte';
  import CampoLink from '../lib/CampoLink.svelte';
  import PrecoNaLoja from '../lib/PrecoNaLoja.svelte';

  let { item, editar, voltar }: { item: Item; editar?: Opcao; voltar: () => void } = $props();

  const base = untrack(() => editar);
  let nome = $state(base?.nome ?? '');
  let preco = $state<number | null>(base?.preco_centavos ?? null);
  let link = $state(base?.link ?? '');
  let obs = $state(base?.obs ?? '');
  let largura = $state<number | null>(base?.largura_cm ?? null);
  let altura = $state<number | null>(base?.altura_cm ?? null);
  let profundidade = $state<number | null>(base?.profundidade_cm ?? null);
  let fotoNova = $state<Blob | null>(null);
  let tirarFoto = $state(false);
  let campoFoto: CampoFoto;

  let salvando = $state(false);
  let erro = $state('');
  let confirmar = $state<'apagar' | 'escolher' | null>(null);
  const provando = $derived(!!base && estado.itens.find((i) => i.id === item.id)?.opcao_ativa === base.id);

  async function lido(p: ProdutoDoLink, foto: Blob | null): Promise<string[]> {
    const feito: string[] = [];
    if (p.nome && !nome.trim()) { nome = p.nome; feito.push('nome'); }
    if (p.preco_centavos) { preco = p.preco_centavos; feito.push('preço'); }
    if (p.largura_cm || p.altura_cm || p.profundidade_cm) {
      largura = p.largura_cm ?? largura;
      altura = p.altura_cm ?? altura;
      profundidade = p.profundidade_cm ?? profundidade;
      feito.push('medidas');
    }
    link = p.link;
    if (foto) {
      await campoFoto.receber(foto);
      feito.push('foto');
    }
    return feito;
  }

  const cm = (v: number | null) => (v === null || Number.isNaN(v) ? null : Math.round(v));

  /** Grava e devolve a opção salva (ou null se deu erro). */
  async function gravar(): Promise<Opcao | null> {
    erro = '';
    if (!nome.trim()) return (erro = 'Dê um nome à opção (a loja ou o modelo).'), null;
    if (link.trim() && !linkValido(link)) return (erro = 'Esse link não parece um endereço de site.'), null;
    salvando = true;
    const dados = {
      nome: nome.trim(),
      preco_centavos: preco,
      link: link.trim() || null,
      largura_cm: cm(largura),
      altura_cm: cm(altura),
      profundidade_cm: cm(profundidade),
      obs: obs.trim() || null,
    };
    try {
      let o = base ? await api.editarOpcao(base.id, dados) : await api.criarOpcao(item.id, dados);
      estado.guardarOpcao(o);
      if (fotoNova) o = await api.salvarFotoOpcao(o.id, fotoNova);
      else if (tirarFoto) o = await api.apagarFotoOpcao(o.id);
      estado.guardarOpcao(o);
      return o;
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para salvar.';
      return null;
    } finally {
      salvando = false;
    }
  }

  async function salvar(e: SubmitEvent) {
    e.preventDefault();
    if (await gravar()) {
      estado.avisar(base ? 'Opção salva.' : `“${nome.trim()}” entrou nas opções.`);
      voltar();
    }
  }

  /** Salva e já põe na maquete (ou tira, se já estava). */
  async function provar() {
    const tirar = provando;
    const o = await gravar();
    if (!o) return;
    await estado.provar(item, tirar ? null : o.id);
    estado.avisar(tirar ? 'A maquete voltou ao item.' : `“${o.nome}” está na maquete.`);
    voltar();
  }

  async function escolher() {
    if (confirmar !== 'escolher') return (confirmar = 'escolher');
    const o = await gravar();
    if (!o) return;
    salvando = true;
    try {
      estado.guardar(await api.escolherOpcao(o.id));
      estado.opcoes = estado.opcoes.filter((x) => x.id !== o.id);
      estado.avisar(`“${o.nome}” virou o ${item.nome.toLowerCase()} da lista.`);
      voltar();
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para escolher.';
    } finally {
      salvando = false;
    }
  }

  async function apagar() {
    if (!base) return voltar();
    if (confirmar !== 'apagar') return (confirmar = 'apagar');
    salvando = true;
    try {
      await api.apagarOpcao(base.id);
      estado.tirarOpcao(base.id);
      estado.avisar(`“${base.nome}” saiu das opções.`);
      voltar();
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para apagar.';
      salvando = false;
    }
  }
</script>

<form onsubmit={salvar} novalidate>
  <button type="button" class="link voltar" onclick={voltar}><ArrowLeft size={16} /> {item.nome}</button>
  <p class="explica">{base ? 'Opção' : 'Nova opção'} para comparar antes de comprar. Dá para provar na maquete e, quando decidirem, tocar em “É essa”.</p>

  <CampoLink bind:link aoLer={lido} />

  {#if base}
    {@const atual = estado.opcoes.find((o) => o.id === base.id) ?? base}
    {#if atual.link && link.trim() === atual.link}
      <PrecoNaLoja tipo="opcao" id={atual.id} conferidoEm={atual.conferido_em} erroLeitura={atual.conferido_erro}
        estimado={preco} usar={(c) => { preco = c; estado.avisar('Preço atualizado. Toque em Salvar para gravar.'); }} />
    {/if}
  {/if}

  <label class="campo">
    <span>Nome da opção</span>
    <input class="entrada" bind:value={nome} maxlength="120" placeholder="Ex.: Sofá Lara, Tok&Stok" autocomplete="off" />
  </label>

  <CampoFoto bind:this={campoFoto} atual={base ? enderecoFotoOpcao(base) : null} bind:nova={fotoNova} bind:tirar={tirarFoto} {nome}
    dica="Com foto, a opção aparece de verdade na maquete." />

  <CampoValor bind:valor={preco} rotulo="Preço (cada)" />
  <CampoMedidas bind:largura bind:altura bind:profundidade />

  <label class="campo">
    <span>Observação</span>
    <textarea class="entrada" bind:value={obs} maxlength="500" placeholder="Cor, prazo de entrega, frete…"></textarea>
  </label>

  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}

  <div class="acoes">
    <button class="botao bloco" type="submit" disabled={salvando}>{salvando ? 'Salvando…' : base ? 'Salvar opção' : 'Adicionar opção'}</button>
    <div class="duas">
      <button type="button" class="botao secundario" onclick={provar} disabled={salvando}>
        <Eye size={18} /> {provando ? 'Tirar da maquete' : 'Provar na maquete'}
      </button>
      <button type="button" class="botao secundario" onclick={escolher} disabled={salvando}>
        <Check size={18} /> {confirmar === 'escolher' ? 'Toque de novo' : 'É essa'}
      </button>
    </div>
    {#if confirmar === 'escolher'}
      <small class="dica">O preço, o link, as medidas e a foto desta opção passam para o item, e ela sai da lista de opções.</small>
    {/if}
    {#if base}
      <button type="button" class="botao perigo bloco" onclick={apagar} disabled={salvando}>
        <Trash size={18} /> {confirmar === 'apagar' ? 'Toque de novo para apagar' : 'Apagar opção'}
      </button>
    {/if}
  </div>
</form>

<style>
  form { display: grid; gap: var(--esp-4); }
  .voltar { justify-self: start; display: inline-flex; align-items: center; gap: 4px; }
  .explica { font-size: var(--fs-200); color: var(--texto-3); margin-top: calc(-1 * var(--esp-2)); }
  .erro { font-size: var(--fs-200); color: var(--vermelho); padding: var(--esp-3); border-radius: var(--r-1); background: var(--vermelho-suave); }
  .acoes { display: grid; gap: var(--esp-2); margin-top: var(--esp-2); }
  .duas { display: grid; grid-template-columns: 1fr 1fr; gap: var(--esp-2); }
  .dica { font-size: var(--fs-100); color: var(--dourado-texto); }
</style>
