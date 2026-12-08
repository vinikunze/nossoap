// Maquete 3D do apartamento, feita com Three.js a partir de shared/planta.ts.
//
// Dois modos:
// - "geral": o apartamento inteiro, cortado na altura de 1,1 m como numa
//   planta de arquiteto. Tocar num cômodo entra nele.
// - um cômodo: só ele, com paredes inteiras. As paredes que ficam entre a
//   câmera e o meio do cômodo ficam transparentes, para enxergar dentro.
// - "passeio": de dentro, na altura dos olhos, como o Street View (pedido do
//   Vini em 08/12/2026). O apartamento inteiro, com pé-direito e teto;
//   arrasta para olhar, toca no chão para andar, sem atravessar parede.
//
// Móvel da lista já comprado aparece com cor de verdade; o que falta comprar
// aparece como "fantasma" (azul transparente com contorno dourado). Itens
// pequenos (talheres, toalhas…) viram pacotinhos no apoio do cômodo.
//
// Este arquivo só é carregado quando a planta aparece (import dinâmico), para
// a lista abrir rápido mesmo sem ele.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  AREAS, PAREDES, PORTAS, JANELAS, CIRCULACAO, LARGURA, FUNDO, miniaturaDo,
  prenderNaArea, meio, montar, caixasDe, ajeitarMovel, conflitos, planejar, NOME_PECA, vaiNoChao,
  type Conflito, type Caixa, type Montagem, type Planejado, type Ajuste,
  type Area, type AreaId, type Peca, type Ret, type Frente, type Porta, type Modulo, type Miniatura,
} from '../../shared/planta';
import type { Item, Layout } from '../../shared/tipos';
import { comProjeto, encaixar, pilha, sobrepostos, type Projeto, PREFIXO_PECA, pecasComoModulos } from '../../shared/projeto';
import { enderecoFoto } from './api';
import { silhuetas, type Ponto, type Silhueta } from './contorno';

export interface InfoArea {
  id: AreaId;
  /** Nome do cômodo da lista ligado a este lugar da planta. */
  rotulo: string;
  progresso: number;
  itens: Item[];
  /** Há um cômodo ativo na lista ligado a este lugar. */
  temComodo: boolean;
}

export interface Opcoes {
  modo: 'geral' | AreaId | 'passeio';
  /** Passeio: em que cômodo começa (sem: na porta de entrada). */
  inicio?: AreaId;
  /** Passeio: entrou em outro cômodo (null = corredor). */
  aoLugar?: (id: AreaId | null) => void;
  areas: InfoArea[];
  aoEscolherArea?: (id: AreaId) => void;
  aoEscolherItem?: (item: Item) => void;
  /** Um armário ou gaveta abriu (com o que tem dentro) ou fechou (null). */
  aoAbrirModulo?: (m: ModuloAberto | null) => void;
  /** Posições que o casal escolheu para os móveis (chave → lugar). */
  layout?: Record<string, Layout>;
  /** Modo arrumar: soltou um móvel num lugar novo, ou girou. */
  aoMoverMovel?: (l: Layout) => void;
  /** Modo arrumar: "voltar para o lugar da planta". */
  aoVoltarMovel?: (chave: string) => void;
  /** Modo arrumar: móvel escolhido (ou nenhum). */
  aoSelecionar?: (m: MovelEscolhido | null) => void;
  /** O que não cabe (passa do cômodo, bate em outro móvel, fecha porta). */
  aoAvisos?: (avisos: Conflito[]) => void;
  /** Fita métrica: quantos pontos já marcou e a distância (com 2 pontos). */
  aoMedir?: (m: Medicao) => void;
  /** Os planejados que mudaram de tamanho para caber os eletros. */
  aoAjustes?: (ajustes: Ajuste[]) => void;
  /** Passou a estar com zoom (ou deixou): no toque, os gestos mudam. */
  aoAproximar?: (perto: boolean) => void;
  /** Planejados desenhados por vocês (shared/projeto.ts). */
  projeto?: Projeto;
  /** Editando os planejados: armário escolhido (ou nenhum). */
  aoEscolherModulo?: (m: ModuloEscolhido | null) => void;
  /** Editando os planejados: soltou a coluna num lugar novo. */
  aoMoverModulos?: (area: AreaId, ids: string[], frente: Frente, ret: Ret) => void;
}

export interface ModuloEscolhido {
  area: AreaId;
  modulo: Modulo;
  /** A coluna inteira (as gavetas empilhadas andam juntas). */
  pilha: string[];
}

export interface Medicao {
  pontos: 0 | 1 | 2;
  /** Distância na horizontal, em cm. */
  cm: number | null;
}

export interface MovelEscolhido {
  chave: string;
  nome: string;
  /** Já saiu do lugar da planta (dá para voltar). */
  movido: boolean;
}

export interface ModuloAberto {
  id: string;
  area: AreaId;
  nome: string;
  itens: Item[];
}

export interface Planta {
  atualizar(areas: InfoArea[], layout?: Record<string, Layout>, projeto?: Projeto): void;
  /** Liga ou desliga o editor de planejados (só dentro de um cômodo). */
  editar(ligado: boolean): void;
  /** Editando: escolhe um armário pelo id (ou nenhum). */
  escolherModulo(id: string | null): void;
  /** O cômodo como está desenhado na tela (com o ajuste aos eletros). */
  areaNaTela(id: AreaId): Area | undefined;
  /** Editando: o que não é armário e ocupa lugar (geladeira, forno...), menos o que está dentro da coluna ids. */
  obstaculos(ids: string[]): { ret: Ret; y: number; h: number }[];
  /** Passeio: vai para o cômodo. */
  irPara(id: AreaId): void;
  /** Liga ou desliga o modo de arrastar os móveis. */
  arrumar(ligado: boolean): void;
  /** Liga ou desliga a fita métrica (tocar em dois pontos). */
  medir(ligado: boolean): void;
  girarEscolhido(): void;
  voltarEscolhido(): void;
  /** fator < 1 aproxima, > 1 afasta. */
  aproximar(fator: number): void;
  /** Altura (px) de uma barra por cima da maquete: a vista se enquadra embaixo dela. 0 tira. */
  reservarTopo(px: number): void;
  /** Volta para a vista inicial. */
  recentrar(): void;
  /** Fecha o armário ou gaveta aberto. */
  fecharModulo(): void;
  destruir(): void;
}

// ---------- cores (mesma paleta do app) ----------

const COR = {
  madeiraPiso: 0xd9c4a0,
  ceramica: 0xe9e5dd,
  parede: 0xfbfaf6,
  corte: 0x1b2d55, // topo das paredes: o traço escuro da planta
  branco: 0xf6f4ef,
  pedra: 0xd8d2c6,
  inox: 0xdde0e4,
  preto: 0x2a2d34,
  vidroEscuro: 0x3b4352,
  madeira: 0xc9a77c,
  madeiraEscura: 0x8a6a48,
  tecido: 0x55678f,
  tecidoClaro: 0x6d7fa6,
  marinho: 0x1b2d55,
  dourado: 0xc9a227,
  creme: 0xefe6d2,
  tapete: 0xd9cfbb,
  verde: 0x55804c,
  terracota: 0xb86b4b,
  espelho: 0xc9d6e0,
  vidro: 0xbfd9e6,
  janela: 0x5aa9c2, // o traço azul-esverdeado das janelas na planta
};

const ALTURA_PORTA = 2.1;

const ALTURA_PAREDE = 2.5;
/** Pé-direito do apartamento: no passeio, as paredes têm a altura real. */
const PE_DIREITO = 2.8;
const ALTURA_CORTE = 1.1;
const ESPESSURA = 0.12;

// ---------- materiais ----------

function material(cor: number, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color: cor, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, ...extra });
}

// ---------- formas básicas (no sistema da peça: centro no meio, frente para +z) ----------

function caixa(g: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

function cilindro(g: THREE.Object3D, r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, rTopo = r) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTopo, r, h, 24), m);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

/** Linhas finas na frente (portas, gavetas). */
function frisos(g: THREE.Object3D, w: number, h: number, d: number, verticais: number, horizontais: number, m: THREE.Material, y0 = 0) {
  for (let i = 1; i < verticais; i++) caixa(g, 0.01, h * 0.96, 0.006, m, -w / 2 + (w * i) / verticais, y0 + h * 0.02, d / 2 + 0.003);
  for (let i = 1; i < horizontais; i++) caixa(g, w * 0.96, 0.01, 0.006, m, 0, y0 + (h * i) / horizontais, d / 2 + 0.003);
}

// ---------- móveis ----------

type Construtor = (g: THREE.Group, w: number, d: number, h: number, p: Peca, m: Mats) => void;

interface Mats {
  [k: string]: THREE.MeshStandardMaterial;
}

function criarMats(): Mats {
  return {
    branco: material(COR.branco),
    pedra: material(COR.pedra, { roughness: 0.5 }),
    inox: material(COR.inox, { roughness: 0.35, metalness: 0.5 }),
    preto: material(COR.preto, { roughness: 0.5 }),
    vidroEscuro: material(COR.vidroEscuro, { roughness: 0.2 }),
    madeira: material(COR.madeira),
    madeiraEscura: material(COR.madeiraEscura),
    tecido: material(COR.tecido, { roughness: 1 }),
    tecidoClaro: material(COR.tecidoClaro, { roughness: 1 }),
    marinho: material(COR.marinho, { roughness: 1 }),
    dourado: material(COR.dourado, { roughness: 0.6 }),
    creme: material(COR.creme, { roughness: 1 }),
    tapete: material(COR.tapete, { roughness: 1 }),
    verde: material(COR.verde, { flatShading: true }),
    terracota: material(COR.terracota),
    espelho: material(COR.espelho, { roughness: 0.1, metalness: 0.6 }),
    vidro: material(COR.vidro, { transparent: true, opacity: 0.28, roughness: 0.1, depthWrite: false }),
    luz: material(COR.creme, { emissive: 0xffe2a8, emissiveIntensity: 0.35 }),
    friso: material(0xb5b0a5),
    // Móvel fora da lista: decoração, na cor de maquete branca.
    argila: material(0xe6e1d6, { roughness: 1 }),
    interno: material(0xf4f1ea),
    frente: material(0xc9a77c, { roughness: 0.7 }),
    granito: material(0x3d414b, { roughness: 0.35 }),
    vidroCopo: material(0xcfe3ec, { roughness: 0.2 }),
  };
}

const MODELOS: Record<Peca['modelo'], Construtor> = {
  geladeira(g, w, d, h, _p, m) {
    caixa(g, w, h, d, m.inox);
    caixa(g, w * 0.98, 0.012, 0.006, m.preto, 0, h * 0.62, d / 2 + 0.003);
    caixa(g, 0.03, 0.4, 0.04, m.preto, w / 2 - 0.08, h * 0.68, d / 2 + 0.02);
    caixa(g, 0.03, 0.3, 0.04, m.preto, w / 2 - 0.08, h * 0.25, d / 2 + 0.02);
  },
  fogao(g, w, d, h, _p, m) {
    caixa(g, w, h - 0.02, d, m.branco);
    caixa(g, w, 0.02, d, m.preto, 0, h - 0.02);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cilindro(g, 0.07, 0.015, m.inox, (x * w) / 4, h, (z * d) / 4);
    caixa(g, w * 0.8, h * 0.42, 0.01, m.vidroEscuro, 0, h * 0.18, d / 2 + 0.005);
  },
  microondas(g, w, d, h, _p, m) {
    caixa(g, w, h, d, m.preto);
    caixa(g, w * 0.62, h * 0.7, 0.01, m.vidroEscuro, -w * 0.12, h * 0.15, d / 2 + 0.005);
  },
  bancada(g, w, d, h, p, m) {
    caixa(g, w, h - 0.04, d, m.branco);
    caixa(g, w + 0.02, 0.04, d + 0.03, m.pedra, 0, h - 0.04, 0.01);
    frisos(g, w, h - 0.12, d, Math.max(1, Math.round(w / 0.45)), 1, m.friso, 0.06);
    if (p.pia) {
      caixa(g, Math.min(0.55, w * 0.55), 0.006, d * 0.6, m.inox, 0, h, -0.02);
      cilindro(g, 0.015, 0.26, m.inox, 0, h, -d / 2 + 0.07);
      caixa(g, 0.025, 0.025, 0.16, m.inox, 0, h + 0.24, -d / 2 + 0.14);
    }
  },
  armario_aereo(g, w, d, h, _p, m) {
    caixa(g, w, h, d, m.branco);
    frisos(g, w, h, d, Math.max(1, Math.round(w / 0.45)), 1, m.friso);
  },
  tanque(g, w, d, h, _p, m) {
    caixa(g, w, h, d, m.branco);
    caixa(g, w * 0.75, 0.006, d * 0.6, m.pedra, 0, h, 0.02);
    cilindro(g, 0.015, 0.22, m.inox, 0, h, -d / 2 + 0.06);
  },
  lavadora(g, w, d, h, _p, m) {
    caixa(g, w, h, d, m.branco);
    const porta = cilindro(g, Math.min(w, h) * 0.3, 0.03, m.vidroEscuro, 0, 0, d / 2);
    porta.rotation.x = Math.PI / 2;
    porta.position.y = h * 0.45;
    caixa(g, w * 0.9, 0.08, 0.01, m.inox, 0, h - 0.12, d / 2 + 0.005);
  },
  varal(g, w, d, _h, _p, m) {
    for (let i = 0; i < 5; i++) caixa(g, w, 0.012, 0.012, m.inox, 0, 0, -d / 2 + (d * (i + 0.5)) / 5);
    caixa(g, 0.03, 0.03, d, m.inox, -w / 2, 0, 0);
    caixa(g, 0.03, 0.03, d, m.inox, w / 2, 0, 0);
  },
  sofa(g, w, d, h, _p, m) {
    caixa(g, w, 0.4, d, m.tecido);
    caixa(g, w, h, 0.2, m.tecido, 0, 0, -d / 2 + 0.1);
    caixa(g, 0.16, 0.6, d, m.tecido, -w / 2 + 0.08);
    caixa(g, 0.16, 0.6, d, m.tecido, w / 2 - 0.08);
    caixa(g, w - 0.34, 0.09, d - 0.24, m.tecidoClaro, 0, 0.4, 0.1);
    caixa(g, 0.38, 0.32, 0.1, m.dourado, -w / 2 + 0.42, 0.48, -d / 2 + 0.26);
    caixa(g, 0.38, 0.32, 0.1, m.dourado, w / 2 - 0.42, 0.48, -d / 2 + 0.26);
  },
  mesa(g, w, d, h, _p, m) {
    caixa(g, w, 0.04, d, m.madeira, 0, h - 0.04);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) caixa(g, 0.05, h - 0.04, 0.05, m.madeiraEscura, sx * (w / 2 - 0.07), 0, sz * (d / 2 - 0.07));
  },
  cadeiras(g, w, d, _h, _p, m) {
    for (const lado of [-1, 1]) {
      for (const x of [-w / 4, w / 4]) {
        const c = new THREE.Group();
        c.position.set(x, 0, lado * (d / 2 - 0.22));
        caixa(c, 0.42, 0.04, 0.42, m.creme, 0, 0.43);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) caixa(c, 0.03, 0.43, 0.03, m.madeiraEscura, sx * 0.18, 0, sz * 0.18);
        caixa(c, 0.42, 0.45, 0.04, m.creme, 0, 0.47, lado * 0.19);
        g.add(c);
      }
    }
  },
  tapete(g, w, d, h, _p, m) {
    caixa(g, w, h, d, m.tapete);
    caixa(g, w * 0.86, 0.002, d * 0.86, m.creme, 0, h);
  },
  rack(g, w, d, h, _p, m) {
    caixa(g, w, h - 0.08, d, m.madeira, 0, 0.08);
    for (const sx of [-1, 1]) caixa(g, 0.04, 0.08, d * 0.8, m.preto, sx * (w / 2 - 0.1));
    frisos(g, w, h - 0.08, d, 3, 1, m.madeiraEscura, 0.08);
  },
  tv(g, w, _d, h, _p, m) {
    caixa(g, w, h, 0.04, m.preto);
    caixa(g, w - 0.04, h - 0.04, 0.004, m.vidroEscuro, 0, 0.02, 0.021);
  },
  mesa_centro(g, w, d, h, _p, m) {
    const r = Math.min(w, d) / 2;
    cilindro(g, r, 0.04, m.madeira, 0, h - 0.04);
    cilindro(g, 0.05, h - 0.04, m.madeiraEscura);
    cilindro(g, r * 0.6, 0.02, m.madeiraEscura);
  },
  luminaria(g, w, _d, h, _p, m) {
    const r = Math.max(0.08, w / 2);
    cilindro(g, r * 0.7, 0.03, m.preto);
    cilindro(g, 0.012, h - h * 0.3, m.preto, 0, 0.03);
    cilindro(g, r, h * 0.3, m.luz, 0, h * 0.7, 0, r * 0.65);
  },
  cortina(g, w, d, h, _p, m) {
    const faixas = Math.max(4, Math.round(w / 0.2));
    for (let i = 0; i < faixas; i++) {
      caixa(g, w / faixas + 0.01, h, d * 0.6, m.creme, -w / 2 + (w * (i + 0.5)) / faixas, 0, i % 2 ? d * 0.2 : -d * 0.2);
    }
    caixa(g, w + 0.1, 0.03, 0.03, m.preto, 0, h, 0);
  },
  planta(g, w, _d, h, _p, m) {
    cilindro(g, w * 0.32, 0.32, m.terracota, 0, 0, 0, w * 0.4);
    const folhas = new THREE.Mesh(new THREE.IcosahedronGeometry(w * 0.5, 1), m.verde);
    folhas.position.set(0, h - w * 0.5, 0);
    folhas.scale.set(1, 1.3, 1);
    folhas.castShadow = true;
    g.add(folhas);
  },
  quadro(g, w, _d, h, _p, m) {
    caixa(g, w, h, 0.03, m.madeiraEscura);
    caixa(g, w - 0.08, h - 0.08, 0.005, m.creme, 0, 0.04, 0.016);
    caixa(g, (w - 0.08) * 0.5, (h - 0.08) * 0.55, 0.004, m.marinho, -0.1, 0.12, 0.02);
    cilindro(g, 0.08, 0.004, m.dourado, 0.18, h * 0.55, 0.02).rotation.x = Math.PI / 2;
  },
  cama_casal(g, w, d, _h, _p, m) {
    cama(g, w, d, m, 2);
  },
  cama_solteiro(g, w, d, _h, _p, m) {
    cama(g, w, d, m, 1);
  },
  criados(g, w, d, h, _p, m) {
    for (const sx of [-1, 1]) {
      caixa(g, d, h, d, m.madeira, sx * (w / 2 - d / 2));
      caixa(g, d * 0.9, 0.01, 0.006, m.madeiraEscura, sx * (w / 2 - d / 2), h * 0.55, d / 2 + 0.003);
    }
  },
  guarda_roupa(g, w, d, h, _p, m) {
    caixa(g, w, h, d, m.branco);
    const portas = Math.max(2, Math.round(w / 0.5));
    frisos(g, w, h, d, portas, 1, m.friso);
    for (let i = 0; i < portas; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / portas + (i % 2 ? -1 : 1) * (w / portas) * 0.35;
      caixa(g, 0.02, 0.28, 0.02, m.inox, x, h * 0.45, d / 2 + 0.012);
    }
  },
  comoda(g, w, d, h, _p, m) {
    caixa(g, w, h, d, m.madeira);
    frisos(g, w, h, d, 1, 3, m.madeiraEscura);
  },
  escrivaninha(g, w, d, h, _p, m) {
    caixa(g, w, 0.035, d, m.madeira, 0, h - 0.035);
    for (const sx of [-1, 1]) caixa(g, 0.035, h - 0.035, d * 0.95, m.branco, sx * (w / 2 - 0.02));
    caixa(g, w * 0.4, 0.16, d * 0.9, m.branco, w * 0.25, h - 0.2);
  },
  cadeira(g, w, d, h, _p, m) {
    cilindro(g, 0.22, 0.03, m.preto);
    cilindro(g, 0.025, 0.4, m.preto, 0, 0.03);
    caixa(g, w * 0.9, 0.07, d * 0.85, m.marinho, 0, 0.43);
    caixa(g, w * 0.85, h - 0.5, 0.06, m.marinho, 0, 0.5, -d / 2 + 0.06);
  },
  // Só o tampo, a cuba e a torneira: o gabinete embaixo é um módulo que abre.
  pia_banheiro(g, w, d, _h, _p, m) {
    caixa(g, w + 0.02, 0.03, d + 0.02, m.branco);
    cilindro(g, 0.16, 0.09, m.branco, 0, 0.03, 0.02, 0.18);
    cilindro(g, 0.012, 0.2, m.inox, 0, 0.03, -d / 2 + 0.06);
  },
  forno(g, w, d, h, _p, m) {
    caixa(g, w, h, d, m.preto);
    caixa(g, w * 0.86, h * 0.62, 0.006, m.vidroEscuro, 0, h * 0.12, d / 2 + 0.003);
    caixa(g, w * 0.7, 0.02, 0.03, m.inox, 0, h * 0.82, d / 2 + 0.015);
  },
  cooktop(g, w, d, _h, _p, m) {
    caixa(g, w, 0.012, d, m.preto);
    for (const [x, z, r] of [[-1, -1, 0.09], [1, -1, 0.07], [-1, 1, 0.07], [1, 1, 0.09]]) {
      cilindro(g, r, 0.003, m.vidroEscuro, (x * w) / 4, 0.012, (z * d) / 4, r * 0.96);
    }
  },
  tampo(g, w, d, h, _p, m) {
    caixa(g, w, h, d, m.granito);
  },
  cuba(g, w, d, _h, _p, m) {
    caixa(g, w, 0.004, d, m.inox);
    caixa(g, w * 0.9, 0.006, d * 0.85, m.preto, 0, 0.001, 0);
    cilindro(g, 0.016, 0.3, m.inox, 0, 0, -d / 2 - 0.04);
    caixa(g, 0.025, 0.025, 0.2, m.inox, 0, 0.28, -d / 2 + 0.05);
  },
  nicho(g, w, d, h, _p, m) {
    const t = 0.018;
    caixa(g, t, h, d, m.interno, -w / 2 + t / 2);
    caixa(g, t, h, d, m.interno, w / 2 - t / 2);
    caixa(g, w, t, d, m.interno, 0, h - t);
    caixa(g, w, h, t, m.interno, 0, 0, -d / 2 + t / 2);
    caixa(g, w - 2 * t, t, d, m.interno, 0, 0.6);
  },
  rodape(g, w, d, h, _p, m) {
    caixa(g, w, h, d, m.preto);
  },
  vaso(g, w, d, _h, _p, m) {
    const base = cilindro(g, w * 0.4, 0.4, m.branco, 0, 0, 0.06, w * 0.45);
    base.scale.z = 1.25;
    const tampa = cilindro(g, w * 0.46, 0.04, m.branco, 0, 0.4, 0.06);
    tampa.scale.z = 1.25;
    caixa(g, w * 0.95, 0.38, 0.18, m.branco, 0, 0.4, -d / 2 + 0.09);
  },
  box(g, w, d, h, _p, m) {
    caixa(g, w, 0.04, d, m.branco);
    caixa(g, w, h, 0.015, m.vidro, 0, 0.04, d / 2 - 0.01);
    caixa(g, 0.02, h, 0.02, m.inox, -w / 2 + 0.01, 0.04, d / 2 - 0.01);
    cilindro(g, 0.015, h * 0.5, m.inox, 0, h * 0.5, -d / 2 + 0.04);
    cilindro(g, 0.1, 0.03, m.inox, 0, h - 0.05, -d / 2 + 0.15);
  },
  espelho(g, w, _d, h, _p, m) {
    caixa(g, w, h, 0.025, m.preto);
    caixa(g, w - 0.03, h - 0.03, 0.004, m.espelho, 0, 0.015, 0.014);
  },
  lixeira(g, w, _d, h, _p, m) {
    cilindro(g, w * 0.42, h, m.inox, 0, 0, 0, w * 0.46);
    cilindro(g, w * 0.48, 0.03, m.preto, 0, h);
  },
};

