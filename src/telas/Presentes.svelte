<script lang="ts">
  // A página pública da lista de presentes (/presentes/<código>). Sem login:
  // o código no endereço é a chave. Mostra só o que o casal marcou como
  // "pode ser presente" e ainda não comprou, sem preço. Quem reserva guarda,
  // neste aparelho, o código para desfazer.
  import { onMount, untrack } from 'svelte';
  import { Gift, ExternalLink, Check, Undo2 } from '@lucide/svelte';
  import type { Presente } from '../../shared/tipos';
  import { api } from '../lib/api';
  import { dominio } from '../../shared/texto';
  import Icone from '../lib/Icone.svelte';

  let { codigo }: { codigo: string } = $props();

  const GUARDADO = untrack(() => `nossoap:minhas-reservas:${codigo}`);
  let itens = $state<Presente[] | null>(null);
  let erro = $state('');
  let minhas = $state<Record<number, string>>(JSON.parse(localStorage.getItem(GUARDADO) ?? '{}'));
  let escolhendo = $state<number | null>(null);
  let nome = $state(localStorage.getItem('nossoap:meu-nome') ?? '');
  let recado = $state('');
  let enviando = $state(false);
  let erroForm = $state('');

  const grupos = $derived.by(() => {
    const g = new Map<string, { comodo: string; icone: string; itens: Presente[] }>();
    for (const i of itens ?? []) {
      const x = g.get(i.comodo) ?? { comodo: i.comodo, icone: i.icone, itens: [] };
      x.itens.push(i);
      g.set(i.comodo, x);
    }
    return [...g.values()];
  });
  const livres = $derived((itens ?? []).filter((i) => !i.reservado).length);

  function guardar() {
    localStorage.setItem(GUARDADO, JSON.stringify(minhas));
  }

  async function carregar() {
    try {
      itens = (await api.convite(codigo)).itens;
      // Reserva que sumiu (o casal tirou, ou o item foi comprado) sai daqui também.
      const ids = new Set(itens.filter((i) => i.reservado).map((i) => i.id));
      minhas = Object.fromEntries(Object.entries(minhas).filter(([id]) => ids.has(Number(id))));
      guardar();
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para abrir a lista.';
    }
  }

  onMount(() => {
    document.title = 'Lista de presentes · nosso ap.';
    const robo = document.createElement('meta');
    robo.name = 'robots';
    robo.content = 'noindex, nofollow';
    document.head.appendChild(robo);
    carregar();
  });

  async function reservar(e: SubmitEvent, i: Presente) {
    e.preventDefault();
    if (!nome.trim()) return (erroForm = 'Diga seu nome, para o casal saber.');
    enviando = true;
    erroForm = '';
    try {
      const r = await api.reservar(codigo, i.id, nome.trim(), recado.trim() || null);
      minhas[i.id] = r.codigo;
      guardar();
      localStorage.setItem('nossoap:meu-nome', nome.trim());
      i.reservado = 1;
      escolhendo = null;
      recado = '';
    } catch (e) {
      erroForm = e instanceof Error ? e.message : 'Não deu para reservar.';
      // Alguém reservou antes: atualiza a lista.
      await carregar();
    } finally {
      enviando = false;
    }
  }

  async function desfazer(i: Presente) {
    const c = minhas[i.id];
    if (!c) return;
    try {
      await api.desfazerReserva(codigo, i.id, c);
    } catch {
      /* já não existia: limpa do mesmo jeito */
    }
    delete minhas[i.id];
    guardar();
    i.reservado = 0;
  }

  const foto = (i: Presente) => (i.foto ? `/api/convite/${encodeURIComponent(codigo)}/fotos/${i.id}?v=${encodeURIComponent(i.foto)}` : null);
</script>

