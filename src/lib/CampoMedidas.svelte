<script lang="ts">
  // Tamanho real, em cm: é o tamanho que o produto ganha na maquete.
  import { Ruler } from '@lucide/svelte';
  import type { Snippet } from 'svelte';

  let {
    largura = $bindable(null),
    altura = $bindable(null),
    profundidade = $bindable(null),
    children,
  }: { largura: number | null; altura: number | null; profundidade: number | null; children?: Snippet } = $props();
</script>

<fieldset class="medidas">
  <legend><Ruler size={14} /> Tamanho real (cm) <small>opcional · é o tamanho na maquete</small></legend>
  <div class="tres-medidas">
    <label><span>Largura</span><input class="entrada num" type="number" inputmode="numeric" min="1" max="600" bind:value={largura} placeholder="—" /></label>
    <label><span>Altura</span><input class="entrada num" type="number" inputmode="numeric" min="1" max="300" bind:value={altura} placeholder="—" /></label>
    <label><span>Profund.</span><input class="entrada num" type="number" inputmode="numeric" min="1" max="600" bind:value={profundidade} placeholder="—" /></label>
  </div>
  {@render children?.()}
</fieldset>

<style>
  fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: 6px; min-width: 0; }
  legend { font-size: var(--fs-200); color: var(--texto-2); font-weight: var(--fw-medium); padding: 0; margin-bottom: 6px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  legend small { font-weight: var(--fw-normal); color: var(--texto-3); font-size: var(--fs-100); }
  .tres-medidas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--esp-2); }
  .tres-medidas label { display: grid; gap: 4px; font-size: var(--fs-100); color: var(--texto-3); }
  .tres-medidas input { min-width: 0; text-align: center; -moz-appearance: textfield; appearance: textfield; }
</style>