function cama(g: THREE.Object3D, w: number, d: number, m: Mats, travesseiros: 1 | 2) {
  caixa(g, w, 0.28, d, m.madeira);
  caixa(g, w - 0.04, 0.2, d - 0.06, m.branco, 0, 0.28, 0.02);
  caixa(g, w + 0.004, 0.05, d * 0.62, m.marinho, 0, 0.46, d * 0.19);
  caixa(g, w + 0.008, 0.052, 0.22, m.dourado, 0, 0.465, d / 2 - 0.3);
  const tw = travesseiros === 2 ? w / 2 - 0.12 : w - 0.25;
  for (let i = 0; i < travesseiros; i++) {
    const x = travesseiros === 2 ? (i ? 1 : -1) * (w / 4) : 0;
    caixa(g, tw, 0.12, 0.34, m.creme, x, 0.48, -d / 2 + 0.26);
  }
  caixa(g, w + 0.08, 1.05, 0.08, m.madeiraEscura, 0, 0, -d / 2 - 0.02);
}

const DE_PAREDE = new Set<Peca['modelo']>(['cortina', 'quadro', 'espelho', 'tv', 'armario_aereo', 'guarda_roupa']);
const DIRECAO: Record<Frente, [number, number]> = { 'x+': [1, 0], 'x-': [-1, 0], 'z+': [0, 1], 'z-': [0, -1] };

const ROTACAO: Record<Frente, number> = { 'z+': 0, 'x+': Math.PI / 2, 'z-': Math.PI, 'x-': -Math.PI / 2 };

function construirPeca(p: Peca, m: Mats): THREE.Group {
  const g = new THREE.Group();
  const frente = p.frente ?? 'z+';
  const deLado = frente === 'x+' || frente === 'x-';
  const w = deLado ? p.ret.d : p.ret.w;
  const d = deLado ? p.ret.w : p.ret.d;
  MODELOS[p.modelo](g, w, d, p.h, p, m);
  g.rotation.y = ROTACAO[frente];
  g.position.set(p.ret.x + p.ret.w / 2, p.y ?? 0, p.ret.z + p.ret.d / 2);
  return g;
}

// ---------- miniaturas (o que fica dentro dos armários e gavetas) ----------

/**
 * Desenha a miniatura de um item numa célula de lado c, com a base em y = 0.
 * Se ficar mais alta que hMax (a altura livre da prateleira), encolhe.
 */
function miniatura(tipo: Miniatura, c: number, hMax: number, m: Mats, nome: string): THREE.Group {
  const g = new THREE.Group();
  const escuro = /pret|black/i.test(nome);
  switch (tipo) {
    case 'prato':
      for (let k = 0; k < 3; k++) cilindro(g, c * 0.42, c * 0.05, m.branco, 0, k * c * 0.055);
      break;
    case 'tigela':
      cilindro(g, c * 0.22, c * 0.28, m.branco, 0, 0, 0, c * 0.42);
      break;
    case 'copo':
      for (const [x, z] of [[-0.24, -0.15], [0.24, -0.15], [0, 0.2]]) cilindro(g, c * 0.12, c * 0.5, m.vidroCopo, x * c, 0, z * c, c * 0.14);
      break;
    case 'xicara':
      for (const x of [-0.22, 0.22]) {
        cilindro(g, c * 0.15, c * 0.24, m.branco, x * c, 0, 0);
        caixa(g, c * 0.05, c * 0.12, c * 0.05, m.branco, x * c + c * 0.18, c * 0.06, 0);
      }
      break;
    case 'talher':
      for (const x of [-0.22, 0, 0.22]) caixa(g, c * 0.06, c * 0.03, c * 0.85, m.inox, x * c);
      break;
    case 'utensilio':
      caixa(g, c * 0.08, c * 0.04, c * 0.62, m.preto, 0, 0, -c * 0.1);
      cilindro(g, c * 0.16, c * 0.04, m.inox, 0, 0, c * 0.3);
      break;
    case 'pano':
      caixa(g, c * 0.75, c * 0.1, c * 0.6, m.marinho);
      caixa(g, c * 0.76, c * 0.102, c * 0.08, m.dourado, 0, 0, c * 0.15);
      break;
    case 'panela':
      cilindro(g, c * 0.38, c * 0.38, m.inox);
      caixa(g, c * 0.3, c * 0.04, c * 0.06, m.preto, c * 0.52, c * 0.3);
      break;
    case 'forma':
      caixa(g, c * 0.85, c * 0.08, c * 0.65, m.inox);
      caixa(g, c * 0.7, c * 0.005, c * 0.5, m.preto, 0, c * 0.08);
      break;
    case 'pote':
      caixa(g, c * 0.55, c * 0.45, c * 0.55, m.creme);
      caixa(g, c * 0.58, c * 0.06, c * 0.58, m.marinho, 0, c * 0.45);
      break;
    case 'eletro':
      caixa(g, c * 0.6, c * 0.8, c * 0.55, m.preto);
      caixa(g, c * 0.5, c * 0.05, c * 0.45, m.inox, 0, c * 0.8);
      break;
    case 'garrafa':
      cilindro(g, c * 0.15, c * 0.9, m.inox);
      cilindro(g, c * 0.1, c * 0.1, m.preto, 0, c * 0.9);
      break;
    case 'cabo': {
      const alto = Math.min(hMax * 0.92, 1.3);
      cilindro(g, 0.012, alto, m.madeira, 0, 0.05);
      caixa(g, c * 0.55, 0.05, 0.07, m.preto);
      break;
    }
    case 'balde':
      cilindro(g, c * 0.28, c * 0.45, m.marinho, 0, 0, 0, c * 0.36);
      break;
    case 'produto':
      cilindro(g, c * 0.14, c * 0.5, m.branco);
      cilindro(g, c * 0.07, c * 0.08, m.dourado, 0, c * 0.5);
      break;
    case 'textil':
      for (let k = 0; k < 3; k++) caixa(g, c * 0.8, c * 0.08, c * 0.6, escuro ? m.preto : k % 2 ? m.creme : m.branco, 0, k * c * 0.085);
      break;
    case 'travesseiro':
      caixa(g, c * 0.85, c * 0.22, c * 0.5, m.branco);
      break;
    default:
      caixa(g, c * 0.62, c * 0.5, c * 0.62, m.dourado);
      caixa(g, c * 0.63, c * 0.08, c * 0.63, m.creme, 0, c * 0.2);
  }
  const altura = new THREE.Box3().setFromObject(g).max.y;
  if (altura > hMax && altura > 0) g.scale.y = hMax / altura;
  return g;
}

// ---------- fantasma (o que falta comprar) ----------

/** Móvel fora da lista: tudo na cor de maquete branca. */
function virarArgila(g: THREE.Object3D, argila: THREE.Material) {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = argila;
  });
}

function virarFantasma(g: THREE.Object3D, fantasma: THREE.Material, contorno: THREE.LineBasicMaterial) {
  const meshes: THREE.Mesh[] = [];
  g.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });
  for (const mesh of meshes) {
    mesh.material = fantasma;
    mesh.renderOrder = 2; // depois das paredes (ver solido)
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const linhas = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 25), contorno);
    linhas.raycast = () => {}; // o toque pega a caixa, não a linha
    mesh.add(linhas);
  }
}

/** Contorno de um retângulo no chão, com o meio na origem. */
function retangulo(w: number, d: number, m: THREE.LineBasicMaterial): THREE.LineLoop {
  const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => new THREE.Vector3(x, 0, z));
  const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), m);
  l.raycast = () => {};
  return l;
}

const arred = (v: number) => Math.round(v * 1000) / 1000;

// ---------- montagem ----------

