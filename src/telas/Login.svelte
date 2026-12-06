<script lang="ts">
  // Tela de login com usuário e senha (pedido do Vini em 06/12/2026), para
  // outras pessoas entrarem. Ao fundo, a planta do apartamento desenhada em
  // dourado a partir das mesmas medidas da maquete (shared/planta.ts).
  import { User, Lock, Eye, EyeOff, ArrowRight, LoaderCircle } from '@lucide/svelte';
  import { PAREDES, PORTAS, JANELAS, LARGURA, FUNDO } from '../../shared/planta';
  import { api } from '../lib/api';

  let { aoEntrar }: { aoEntrar: () => void } = $props();

  let usuario = $state('');
  let senha = $state('');
  let ver = $state(false);
  let enviando = $state(false);
  let erro = $state('');

  async function entrar(e: SubmitEvent) {
    e.preventDefault();
    erro = '';
    if (!usuario.trim() || !senha) return (erro = 'Preencha usuário e senha.');
    enviando = true;
    try {
      await api.entrar(usuario.trim(), senha);
      senha = '';
      aoEntrar();
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não deu para entrar.';
      enviando = false;
    }
  }

  // Planta em perspectiva isométrica: x e z da planta viram um losango.
  const ESCALA = 34;
  const iso = (x: number, z: number) => [(x - z) * ESCALA * 0.866, (x + z) * ESCALA * 0.5] as const;
  const linha = (x1: number, z1: number, x2: number, z2: number) => {
    const [a, b] = iso(x1, z1);
    const [c, d] = iso(x2, z2);
    return `M${a.toFixed(1)} ${b.toFixed(1)}L${c.toFixed(1)} ${d.toFixed(1)}`;
  };
  const paredes = PAREDES.map(([x1, z1, x2, z2]) => linha(x1, z1, x2, z2));
  const janelas = JANELAS.map((j) => linha(...j.trecho));
  // Porta: o arco de abertura, de 90°, como na planta de arquiteto.
  const arcos = PORTAS.map((p) => {
    const r = p.ate - p.de;
    const pts: string[] = [];
    for (let k = 0; k <= 12; k++) {
      const t = (k / 12) * (Math.PI / 2);
      const ao = Math.cos(t) * r;
      const fora = Math.sin(t) * r * p.abre;
      const u = p.dobradica === 'inicio' ? p.de + ao : p.ate - ao;
      const [x, z] = p.eixo === 'x' ? [u, p.linha + fora] : [p.linha + fora, u];
      const [a, b] = iso(x, z);
      pts.push(`${k ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`);
    }
    return pts.join('');
  });
  const cantos = [iso(0, 0), iso(LARGURA, 0), iso(LARGURA, FUNDO), iso(0, FUNDO)];
  const minX = Math.min(...cantos.map((c) => c[0])) - 20;
  const maxX = Math.max(...cantos.map((c) => c[0])) + 20;
  const minY = Math.min(...cantos.map((c) => c[1])) - 20;
  const maxY = Math.max(...cantos.map((c) => c[1])) + 20;
  const caixa = `${minX.toFixed(0)} ${minY.toFixed(0)} ${(maxX - minX).toFixed(0)} ${(maxY - minY).toFixed(0)}`;
</script>

