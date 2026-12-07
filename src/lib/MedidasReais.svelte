<script lang="ts">
  // Medidas de trena dos cômodos (de parede a parede, por dentro). A planta
  // veio de uma imagem com medidas arredondadas; com estas, a maquete e o
  // aviso de "não cabe" ficam no tamanho de verdade.
  import { Ruler, RotateCcw } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { AREAS, medidaDaPlanta, type AreaId, type MedidasReais } from '../../shared/planta';
  import { estado } from './estado.svelte';
  import { api } from './api';

  type Campos = Record<AreaId, { largura: number | null; fundo: number | null }>;
  const vazio = (m: MedidasReais | null): Campos =>
    Object.fromEntries(
      AREAS.map((a) => [a.id, { largura: m?.[a.id]?.largura_cm ?? null, fundo: m?.[a.id]?.fundo_cm ?? null }]),
    ) as Campos;

  let campos = $state<Campos>(untrack(() => vazio(estado.medidas)));
  let salvando = $state(false);
  let erro = $state('');

  const algumaMedida = $derived(!!estado.medidas && Object.keys(estado.medidas).length > 0);
  const mudou = $derived(JSON.stringify(campos) !== JSON.stringify(vazio(estado.medidas)));
  const avisoDe = (id: AreaId, eixo: 'largura' | 'fundo') => estado.avisosMedidas.find((a) => a.area === id && a.eixo === eixo);
  /** O nome que vocês deram ao cômodo ("Banheiro"), não o da planta ("Bwc"). */
  const nomeDe = (id: AreaId) => estado.comodos.find((c) => c.area === id && c.ativo)?.nome ?? AREAS.find((a) => a.id === id)!.nome;

  async function salvar(m: MedidasReais) {
    salvando = true;
    erro = '';
    try {
      const r = await api.salvarMedidas(m);
      estado.trocarMedidas(r.medidas);
      campos = vazio(r.medidas);
      estado.avisar(
        estado.avisosMedidas.length
          ? 'Medidas salvas. Alguma não bateu com os vizinhos: vejam o aviso.'
          : r.medidas ? 'Medidas salvas. A maquete já está no tamanho de vocês.' : 'A planta voltou ao desenho original.',
      );
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para salvar.';
    } finally {
      salvando = false;
    }
  }

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    const m: MedidasReais = {};
    for (const a of AREAS) {
      const c = campos[a.id];
      const n = (v: number | null) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : null);
      if (n(c.largura) || n(c.fundo)) m[a.id] = { largura_cm: n(c.largura), fundo_cm: n(c.fundo) };
    }
    salvar(m);
  }
</script>

<form class="cartao medidas" onsubmit={enviar}>
  <p class="explica">
    <Ruler size={18} aria-hidden="true" />
    <span>
      A planta veio da imagem, com medidas arredondadas. Meçam cada cômodo com a trena, <strong>de parede a parede, por dentro</strong>,
      e a maquete estica para o tamanho de verdade: paredes, portas e móveis juntos. O aviso de “não cabe” passa a usar essas medidas.
    </span>
  </p>
  <p class="obs">Largura é <strong>←→</strong> e fundo é <strong>↑↓</strong>, olhando a planta de cima como na tela inicial. Em branco, fica o desenho.</p>

  <ul class="areas">
    {#each AREAS as a (a.id)}
      {@const planta = medidaDaPlanta(a.id)}
      {@const avL = avisoDe(a.id, 'largura')}
      {@const avF = avisoDe(a.id, 'fundo')}
      <li>
        <span class="nome">{nomeDe(a.id)}</span>
        <label>
          <span>Largura ←→</span>
          <input class="entrada num" class:torto={avL} type="number" inputmode="numeric" min="50" max="2000"
            bind:value={campos[a.id].largura} placeholder={String(planta.largura_cm)} aria-label="Largura de {nomeDe(a.id)} em cm" />
        </label>
        <label>
          <span>Fundo ↑↓</span>
          <input class="entrada num" class:torto={avF} type="number" inputmode="numeric" min="50" max="2000"
            bind:value={campos[a.id].fundo} placeholder={String(planta.fundo_cm)} aria-label="Fundo de {nomeDe(a.id)} em cm" />
        </label>
        {#each [avL, avF].filter(Boolean) as av (av!.eixo)}
          <p class="aviso">
            {av!.eixo === 'largura' ? 'A largura' : 'O fundo'} não bate com os cômodos vizinhos (é a mesma faixa da planta, ou a soma
            deles). A maquete usou {av!.usado_cm} cm: confiram a medida.
          </p>
        {/each}
      </li>
    {/each}
  </ul>
  <p class="obs">Em cm. O número clarinho é o que a planta desenhada tem hoje.</p>

  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <div class="botoes">
    <button class="botao" type="submit" disabled={salvando || !mudou}>{salvando ? 'Salvando…' : 'Salvar medidas'}</button>
    {#if algumaMedida}
      <button class="botao contorno" type="button" disabled={salvando} onclick={() => salvar({})}><RotateCcw size={18} /> Voltar ao desenho</button>
    {/if}
  </div>
</form>

<style>
  .medidas { display: grid; gap: var(--esp-3); }
  .explica { display: flex; gap: var(--esp-2); align-items: flex-start; font-size: var(--fs-300); color: var(--texto-2); }
  .explica :global(svg) { flex: none; margin-top: 2px; color: var(--dourado); }
  .obs { font-size: var(--fs-200); color: var(--texto-3); }
  .areas { list-style: none; margin: 0; padding: 0; display: grid; }
  .areas li { display: grid; grid-template-columns: minmax(0, 1fr) 96px 96px; gap: var(--esp-2); align-items: end; padding: var(--esp-2) 0; border-bottom: 1px solid var(--borda); }
  .areas li:last-child { border-bottom: 0; }
  .nome { font-weight: var(--fw-medium); align-self: center; padding-top: 18px; }
  label { display: grid; gap: 4px; font-size: var(--fs-100); color: var(--texto-3); }
  input { min-width: 0; text-align: center; -moz-appearance: textfield; appearance: textfield; }
  input::placeholder { color: var(--texto-3); opacity: 0.6; }
  .torto { border-color: var(--vermelho); }
  .aviso { grid-column: 1 / -1; font-size: var(--fs-200); color: var(--vermelho); }
  .botoes { display: flex; flex-wrap: wrap; gap: var(--esp-2); }
  .erro { font-size: var(--fs-200); color: var(--vermelho); padding: var(--esp-3); border-radius: var(--r-1); background: var(--vermelho-suave); }
</style>