<main>
  <header class="topo">
    <p class="marca">nosso ap.</p>
    <h1><Gift size={26} aria-hidden="true" /> Lista de presentes</h1>
    <p>Coisas que ainda faltam na casa nova. Escolha uma, toque em <strong>“Eu dou esse”</strong> e ela fica separada para você: ninguém mais escolhe a mesma.</p>
  </header>

  {#if erro}
    <p class="cartao aviso">{erro}</p>
  {:else if !itens}
    <p class="carregando">Abrindo a lista…</p>
  {:else if itens.length === 0}
    <p class="cartao aviso">Nada na lista agora. Volte daqui a pouco!</p>
  {:else}
    <p class="contagem num">{livres} de {itens.length} ainda {livres === 1 ? 'livre' : 'livres'}</p>
    {#each grupos as g (g.comodo)}
      <section>
        <h2><span class="icone-comodo"><Icone nome={g.icone} tamanho={18} /></span> {g.comodo}</h2>
        <ul>
          {#each g.itens as i (i.id)}
            {@const f = foto(i)}
            {@const minha = !!minhas[i.id]}
            <li class="cartao" class:reservado={i.reservado && !minha} class:minha>
              <div class="linha">
                <span class="foto">{#if f}<img src={f} alt="" loading="lazy" />{:else}<Gift size={22} aria-hidden="true" />{/if}</span>
                <div class="texto">
                  <p class="nome">{#if i.quantidade > 1}<span class="num">{i.quantidade}× </span>{/if}{i.nome}</p>
                  {#if i.link}
                    <a href={i.link} target="_blank" rel="noopener noreferrer" class="loja">
                      Ver na loja ({dominio(i.link)}) <ExternalLink size={13} aria-hidden="true" />
                    </a>
                  {/if}
                </div>
              </div>
              {#if minha}
                <p class="estado sua"><Check size={16} aria-hidden="true" /> Você vai dar este. Obrigado!</p>
                <button class="link" onclick={() => desfazer(i)}><Undo2 size={14} /> Mudei de ideia</button>
              {:else if i.reservado}
                <p class="estado">Alguém já vai dar este.</p>
              {:else if escolhendo === i.id}
                <form onsubmit={(e) => reservar(e, i)} novalidate>
                  <label class="campo">
                    <span>Seu nome</span>
                    <input class="entrada" bind:value={nome} maxlength="60" autocomplete="name" placeholder="Ex.: Tia Ana" />
                  </label>
                  <label class="campo">
                    <span>Recado (opcional)</span>
                    <input class="entrada" bind:value={recado} maxlength="300" placeholder="Ex.: na cor cinza, se der" />
                  </label>
                  {#if erroForm}<p class="erro" role="alert">{erroForm}</p>{/if}
                  <div class="botoes">
                    <button class="botao" type="submit" disabled={enviando}>{enviando ? 'Separando…' : 'Confirmar'}</button>
                    <button class="botao secundario" type="button" onclick={() => (escolhendo = null)}>Cancelar</button>
                  </div>
                </form>
              {:else}
                <button class="botao contorno" onclick={() => { escolhendo = i.id; erroForm = ''; }}><Gift size={16} /> Eu dou esse</button>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}
    <p class="rodape">A reserva fica guardada neste aparelho: para desfazer, abra o link por aqui mesmo.</p>
  {/if}
</main>

<style>
  main { max-width: 640px; margin: 0 auto; padding: var(--esp-5) var(--esp-4) 48px; display: grid; gap: var(--esp-4); }
  .topo { display: grid; gap: var(--esp-2); padding: var(--esp-5); border-radius: var(--r-3); background: var(--heroi); color: #fff; }
  .topo .marca { font-weight: var(--fw-bold); color: var(--dourado-claro); }
  .topo h1 { display: flex; align-items: center; gap: var(--esp-2); font-size: var(--fs-700); margin: 0; }
  .topo p { color: rgb(255 255 255 / 0.85); font-size: var(--fs-300); }
  .contagem, .carregando, .rodape { font-size: var(--fs-200); color: var(--texto-3); }
  h2 { display: flex; align-items: center; gap: var(--esp-2); font-size: var(--fs-500); font-weight: var(--fw-semi); margin: var(--esp-3) 0 var(--esp-2); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--esp-2); }
  li { display: grid; gap: var(--esp-3); }
  li.reservado { opacity: 0.6; }
  li.minha { border-color: var(--dourado); }
  .linha { display: flex; gap: var(--esp-3); align-items: center; }
  .foto { flex: none; display: grid; place-items: center; width: 64px; height: 64px; border-radius: 10px; background: var(--superficie-2); color: var(--texto-3); overflow: hidden; }
  .foto img { width: 100%; height: 100%; object-fit: contain; }
  .texto { min-width: 0; display: grid; gap: 4px; }
  .nome { font-weight: var(--fw-semi); overflow-wrap: anywhere; }
  .loja { display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-200); color: var(--marinho); }
  .estado { font-size: var(--fs-200); color: var(--texto-3); }
  .estado.sua { display: inline-flex; align-items: center; gap: 6px; color: var(--dourado-texto); font-weight: var(--fw-semi); }
  li > .link { justify-self: start; display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-200); }
  li > .botao { justify-self: start; }
  form { display: grid; gap: var(--esp-3); }
  .botoes { display: flex; flex-wrap: wrap; gap: var(--esp-2); }
  .erro { font-size: var(--fs-200); color: var(--vermelho); padding: var(--esp-3); border-radius: var(--r-1); background: var(--vermelho-suave); }
  .aviso { text-align: center; }
</style>