<div class="login">
  <section class="vitrine" aria-hidden="true">
    <div class="marca">
      <span class="palavra">nosso ap<span class="ponto">.</span></span>
      <span class="casal">Vinícius &amp; Sophia</span>
    </div>
    <svg class="planta" viewBox={caixa} role="presentation">
      <g class="paredes">
        {#each paredes as d, i (i)}<path {d} pathLength="1" style:--atraso="{i * 70}ms" />{/each}
      </g>
      <g class="arcos">
        {#each arcos as d, i (i)}<path {d} pathLength="1" style:--atraso="{900 + i * 120}ms" />{/each}
      </g>
      <g class="janelas">
        {#each janelas as d, i (i)}<path {d} pathLength="1" style:--atraso="{1100 + i * 90}ms" />{/each}
      </g>
    </svg>
    <p class="lema">A casa nova,<br /><em>item por item.</em></p>
  </section>

  <section class="painel">
    <form class="cartao-login" onsubmit={entrar} novalidate>
      <header>
        <p class="sobre">Acesso à lista</p>
        <h1>Bem-vindo de volta</h1>
        <p class="apoio">Entre para ver o que já compramos e o que ainda falta para o apartamento.</p>
      </header>

      <label class="campo-login">
        <span>Usuário</span>
        <div class="caixa-entrada">
          <User size={18} />
          <input bind:value={usuario} name="username" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="seu usuário" />
        </div>
      </label>

      <label class="campo-login">
        <span>Senha</span>
        <div class="caixa-entrada">
          <Lock size={18} />
          <input bind:value={senha} name="password" type={ver ? 'text' : 'password'} autocomplete="current-password" placeholder="sua senha" />
          <button type="button" class="olho" onclick={() => (ver = !ver)} aria-label={ver ? 'Esconder a senha' : 'Mostrar a senha'} aria-pressed={ver}>
            {#if ver}<EyeOff size={18} />{:else}<Eye size={18} />{/if}
          </button>
        </div>
      </label>

      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}

      <button class="botao bloco entrar" type="submit" disabled={enviando}>
        {#if enviando}<LoaderCircle size={18} class="girando" /> Entrando…{:else}Entrar <ArrowRight size={18} />{/if}
      </button>

      <p class="rodape">Acesso privado da família. Pediu acesso e não recebeu? Fale com o Vini ou a Sophia.</p>
    </form>
  </section>
</div>

<style>
  .login {
    min-height: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr;
    /* Coluna presa na largura da tela: sem isso o conteúdo a esticava no celular. */
    grid-template-columns: minmax(0, 1fr);
    background: var(--fundo);
  }

  /* ---------- lado da marca ---------- */
  .vitrine {
    position: relative;
    overflow: hidden;
    display: grid;
    align-content: space-between;
    gap: var(--esp-4);
    padding: calc(var(--esp-5) + env(safe-area-inset-top)) var(--esp-5) 64px;
    background:
      radial-gradient(ellipse at 80% 10%, rgb(230 199 115 / 0.16), transparent 55%),
      linear-gradient(160deg, #1f3463 0%, #14213d 70%, #101a31 100%);
    color: #fff;
  }
  .marca { display: grid; gap: 6px; position: relative; z-index: 1; }
  .palavra { font-size: var(--fs-700); font-weight: var(--fw-bold); letter-spacing: -0.03em; line-height: 1; }
  .ponto { color: var(--dourado-claro); }
  .casal { font-size: var(--fs-100); font-weight: var(--fw-semi); letter-spacing: 0.14em; text-transform: uppercase; color: rgb(255 255 255 / 0.7); }
  /* No celular, a planta é pequena: o formulário tem que aparecer sem rolar. */
  .planta { width: min(62%, 300px); height: auto; justify-self: center; margin: 0; overflow: visible; }
  .planta path { fill: none; stroke-linecap: round; stroke-dasharray: 1; stroke-dashoffset: 1; animation: desenhar 900ms cubic-bezier(0.4, 0, 0.2, 1) forwards; animation-delay: var(--atraso); }
  .paredes path { stroke: var(--dourado-claro); stroke-width: 3.2; }
  .arcos path { stroke: rgb(230 199 115 / 0.55); stroke-width: 1.4; stroke-dasharray: 1; }
  .janelas path { stroke: #8fd0e4; stroke-width: 3.6; }
  .lema { position: relative; z-index: 1; font-size: var(--fs-500); font-weight: var(--fw-semi); line-height: 1.2; letter-spacing: -0.01em; }
  .lema em { font-style: normal; color: var(--dourado-claro); }

  @keyframes desenhar { to { stroke-dashoffset: 0; } }

  /* ---------- formulário ---------- */
  .painel { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; align-content: start; padding: 0 var(--esp-4) calc(var(--esp-6) + env(safe-area-inset-bottom)); }
  .cartao-login {
    width: min(100%, 420px);
    margin-top: -48px;
    position: relative;
    z-index: 2;
    display: grid;
    gap: var(--esp-4);
    padding: var(--esp-6) var(--esp-5) var(--esp-5);
    background: var(--superficie);
    border: 1px solid var(--borda);
    border-radius: 22px;
    box-shadow: 0 24px 60px rgb(20 33 61 / 0.18), 0 2px 6px rgb(20 33 61 / 0.06);
    animation: surgir 500ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .cartao-login header { display: grid; gap: var(--esp-2); }
  .sobre { font-size: var(--fs-100); font-weight: var(--fw-semi); letter-spacing: 0.1em; text-transform: uppercase; color: var(--dourado-texto); }
  h1 { font-size: var(--fs-700); font-weight: var(--fw-bold); letter-spacing: -0.02em; color: var(--marinho-forte); line-height: 1.1; }
  .apoio { font-size: var(--fs-300); color: var(--texto-3); }

  .campo-login { display: grid; gap: 6px; }
  .campo-login > span { font-size: var(--fs-200); font-weight: var(--fw-semi); color: var(--texto-2); }
  .caixa-entrada {
    display: flex;
    align-items: center;
    gap: var(--esp-2);
    min-height: 52px;
    padding: 0 var(--esp-1) 0 var(--esp-3);
    border: 1px solid var(--borda);
    border-radius: 14px;
    background: var(--fundo);
    color: var(--texto-3);
    transition: border-color var(--mov), box-shadow var(--mov), background var(--mov);
  }
  .caixa-entrada:focus-within { border-color: var(--marinho); background: var(--superficie); box-shadow: 0 0 0 4px var(--marinho-suave); color: var(--marinho); }
  .caixa-entrada input { flex: 1; min-width: 0; height: 50px; border: 0; background: none; outline: none; font-size: var(--fs-400); color: var(--texto); }
  .caixa-entrada input::placeholder { color: var(--texto-3); opacity: 0.7; }
  .olho { display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 10px; background: none; color: var(--texto-3); }
  .olho:hover { background: var(--superficie-2); color: var(--marinho); }

  .erro { padding: var(--esp-3); border-radius: 12px; background: var(--vermelho-suave); color: var(--vermelho); font-size: var(--fs-300); }

  .entrar { min-height: 52px; border-radius: 14px; font-size: var(--fs-400); margin-top: var(--esp-1); }
  .entrar :global(svg:last-child) { color: var(--dourado-claro); transition: transform var(--mov); }
  .entrar:hover:not(:disabled) :global(svg:last-child) { transform: translateX(3px); }
  .entrar :global(.girando) { animation: girar 900ms linear infinite; }
  .rodape { font-size: var(--fs-100); color: var(--texto-3); text-align: center; line-height: 1.5; }

  @keyframes girar { to { transform: rotate(360deg); } }

  /* Computador: marca à esquerda, formulário à direita. */
  @media (min-width: 900px) {
    .login { grid-template-rows: none; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); }
    .vitrine { padding: var(--esp-6) clamp(32px, 5vw, 72px); align-content: space-between; }
    .planta { width: min(100%, 640px); margin: var(--esp-2) 0; }
    .palavra { font-size: var(--fs-800); }
    .lema { font-size: var(--fs-700); }
    .painel { align-content: center; padding: var(--esp-6); }
    .cartao-login { margin-top: 0; box-shadow: 0 24px 60px rgb(20 33 61 / 0.12), 0 2px 6px rgb(20 33 61 / 0.05); }
  }

  @media (prefers-reduced-motion: reduce) {
    .planta path { animation: none; stroke-dashoffset: 0; }
  }
</style>