export function criarPlanta(host: HTMLElement, opcoes: Opcoes): Planta {
  const geral = opcoes.modo === 'geral';
  const passeio = opcoes.modo === 'passeio';
  const areaFoco = geral || passeio ? undefined : AREAS.find((a) => a.id === opcoes.modo);
  const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Na visão geral, corta tudo acima de 1,1 m, como uma planta baixa.
  if (geral) renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), ALTURA_CORTE + 0.01)];
  const tela = renderer.domElement;
  // O desenho é feito na resolução da tela (2× no celular), mas ocupa
  // exatamente a moldura. Sem isto, em tela de alta densidade a maquete saía
  // com o dobro do tamanho e cortada (visto no iPhone do Vini, 08/11/2026).
  tela.style.display = 'block';
  tela.style.width = '100%';
  tela.style.height = '100%';
  host.appendChild(tela);

  const camadaRotulos = document.createElement('div');
  camadaRotulos.className = 'rotulos3d';
  host.appendChild(camadaRotulos);
  const dica = document.createElement('div');
  dica.className = 'dica3d';
  dica.hidden = true;
  host.appendChild(dica);

  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 200);

  cena.add(new THREE.HemisphereLight(0xffffff, 0xd8cfbf, 1.6));
  const sol = new THREE.DirectionalLight(0xfff6e6, 1.9);
  sol.position.set(-5, 11, 7);
  sol.castShadow = true;
  sol.shadow.mapSize.set(1024, 1024);
  sol.shadow.camera.left = -8;
  sol.shadow.camera.right = 8;
  sol.shadow.camera.top = 8;
  sol.shadow.camera.bottom = -8;
  sol.shadow.bias = -0.0005;
  sol.shadow.normalBias = 0.02;
  cena.add(sol);
  cena.add(sol.target);

  // Tudo em metros da planta; o grupo leva o meio do apartamento para a origem.
  const mundo = new THREE.Group();
  mundo.position.set(-LARGURA / 2, 0, -FUNDO / 2);
  cena.add(mundo);

  const mats = criarMats();
  const fantasma = new THREE.MeshStandardMaterial({
    color: COR.marinho, transparent: true, opacity: 0.16, depthWrite: false, roughness: 1, side: THREE.DoubleSide,
  });
  const contorno = new THREE.LineBasicMaterial({ color: 0xa07a12, transparent: true, opacity: 0.85 });
  const pisos = new Map<AreaId, THREE.Mesh>();
  const paredes: { meshes: THREE.Mesh[]; meio: THREE.Vector2; normal: THREE.Vector2; fora: THREE.Vector2 | null }[] = [];
  const areasVisiveis = areaFoco ? [areaFoco] : AREAS;

  // Sombra macia no chão em volta da maquete.
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.1 }));
  chao.rotation.x = -Math.PI / 2;
  chao.position.set(LARGURA / 2, -0.06, FUNDO / 2);
  chao.receiveShadow = true;
  mundo.add(chao);

  function piso(r: Ret, cor: number, id?: AreaId) {
    const m = material(cor, { side: THREE.FrontSide });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.06, r.d), m);
    mesh.position.set(r.x + r.w / 2, -0.03, r.z + r.d / 2);
    mesh.receiveShadow = true;
    if (id) {
      mesh.userData.area = id;
      pisos.set(id, mesh);
    }
    mundo.add(mesh);
  }

  for (const a of areasVisiveis) piso(a.ret, a.piso === 'madeira' ? COR.madeiraPiso : COR.ceramica, a.id);
  if (geral || passeio) piso(CIRCULACAO, COR.madeiraPiso);

  // Paredes: no cômodo, só as que encostam nele, cortadas no tamanho dele.
  // Cada parede é cortada nas janelas: parede até o peitoril, vidro, parede
  // em cima. Na visão geral (corte a 1,1 m) a janela aparece como um trecho
  // de vidro com o topo azul, igual ao traço da planta.
  // No passeio, o pé-direito de verdade (2,80 m) e teto.
  const alturaParede = geral ? ALTURA_CORTE : passeio ? PE_DIREITO : ALTURA_PAREDE;
  const corte = new THREE.MeshStandardMaterial({ color: COR.corte, roughness: 0.9 });
  const vidroJanela = () => material(COR.vidro, { transparent: true, opacity: 0.45, roughness: 0.1, depthWrite: false });
  const topoJanela = () => material(COR.janela, { side: THREE.FrontSide, transparent: true });

  /** Bloco ao longo da parede: de u0 a u1, da altura y0 até y1. */
  function bloco(horizontal: boolean, linha: number, u0: number, u1: number, y0: number, y1: number, m: THREE.Material, grosso = ESPESSURA) {
    const c = u1 - u0;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? c : grosso, y1 - y0, horizontal ? grosso : c), m);
    const meio = (u0 + u1) / 2;
    mesh.position.set(horizontal ? meio : linha, (y0 + y1) / 2, horizontal ? linha : meio);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mundo.add(mesh);
    return mesh;
  }

  /** Janelas da mesma linha, recortadas no trecho [ua, ub]. */
  function janelasDa(horizontal: boolean, linha: number, ua: number, ub: number) {
    return JANELAS.flatMap((j) => {
      const [x1, z1, x2, z2] = j.trecho;
      if (horizontal !== (z1 === z2)) return [];
      if (Math.abs((horizontal ? z1 : x1) - linha) > 0.01) return [];
      const j0 = Math.max(ua, horizontal ? Math.min(x1, x2) : Math.min(z1, z2));
      const j1 = Math.min(ub, horizontal ? Math.max(x1, x2) : Math.max(z1, z2));
      return j1 - j0 > 0.05 ? [{ de: j0, ate: j1, peitoril: j.peitoril }] : [];
    }).sort((p, q) => p.de - q.de);
  }

  /** Trecho [ua, ub] de parede está no cômodo em foco? Devolve o trecho recortado. */
  function noFoco(horizontal: boolean, linha: number, ua: number, ub: number): [number, number] | null {
    if (!areaFoco) return [ua, ub];
    const r = areaFoco.ret;
    const [l0, l1, c0, c1] = horizontal ? [r.z, r.z + r.d, r.x, r.x + r.w] : [r.x, r.x + r.w, r.z, r.z + r.d];
    if (linha < l0 - 0.01 || linha > l1 + 0.01) return null;
    const a = Math.max(ua, c0), b = Math.min(ub, c1);
    return b - a < 0.05 ? null : [a, b];
  }

  for (const [x1, z1, x2, z2] of PAREDES) {
    const horizontal = z1 === z2;
    const linha = horizontal ? z1 : x1;
    const trecho = noFoco(horizontal, linha, horizontal ? Math.min(x1, x2) : Math.min(z1, z2), horizontal ? Math.max(x1, x2) : Math.max(z1, z2));
    if (!trecho) continue;
    // As pontas avançam meia espessura para fechar os cantos.
    const ua = trecho[0] - ESPESSURA / 2, ub = trecho[1] + ESPESSURA / 2;
    const meshes: THREE.Mesh[] = [];
    let u = ua;
    const cheia = (u0: number, u1: number) => {
      if (u1 - u0 < 0.01) return;
      meshes.push(bloco(horizontal, linha, u0, u1, 0, alturaParede, material(COR.parede, { side: THREE.FrontSide, transparent: true })));
      meshes.push(bloco(horizontal, linha, u0, u1, alturaParede - 0.03, alturaParede + 0.001, corte.clone(), ESPESSURA + 0.002));
    };
    for (const j of janelasDa(horizontal, linha, ua, ub)) {
      cheia(u, j.de);
      const peitoril = geral ? 0.7 : j.peitoril;
      const topoVidro = geral ? alturaParede : ALTURA_PORTA;
      meshes.push(bloco(horizontal, linha, j.de, j.ate, 0, peitoril, material(COR.parede, { side: THREE.FrontSide, transparent: true })));
      const v = bloco(horizontal, linha, j.de, j.ate, peitoril, topoVidro, vidroJanela(), 0.04);
      v.castShadow = false;
      meshes.push(v);
      if (geral) {
        meshes.push(bloco(horizontal, linha, j.de, j.ate, alturaParede - 0.03, alturaParede + 0.001, topoJanela(), ESPESSURA + 0.002));
      } else {
        meshes.push(bloco(horizontal, linha, j.de, j.ate, ALTURA_PORTA, alturaParede, material(COR.parede, { side: THREE.FrontSide, transparent: true })));
        meshes.push(bloco(horizontal, linha, j.de, j.ate, alturaParede - 0.03, alturaParede + 0.001, corte.clone(), ESPESSURA + 0.002));
      }
      u = j.ate;
    }
    cheia(u, ub);
    const meio = (trecho[0] + trecho[1]) / 2;
    const centro = new THREE.Vector2(horizontal ? meio : linha, horizontal ? linha : meio);
    const normal = horizontal ? new THREE.Vector2(0, 1) : new THREE.Vector2(1, 0);
    // Parede de fora: de um dos lados não tem cômodo nem corredor. "fora" aponta para lá.
    const dentroEm = (v: THREE.Vector2) => {
      const c = CIRCULACAO;
      return AREAS.some((a) => v.x > a.ret.x && v.x < a.ret.x + a.ret.w && v.y > a.ret.z && v.y < a.ret.z + a.ret.d)
        || (v.x > c.x && v.x < c.x + c.w && v.y > c.z && v.y < c.z + c.d);
    };
    const mais = dentroEm(centro.clone().addScaledVector(normal, 0.3)), menos = dentroEm(centro.clone().addScaledVector(normal, -0.3));
    paredes.push({ meshes, meio: centro, normal, fora: mais && !menos ? normal.clone().negate() : !mais && menos ? normal.clone() : null });
  }

  // Portas: folha aberta a 90° e o arco de abertura no chão, como na planta.
  // No cômodo, também a parede em cima do vão (verga).
  const arcoMat = new THREE.MeshBasicMaterial({ color: COR.marinho, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  function porta(p: Porta) {
    const horizontal = p.eixo === 'x';
    const largura = p.ate - p.de;
    const u = p.dobradica === 'inicio' ? p.de : p.ate;
    // Dobradiça no mundo e as duas direções: fechada (ao longo do vão) e aberta (para dentro do cômodo).
    const hx = horizontal ? u : p.linha, hz = horizontal ? p.linha : u;
    const sentido = p.dobradica === 'inicio' ? 1 : -1;
    const fechada = horizontal ? [sentido, 0] : [0, sentido];
    const aberta = horizontal ? [0, p.abre] : [p.abre, 0];
    const entrada = p.id === 'entrada';
    const folha = new THREE.Mesh(new THREE.BoxGeometry(0.04, ALTURA_PORTA, largura - 0.04), entrada ? mats.madeiraEscura : mats.madeira);
    folha.position.set(hx + aberta[0] * (largura / 2) + fechada[0] * 0.03, ALTURA_PORTA / 2, hz + aberta[1] * (largura / 2) + fechada[1] * 0.03);
    if (aberta[0] !== 0) folha.rotation.y = Math.PI / 2;
    folha.castShadow = true;
    mundo.add(folha);
    if (entrada) {
      const macaneta = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.14), mats.dourado);
      macaneta.position.set(hx + aberta[0] * (largura - 0.12) + fechada[0] * 0.06, 1.0, hz + aberta[1] * (largura - 0.12) + fechada[1] * 0.06);
      if (aberta[0] !== 0) macaneta.rotation.y = Math.PI / 2;
      mundo.add(macaneta);
    }
    // Arco de um quarto de volta, da posição fechada até a aberta.
    const angulo = (d: number[]) => Math.atan2(-d[1], d[0]);
    let a1 = angulo(fechada), a2 = angulo(aberta);
    let dif = a2 - a1;
    while (dif > Math.PI) dif -= 2 * Math.PI;
    while (dif < -Math.PI) dif += 2 * Math.PI;
    const inicio = dif > 0 ? a1 : a2;
    const arco = new THREE.Mesh(new THREE.RingGeometry(largura - 0.025, largura, 40, 1, inicio, Math.abs(dif)), arcoMat);
    arco.rotation.x = -Math.PI / 2;
    arco.position.set(hx, 0.006, hz);
    mundo.add(arco);
    if (!geral) {
      const verga = bloco(horizontal, p.linha, p.de, p.ate, ALTURA_PORTA, alturaParede, material(COR.parede, { side: THREE.FrontSide, transparent: true }));
      const topo = bloco(horizontal, p.linha, p.de, p.ate, alturaParede - 0.03, alturaParede + 0.001, corte.clone(), ESPESSURA + 0.002);
      const meio = (p.de + p.ate) / 2;
      paredes.push({
        meshes: [verga, topo],
        meio: new THREE.Vector2(horizontal ? meio : p.linha, horizontal ? p.linha : meio),
        normal: horizontal ? new THREE.Vector2(0, 1) : new THREE.Vector2(1, 0),
        fora: null,
      });
    }
  }
  for (const p of PORTAS) if (noFoco(p.eixo === 'x', p.linha, p.de, p.ate)) porta(p);

  if (passeio) {
    // Teto, e as paredes sem sombra (com teto, a sombra delas escurecia os cômodos).
    for (const r of [...AREAS.map((a) => a.ret), CIRCULACAO]) {
      const teto = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), material(0xfbfaf6, { side: THREE.FrontSide }));
      teto.rotation.x = Math.PI / 2;
      teto.position.set(r.x + r.w / 2, alturaParede, r.z + r.d / 2);
      mundo.add(teto);
    }
    for (const p of paredes) for (const m of p.meshes) m.castShadow = false;
  }

  // Peças fixas (vêm com o apartamento): vão junto com a lista (montarLista),
  // porque o tampo, o rodapé e o nicho mudam com os eletros e com o projeto
  // que vocês desenharem.

  // ---------- fotos dos produtos ----------
  //
  // A foto (já sem fundo) vira um sólido no tamanho real: o contorno do
  // produto (src/lib/contorno.ts) ganha a profundidade dele, como um biscoito
  // cortado com forminha. A foto vai na frente; as laterais esticam a cor da
  // beirada da foto; atrás, a cor média do produto. Assim a geladeira vista de
  // lado é uma geladeira, não uma placa. Um modelo 3D "de verdade", com as
  // costas e os lados reais, só com um serviço de IA pago.

  const carregador = new THREE.TextureLoader();
  interface Forma {
    silhuetas: Silhueta[];
    /** Tamanho da grade das silhuetas. */
    gw: number;
    gh: number;
    /** Foto com a cor da beirada "vazada" para o fundo: as laterais pegam a cor do produto, não o transparente. */
    textura: THREE.Texture;
    /** Cor média do produto, para as costas. */
    media: THREE.Color;
    /** Largura ÷ altura. */
    prop: number;
  }
  const formas = new Map<string, Promise<Forma>>();

  function prepararForma(img: CanvasImageSource & { width: number; height: number }): Forma {
    const prop = img.width / img.height || 1;
    // Grade da silhueta: até 72 quadradinhos no lado maior.
    const gw = Math.max(4, Math.round(prop >= 1 ? 72 : 72 * prop));
    const gh = Math.max(4, Math.round(prop >= 1 ? 72 / prop : 72));
    const pequena = document.createElement('canvas');
    pequena.width = gw;
    pequena.height = gh;
    const cp = pequena.getContext('2d', { willReadFrequently: true })!;
    cp.drawImage(img, 0, 0, gw, gh);
    const alfa = cp.getImageData(0, 0, gw, gh).data;
    const mascara = new Uint8Array(gw * gh);
    for (let i = 0; i < gw * gh; i++) mascara[i] = alfa[i * 4 + 3] > 110 ? 1 : 0;
    let s = silhuetas(mascara, gw, gh);
    // Nada sobrou (foto toda transparente): vira um bloco do tamanho da foto.
    if (!s.length) s = [{ fora: [[0, 0], [gw, 0], [gw, gh], [0, gh]], buracos: [] }];

    // Textura: até 512 px, com a cor do produto escorrendo para o fundo.
    const k = Math.min(1, 512 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);
    const dados = ctx.getImageData(0, 0, w, h);
    const d = dados.data;
    let soma = [0, 0, 0], n = 0;
    for (let i = 0; i < w * h; i++) {
      if (d[i * 4 + 3] > 200) {
        soma[0] += d[i * 4]; soma[1] += d[i * 4 + 1]; soma[2] += d[i * 4 + 2]; n++;
      }
    }
    // Oito passadas de "sangria": pixel transparente vizinho do produto pega a cor dele.
    const cheio = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) cheio[i] = d[i * 4 + 3] > 40 ? 1 : 0;
    for (let passo = 0; passo < 8; passo++) {
      const novos: number[] = [];
      for (let p = 0; p < w * h; p++) {
        if (cheio[p]) continue;
        const x = p % w, y = (p - x) / w;
        let r = 0, g = 0, b = 0, m = 0;
        for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
          if (q >= 0 && cheio[q]) { r += d[q * 4]; g += d[q * 4 + 1]; b += d[q * 4 + 2]; m++; }
        }
        if (m) { d[p * 4] = r / m; d[p * 4 + 1] = g / m; d[p * 4 + 2] = b / m; novos.push(p); }
      }
      for (const p of novos) cheio[p] = 1;
    }
    for (let i = 0; i < w * h; i++) d[i * 4 + 3] = 255;
    ctx.putImageData(dados, 0, 0);
    const textura = new THREE.CanvasTexture(c);
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.anisotropy = 4;
    const media = n ? new THREE.Color().setRGB(soma[0] / n / 255, soma[1] / n / 255, soma[2] / n / 255, THREE.SRGBColorSpace) : new THREE.Color(COR.branco);
    return { silhuetas: s, gw, gh, textura, media, prop };
  }

  function forma(url: string): Promise<Forma> {
    let f = formas.get(url);
    if (!f) {
      f = carregador.loadAsync(url).then((tx) => {
        const forma = prepararForma(tx.image as HTMLImageElement);
        tx.dispose();
        return forma;
      });
      f.catch(() => formas.delete(url));
      formas.set(url, f);
    }
    return f;
  }

  /** O sólido: silhueta da foto com largura w, altura h e profundidade d, frente para +z, base em y = 0. */
  function solido(f: Forma, w: number, h: number, d: number, comprado: boolean): THREE.Mesh {
    const ponto = ([x, y]: Ponto) => new THREE.Vector2((x / f.gw - 0.5) * w, (1 - y / f.gh) * h);
    const shapes = f.silhuetas.map((s) => {
      const shape = new THREE.Shape(s.fora.map(ponto));
      shape.holes = s.buracos.map((b) => new THREE.Path(b.map(ponto)));
      return shape;
    });
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: d, bevelEnabled: false, steps: 1, curveSegments: 1 });
    geo.translate(0, 0, -d / 2);
    // Textura pela posição: a frente mostra a foto; nas laterais, cada ponto
    // da beirada estica a cor dele para trás.
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h);
    uv.needsUpdate = true;
    // Grupos: cada tampa vem com as faces de trás e as da frente juntas; as de
    // trás (z negativo) ganham o material das costas.
    const grupos = geo.groups.slice();
    geo.clearGroups();
    for (const g of grupos) {
      if (g.materialIndex === 0) {
        const metade = g.count / 2;
        const trasPrimeiro = pos.getZ(g.start) < 0;
        geo.addGroup(g.start, metade, trasPrimeiro ? 2 : 0);
        geo.addGroup(g.start + metade, metade, trasPrimeiro ? 0 : 2);
      } else geo.addGroup(g.start, g.count, 1);
    }
    geo.computeVertexNormals();
    // Falta comprar: meio transparente, com o contorno dourado dos fantasmas.
    const extra = comprado ? {} : { transparent: true, opacity: 0.62, depthWrite: false };
    const mats = [
      new THREE.MeshStandardMaterial({ map: f.textura, roughness: 0.6, ...extra }),
      new THREE.MeshStandardMaterial({ map: f.textura, roughness: 0.75, color: 0xe6e6e6, ...extra }),
      new THREE.MeshStandardMaterial({ color: f.media.clone().multiplyScalar(0.85), roughness: 0.8, ...extra }),
    ];
    const mesh = new THREE.Mesh(geo, mats);
    // Meio transparente não marca profundidade: desenhado antes das paredes,
    // a parede de trás pintava por cima e o produto sumia em certos ângulos.
    if (!comprado) mesh.renderOrder = 2;
    mesh.castShadow = comprado;
    mesh.receiveShadow = true;
    mesh.userData.descartar = true;
    if (!comprado) {
      const linhas = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), contorno);
      linhas.raycast = () => {};
      mesh.add(linhas);
    }
    return mesh;
  }

  /** Muda a cada montagem: foto que chega atrasada de uma montagem velha é ignorada. */
  let geracao = 0;

  interface Tamanho { w?: number; h?: number; d?: number }
  const metros = (cm: number | null) => (cm ? cm / 100 : undefined);
  const tamanhoDo = (i: Item): Tamanho => ({ w: metros(i.largura_cm), h: metros(i.altura_cm), d: metros(i.profundidade_cm) });

  /**
   * O produto da foto, em 3D, de frente para +z. Tamanho: a altura informada
   * (a largura sai da proporção da foto); sem altura, a largura; sem nenhuma,
   * a altura `t.h` de quem chamou. Profundidade: a informada, senão `t.d`,
   * senão 60% da largura. `caber` encolhe para caber na prateleira ou gaveta.
   */
  function produto(item: Item, t: Tamanho, comprado: boolean, caber?: { w: number; h: number; d: number }, deitado?: { w: number; d: number; h: number }): THREE.Group {
    const g = new THREE.Group();
    const minha = geracao;
    forma(enderecoFoto(item)!).then((f) => {
      if (parado || minha !== geracao) return;
      if (deitado) {
        // Peça baixa (cooktop, tapete): a foto é vista de cima. Cabe na
        // pegada (w × d) sem distorcer, com a espessura h, e o alto da foto
        // aponta para o fundo do móvel.
        let w = deitado.w, comp = w / f.prop;
        if (comp > deitado.d) {
          comp = deitado.d;
          w = comp * f.prop;
        }
        const m = solido(f, w, comp, Math.max(0.008, deitado.h), comprado);
        m.rotation.x = -Math.PI / 2;
        m.position.set(0, Math.max(0.008, deitado.h) / 2, comp / 2);
        g.add(m);
        pedirQuadro();
        return;
      }
      let h = t.h ?? (t.w ? t.w / f.prop : caber ? caber.h : 0.4);
      let w = h * f.prop;
      let d = t.d ?? Math.min(w * 0.6, 0.6);
      if (caber) {
        const k = Math.min(1, caber.h / h, caber.w / w);
        h *= k;
        w *= k;
        d = Math.min(d * k, caber.d);
      }
      g.add(solido(f, w, h, Math.max(0.01, d), comprado));
      pedirQuadro();
    }).catch(() => {});
    return g;
  }

  /** Pegada no chão (largura × profundidade): só o contorno dourado, para o que falta comprar. */
  function pegadaNoChao(g: THREE.Object3D, w: number, d: number, comprado: boolean) {
    if (comprado) return;
    const linha = retangulo(w, d, contorno);
    linha.position.y = 0.006;
    g.add(linha);
  }

  // Peças da lista: refeitas a cada atualização.
  let lista = new THREE.Group();
  mundo.add(lista);
  const tocaveis: THREE.Object3D[] = [];
  /** O que dá para arrastar no modo arrumar. */
  const moveis: THREE.Object3D[] = [];
  let layout: Record<string, Layout> = opcoes.layout ?? {};
  /** Coisas encostadas na parede: somem quando a câmera fica atrás delas. */
  const deParede: { g: THREE.Group; frente: Frente; centro: THREE.Vector2 }[] = [];
  let infos: InfoArea[] = opcoes.areas;
  let projeto: Projeto = opcoes.projeto ?? {};
  /** Armários que o editor de planejados pega, por "cômodo/id". */
  const gruposModulo = new Map<string, THREE.Group>();

  function limpar(o: THREE.Object3D) {
    o.traverse((x) => {
      if (x instanceof THREE.Mesh || x instanceof THREE.Line) x.geometry.dispose();
      if (x instanceof THREE.Mesh && x.userData.descartar) [x.material].flat().forEach((m) => m.dispose());
    });
  }

  function montarLista() {
    limpar(lista);
    mundo.remove(lista);
    lista = new THREE.Group();
    mundo.add(lista);
    tocaveis.length = 0;
    deParede.length = 0;
    moveis.length = 0;
    geracao++;
    arrasto = null;
    estados.clear();
    montagens.clear();
    planejados.clear();
    gruposModulo.clear();
    for (const original of areasVisiveis) {
      const info = infos.find((i) => i.id === original.id);
      if (!info) continue;
      // Os planejados de vocês, se desenharam; senão os do projeto, no
      // tamanho dos eletros (sem ferir o projeto).
      const plan = planejar(comProjeto(original, projeto[original.id]), info.itens, layout);
      planejados.set(original.id, plan);
      const a = plan.area;
      // Peças da obra (tampo, torre, rodapé, cuba): o editor de planejados
      // também pega, com o id "peca:..." (shared/projeto.ts).
      for (const p of a.pecas) {
        if (!p.fixa) continue;
        const g = construirPeca(p, mats);
        g.userData = { area: a.id, idModulo: PREFIXO_PECA + p.id };
        gruposModulo.set(`${a.id}/${PREFIXO_PECA}${p.id}`, g);
        lista.add(g);
      }
      // Onde fica cada coisa: a mesma conta que o "não cabe" usa.
      const mont = montar(a, info.itens, layout);
      montagens.set(a.id, mont);
      const { modulos, pequenos } = mont.distribuicao;
      for (const { peca: p, lugar, itens, principal, situacao: s, chave, movel } of mont.pecas) {
        // A foto só vale para a peça do item: "Mesa com 6 cadeiras" com foto
        // mostra a foto na mesa, e as cadeiras continuam desenhadas.
        const comFoto = principal?.foto ? principal : undefined;
        let g: THREE.Group;
        const pegada = { w: lugar.ret.w, d: lugar.ret.d };
        if (comFoto) {
          const tam = tamanhoDo(comFoto);
          const deLado = lugar.frente === 'x+' || lugar.frente === 'x-';
          // Já no tamanho real (pecaComMedidas); sem medida, o do lugar da planta.
          const larg = deLado ? lugar.ret.d : lugar.ret.w;
          const fundo = deLado ? lugar.ret.w : lugar.ret.d;
          const [cx, cz] = meio(lugar.ret);
          g = new THREE.Group();
          g.position.set(cx, lugar.y ?? 0, cz);
          const chao = new THREE.Group();
          chao.rotation.y = ROTACAO[lugar.frente ?? 'z+'];
          g.add(chao);
          pegadaNoChao(chao, larg, fundo, s === 'comprado');
          // Peça baixa (cooktop, tapete, até 10 cm): a foto deita por cima.
          const deitado = p.h < 0.1 ? { w: larg, d: fundo, h: Math.min(tam.h ?? p.h, 0.1) } : undefined;
          chao.add(produto(comFoto, { w: tam.w, h: tam.h ?? (tam.w ? undefined : p.h), d: fundo }, s === 'comprado', undefined, deitado));
        } else {
          g = construirPeca(lugar, mats);
          // Fora da lista: aparece como decoração, para o cômodo não ficar vazio.
          if (s === 'vazio') virarArgila(g, mats.argila);
          else if (s === 'falta') virarFantasma(g, fantasma, contorno);
        }
        if (s === 'vazio') g.userData = { area: a.id };
        else {
          g.userData = { itens, area: a.id, nome: itens!.map((i) => i.nome).join(' + '), comprado: s === 'comprado' };
          tocaveis.push(g);
        }
        g.userData.caixa = chave;
        if (movel) {
          Object.assign(g.userData, { chave, rot: layout[chave]?.rot ?? 0, pegada, modelo: p.modelo, frenteBase: p.frente, nomeMovel: g.userData.nome ?? NOME_PECA[p.modelo] ?? 'Móvel' });
          moveis.push(g);
        }
        if (DE_PAREDE.has(p.modelo)) deParede.push({ g, frente: lugar.frente ?? 'z+', centro: new THREE.Vector2(...meio(lugar.ret)) });
        lista.add(g);
      }
      for (const mod of a.modulos ?? []) construirModulo(a, mod, modulos.get(mod.id) ?? []);
      mont.noChao.forEach((n) => itemNoChao(a, n));
      pacotinhos(a, pequenos.filter((i) => !vaiNoChao(i)));
    }
    conferir();
    // O módulo que estava aberto continua aberto, com o conteúdo atualizado.
    if (aberto) {
      const est = estados.get(aberto);
      if (est) opcoes.aoAbrirModulo?.({ id: aberto, area: est.area, nome: est.nome, itens: est.itens });
      else {
        aberto = null;
        voltarCamera();
        opcoes.aoAbrirModulo?.(null);
      }
    }
    if (arrumando) escolher(escolhido);
    if (editando) escolherModulo(moduloEscolhido);
    pedirQuadro();
  }

  /** Item com foto, grande e sem lugar na planta: fica de pé no chão, e dá para arrastar. */
  function itemNoChao(a: Area, n: Montagem['noChao'][number]) {
    const { item, ret, rot, chave, largura, fundo } = n;
    const g = new THREE.Group();
    const [cx, cz] = meio(ret);
    g.position.set(cx, 0, cz);
    const chao = new THREE.Group();
    chao.rotation.y = (rot * Math.PI) / 2;
    g.add(chao);
    pegadaNoChao(chao, largura, fundo, !!item.comprado);
    chao.add(produto(item, tamanhoDo(item), !!item.comprado));
    g.userData = { itens: [item], area: a.id, nome: item.nome, comprado: !!item.comprado, chave, rot, pegada: { w: ret.w, d: ret.d }, frenteBase: 'z+', nomeMovel: item.nome, caixa: chave };
    lista.add(g);
    tocaveis.push(g);
    moveis.push(g);
  }

  // ---------- não cabe: marca em vermelho no chão ----------

  const montagens = new Map<AreaId, Montagem>();
  const planejados = new Map<AreaId, Planejado>();
  let avisos = new THREE.Group();
  const linhaAviso = new THREE.LineBasicMaterial({ color: 0xc0392b });
  const fundoAviso = new THREE.MeshBasicMaterial({ color: 0xc0392b, transparent: true, opacity: 0.16, depthWrite: false });
  let ultimosAvisos = '';

  /**
   * Confere os cômodos à vista. Durante o arrasto, o móvel arrastado entra
   * com a posição do dedo (ainda não gravada).
   */
  function conferir() {
    limpar(avisos);
    avisos.removeFromParent();
    avisos = new THREE.Group();
    const todos: Conflito[] = [];
    const ajustes: Ajuste[] = [];
    for (const [id, mont] of montagens) {
      const plan = planejados.get(id);
      const a = plan?.area ?? AREAS.find((x) => x.id === id)!;
      if (plan) ajustes.push(...plan.ajustes);
      let caixas = caixasDe(a, mont);
      if (arrasto?.moveu && arrasto.area.id === id) {
        const g = arrasto.g;
        const { w, d } = g.userData.pegada as { w: number; d: number };
        caixas = caixas.map((c) => (c.id === g.userData.chave ? { ...c, ret: { x: g.position.x - w / 2, z: g.position.z - d / 2, w, d } } : c));
      }
      // Não coube nem ajustando os planejados: o aviso explica quanto falta.
      // Desenhado por vocês: armário que invade outro também avisa.
      const achados = [...(plan?.avisos ?? []), ...(projeto[id] ? sobrepostos(a) : []), ...conflitos(a, caixas)];
      for (const c of achados) {
        const cx = caixas.find((x) => x.id === c.id);
        if (!cx) continue;
        const r = retangulo(cx.ret.w + 0.04, cx.ret.d + 0.04, linhaAviso);
        r.position.set(cx.ret.x + cx.ret.w / 2, 0.014, cx.ret.z + cx.ret.d / 2);
        avisos.add(r);
        const f = new THREE.Mesh(new THREE.PlaneGeometry(cx.ret.w + 0.04, cx.ret.d + 0.04), fundoAviso);
        f.rotation.x = -Math.PI / 2;
        f.position.set(r.position.x, 0.01, r.position.z);
        f.raycast = () => {};
        avisos.add(f);
      }
      todos.push(...achados);
    }
    mundo.add(avisos);
    // Só avisa a tela quando muda (no arrasto, isto roda a cada movimento).
    const chave = JSON.stringify([todos, ajustes]);
    if (chave !== ultimosAvisos) {
      ultimosAvisos = chave;
      opcoes.aoAvisos?.(todos);
      opcoes.aoAjustes?.(ajustes);
    }
    pedirQuadro();
  }

  // ---------- móveis planejados: armários, gavetas e bancadas ----------

  interface EstadoModulo {
    area: AreaId;
    nome: string;
    itens: Item[];
    /** Para onde a câmera vai quando ele abre. */
    olhar: { alvo: THREE.Vector3; posicao: THREE.Vector3 };
    atual: number;
    alvo: number;
    aplicar: (v: number) => void;
  }
  const estados = new Map<string, EstadoModulo>();
  let aberto: string | null = null;
  /** Onde a câmera estava antes de abrir: ao fechar, ela volta para lá. */
  let antesDeAbrir: { alvo: THREE.Vector3; posicao: THREE.Vector3 } | null = null;
  function voltarCamera() {
    if (antesDeAbrir && !passeio) voarPara(antesDeAbrir.alvo, antesDeAbrir.posicao);
    antesDeAbrir = null;
  }
  const lembrarAberto = new Map<string, number>();

  /**
   * Desenha o armário de quina dentro de g (sem girar, com y = 0 na base).
   * Embaixo: corpo em L e duas portas, uma em cada braço, presas na ponta de
   * fora e abrindo para o cômodo. Em cima (aéreo): corpo de cinco lados e uma
   * porta só, na diagonal, como os aéreos de quina de verdade.
   * Devolve como abrir as portas (0 fechada, 1 aberta).
   */
  function armarioDeQuina(
    g: THREE.Group, mod: Modulo, corFrente: THREE.Material,
    colocar: (pai: THREE.Object3D, larg: number, fundo: number, niveis: { y: number; hMax: number }[], z0?: number) => void,
  ): (v: number) => void {
    const q = mod.quina!;
    const W = mod.ret.w, D = mod.ret.d, h = mod.h, t = 0.018;
    const kx = q.cx ? W / 2 : -W / 2, kz = q.cz ? D / 2 : -D / 2;
    const ux = q.cx ? -1 : 1, uz = q.cz ? -1 : 1;
    const P = (a: number, b: number): [number, number] => [kx + ux * a, kz + uz * b];
    const diagonal = mod.y >= 1.2;
    // Pontos do contorno, a partir do canto da parede.
    const A1 = P(0, D), A2 = P(q.tx, D), A3 = P(q.tx, q.tz), A4 = P(W, q.tz), A5 = P(W, 0);
    const contorno = diagonal ? [P(0, 0), A1, A2, A4, A5] : [P(0, 0), A1, A2, A3, A4, A5];
    const placa = (y: number, esp: number, mat: THREE.Material = mats.interno) => {
      const forma = new THREE.Shape(contorno.map(([x, z]) => new THREE.Vector2(x, -z)));
      const geo = new THREE.ExtrudeGeometry(forma, { depth: esp, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    };
    // Corpo: fundo, teto, as duas costas na parede e os dois lados das pontas.
    placa(0, t);
    placa(h - t, t);
    if (mod.tampo) placa(h, 0.03, mats.granito);
    if (mod.rodape && mod.y > 0.02) placa(-mod.y, mod.y, mats.preto);
    caixa(g, t, h, D, mats.interno, kx + (ux * t) / 2, 0, 0);
    caixa(g, W, h, t, mats.interno, 0, 0, kz + (uz * t) / 2);
    caixa(g, q.tx, h, t, mats.interno, kx + (ux * q.tx) / 2, 0, kz + uz * (D - t / 2));
    caixa(g, t, h, q.tz, mats.interno, kx + ux * (W - t / 2), 0, kz + (uz * q.tz) / 2);
    const n = mod.prateleiras ?? 0;
    const vao = (h - 2 * t) / (n + 1);
    const niveis: { y: number; hMax: number }[] = [];
    for (let k = 0; k <= n; k++) {
      if (k > 0) placa(t + k * vao - t, t);
      niveis.push({ y: t + k * vao, hMax: vao - t - 0.01 });
    }
    // As coisas de dentro vão no braço maior.
    const bracoX = q.tx * D >= W * q.tz;
    const dentro = new THREE.Group();
    dentro.position.set(bracoX ? kx + (ux * q.tx) / 2 : 0, 0, bracoX ? 0 : kz + (uz * q.tz) / 2);
    g.add(dentro);
    colocar(dentro, bracoX ? q.tx - 2 * t - 0.03 : W - 2 * t - 0.03, bracoX ? D - 2 * t - 0.03 : q.tz - 2 * t - 0.03, niveis);

    // Uma folha de porta da dobradiça H até a ponta solta F, virada para fora (no sentido de fora).
    const puxadorAlto = Math.min(0.2, h * 0.4);
    const yPux = mod.y >= 1.4 ? 0.05 : h - 0.05 - puxadorAlto;
    const folhas: { gira: THREE.Group; s: number }[] = [];
    const folha = (H: [number, number], F: [number, number], fora: [number, number]) => {
      const L = Math.hypot(F[0] - H[0], F[1] - H[1]);
      if (L < 0.01) return;
      const dir = [(F[0] - H[0]) / L, (F[1] - H[1]) / L];
      const eixo = new THREE.Group();
      eixo.position.set(H[0], 0, H[1]);
      eixo.rotation.y = Math.atan2(-dir[1], dir[0]);
      g.add(eixo);
      // O +z do eixo, na planta, é (−dir.z, dir.x): de que lado fica o "fora"?
      const s = Math.sign(-dir[1] * fora[0] + dir[0] * fora[1]) || 1;
      const gira = new THREE.Group();
      eixo.add(gira);
      caixa(gira, L - 0.006, h - 0.006, 0.018, corFrente, L / 2, 0.003, s * 0.009);
      // Estreita demais para abrir (o braço só cobre a frente do outro): é um
      // painel fixo, sem puxador.
      if (L < 0.12) return;
      caixa(gira, 0.016, puxadorAlto, 0.02, mats.dourado, L - 0.05, yPux, s * 0.028);
      folhas.push({ gira, s });
    };
    if (diagonal) {
      const len = Math.hypot(A4[0] - A2[0], A4[1] - A2[1]);
      const nx = -(A4[1] - A2[1]) / len, nz = (A4[0] - A2[0]) / len;
      const s = nx * ux + nz * uz > 0 ? 1 : -1;
      folha(A2, A4, [s * nx, s * nz]);
    } else {
      folha(A2, A3, [ux, 0]);
      folha(A4, A3, [0, uz]);
    }
    return (v) => {
      for (const f of folhas) f.gira.rotation.y = -f.s * 1.9 * v;
    };
  }

  function construirModulo(a: Area, mod: Modulo, itens: Item[]) {
    const chave = `${a.id}/${mod.id}`;
    const frente = mod.frente;
    const deLado = frente === 'x+' || frente === 'x-';
    const w = deLado ? mod.ret.d : mod.ret.w;
    const d = deLado ? mod.ret.w : mod.ret.d;
    const h = mod.h;
    const t = 0.018;
    const g = new THREE.Group();
    g.rotation.y = ROTACAO[frente];
    g.position.set(mod.ret.x + mod.ret.w / 2, mod.y, mod.ret.z + mod.ret.d / 2);
    g.userData = { area: a.id, modulo: chave, idModulo: mod.id };
    lista.add(g);
    // A bancada sem tampo é só o lugar das coisas em cima do tampo da obra: não se edita.
    if (mod.tipo !== 'superficie' || mod.tampo) gruposModulo.set(chave, g);

    // Frente de madeira embaixo; branca nos aéreos e nos móveis altos. Puxador dourado.
    const corFrente = mod.y >= 1.4 || h > 1.2 ? mats.branco : mats.frente;
    // Conteúdo: no modo geral não aparece (armário fechado e cortado a 1,1 m).
    const mostrarConteudo = !geral || mod.tipo === 'superficie';

    const colocar = (pai: THREE.Object3D, larg: number, fundo: number, niveis: { y: number; hMax: number }[], z0 = 0) => {
      if (!mostrarConteudo || itens.length === 0) return;
      const n = itens.length;
      const c = THREE.MathUtils.clamp(Math.sqrt((larg * fundo * niveis.length) / n) * 0.92, 0.06, 0.22);
      const cols = Math.max(1, Math.floor(larg / c));
      const linhas = Math.max(1, Math.floor(fundo / c));
      const porNivel = cols * linhas;
      itens.forEach((item, i) => {
        const nivel = niveis[Math.floor(i / porNivel) % niveis.length];
        const camada = Math.floor(i / (porNivel * niveis.length));
        const resto = i % porNivel;
        // Com foto: o produto em 3D, no tamanho real se couber.
        const mini = item.foto
          ? produto(item, tamanhoDo(item), !!item.comprado, { w: c * 0.95, h: nivel.hMax * 0.95, d: c * 0.95 })
          : miniatura(miniaturaDo(item.nome), c * 0.9, nivel.hMax, mats, item.nome);
        mini.position.set(
          -larg / 2 + ((resto % cols) + 0.5) * (larg / cols),
          nivel.y + camada * c * 0.35,
          z0 - fundo / 2 + (Math.floor(resto / cols) + 0.5) * (fundo / linhas),
        );
        if (!item.comprado && !item.foto) virarFantasma(mini, fantasma, contorno);
        mini.userData = { itens: [item], area: a.id, nome: item.nome, comprado: !!item.comprado };
        pai.add(mini);
        tocaveis.push(mini);
      });
    };

    let aplicar: (v: number) => void = () => {};
    // Armário novo de baixo e bancada: tampo de pedra em cima e rodapé recuado embaixo.
    if (mod.quina) {
      // Armário de quina: o grupo não gira; desenha no eixo da planta.
      g.rotation.y = 0;
      aplicar = armarioDeQuina(g, mod, corFrente, colocar);
    } else {
      if (mod.tampo) {
        const yTampo = mod.tipo === 'superficie' ? -0.03 : h;
        caixa(g, w, 0.03, d + 0.02, mats.granito, 0, yTampo, 0.01);
      }
      if (mod.rodape && mod.y > 0.02) caixa(g, w - 0.01, mod.y, d - 0.06, mats.preto, 0, -mod.y, -0.03);
      if (mod.tipo === 'superficie') {
        colocar(g, w * 0.92, d * 0.9, [{ y: 0, hMax: h }]);
      } else {
        // Caixa do móvel, aberta na frente.
        caixa(g, w, h, t, mats.interno, 0, 0, -d / 2 + t / 2);
        caixa(g, t, h, d, mats.interno, -w / 2 + t / 2);
        caixa(g, t, h, d, mats.interno, w / 2 - t / 2);
        caixa(g, w - 2 * t, t, d - t, mats.interno, 0, 0, t / 2);
        caixa(g, w - 2 * t, t, d - t, mats.interno, 0, h - t, t / 2);
        const puxadorAlto = Math.min(0.2, h * 0.4);
        if (mod.tipo === 'porta' || mod.tipo === 'aberto') {
          const n = mod.prateleiras ?? 0;
          const niveis: { y: number; hMax: number }[] = [];
          const vao = (h - 2 * t) / (n + 1);
          for (let k = 0; k <= n; k++) {
            if (k > 0) caixa(g, w - 2 * t, t, d - t - 0.02, mats.interno, 0, t + k * vao - t, t / 2);
            niveis.push({ y: t + k * vao, hMax: vao - t - 0.01 });
          }
          colocar(g, w - 2 * t - 0.03, d - t - 0.06, niveis, t / 2);
        }
        if (mod.tipo === 'porta') {
          // Porta presa na dobradiça; abre girando para fora.
          const esq = mod.dobradica !== 'dir';
          const eixo = new THREE.Group();
          eixo.position.set(esq ? -w / 2 : w / 2, 0, d / 2);
          g.add(eixo);
          const folha = caixa(eixo, w - 0.006, h - 0.006, 0.018, corFrente, esq ? w / 2 : -w / 2, 0.003, 0.009);
          folha.userData = {};
          const yPux = mod.y >= 1.4 ? 0.05 : h - 0.05 - puxadorAlto;
          caixa(eixo, 0.016, puxadorAlto, 0.02, mats.dourado, esq ? w - 0.05 : -(w - 0.05), yPux, 0.028);
          aplicar = (v) => (eixo.rotation.y = (esq ? -1 : 1) * 1.9 * v);
        } else if (mod.tipo === 'gaveta') {
          // Gaveta: corre para fora levando o que tem dentro.
          const gaveta = new THREE.Group();
          g.add(gaveta);
          const larg = w - 2 * t - 0.012;
          const alturaParede = h * 0.55;
          caixa(gaveta, larg, 0.012, d - 0.04, mats.interno, 0, t + 0.004, -0.01);
          for (const sx of [-1, 1]) caixa(gaveta, 0.012, alturaParede, d - 0.04, mats.interno, sx * (larg / 2 - 0.006), t + 0.004, -0.01);
          caixa(gaveta, larg, alturaParede, 0.012, mats.interno, 0, t + 0.004, -d / 2 + 0.03);
          caixa(gaveta, w - 0.006, h - 0.006, 0.018, corFrente, 0, 0.003, d / 2 + 0.009);
          caixa(gaveta, Math.min(0.24, w * 0.4), 0.016, 0.02, mats.dourado, 0, h - 0.06, d / 2 + 0.028);
          colocar(gaveta, larg - 0.04, d - 0.1, [{ y: t + 0.016, hMax: alturaParede * 0.9 }], -0.02);
          aplicar = (v) => (gaveta.position.z = d * 0.72 * v);
        }
      }
    }
    const anterior = lembrarAberto.get(chave) ?? 0;
    aplicar(anterior);
    // Câmera para olhar dentro: de frente, um pouco de lado e, na gaveta, de
    // cima. No armário com prateleiras, mira a de baixo, que é a primeira a
    // encher. Nunca sai de dentro do cômodo.
    let [dx, dz] = DIRECAO[frente];
    const vao = h / ((mod.prateleiras ?? 0) + 1);
    // Armário alto (limpeza, cabideiro): mira na altura das coisas, que ficam embaixo.
    const alturaAlvo = mod.tipo === 'porta' || mod.tipo === 'aberto' ? (h > 1.2 ? 0.55 : Math.min(h / 2, vao * 0.7)) : mod.tipo === 'superficie' ? 0.1 : h / 2;
    const centro = new THREE.Vector3(mod.ret.x + mod.ret.w / 2 - LARGURA / 2, mod.y + alturaAlvo, mod.ret.z + mod.ret.d / 2 - FUNDO / 2);
    if (mod.quina) {
      // Olha a quina de frente, na diagonal, a partir do canto de dentro do L.
      const q = mod.quina;
      const ux = q.cx ? -1 : 1, uz = q.cz ? -1 : 1;
      [dx, dz] = [ux * Math.SQRT1_2, uz * Math.SQRT1_2];
      centro.x = (q.cx ? mod.ret.x + mod.ret.w - q.tx : mod.ret.x + q.tx) - LARGURA / 2;
      centro.z = (q.cz ? mod.ret.z + mod.ret.d - q.tz : mod.ret.z + q.tz) - FUNDO / 2;
    }
    // Na quina, as duas folhas abertas avançam no cômodo: olha de mais longe.
    const [afasta, sobe] = mod.quina ? [1.6, 0.75] : mod.tipo === 'gaveta' ? [0.95, 0.85] : mod.tipo === 'superficie' ? [0.85, 0.7] : h > 1.2 ? [1.9, 0.55] : [1.0, 0.35];
    const alvoOlhar = centro.clone().add(new THREE.Vector3(dx, 0, dz).multiplyScalar(mod.tipo === 'gaveta' ? 0.3 : 0.05));
    const lado = mod.quina ? 0 : 0.3;
    const posOlhar = centro.clone().add(new THREE.Vector3(dx * afasta - dz * lado, sobe, dz * afasta + dx * lado));
    const margem = 0.2;
    posOlhar.x = THREE.MathUtils.clamp(posOlhar.x, a.ret.x + margem - LARGURA / 2, a.ret.x + a.ret.w - margem - LARGURA / 2);
    posOlhar.z = THREE.MathUtils.clamp(posOlhar.z, a.ret.z + margem - FUNDO / 2, a.ret.z + a.ret.d - margem - FUNDO / 2);
    estados.set(chave, {
      area: a.id, nome: mod.nome, itens, olhar: { alvo: alvoOlhar, posicao: posOlhar },
      atual: anterior, alvo: aberto === chave ? 1 : 0, aplicar,
    });
    if (mod.tipo !== 'superficie') tocaveis.push(g);
    else if (mod.tampo) g.userData.soEditando = true;
  }

  /** Abre o módulo (fechando o que estava aberto) ou fecha, se já estava aberto. */
  function alternarModulo(chave: string) {
    if (aberto && estados.has(aberto)) estados.get(aberto)!.alvo = 0;
    if (aberto === chave) {
      aberto = null;
      voltarCamera();
      opcoes.aoAbrirModulo?.(null);
    } else {
      // Trocar de gaveta não muda o "voltar": fechar leva para antes da primeira.
      if (!aberto) antesDeAbrir = { alvo: controles.target.clone(), posicao: camera.position.clone() };
      aberto = chave;
      const est = estados.get(chave)!;
      est.alvo = 1;
      // No passeio quem anda são vocês: a porta só abre.
      if (!passeio) voarPara(est.olhar.alvo, est.olhar.posicao);
      opcoes.aoAbrirModulo?.({ id: chave, area: est.area, nome: est.nome, itens: est.itens });
    }
    pedirQuadro();
  }

  /** Um passo da animação de abrir e fechar. Devolve true se ainda falta mexer. */
  function animarModulos(): boolean {
    let mexendo = false;
    for (const [chave, est] of estados) {
      const dif = est.alvo - est.atual;
      if (Math.abs(dif) < 0.002) {
        if (est.atual !== est.alvo) {
          est.atual = est.alvo;
          est.aplicar(est.atual);
        }
      } else {
        est.atual += movimentoReduzido ? dif : dif * 0.2;
        est.aplicar(est.atual);
        mexendo = true;
      }
      lembrarAberto.set(chave, est.atual);
    }
    return mexendo;
  }

  /** Itens pequenos: um pacotinho por item, em fileiras sobre o apoio. */
  function pacotinhos(a: Area, itens: Item[]) {
    const ap = a.apoio;
    const passo = 0.2;
    const cols = Math.max(1, Math.floor(ap.w / passo));
    const linhas = Math.max(1, Math.floor(ap.d / passo));
    const porCamada = cols * linhas;
    itens.slice(0, porCamada * 4).forEach((item, i) => {
      const camada = Math.floor(i / porCamada);
      const resto = i % porCamada;
      const x = ap.x + (resto % cols) * passo + passo / 2 + (ap.w - cols * passo) / 2;
      const z = ap.z + Math.floor(resto / cols) * passo + passo / 2 + (ap.d - linhas * passo) / 2;
      const g = new THREE.Group();
      g.position.set(x, ap.y + camada * 0.13, z);
      if (item.foto) {
        // Com foto: o produto em 3D, no tamanho real (até uns 45 cm).
        g.add(produto(item, tamanhoDo(item), !!item.comprado, { w: passo * 1.6, h: 0.45, d: passo * 0.9 }));
      } else {
        caixa(g, 0.15, 0.12, 0.15, mats.dourado);
        caixa(g, 0.155, 0.02, 0.155, mats.creme, 0, 0.05);
        if (!item.comprado) virarFantasma(g, fantasma, contorno);
      }
      g.userData = { itens: [item], area: a.id, nome: item.nome, comprado: !!item.comprado };
      lista.add(g);
      tocaveis.push(g);
    });
  }

  // ---------- câmera ----------

  // A rodinha do mouse rola a PÁGINA, não a maquete: senão quem rola a tela
  // inicial fica preso no 3D. Zoom com Ctrl + rodinha (é também o que a pinça
  // do trackpad manda) ou nos botões + e −. Registrado em captura, antes dos
  // controles, para barrar o zoom deles.
  function aoRolar(e: WheelEvent) {
    if (passeio) return;
    if (!e.ctrlKey && !e.metaKey) e.stopImmediatePropagation();
  }
  tela.addEventListener('wheel', aoRolar, { capture: true });

  const controles = new OrbitControls(camera, tela);
  // No toque: deslizar para cima/baixo rola a página; para os lados gira a
  // maquete; dois dedos dão zoom e arrastam. (Os controles põem 'none', que
  // prendia a página inteira quando o dedo começava em cima da maquete.)
  tela.style.touchAction = 'pan-y';
  controles.enableDamping = true;
  controles.dampingFactor = 0.08;
  // Zoom na direção do dedo (ou do mouse), não sempre no centro: aproxima
  // onde quer olhar. E arrastar (dois dedos; no mouse, botão direito ou
  // Shift + arrastar) passeia pela maquete, sempre no plano do chão.
  controles.zoomToCursor = true;
  controles.enablePan = true;
  controles.screenSpacePanning = false;
  controles.panSpeed = 0.9;
  // Com dois dedos na maquete, a página não rola nem dá zoom: o gesto é dela.
  // (Com 'pan-y', o navegador poderia tomar o arrasto vertical de dois dedos.)
  function aoMoverDedos(e: TouchEvent) {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  }
  tela.addEventListener('touchmove', aoMoverDedos, { passive: false });
  // Mais devagar no toque: um arrasto de meia tela gira cerca de 90°.
  controles.rotateSpeed = matchMedia('(pointer: coarse)').matches ? 0.4 : 0.6;
  controles.minPolarAngle = 0.12;
  controles.maxPolarAngle = 1.2;

  const foco = areaFoco?.ret ?? { x: 0, z: 0, w: LARGURA, d: FUNDO };
  const alvo = new THREE.Vector3(foco.x + foco.w / 2 - LARGURA / 2, geral ? 0 : 0.6, foco.z + foco.d / 2 - FUNDO / 2);
  controles.target.copy(alvo);
  // Passear tem limite: o centro da câmera não sai do cômodo (ou do
  // apartamento), para ninguém se perder no vazio. É um retângulo, não o
  // círculo dos controles (maxTargetRadius): aquele brigava com o zoom no
  // dedo. O zoom levava o centro até a beirada, o círculo puxava de volta para
  // o meio no quadro seguinte, e depois disso arrastar para o lado quase não
  // andava (Vini, 08/12/2026: "depois que eu dou zoom, não consigo mexer pros
  // lados, como se ele centralizasse"). Aqui, passou da borda: câmera e
  // centro andam juntos só o que passou, sem girar nem voltar ao meio.
  const folga = geral ? 0 : 0.3;
  const limite = {
    x0: foco.x - LARGURA / 2 - folga, x1: foco.x + foco.w - LARGURA / 2 + folga,
    z0: foco.z - FUNDO / 2 - folga, z1: foco.z + foco.d - FUNDO / 2 + folga,
  };
  function prenderCentro() {
    const t = controles.target;
    const dx = THREE.MathUtils.clamp(t.x, limite.x0, limite.x1) - t.x;
    const dz = THREE.MathUtils.clamp(t.z, limite.z0, limite.z1) - t.z;
    if (!dx && !dz) return;
    t.x += dx; t.z += dz;
    camera.position.x += dx; camera.position.z += dz;
  }
  // Com zoom, no toque, um dedo ANDA pela maquete (como num mapa) e dois dedos
  // dão zoom e giram. De longe, como antes: um dedo de lado gira e na vertical
  // rola a página; dois dedos dão zoom e andam. Sem isso, depois do zoom o
  // dedo de lado girava em volta do centro, e parecia que a maquete "voltava
  // para o meio" (Vini, 08/12/2026). Perto, a página não rola por cima da
  // maquete: para rolar, toque fora dela ou afaste.
  let perto = false;
  function ajustarToque() {
    const agora = camera.position.distanceTo(controles.target) < distancia * 0.8;
    if (agora === perto) return;
    perto = agora;
    controles.touches = perto
      ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
      : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    // No mouse, o mesmo: com zoom, arrastar anda e o botão direito gira.
    // Antes só o toque mudava, e no computador a maquete continuava girando
    // em volta do centro (Vini, 08/12/2026: "a câmera fica sempre
    // centralizada e eu não consigo mudar").
    controles.mouseButtons = perto
      ? { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    tela.style.touchAction = perto ? 'none' : 'pan-y';
    opcoes.aoAproximar?.(perto);
  }

  // Só no desenvolvimento: os testes de navegador leem a câmera por aqui.
  if (import.meta.env.DEV) Object.assign(host, { __camera: { camera, controles, mundo, THREE } });
  const POLAR = geral ? 0.72 : 0.95;
  // Tela em pé (celular): a planta, que é comprida, gira 90° para ocupar a altura.
  let azimute = 0;
  // No cômodo: entre quatro ângulos de três-quartos, o que mostra o cômodo maior.
  const CANDIDATOS = [0.5, -0.5, Math.PI / 2 - 0.4, -Math.PI / 2 + 0.4];
  function escolherAzimute(): number {
    if (geral) return camera.aspect < 0.9 ? Math.PI / 2 : 0;
    let melhor = CANDIDATOS[0], menor = Infinity;
    for (const c of CANDIDATOS) {
      azimute = c;
      const d = distanciaIdeal();
      if (d < menor - 0.05) { menor = d; melhor = c; }
    }
    return melhor;
  }

  function posicionar(dist: number) {
    const v = new THREE.Vector3().setFromSphericalCoords(dist, POLAR, azimute);
    camera.position.copy(alvo).add(v);
    camera.lookAt(alvo);
    camera.updateMatrixWorld();
  }

  // Cantos da caixa que precisa caber na tela (em coordenadas do mundo).
  const cantos: THREE.Vector3[] = [];
  {
    const alturaCaixa = geral ? ALTURA_CORTE : ALTURA_PAREDE;
    for (const x of [foco.x, foco.x + foco.w]) for (const z of [foco.z, foco.z + foco.d]) for (const y of [0, alturaCaixa]) {
      cantos.push(new THREE.Vector3(x - LARGURA / 2, y, z - FUNDO / 2));
    }
  }

  /** Menor distância em que a caixa inteira cabe na tela, com margem. */
  // Barra por cima da maquete (Arrumar, Planejados, Medir): a vista desce
  // metade da altura dela e se enquadra no que sobra embaixo, em vez de
  // esconder o alto dos armários atrás da barra. O raio do toque usa a mesma
  // projeção, então tocar continua acertando o que se vê.
  let topo = 0;
  function aplicarTopo() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (topo > 0 && w && h) camera.setViewOffset(w, h, 0, -topo / 2, w, h);
    else camera.clearViewOffset();
  }

  function distanciaIdeal(): number {
    const margem = geral ? 0.94 : 0.86;
    // Em y, a faixa visível é a de baixo da barra: centro em -topo/h.
    const fracao = Math.min(topo / (host.clientHeight || 1), 0.5);
    const meioY = -fracao;
    const metadeY = (1 - fracao) * margem;
    const salvo = camera.position.clone();
    const p = new THREE.Vector3();
    let perto = 0.5, longe = 120;
    for (let i = 0; i < 24; i++) {
      const meio = (perto + longe) / 2;
      posicionar(meio);
      const cabe = cantos.every((c) => {
        p.copy(c).project(camera);
        return Math.abs(p.x) <= margem && Math.abs(p.y - meioY) <= metadeY && p.z < 1;
      });
      if (cabe) longe = meio;
      else perto = meio;
    }
    camera.position.copy(salvo);
    camera.lookAt(alvo);
    return longe;
  }

  // Voo da câmera até um armário aberto.
  let voo: { t0: number; deAlvo: THREE.Vector3; paraAlvo: THREE.Vector3; dePos: THREE.Vector3; paraPos: THREE.Vector3 } | null = null;
  function voarPara(paraAlvo: THREE.Vector3, paraPos: THREE.Vector3) {
    voo = { t0: performance.now(), deAlvo: controles.target.clone(), paraAlvo, dePos: camera.position.clone(), paraPos };
    mexeu = true;
    entrada = 1;
    pedirQuadro();
  }

  // Entrada: a câmera chega de mais longe, devagar.
  let entrada = movimentoReduzido ? 1 : 0;
  let inicioEntrada = 0;
  let mexeu = false;
  let distancia = 10;

  function ajustarTamanho() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    aplicarTopo();
    camera.updateProjectionMatrix();
    if (passeio) {
      pedirQuadro();
      return;
    }
    if (!mexeu) azimute = escolherAzimute();
    distancia = distanciaIdeal();
    // Dá para chegar bem perto: é assim que se olha dentro de uma gaveta.
    controles.minDistance = Math.min(distancia * 0.4, 0.5);
    controles.maxDistance = distancia * 1.6;
    if (!mexeu) posicionar(entrada < 1 ? distancia * 1.5 : distancia);
    pedirQuadro();
  }

  // ---------- rótulos dos cômodos (visão geral) ----------

  const rotulos = new Map<AreaId, HTMLButtonElement>();
  function montarRotulos() {
    camadaRotulos.replaceChildren();
    rotulos.clear();
    if (!geral) return;
    for (const a of AREAS) {
      const info = infos.find((i) => i.id === a.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rotulo3d';
      b.disabled = !info?.temComodo;
      const nome = document.createElement('strong');
      nome.textContent = info?.rotulo ?? a.nome;
      b.appendChild(nome);
      if (info?.temComodo && info.itens.length) {
        const pct = document.createElement('span');
        pct.textContent = `${info.progresso}%`;
        b.appendChild(pct);
      }
      b.setAttribute('aria-label', info?.temComodo ? `Entrar em ${nome.textContent}` : nome.textContent ?? '');
      b.onclick = () => info?.temComodo && opcoes.aoEscolherArea?.(a.id);
      camadaRotulos.appendChild(b);
      rotulos.set(a.id, b);
    }
    rotuloEntrada = document.createElement('span');
    rotuloEntrada.className = 'rotulo3d entrada3d';
    rotuloEntrada.textContent = 'Entrada';
    camadaRotulos.appendChild(rotuloEntrada);
  }
  let rotuloEntrada: HTMLSpanElement | null = null;
  const ENTRADA = PORTAS.find((p) => p.id === 'entrada')!;

  const ponto = new THREE.Vector3();
  function posicionarRotulos() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    // Um nome não pode cobrir outro: quem bate desce até achar espaço.
    const postos: { x: number; y: number; w: number; h: number }[] = [];
    if (rotuloEntrada) {
      // Do lado de fora, logo em frente à porta.
      ponto.set((ENTRADA.de + ENTRADA.ate) / 2 - LARGURA / 2, 0.1, ENTRADA.linha - 0.45 - FUNDO / 2).project(camera);
      const x = ((ponto.x + 1) / 2) * w, y = ((1 - ponto.y) / 2) * h;
      rotuloEntrada.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      postos.push({ x, y, w: rotuloEntrada.offsetWidth + 6, h: rotuloEntrada.offsetHeight + 4 });
    }
    for (const a of AREAS) {
      const b = rotulos.get(a.id);
      if (!b) continue;
      ponto.set(a.ret.x + a.ret.w / 2 - LARGURA / 2, 0.15, a.ret.z + a.ret.d / 2 - FUNDO / 2).project(camera);
      const caixa = { x: ((ponto.x + 1) / 2) * w, y: ((1 - ponto.y) / 2) * h, w: b.offsetWidth + 6, h: b.offsetHeight + 4 };
      for (let i = 0; i < 6; i++) {
        const bate = postos.find((o) => Math.abs(o.x - caixa.x) < (o.w + caixa.w) / 2 && Math.abs(o.y - caixa.y) < (o.h + caixa.h) / 2);
        if (!bate) break;
        caixa.y = bate.y + (bate.h + caixa.h) / 2;
      }
      postos.push(caixa);
      b.style.transform = `translate(-50%, -50%) translate(${caixa.x}px, ${caixa.y}px)`;
    }
  }

  // ---------- paredes transparentes (no cômodo) ----------

  const cam2 = new THREE.Vector2();
  const alvo2 = new THREE.Vector2();
  /** Na visão geral, quanto fica da parede de fora virada para a câmera. */
  const PAREDE_BAIXA = 0.15;
  function esconderParedesDaFrente() {
    if (passeio) return;
    cam2.set(camera.position.x + LARGURA / 2, camera.position.z + FUNDO / 2);
    if (geral) {
      // Pedido do Vini (08/12/2026, "parece que está cortado o apartamento"):
      // as paredes de fora do lado da câmera tapavam a lavanderia e os
      // quartos. Elas baixam para um traço, como na planta; as do fundo e as
      // de dentro continuam no corte de 1,10 m. Giram junto com a vista.
      for (const p of paredes) {
        const k = p.fora && p.fora.dot(cam2.clone().sub(p.meio)) > 0 ? PAREDE_BAIXA / ALTURA_CORTE : 1;
        for (const m of p.meshes) {
          if (m.scale.y === k) continue;
          m.position.y = (m.userData.y0 ?? (m.userData.y0 = m.position.y)) * k;
          m.scale.y = k;
        }
      }
    }
    // Cortina, quadro e TV da parede que está de costas para a câmera somem.
    for (const { g, frente, centro } of deParede) {
      const [dx, dz] = DIRECAO[frente];
      g.visible = dx * (cam2.x - centro.x) + dz * (cam2.y - centro.y) > -0.3;
    }
    if (geral) return;
    alvo2.set(controles.target.x + LARGURA / 2, controles.target.z + FUNDO / 2);
    for (const p of paredes) {
      const ladoCam = p.normal.dot(cam2.clone().sub(p.meio));
      const ladoAlvo = p.normal.dot(alvo2.clone().sub(p.meio));
      const naFrente = Math.sign(ladoCam) !== Math.sign(ladoAlvo) && Math.abs(ladoCam) > 0.05;
      for (const m of p.meshes) {
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.opacity = naFrente ? 0.1 : 1;
        mat.depthWrite = !naFrente;
        m.castShadow = !naFrente;
      }
    }
  }

  // ---------- desenho sob demanda ----------

  let agendado = false;
  let parado = false;
  function pedirQuadro() {
    if (agendado || parado) return;
    agendado = true;
    requestAnimationFrame(quadro);
  }

  function quadro(t: number) {
    agendado = false;
    let continuar = false;
    if (passeio) {
      if (andarPasseio(t)) continuar = true;
      if (animarModulos()) continuar = true;
      renderer.render(cena, camera);
      if (continuar) pedirQuadro();
      return;
    }
    if (entrada < 1) {
      if (!inicioEntrada) inicioEntrada = t;
      entrada = Math.min(1, (t - inicioEntrada) / 900);
      const suave = 1 - Math.pow(1 - entrada, 3);
      if (!mexeu) posicionar(distancia * (1.5 - 0.5 * suave));
      continuar = entrada < 1;
    }
    if (voo) {
      const k = movimentoReduzido ? 1 : Math.min(1, (performance.now() - voo.t0) / 650);
      const e = 1 - Math.pow(1 - k, 3);
      controles.target.lerpVectors(voo.deAlvo, voo.paraAlvo, e);
      camera.position.lerpVectors(voo.dePos, voo.paraPos, e);
      if (k >= 1) voo = null;
      continuar = true;
    }
    if (controles.update()) continuar = true;
    prenderCentro();
    ajustarToque();
    if (animarModulos()) continuar = true;
    esconderParedesDaFrente();
    renderer.render(cena, camera);
    posicionarRotulos();
    posicionarFita();
    if (continuar) pedirQuadro();
  }

  controles.addEventListener('start', () => { mexeu = true; entrada = 1; });
  controles.addEventListener('change', pedirQuadro);

  // ---------- toque e passar o mouse ----------

  const raio = new THREE.Raycaster();
  const ponteiro = new THREE.Vector2();
  let inicioToque: { x: number; y: number } | null = null;

  function apontar(e: PointerEvent) {
    const r = tela.getBoundingClientRect();
    ponteiro.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raio.setFromCamera(ponteiro, camera);
  }

  function acertar(e: PointerEvent): { area?: AreaId; peca?: THREE.Object3D; modulo?: string } {
    apontar(e);
    const alvos = [...tocaveis, ...pisos.values()];
    for (const hit of raio.intersectObjects(alvos, true)) {
      // Na visão geral, o que está acima do corte não existe.
      if (geral && hit.point.y > ALTURA_CORTE + 0.02) continue;
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.area) o = o.parent;
      if (!o) continue;
      return { area: o.userData.area, peca: o.userData.itens ? o : undefined, modulo: o.userData.modulo };
    }
    return {};
  }

  let realce: AreaId | null = null;
  function realcar(id: AreaId | null) {
    if (realce === id) return;
    if (realce) (pisos.get(realce)!.material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
    realce = id;
    if (id) (pisos.get(id)!.material as THREE.MeshStandardMaterial).emissive.setHex(0x3a2e08);
    pedirQuadro();
  }

  function aoMover(e: PointerEvent) {
    if (passeio || e.pointerType !== 'mouse' || e.buttons) return;
    if (medindo) {
      tela.style.cursor = 'crosshair';
      dica.hidden = true;
      realcar(null);
      return;
    }
    if (arrumando) {
      tela.style.cursor = acertarMovel(e) ? 'move' : 'grab';
      dica.hidden = true;
      return;
    }
    if (editando) {
      tela.style.cursor = acertarModulo(e) ? 'move' : 'grab';
      dica.hidden = true;
      return;
    }
    const { area: a, peca, modulo } = acertar(e);
    if (geral) {
      const ok = a && infos.find((i) => i.id === a)?.temComodo;
      realcar(ok ? a! : null);
      tela.style.cursor = ok ? 'pointer' : 'grab';
      return;
    }
    tela.style.cursor = peca || modulo ? 'pointer' : 'grab';
    if (modulo && !peca) {
      const est = estados.get(modulo);
      const r = host.getBoundingClientRect();
      dica.textContent = est ? `${est.nome} · ${est.itens.length} ${est.itens.length === 1 ? 'item' : 'itens'}` : '';
      dica.style.transform = `translate(${e.clientX - r.left + 14}px, ${e.clientY - r.top + 14}px)`;
      dica.hidden = !est;
    } else if (peca) {
      const r = host.getBoundingClientRect();
      dica.textContent = `${peca.userData.nome} · ${peca.userData.comprado ? 'comprado' : 'falta comprar'}`;
      dica.style.transform = `translate(${e.clientX - r.left + 14}px, ${e.clientY - r.top + 14}px)`;
      dica.hidden = false;
    } else dica.hidden = true;
  }

  function aoApertar(e: PointerEvent) {
    if (passeio) return;
    inicioToque = { x: e.clientX, y: e.clientY };
  }

  function aoSoltar(e: PointerEvent) {
    if (!inicioToque) return;
    const arrastou = Math.hypot(e.clientX - inicioToque.x, e.clientY - inicioToque.y) > 6;
    inicioToque = null;
    if (arrastou) return;
    // Editando, o toque num armário é pego antes (aoApertarEditando); aqui
    // chega o toque no vazio, que desfaz a escolha.
    if (editando) {
      escolherModulo(null);
      return;
    }
    // Arrumando, o toque num móvel é pego antes (aoApertarArrumando); aqui
    // chega o toque no vazio, que desfaz a escolha.
    if (arrumando) {
      escolher(null);
      return;
    }
    if (medindo) {
      marcarPonto(e);
      return;
    }
    const { area: a, peca, modulo } = acertar(e);
    if (geral) {
      if (a && infos.find((i) => i.id === a)?.temComodo) opcoes.aoEscolherArea?.(a);
      return;
    }
    if (modulo && !peca) {
      alternarModulo(modulo);
      return;
    }
    // Toque fora (no chão, na parede) com uma gaveta aberta: fecha e volta.
    if (!peca && aberto) {
      alternarModulo(aberto);
      return;
    }
    if (peca) {
      const itens = peca.userData.itens as Item[];
      opcoes.aoEscolherItem?.(itens.find((i) => !i.comprado) ?? itens[0]);
    }
  }

  function aoSair() {
    realcar(null);
    dica.hidden = true;
  }

  // O navegador assumiu o gesto (rolagem da página): não é um toque.
  function aoCancelar() {
    inicioToque = null;
  }

  // ---------- arrumar: arrastar e girar os móveis ----------

  let arrumando = false;
  let escolhido: string | null = null;
  let marcas: THREE.Group | null = null;
  let arrasto: {
    g: THREE.Object3D; area: Area; dx: number; dz: number; id: number; x0: number; y0: number; moveu: boolean;
    caixas: Caixa[]; rot0: number; giro0: number; pegada0: { w: number; d: number };
  } | null = null;
  const chaoPlano = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const noChao = new THREE.Vector3();
  const linhaEscolhido = new THREE.LineBasicMaterial({ color: COR.dourado });
  const linhaMovel = new THREE.LineBasicMaterial({ color: 0xa07a12, transparent: true, opacity: 0.4 });
  const fundoEscolhido = new THREE.MeshBasicMaterial({ color: COR.dourado, transparent: true, opacity: 0.2, depthWrite: false });

  /** Contorno no chão de tudo que dá para arrastar; o escolhido, cheio. */
  function desenharMarcas() {
    if (marcas) {
      limpar(marcas);
      marcas.removeFromParent();
      marcas = null;
    }
    if (arrumando) {
      marcas = new THREE.Group();
      for (const g of moveis) {
        const { w, d } = g.userData.pegada as { w: number; d: number };
        const sel = g.userData.chave === escolhido;
        const r = retangulo(w + 0.06, d + 0.06, sel ? linhaEscolhido : linhaMovel);
        r.position.set(g.position.x, 0.012, g.position.z);
        r.userData.chave = g.userData.chave;
        marcas.add(r);
        if (sel) {
          const f = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.06, d + 0.06), fundoEscolhido);
          f.rotation.x = -Math.PI / 2;
          f.position.set(g.position.x, 0.008, g.position.z);
          f.raycast = () => {};
          f.userData.chave = g.userData.chave;
          marcas.add(f);
        }
      }
      mundo.add(marcas);
    }
    pedirQuadro();
  }

  function escolher(chave: string | null) {
    const g = chave ? moveis.find((m) => m.userData.chave === chave) : undefined;
    escolhido = g ? chave : null;
    opcoes.aoSelecionar?.(g ? { chave: chave!, nome: g.userData.nomeMovel, movido: !!layout[chave!] } : null);
    desenharMarcas();
  }

  function acertarMovel(e: PointerEvent): THREE.Object3D | null {
    apontar(e);
    for (const hit of raio.intersectObjects(moveis, true)) {
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.chave) o = o.parent;
      if (o) return o;
    }
    return null;
  }

  /** Ponto do chão embaixo do dedo, em metros da planta. */
  function pontoNoChao(e: PointerEvent): THREE.Vector3 | null {
    apontar(e);
    if (!raio.ray.intersectPlane(chaoPlano, noChao)) return null;
    return noChao.set(noChao.x + LARGURA / 2, 0, noChao.z + FUNDO / 2);
  }

  // Registrado em captura: pega o dedo antes dos controles da câmera. No
  // vazio, deixa passar, e arrastar o vazio continua girando a maquete.
  function aoApertarArrumando(e: PointerEvent) {
    if (!arrumando) return;
    if (arrasto) {
      e.stopImmediatePropagation(); // segundo dedo no meio do arrasto
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const g = acertarMovel(e);
    const p = g && pontoNoChao(e);
    if (!g || !p) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    tela.setPointerCapture(e.pointerId);
    const area = AREAS.find((a) => a.id === g.userData.area)!;
    // O que já está no cômodo (planejados, peças, outros móveis), para não entrar neles.
    const mont = montagens.get(area.id);
    const caixas = mont ? caixasDe(planejados.get(area.id)?.area ?? area, mont) : [];
    arrasto = {
      g, area, dx: g.position.x - p.x, dz: g.position.z - p.z, id: e.pointerId, x0: e.clientX, y0: e.clientY, moveu: false,
      caixas, rot0: g.userData.rot ?? 0, giro0: g.rotation.y, pegada0: { ...g.userData.pegada },
    };
    if (escolhido !== g.userData.chave) escolher(g.userData.chave);
    tela.style.cursor = 'grabbing';
  }

  function aoArrastar(e: PointerEvent) {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    if (!arrasto.moveu && Math.hypot(e.clientX - arrasto.x0, e.clientY - arrasto.y0) < 4) return;
    arrasto.moveu = true;
    const p = pontoNoChao(e);
    if (!p) return;
    // Encosta na parede (virando de costas para ela) e não entra em outro móvel.
    const g = arrasto.g;
    const r = ajeitarMovel(arrasto.area, arrasto.caixas, {
      chave: g.userData.chave, modelo: g.userData.modelo, frente: g.userData.frenteBase,
      rot: arrasto.rot0, w: arrasto.pegada0.w, d: arrasto.pegada0.d,
    }, p.x + arrasto.dx, p.z + arrasto.dz);
    g.position.x = r.x;
    g.position.z = r.z;
    const girou = r.rot !== g.userData.rot;
    g.userData.rot = r.rot;
    g.userData.pegada = { w: r.w, d: r.d };
    g.rotation.y = arrasto.giro0 + ((r.rot - arrasto.rot0) * Math.PI) / 2;
    if (girou) desenharMarcas();
    else {
      for (const m of marcas?.children ?? []) {
        if (m.userData.chave === escolhido) m.position.set(r.x, m.position.y, r.z);
      }
    }
    conferir();
  }

  function aoSoltarArrasto(e: PointerEvent) {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    const { g, moveu, area } = arrasto;
    arrasto = null;
    tela.style.cursor = 'move';
    if (tela.hasPointerCapture(e.pointerId)) tela.releasePointerCapture(e.pointerId);
    if (moveu) opcoes.aoMoverMovel?.({ chave: g.userData.chave, area: area.id, x: arred(g.position.x), z: arred(g.position.z), rot: g.userData.rot ?? 0 });
  }

  // ---------- editar os planejados (pedido do Vini em 08/12/2026) ----------
  //
  // Toca num armário: ele fica escolhido (contorno dourado) e a tela embaixo
  // mostra as medidas. Arrasta: a coluna inteira anda pelo chão, encosta na
  // parede mais perto (virando de frente para o cômodo) e emenda no vizinho
  // (shared/projeto.ts, encaixar). Quem grava é a tela (aoMoverModulos).

  let editando = false;
  let moduloEscolhido: string | null = null;
  let contornoModulo: THREE.LineSegments | null = null;
  const linhaModulo = new THREE.LineBasicMaterial({ color: COR.dourado, depthTest: false, transparent: true });
  let arrastoModulo: {
    ids: string[]; dx: number; dz: number; id: number; x0: number; y0: number; moveu: boolean; final?: { frente: Frente; ret: Ret };
    outros: { ret: Ret; y: number; h: number }[];
  } | null = null;

  /**
   * Os eletros e móveis do cômodo, para o armário arrastado não entrar neles.
   * Fica de fora o que está dentro da própria coluna (forno na torre, cooktop
   * no tampo): esse vai junto.
   */
  function obstaculos(ids: string[]): { ret: Ret; y: number; h: number }[] {
    const mont = areaFoco && montagens.get(areaFoco.id);
    if (!mont) return [];
    const col = modulosNaTela().filter((m) => ids.includes(m.id));
    const dentro = (r: Ret) =>
      col.some((c) => r.x >= c.ret.x - 0.02 && r.x + r.w <= c.ret.x + c.ret.w + 0.02 && r.z >= c.ret.z - 0.02 && r.z + r.d <= c.ret.z + c.ret.d + 0.02);
    return mont.pecas
      .filter((pm) => pm.peca.modelo !== 'tapete' && pm.peca.modelo !== 'cortina' && pm.lugar.h >= 0.1 && !dentro(pm.lugar.ret))
      .map((pm) => ({ ret: pm.lugar.ret, y: pm.lugar.y ?? 0, h: pm.lugar.h }));
  }

  const chaveModulo = (id: string) => `${areaFoco?.id}/${id}`;
  const modulosNaTela = (): Modulo[] => {
    const a = areaFoco && planejados.get(areaFoco.id)?.area;
    return a ? [...(a.modulos ?? []), ...pecasComoModulos(a)] : [];
  };

  /** Contorno da coluna escolhida (com tampo e rodapé). Durante o arrasto, na pegada nova. */
  function desenharContorno(pegada?: Ret) {
    if (contornoModulo) {
      contornoModulo.geometry.dispose();
      contornoModulo.removeFromParent();
      contornoModulo = null;
    }
    const mods = modulosNaTela();
    const col = editando && moduloEscolhido ? mods.filter((m) => pilha(mods, moduloEscolhido!).includes(m.id)) : [];
    if (col.length) {
      const r = pegada ?? col[0].ret;
      const y0 = Math.min(...col.map((m) => (m.tipo === 'superficie' ? m.y - 0.03 : m.rodape ? 0 : m.y)));
      const y1 = Math.max(...col.map((m) => (m.tipo === 'superficie' ? m.y : m.y + m.h + (m.tampo ? 0.03 : 0))));
      const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(r.w + 0.02, Math.max(0.02, y1 - y0) + 0.02, r.d + 0.02));
      contornoModulo = new THREE.LineSegments(geo, linhaModulo);
      contornoModulo.position.set(r.x + r.w / 2, (y0 + y1) / 2, r.z + r.d / 2);
      contornoModulo.renderOrder = 10;
      contornoModulo.raycast = () => {};
      mundo.add(contornoModulo);
    }
    pedirQuadro();
  }

  function escolherModulo(id: string | null) {
    const mods = modulosNaTela();
    const m = id ? mods.find((x) => x.id === id) : undefined;
    moduloEscolhido = m ? m.id : null;
    opcoes.aoEscolherModulo?.(m && areaFoco ? { area: areaFoco.id, modulo: structuredClone(m), pilha: pilha(mods, m.id) } : null);
    desenharContorno();
  }

  function acertarModulo(e: PointerEvent): string | null {
    apontar(e);
    for (const hit of raio.intersectObjects([...gruposModulo.values()], true)) {
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.idModulo) o = o.parent;
      if (o) return o.userData.idModulo;
    }
    return null;
  }

  // Em captura, como no arrumar: pega o dedo antes dos controles da câmera.
  function aoApertarEditando(e: PointerEvent) {
    if (!editando) return;
    if (arrastoModulo) {
      e.stopImmediatePropagation();
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const id = acertarModulo(e);
    const p = id && pontoNoChao(e);
    const mods = modulosNaTela();
    const alvo = id ? mods.find((x) => x.id === id) : undefined;
    if (!id || !p || !alvo) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    // Armário de quina não se arrasta (é de duas paredes): só escolhe.
    if (alvo.quina) {
      if (moduloEscolhido !== id) escolherModulo(id);
      return;
    }
    tela.setPointerCapture(e.pointerId);
    const [cx, cz] = meio(alvo.ret);
    const ids = pilha(mods, id);
    arrastoModulo = { ids, dx: cx - p.x, dz: cz - p.z, id: e.pointerId, x0: e.clientX, y0: e.clientY, moveu: false, outros: obstaculos(ids) };
    if (moduloEscolhido !== id) escolherModulo(id);
    tela.style.cursor = 'grabbing';
  }

  function aoArrastarModulo(e: PointerEvent) {
    const ar = arrastoModulo;
    if (!ar || e.pointerId !== ar.id || !areaFoco) return;
    if (!ar.moveu && Math.hypot(e.clientX - ar.x0, e.clientY - ar.y0) < 4) return;
    ar.moveu = true;
    const p = pontoNoChao(e);
    if (!p) return;
    const r = encaixar(areaFoco, modulosNaTela(), ar.ids, p.x + ar.dx, p.z + ar.dz, ar.outros);
    ar.final = { frente: r.frente, ret: r.ret };
    for (const i of ar.ids) {
      const g = gruposModulo.get(chaveModulo(i));
      if (!g) continue;
      g.position.x = r.ret.x + r.ret.w / 2;
      g.position.z = r.ret.z + r.ret.d / 2;
      g.rotation.y = ROTACAO[r.frente];
    }
    desenharContorno(r.ret);
  }

  function aoSoltarModulo(e: PointerEvent) {
    const ar = arrastoModulo;
    if (!ar || e.pointerId !== ar.id) return;
    arrastoModulo = null;
    tela.style.cursor = 'move';
    if (tela.hasPointerCapture(e.pointerId)) tela.releasePointerCapture(e.pointerId);
    if (ar.moveu && ar.final && areaFoco) opcoes.aoMoverModulos?.(areaFoco.id, ar.ids, ar.final.frente, ar.final.ret);
  }

  // ---------- passeio em 1ª pessoa (pedido do Vini em 08/12/2026) ----------
  //
  // "Como se fosse o Google Street View, que eu conseguisse andar dentro do
  // ap." A câmera fica na altura dos olhos. Arrastar olha em volta; tocar no
  // chão anda até lá (só até onde dá: parede não se atravessa, a porta sim);
  // tocar num armário abre; tocar num móvel da lista abre o item. No
  // computador, setas ou W A S D andam. Dois dedos (ou a rodinha) aproximam
  // a vista, sem sair do lugar.

  const OLHO = 1.6;
  /** Metade da largura de uma pessoa: o quanto se chega perto da parede. */
  const CORPO = 0.22;
  const eu = { x: 0, z: 0, yaw: 0, pitch: -0.12 };
  /** A caminhada tocada: pontos do caminho (desviando de móvel e passando pelas portas). */
  let caminhada: { pts: [number, number][]; t0: number; dur: number; virar: boolean } | null = null;
  const teclas = new Set<string>();
  let ultimoPasso = 0;
  let lugarAtual: AreaId | null | undefined;
  const dedos = new Map<number, { x: number; y: number }>();
  let pinca = 0;
  let toquePasseio: { x: number; y: number; id: number; moveu: boolean } | null = null;
  /** Porta por onde se entra em cada cômodo (os que têm porta). */
  const PORTA_DO: Partial<Record<AreaId, string>> = { sala: 'entrada', bwc: 'bwc', quarto1: 'quarto1', quarto2: 'quarto2' };

  function porCamera() {
    camera.position.set(eu.x - LARGURA / 2, OLHO, eu.z - FUNDO / 2);
    camera.rotation.set(eu.pitch, eu.yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
  }

  /** Olhar na direção (dx, dz) da planta. */
  const virarPara = (dx: number, dz: number) => (eu.yaw = Math.atan2(-dx, -dz));

  function areaEm(x: number, z: number): AreaId | null {
    return AREAS.find((a) => x >= a.ret.x && x <= a.ret.x + a.ret.w && z >= a.ret.z && z <= a.ret.z + a.ret.d)?.id ?? null;
  }

  function distSegmento(px: number, pz: number, [x1, z1, x2, z2]: [number, number, number, number]) {
    const vx = x2 - x1, vz = z2 - z1;
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / (vx * vx + vz * vz || 1)));
    return Math.hypot(px - (x1 + t * vx), pz - (z1 + t * vz));
  }

  /** Perto de móvel e armário se chega mais do que de parede (dá para encostar na bancada). */
  const CORPO_MOVEL = 0.16;
  // O que está no chão e se atravessaria andando: armários de baixo, torres,
  // móveis, eletros, vaso, tanque. Fica de fora o que é alto (aéreo, TV na
  // parede), o que é baixo (tapete) e o que não barra (cortina, box).
  let cacheCaminho: { geracao: number; rets: Ret[] } | null = null;
  function noCaminho(): Ret[] {
    if (cacheCaminho?.geracao === geracao) return cacheCaminho.rets;
    const rets: Ret[] = [];
    for (const [id, mont] of montagens) {
      const a = planejados.get(id)?.area ?? AREAS.find((x) => x.id === id)!;
      for (const c of caixasDe(a, mont)) {
        if (c.y >= 1.0 || c.h < 0.25 || c.modelo === 'tapete' || c.modelo === 'cortina' || c.modelo === 'box') continue;
        rets.push(c.ret);
      }
    }
    cacheCaminho = { geracao, rets };
    return rets;
  }

  /** Dá para ficar de pé aqui: dentro do apartamento, longe das paredes e fora dos móveis. */
  function livre(x: number, z: number, comMoveis = true): boolean {
    const c = CIRCULACAO;
    const dentro = areaEm(x, z) !== null || (x >= c.x && x <= c.x + c.w && z >= c.z && z <= c.z + c.d);
    if (!dentro || !PAREDES.every((p) => distSegmento(x, z, p) > CORPO + ESPESSURA / 2)) return false;
    const e = CORPO_MOVEL;
    return !comMoveis || !noCaminho().some((r) => x > r.x - e && x < r.x + r.w + e && z > r.z - e && z < r.z + r.d + e);
  }

  /** De (x0, z0) até (x1, z1) em linha reta, o ponto mais longe aonde se chega sem bater. */
  function ateOnde(x1: number, z1: number, x0 = eu.x, z0 = eu.z): [number, number] {
    const d = Math.hypot(x1 - x0, z1 - z0);
    const passos = Math.max(1, Math.ceil(d / 0.04));
    // Começou dentro de um móvel (ele foi arrastado para cá): sai dele ignorando os móveis.
    const moveis = livre(x0, z0);
    let ok: [number, number] = [x0, z0];
    for (let i = 1; i <= passos; i++) {
      const px = x0 + ((x1 - x0) * i) / passos, pz = z0 + ((z1 - z0) * i) / passos;
      if (!livre(px, pz, moveis)) break;
      ok = [px, pz];
    }
    return ok;
  }

  /**
   * Caminho até (x, z) desviando de parede e móvel: uma grade de 10 cm e A*.
   * Depois corta os cantos (vai em linha reta enquanto dá). Sem caminho, null.
   */
  function caminho(x: number, z: number): [number, number][] | null {
    const P = 0.1;
    const nx = Math.ceil(LARGURA / P) + 1, nz = Math.ceil(FUNDO / P) + 1;
    const idx = (i: number, k: number) => k * nx + i;
    const pode = new Int8Array(nx * nz).fill(-1); // -1: não visto; 0: bate; 1: livre
    const ok = (i: number, k: number) => {
      if (i < 0 || k < 0 || i >= nx || k >= nz) return false;
      const j = idx(i, k);
      if (pode[j] < 0) pode[j] = livre(i * P, k * P) ? 1 : 0;
      return pode[j] === 1;
    };
    // Começo e fim: a célula livre mais perto.
    const perto = (px: number, pz: number): [number, number] | null => {
      const i0 = Math.round(px / P), k0 = Math.round(pz / P);
      for (let r = 0; r <= 8; r++) {
        let melhor: [number, number] | null = null, dm = Infinity;
        for (let i = i0 - r; i <= i0 + r; i++) {
          for (let k = k0 - r; k <= k0 + r; k++) {
            if (Math.max(Math.abs(i - i0), Math.abs(k - k0)) !== r || !ok(i, k)) continue;
            const dd = Math.hypot(i * P - px, k * P - pz);
            if (dd < dm) [melhor, dm] = [[i, k], dd];
          }
        }
        if (melhor) return melhor;
      }
      return null;
    };
    const ini = perto(eu.x, eu.z), fim = perto(x, z);
    if (!ini || !fim) return null;
    const alvo = idx(...fim);
    const custo = new Float32Array(nx * nz).fill(Infinity);
    const veio = new Int32Array(nx * nz).fill(-1);
    const fechado = new Uint8Array(nx * nz);
    // Fila de prioridade simples (heap binário) por custo + distância que falta.
    const heap: [number, number][] = [];
    const por = (j: number, f: number) => {
      heap.push([f, j]);
      for (let c = heap.length - 1; c > 0; ) {
        const pai = (c - 1) >> 1;
        if (heap[pai][0] <= heap[c][0]) break;
        [heap[pai], heap[c]] = [heap[c], heap[pai]];
        c = pai;
      }
    };
    const tirar = (): number => {
      const topo = heap[0][1];
      const ult = heap.pop()!;
      if (heap.length) {
        heap[0] = ult;
        for (let c = 0; ; ) {
          const l = 2 * c + 1, r = l + 1;
          let m = c;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === c) break;
          [heap[m], heap[c]] = [heap[c], heap[m]];
          c = m;
        }
      }
      return topo;
    };
    const h = (j: number) => Math.hypot((j % nx) - fim[0], Math.floor(j / nx) - fim[1]);
    const j0 = idx(...ini);
    custo[j0] = 0;
    por(j0, h(j0));
    const VIZ: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    while (heap.length) {
      const j = tirar();
      if (fechado[j]) continue;
      fechado[j] = 1;
      if (j === alvo) break;
      const i = j % nx, k = Math.floor(j / nx);
      for (const [di, dk, c] of VIZ) {
        // Na diagonal, os dois lados também têm de estar livres (não corta quina de parede).
        if (!ok(i + di, k + dk) || (di && dk && (!ok(i + di, k) || !ok(i, k + dk)))) continue;
        const n = idx(i + di, k + dk);
        const novo = custo[j] + c;
        if (novo < custo[n]) {
          custo[n] = novo;
          veio[n] = j;
          por(n, novo + h(n));
        }
      }
    }
    if (!fechado[alvo]) return null;
    const grade: [number, number][] = [];
    for (let j = alvo; j >= 0; j = veio[j]) grade.push([(j % nx) * P, Math.floor(j / nx) * P]);
    grade.reverse();
    grade[0] = [eu.x, eu.z];
    if (livre(x, z)) grade.push([x, z]);
    // Cortar os cantos: de cada ponto, pula para o mais longe que se vê em linha reta.
    const pts: [number, number][] = [grade[0]];
    for (let a = 0; a < grade.length - 1; ) {
      let b = grade.length - 1;
      while (b > a + 1) {
        const [ex, ez] = ateOnde(grade[b][0], grade[b][1], grade[a][0], grade[a][1]);
        if (Math.hypot(ex - grade[b][0], ez - grade[b][1]) < 0.01) break;
        b--;
      }
      pts.push(grade[b]);
      a = b;
    }
    return pts;
  }

  function avisarLugar() {
    const a = areaEm(eu.x, eu.z);
    if (a !== lugarAtual) {
      lugarAtual = a;
      opcoes.aoLugar?.(a);
    }
  }

  /** Onde se começa em cada cômodo: na porta, olhando para dentro; na cozinha e na lavanderia, de frente para os armários. */
  function lugarInicial(id?: AreaId): { x: number; z: number; olhar: [number, number] } {
    const porta = PORTAS.find((p) => p.id === (id ? PORTA_DO[id] : 'entrada'));
    if (porta) {
      const meio = (porta.de + porta.ate) / 2;
      const dentro = porta.linha + porta.abre * 0.55;
      return porta.eixo === 'x' ? { x: meio, z: dentro, olhar: [0, porta.abre] } : { x: dentro, z: meio, olhar: [porta.abre, 0] };
    }
    const a = AREAS.find((x) => x.id === id)!;
    const mods = (planejados.get(a.id)?.area.modulos ?? a.modulos ?? []).filter((m) => m.tipo !== 'superficie');
    const [cx, cz] = meio(a.ret);
    if (!mods.length) return { x: cx, z: cz, olhar: [0, 1] };
    // A parede com mais armários.
    const conta = new Map<Frente, number>();
    for (const m of mods) conta.set(m.frente, (conta.get(m.frente) ?? 0) + 1);
    const frente = [...conta].sort((p, q) => q[1] - p[1])[0][0];
    const [dx, dz] = DIRECAO[frente];
    const m0 = mods.find((m) => m.frente === frente)!;
    const costas = dx ? (dx > 0 ? m0.ret.x : m0.ret.x + m0.ret.w) : dz > 0 ? m0.ret.z : m0.ret.z + m0.ret.d;
    const e = 0.4;
    const x = dx ? THREE.MathUtils.clamp(costas + dx * 1.5, a.ret.x + e, a.ret.x + a.ret.w - e) : cx;
    const z = dz ? THREE.MathUtils.clamp(costas + dz * 1.5, a.ret.z + e, a.ret.z + a.ret.d - e) : cz;
    return { x, z, olhar: [-dx, -dz] };
  }

  function irPara(id?: AreaId) {
    const l = lugarInicial(id);
    caminhada = null;
    eu.x = l.x;
    eu.z = l.z;
    eu.pitch = -0.12;
    virarPara(...l.olhar);
    porCamera();
    avisarLugar();
    pedirQuadro();
  }

  /** Comprimento de um caminho. */
  const comprimento = (pts: [number, number][]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

  function andarAte(x: number, z: number) {
    // Em linha reta, se dá; senão, contornando (móvel no meio, ou outro cômodo pela porta).
    const [x1, z1] = ateOnde(x, z);
    let pts: [number, number][] = [[eu.x, eu.z], [x1, z1]];
    let virar = false;
    if (Math.hypot(x1 - x, z1 - z) > 0.15) {
      const c = caminho(x, z);
      if (c && c.length > 1 && comprimento(c) > comprimento(pts) + 0.1) {
        pts = c;
        virar = c.length > 2;
      }
    }
    const d = comprimento(pts);
    if (d < 0.05) return;
    caminhada = { pts, t0: performance.now(), dur: movimentoReduzido ? 1 : Math.max(250, (d / 2.2) * 1000), virar };
    pedirQuadro();
  }

  /** O ponto a uma fração e (0 a 1) do caminho, e a direção em que se anda ali. */
  function noCaminhoEm(pts: [number, number][], e: number): { x: number; z: number; dx: number; dz: number } {
    let falta = comprimento(pts) * e;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const l = Math.hypot(bx - ax, bz - az);
      if (falta <= l || i === pts.length - 1) {
        const k = l ? Math.min(1, falta / l) : 1;
        return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, dx: (bx - ax) / (l || 1), dz: (bz - az) / (l || 1) };
      }
      falta -= l;
    }
    const [x, z] = pts[pts.length - 1];
    return { x, z, dx: 0, dz: 0 };
  }

  /** Um quadro do passeio: a caminhada tocada e as teclas. Devolve true se ainda falta mexer. */
  function andarPasseio(t: number): boolean {
    let mexendo = false;
    const dt = ultimoPasso ? Math.min(0.1, (t - ultimoPasso) / 1000) : 0;
    ultimoPasso = t;
    if (caminhada) {
      const k = Math.min(1, (performance.now() - caminhada.t0) / caminhada.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const p = noCaminhoEm(caminhada.pts, e);
      eu.x = p.x;
      eu.z = p.z;
      // Contornando, vira o rosto aos poucos para onde está indo (como quem anda).
      if (caminhada.virar && (p.dx || p.dz) && k < 0.97) {
        const quer = Math.atan2(-p.dx, -p.dz);
        const dif = Math.atan2(Math.sin(quer - eu.yaw), Math.cos(quer - eu.yaw));
        eu.yaw += dif * Math.min(1, dt * 6);
      }
      if (k >= 1) caminhada = null;
      mexendo = true;
    }
    if (teclas.size) {
      const frente = (teclas.has('ArrowUp') || teclas.has('w') ? 1 : 0) - (teclas.has('ArrowDown') || teclas.has('s') ? 1 : 0);
      const lado = (teclas.has('d') ? 1 : 0) - (teclas.has('a') ? 1 : 0);
      const giro = (teclas.has('ArrowLeft') ? 1 : 0) - (teclas.has('ArrowRight') ? 1 : 0);
      eu.yaw += giro * 1.8 * dt;
      const fx = -Math.sin(eu.yaw), fz = -Math.cos(eu.yaw);
      const passo = 1.5 * dt;
      const nx = eu.x + (fx * frente - fz * lado) * passo;
      const nz = eu.z + (fz * frente + fx * lado) * passo;
      // Encostou na parede ou num móvel: escorrega ao longo dele. Se já
      // está dentro de um (foi arrastado para cá), sai ignorando os móveis.
      const m = livre(eu.x, eu.z);
      if (livre(nx, nz, m)) [eu.x, eu.z] = [nx, nz];
      else if (livre(nx, eu.z, m)) eu.x = nx;
      else if (livre(eu.x, nz, m)) eu.z = nz;
      if (frente || lado || giro) caminhada = null;
      mexendo = true;
    }
    if (!mexendo) ultimoPasso = 0;
    porCamera();
    avisarLugar();
    return mexendo;
  }

  function aoApertarPasseio(e: PointerEvent) {
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    tela.setPointerCapture(e.pointerId);
    if (dedos.size === 1) toquePasseio = { x: e.clientX, y: e.clientY, id: e.pointerId, moveu: false };
    else {
      toquePasseio = null;
      const [a, b] = [...dedos.values()];
      pinca = Math.hypot(a.x - b.x, a.y - b.y);
    }
  }

  function aoMoverPasseio(e: PointerEvent) {
    const antes = dedos.get(e.pointerId);
    if (!antes) {
      if (e.pointerType === 'mouse') dicaPasseio(e);
      return;
    }
    const agora = { x: e.clientX, y: e.clientY };
    dedos.set(e.pointerId, agora);
    if (dedos.size >= 2) {
      const [a, b] = [...dedos.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinca > 0) mudarZoom(pinca / d);
      pinca = d;
      return;
    }
    if (toquePasseio && Math.hypot(agora.x - toquePasseio.x, agora.y - toquePasseio.y) > 6) toquePasseio.moveu = true;
    if (!toquePasseio?.moveu) return;
    // Arrastar a vista: a imagem vai com o dedo, como no Street View.
    const k = (camera.fov / 70) * 0.0055;
    eu.yaw += (agora.x - antes.x) * k;
    eu.pitch = THREE.MathUtils.clamp(eu.pitch + (agora.y - antes.y) * k, -1.25, 1.25);
    caminhada = null;
    porCamera();
    pedirQuadro();
  }

  function aoSoltarPasseio(e: PointerEvent) {
    if (!dedos.has(e.pointerId)) return;
    dedos.delete(e.pointerId);
    if (tela.hasPointerCapture(e.pointerId)) tela.releasePointerCapture(e.pointerId);
    if (dedos.size < 2) pinca = 0;
    const t = toquePasseio;
    toquePasseio = null;
    if (!t || t.id !== e.pointerId || t.moveu || e.type === 'pointercancel') return;
    tocarNoPasseio(e);
  }

  function mudarZoom(fator: number) {
    camera.fov = THREE.MathUtils.clamp(camera.fov * fator, 30, 90);
    camera.updateProjectionMatrix();
    pedirQuadro();
  }

  function aoRolarPasseio(e: WheelEvent) {
    e.preventDefault();
    mudarZoom(Math.exp(e.deltaY * 0.001));
  }

  /** O que está embaixo do dedo: armário, móvel da lista ou um ponto (no chão, na parede). */
  function noPasseio(e: PointerEvent): { modulo?: string; itens?: Item[]; nome?: string; ponto?: THREE.Vector3 } {
    apontar(e);
    for (const hit of raio.intersectObject(mundo, true)) {
      const o = hit.object;
      if (!(o instanceof THREE.Mesh) || o.parent === grupoFita) continue;
      const mat = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.Material;
      if (mat instanceof THREE.ShadowMaterial || (mat.transparent && mat.opacity < 0.2)) continue;
      let p: THREE.Object3D | null = o;
      while (p && !p.userData.itens && !p.userData.modulo) p = p.parent;
      if (p?.userData.itens) return { itens: p.userData.itens, nome: p.userData.nome };
      if (p?.userData.modulo && estados.has(p.userData.modulo)) return { modulo: p.userData.modulo, nome: estados.get(p.userData.modulo)!.nome };
      return { ponto: mundo.worldToLocal(hit.point.clone()) };
    }
    return {};
  }

  function tocarNoPasseio(e: PointerEvent) {
    const alvo = noPasseio(e);
    if (alvo.modulo) {
      alternarModulo(alvo.modulo);
      return;
    }
    if (alvo.itens) {
      opcoes.aoEscolherItem?.(alvo.itens.find((i) => !i.comprado) ?? alvo.itens[0]);
      return;
    }
    if (!alvo.ponto) return;
    // Tocou na parede (ou no alto): vai até perto dela, sem colar.
    let { x, z } = alvo.ponto;
    if (alvo.ponto.y > 0.05) {
      const dx = x - eu.x, dz = z - eu.z, d = Math.hypot(dx, dz) || 1;
      x -= (dx / d) * 0.45;
      z -= (dz / d) * 0.45;
    }
    andarAte(x, z);
  }

  function dicaPasseio(e: PointerEvent) {
    const alvo = noPasseio(e);
    tela.style.cursor = alvo.modulo || alvo.itens ? 'pointer' : alvo.ponto ? 'crosshair' : 'grab';
    if (alvo.nome) {
      const r = host.getBoundingClientRect();
      dica.textContent = alvo.nome;
      dica.style.transform = `translate(${e.clientX - r.left + 14}px, ${e.clientY - r.top + 14}px)`;
      dica.hidden = false;
    } else dica.hidden = true;
  }

  function aoTeclarPasseio(e: KeyboardEvent) {
    if (document.querySelector('[role="dialog"]:not([data-passeio])') || (e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(k)) return;
    e.preventDefault();
    if (e.type === 'keydown') teclas.add(k);
    else teclas.delete(k);
    pedirQuadro();
  }
  const soltarTeclas = () => teclas.clear();

  if (passeio && import.meta.env.DEV) Object.assign(host, { __andar: (x: number, z: number) => andarAte(x, z) });
  if (passeio) {
    controles.enabled = false;
    tela.style.touchAction = 'none';
    // Celular em pé: com 70° na vertical sobravam uns 45° na horizontal e a
    // cozinha virava dois armários e um cooktop. 85° dá uns 57° de lado.
    camera.fov = host.clientWidth < host.clientHeight ? 85 : 70;
    camera.near = 0.05;
    camera.updateProjectionMatrix();
    tela.addEventListener('pointerdown', aoApertarPasseio);
    tela.addEventListener('pointermove', aoMoverPasseio);
    tela.addEventListener('pointerup', aoSoltarPasseio);
    tela.addEventListener('pointercancel', aoSoltarPasseio);
    tela.addEventListener('wheel', aoRolarPasseio, { passive: false });
    window.addEventListener('keydown', aoTeclarPasseio);
    window.addEventListener('keyup', aoTeclarPasseio);
    window.addEventListener('blur', soltarTeclas);
  }

  // ---------- fita métrica (pedido do Vini em 07/12/2026) ----------
  //
  // Toca num ponto, toca em outro: a maquete mostra a distância entre os dois
  // na horizontal, que é o que importa para saber se um móvel passa. O ponto
  // fica onde o dedo bate de verdade: na face da parede, no tampo do móvel ou
  // no chão. Um terceiro toque começa outra medida.

  let medindo = false;
  const fita: THREE.Vector3[] = [];
  const grupoFita = new THREE.Group();
  grupoFita.renderOrder = 10;
  mundo.add(grupoFita);
  const matFita = new THREE.LineBasicMaterial({ color: COR.dourado, depthTest: false, transparent: true });
  const matPonto = new THREE.MeshBasicMaterial({ color: COR.marinho, depthTest: false, transparent: true });
  const rotuloFita = document.createElement('span');
  rotuloFita.className = 'fita3d num';
  rotuloFita.hidden = true;
  host.appendChild(rotuloFita);

  /** Onde o dedo bate na maquete, em metros da planta. Sem nada, o chão. */
  function pontoDaFita(e: PointerEvent): THREE.Vector3 | null {
    apontar(e);
    for (const hit of raio.intersectObject(mundo, true)) {
      const o = hit.object;
      if (!(o instanceof THREE.Mesh) || o.parent === grupoFita) continue;
      if (geral && hit.point.y > ALTURA_CORTE + 0.02) continue;
      let visivel = true;
      for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) visivel = false;
      const mat = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.Material;
      // Parede da frente (quase invisível) e móvel fantasma: o dedo passa.
      if (!visivel || (mat.transparent && mat.opacity < 0.5) || mat instanceof THREE.ShadowMaterial) continue;
      return mundo.worldToLocal(hit.point.clone());
    }
    const p = pontoNoChao(e);
    return p ? p.clone() : null;
  }

  function medidaAtual(): number | null {
    if (fita.length < 2) return null;
    return Math.round(Math.hypot(fita[1].x - fita[0].x, fita[1].z - fita[0].z) * 100);
  }

  function desenharFita() {
    for (const o of [...grupoFita.children]) {
      if (o instanceof THREE.Line) o.geometry.dispose();
      o.removeFromParent();
    }
    for (const p of fita) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), matPonto);
      m.position.copy(p);
      m.renderOrder = 10;
      m.raycast = () => {};
      grupoFita.add(m);
    }
    if (fita.length === 2) {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(fita), matFita);
      l.renderOrder = 10;
      l.raycast = () => {};
      grupoFita.add(l);
    }
    const cm = medidaAtual();
    rotuloFita.hidden = cm === null;
    if (cm !== null) rotuloFita.textContent = cm >= 100 ? `${(cm / 100).toFixed(2).replace('.', ',')} m` : `${cm} cm`;
    opcoes.aoMedir?.({ pontos: fita.length as 0 | 1 | 2, cm });
    pedirQuadro();
  }

  function marcarPonto(e: PointerEvent) {
    const p = pontoDaFita(e);
    if (!p) return;
    if (fita.length >= 2) fita.length = 0;
    fita.push(p);
    desenharFita();
  }

  const meioFita = new THREE.Vector3();
  function posicionarFita() {
    if (rotuloFita.hidden || fita.length < 2) return;
    meioFita.addVectors(fita[0], fita[1]).multiplyScalar(0.5);
    mundo.localToWorld(meioFita).project(camera);
    const x = ((meioFita.x + 1) / 2) * host.clientWidth, y = ((1 - meioFita.y) / 2) * host.clientHeight;
    rotuloFita.style.transform = `translate(-50%, -130%) translate(${x}px, ${y}px)`;
  }

  function aoTeclar(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (document.querySelector('[role="dialog"]:not([data-passeio])')) return; // a gaveta de item fecha primeiro
    if (aberto) alternarModulo(aberto);
    else if (arrumando && escolhido) escolher(null);
    else if (editando && moduloEscolhido) escolherModulo(null);
  }

  tela.addEventListener('pointerdown', aoApertarArrumando, { capture: true });
  tela.addEventListener('pointerdown', aoApertarEditando, { capture: true });
  tela.addEventListener('pointermove', aoArrastarModulo);
  tela.addEventListener('pointerup', aoSoltarModulo);
  tela.addEventListener('pointercancel', aoSoltarModulo);
  tela.addEventListener('pointermove', aoArrastar);
  tela.addEventListener('pointerup', aoSoltarArrasto);
  tela.addEventListener('pointercancel', aoSoltarArrasto);
  window.addEventListener('keydown', aoTeclar);

  tela.addEventListener('pointermove', aoMover);
  tela.addEventListener('pointerdown', aoApertar);
  tela.addEventListener('pointerup', aoSoltar);
  tela.addEventListener('pointerleave', aoSair);
  tela.addEventListener('pointercancel', aoCancelar);

  const observador = new ResizeObserver(ajustarTamanho);
  observador.observe(host);

  montarRotulos();
  montarLista();
  ajustarTamanho();
  if (passeio) irPara(opcoes.inicio);

  return {
    atualizar(novas, novoLayout, novoProjeto) {
      infos = novas;
      if (novoLayout) layout = novoLayout;
      if (novoProjeto) projeto = novoProjeto;
      montarRotulos();
      montarLista();
    },
    editar(ligado) {
      if (geral) return;
      if (ligado && medindo) this.medir(false);
      if (ligado && arrumando) this.arrumar(false);
      if (ligado && aberto) alternarModulo(aberto);
      editando = ligado;
      arrastoModulo = null;
      tela.style.touchAction = ligado || perto ? 'none' : 'pan-y';
      tela.style.cursor = ligado ? 'grab' : '';
      dica.hidden = true;
      escolherModulo(null);
    },
    escolherModulo(id) {
      if (editando) escolherModulo(id);
    },
    irPara(id) {
      if (passeio) irPara(id);
    },
    obstaculos(ids) {
      return obstaculos(ids);
    },
    areaNaTela(id) {
      const a = planejados.get(id)?.area;
      return a && structuredClone(a);
    },
    medir(ligado) {
      if (ligado && aberto) alternarModulo(aberto);
      if (ligado && arrumando) this.arrumar(false);
      if (ligado && editando) this.editar(false);
      medindo = ligado;
      fita.length = 0;
      tela.style.cursor = ligado ? 'crosshair' : '';
      dica.hidden = true;
      realcar(null);
      desenharFita();
    },
    arrumar(ligado) {
      if (geral) return;
      if (ligado && medindo) this.medir(false);
      if (ligado && editando) this.editar(false);
      if (ligado && aberto) alternarModulo(aberto);
      arrumando = ligado;
      arrasto = null;
      // Arrumando, o dedo na maquete é para mexer nela, não para rolar a página.
      tela.style.touchAction = ligado ? 'none' : 'pan-y';
      tela.style.cursor = ligado ? 'grab' : '';
      dica.hidden = true;
      escolher(null);
    },
    girarEscolhido() {
      const g = moveis.find((m) => m.userData.chave === escolhido);
      if (!g) return;
      const area = AREAS.find((a) => a.id === g.userData.area)!;
      const { w, d } = g.userData.pegada as { w: number; d: number };
      // Girado, a largura vira fundo: confere de novo se cabe no cômodo.
      const [x, z] = prenderNaArea(area, g.position.x, g.position.z, d, w);
      opcoes.aoMoverMovel?.({ chave: escolhido!, area: area.id, x: arred(x), z: arred(z), rot: ((g.userData.rot ?? 0) + 1) % 4 });
    },
    voltarEscolhido() {
      if (escolhido && layout[escolhido]) opcoes.aoVoltarMovel?.(escolhido);
    },
    reservarTopo(px) {
      const novo = passeio ? 0 : Math.max(0, Math.round(px));
      if (novo === topo) return;
      topo = novo;
      ajustarTamanho();
    },
    aproximar(fator) {
      const v = camera.position.clone().sub(controles.target);
      v.setLength(THREE.MathUtils.clamp(v.length() * fator, controles.minDistance, controles.maxDistance));
      camera.position.copy(controles.target).add(v);
      mexeu = true;
      entrada = 1;
      controles.update();
      pedirQuadro();
    },
    fecharModulo() {
      if (aberto) alternarModulo(aberto);
    },
    recentrar() {
      antesDeAbrir = null;
      if (aberto) alternarModulo(aberto);
      voo = null;
      mexeu = false;
      entrada = 1;
      controles.target.copy(alvo);
      azimute = escolherAzimute();
      distancia = distanciaIdeal();
      posicionar(distancia);
      controles.update();
      pedirQuadro();
    },
    destruir() {
      parado = true;
      tela.removeEventListener('wheel', aoRolar, { capture: true });
      tela.removeEventListener('pointercancel', aoCancelar);
      tela.removeEventListener('touchmove', aoMoverDedos);
      observador.disconnect();
      controles.dispose();
      tela.removeEventListener('pointermove', aoMover);
      tela.removeEventListener('pointerdown', aoApertar);
      tela.removeEventListener('pointerup', aoSoltar);
      tela.removeEventListener('pointerleave', aoSair);
      tela.removeEventListener('pointerdown', aoApertarArrumando, { capture: true });
      tela.removeEventListener('pointerdown', aoApertarEditando, { capture: true });
      tela.removeEventListener('pointermove', aoArrastarModulo);
      tela.removeEventListener('pointerup', aoSoltarModulo);
      tela.removeEventListener('pointercancel', aoSoltarModulo);
      tela.removeEventListener('pointermove', aoArrastar);
      tela.removeEventListener('pointerup', aoSoltarArrasto);
      tela.removeEventListener('pointercancel', aoSoltarArrasto);
      window.removeEventListener('keydown', aoTeclar);
      tela.removeEventListener('pointerdown', aoApertarPasseio);
      tela.removeEventListener('pointermove', aoMoverPasseio);
      tela.removeEventListener('pointerup', aoSoltarPasseio);
      tela.removeEventListener('pointercancel', aoSoltarPasseio);
      tela.removeEventListener('wheel', aoRolarPasseio);
      window.removeEventListener('keydown', aoTeclarPasseio);
      window.removeEventListener('keyup', aoTeclarPasseio);
      window.removeEventListener('blur', soltarTeclas);
      for (const f of formas.values()) f.then((x) => x.textura.dispose()).catch(() => {});
      cena.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
          o.geometry.dispose();
          const m = o.material;
          (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
        }
      });
      renderer.dispose();
      tela.remove();
      camadaRotulos.remove();
      rotuloFita.remove();
      dica.remove();
    },
  };
}
