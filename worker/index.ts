// API do app. Duas portas de entrada:
// - Cloudflare Access (código por e-mail): confere o e-mail contra a lista do
//   casal, para que um erro de configuração no Access não abra a lista.
// - Usuário e senha (worker/acesso.ts): sessão num cookie, para outras
//   pessoas entrarem sem estar no Access (pedido do Vini em 06/12/2026).
// Sem nenhuma das duas, a API responde 401 com codigo "login" e a tela
// mostra o login.

import { linkValido } from '../shared/texto';
import {
  conferirSenha, falhasRecentes, bloqueado, registrarFalha, limparFalhas, abrirSessao, usuarioDaSessao, fecharSessao,
} from './acesso';
import { AREAS, LARGURA, FUNDO } from '../shared/planta';
import type { Prioridade } from '../shared/tipos';
import { lerProduto, enderecoPublico } from './link';

interface Env {
  DB: D1Database;
  EMAILS_PERMITIDOS: string;
}

interface AccessCtx {
  access?: { aud: string; getIdentity(): Promise<{ email?: string } | undefined> };
}

const PRIORIDADES: Prioridade[] = ['essencial', 'logo', 'um_dia'];

const CAMPOS_ITEM = `id, comodo_id, nome, quantidade, prioridade, estimado_centavos, pago_centavos,
  link, obs, comprado, comprado_em, criado_em, largura_cm, altura_cm, profundidade_cm, opcao_ativa,
  (SELECT atualizado_em FROM fotos f WHERE f.item_id = itens.id) AS foto`;

const CAMPOS_OPCAO = `id, item_id, nome, preco_centavos, link, largura_cm, altura_cm, profundidade_cm, obs, criado_em,
  (SELECT atualizado_em FROM fotos_opcoes f WHERE f.opcao_id = opcoes.id) AS foto`;
const MAX_OPCOES = 10;

class Erro extends Error {
  constructor(public status: number, message: string, public codigo?: string) {
    super(message);
  }
}

function json(dados: unknown, status = 200, extras: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extras },
  });
}

async function quemEsta(env: Env, ctx: AccessCtx, req: Request): Promise<string> {
  if (!ctx.access) {
    const usuario = await usuarioDaSessao(env, req);
    if (usuario) return usuario;
    throw new Erro(401, 'Entre com seu usuário e senha.', 'login');
  }
  const identidade = await ctx.access.getIdentity();
  const email = identidade?.email?.trim().toLowerCase();
  const permitidos = env.EMAILS_PERMITIDOS.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!email || !permitidos.includes(email)) throw new Erro(403, 'Este e-mail não tem acesso ao app.');
  return email;
}

// ---------- validação ----------

function texto(v: unknown, campo: string, max: number): string {
  if (typeof v !== 'string' || v.trim().length === 0) throw new Erro(400, `Preencha ${campo}.`);
  const t = v.trim().replace(/\s+/g, ' ');
  if (t.length > max) throw new Erro(400, `${campo} pode ter até ${max} caracteres.`);
  return t;
}

function textoOpcional(v: unknown, campo: string, max: number): string | null {
  if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) return null;
  if (typeof v !== 'string') throw new Erro(400, `${campo} inválido.`);
  const t = v.trim();
  if (t.length > max) throw new Erro(400, `${campo} pode ter até ${max} caracteres.`);
  return t;
}

function centavosOpcional(v: unknown, aceitaZero: boolean): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < (aceitaZero ? 0 : 1) || v > 100_000_000_000) {
    throw new Erro(400, 'Valor inválido.');
  }
  return v;
}

function quantidade(v: unknown): number {
  if (v === undefined) return 1;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 999) throw new Erro(400, 'Quantidade vai de 1 a 999.');
  return v;
}

function prioridade(v: unknown): Prioridade {
  if (v === undefined) return 'logo';
  if (!PRIORIDADES.includes(v as Prioridade)) throw new Erro(400, 'Prioridade inválida.');
  return v as Prioridade;
}

/** Medida em centímetros inteiros, opcional. */
function cm(v: unknown, campo: string, max: number): number | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > max) throw new Erro(400, `${campo}: de 1 a ${max} cm.`);
  return v;
}

function link(v: unknown): string | null {
  const t = textoOpcional(v, 'Link', 2000);
  if (t === null) return null;
  const l = linkValido(t);
  if (!l) throw new Erro(400, 'Esse link não parece um endereço de site.');
  return l;
}

function icone(v: unknown): string {
  if (typeof v !== 'string' || !/^[a-z_]{1,20}$/.test(v)) throw new Erro(400, 'Ícone inválido.');
  return v;
}

function id(v: string | undefined): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Erro(404, 'Não encontrado.');
  return n;
}

async function comodoAtivo(env: Env, v: unknown): Promise<number> {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new Erro(400, 'Escolha um cômodo.');
  const c = await env.DB.prepare('SELECT ativo FROM comodos WHERE id = ?').bind(v).first<{ ativo: number }>();
  if (!c) throw new Erro(400, 'Esse cômodo não existe.');
  if (!c.ativo) throw new Erro(400, 'Esse cômodo está arquivado.');
  return v;
}

async function corpo(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    if (b && typeof b === 'object' && !Array.isArray(b)) return b as Record<string, unknown>;
  } catch { /* cai no erro abaixo */ }
  throw new Erro(400, 'Corpo da requisição inválido.');
}

const agora = () => new Date().toISOString();

// ---------- itens ----------

async function lerItem(env: Env, itemId: number) {
  const i = await env.DB.prepare(`SELECT ${CAMPOS_ITEM} FROM itens WHERE id = ?`).bind(itemId).first();
  if (!i) throw new Erro(404, 'Item não encontrado.');
  return i;
}

async function criarItem(env: Env, req: Request, email: string): Promise<Response> {
  const b = await corpo(req);
  const chave = b.chave;
  if (typeof chave !== 'string' || chave.length < 8 || chave.length > 64) throw new Erro(400, 'Chave inválida.');

  // Reenvio do mesmo cadastro (a rede caiu no meio): devolve o que já existe.
  const ja = await env.DB.prepare(`SELECT ${CAMPOS_ITEM} FROM itens WHERE chave = ?`).bind(chave).first();
  if (ja) return json(ja);

  const novo = await env.DB.prepare(
    `INSERT INTO itens (chave, comodo_id, nome, quantidade, prioridade, estimado_centavos, link, obs, criado_por,
       largura_cm, altura_cm, profundidade_cm)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  ).bind(
    chave,
    await comodoAtivo(env, b.comodo_id),
    texto(b.nome, 'o nome', 120),
    quantidade(b.quantidade),
    prioridade(b.prioridade),
    centavosOpcional(b.estimado_centavos, false),
    link(b.link),
    textoOpcional(b.obs, 'Observação', 500),
    email,
    cm(b.largura_cm, 'Largura', 600),
    cm(b.altura_cm, 'Altura', 300),
    cm(b.profundidade_cm, 'Profundidade', 600),
  ).first<{ id: number }>();
  return json(await lerItem(env, novo!.id), 201);
}

async function editarItem(env: Env, req: Request, itemId: number): Promise<Response> {
  const b = await corpo(req);
  const atual = await env.DB.prepare('SELECT comodo_id, comprado FROM itens WHERE id = ?').bind(itemId)
    .first<{ comodo_id: number; comprado: number }>();
  if (!atual) throw new Erro(404, 'Item não encontrado.');
  // Item pode continuar num cômodo que foi arquivado depois; só não pode ir para um.
  const comodo = b.comodo_id === atual.comodo_id ? atual.comodo_id : await comodoAtivo(env, b.comodo_id);
  const item = await env.DB.prepare(
    `UPDATE itens SET comodo_id = ?, nome = ?, quantidade = ?, prioridade = ?, estimado_centavos = ?,
       pago_centavos = ?, link = ?, obs = ?, largura_cm = ?, altura_cm = ?, profundidade_cm = ?, atualizado_em = ?
     WHERE id = ? RETURNING id`,
  ).bind(
    comodo,
    texto(b.nome, 'o nome', 120),
    quantidade(b.quantidade),
    prioridade(b.prioridade),
    centavosOpcional(b.estimado_centavos, false),
    // Preço pago só existe em item comprado.
    atual.comprado ? centavosOpcional(b.pago_centavos, true) : null,
    link(b.link),
    textoOpcional(b.obs, 'Observação', 500),
    cm(b.largura_cm, 'Largura', 600),
    cm(b.altura_cm, 'Altura', 300),
    cm(b.profundidade_cm, 'Profundidade', 600),
    agora(),
    itemId,
  ).first<{ id: number }>();
  return json(await lerItem(env, item!.id));
}

async function comprar(env: Env, req: Request, email: string, itemId: number): Promise<Response> {
  const b = await corpo(req);
  const item = await env.DB.prepare(
    `UPDATE itens SET comprado = 1, comprado_em = ?, comprado_por = ?, pago_centavos = ?, atualizado_em = ?
     WHERE id = ? RETURNING id`,
  ).bind(agora(), email, centavosOpcional(b.pago_centavos, true), agora(), itemId).first<{ id: number }>();
  if (!item) throw new Erro(404, 'Item não encontrado.');
  return json(await lerItem(env, item.id));
}

async function desfazerCompra(env: Env, itemId: number): Promise<Response> {
  const item = await env.DB.prepare(
    `UPDATE itens SET comprado = 0, comprado_em = NULL, comprado_por = NULL, pago_centavos = NULL, atualizado_em = ?
     WHERE id = ? RETURNING id`,
  ).bind(agora(), itemId).first<{ id: number }>();
  if (!item) throw new Erro(404, 'Item não encontrado.');
  return json(await lerItem(env, item.id));
}

// ---------- fotos ----------
// Do item (tabela fotos) e de cada opção (fotos_opcoes): mesmo formato.

const TIPOS_FOTO = ['image/webp', 'image/png', 'image/jpeg'];
const MAX_FOTO = 1_000_000;
const DONO_FOTO = { fotos: 'item_id', fotos_opcoes: 'opcao_id' } as const;
type TabelaFoto = keyof typeof DONO_FOTO;

function base64(bytes: Uint8Array): string {
  // Em pedaços: String.fromCharCode com um array enorme estoura a pilha.
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function guardarFoto(env: Env, req: Request, tabela: TabelaFoto, dono: number): Promise<void> {
  const tipo = (req.headers.get('content-type') ?? '').split(';')[0].trim();
  if (!TIPOS_FOTO.includes(tipo)) throw new Erro(400, 'A foto tem que ser WebP, PNG ou JPEG.');
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length === 0) throw new Erro(400, 'Foto vazia.');
  if (bytes.length > MAX_FOTO) throw new Erro(413, 'Foto grande demais (máximo 1 MB).');
  const col = DONO_FOTO[tabela];
  await env.DB.prepare(
    `INSERT INTO ${tabela} (${col}, tipo, dados, atualizado_em) VALUES (?, ?, ?, ?)
     ON CONFLICT (${col}) DO UPDATE SET tipo = excluded.tipo, dados = excluded.dados, atualizado_em = excluded.atualizado_em`,
  ).bind(dono, tipo, base64(bytes), agora()).run();
}

async function verFoto(env: Env, tabela: TabelaFoto, dono: number): Promise<Response> {
  const f = await env.DB.prepare(`SELECT tipo, dados FROM ${tabela} WHERE ${DONO_FOTO[tabela]} = ?`).bind(dono)
    .first<{ tipo: string; dados: string }>();
  if (!f) throw new Erro(404, 'Sem foto.');
  const bin = atob(f.dados);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  // O endereço leva a versão (?v=): a mesma foto pode ficar guardada no aparelho.
  return new Response(bytes, { headers: { 'content-type': f.tipo, 'cache-control': 'private, max-age=31536000, immutable' } });
}

// ---------- opções (o provador) ----------

async function lerOpcao(env: Env, opcaoId: number) {
  const o = await env.DB.prepare(`SELECT ${CAMPOS_OPCAO} FROM opcoes WHERE id = ?`).bind(opcaoId).first<{ item_id: number }>();
  if (!o) throw new Erro(404, 'Opção não encontrada.');
  return o;
}

function camposOpcao(b: Record<string, unknown>) {
  return [
    texto(b.nome, 'o nome', 120),
    centavosOpcional(b.preco_centavos, false),
    link(b.link),
    cm(b.largura_cm, 'Largura', 600),
    cm(b.altura_cm, 'Altura', 300),
    cm(b.profundidade_cm, 'Profundidade', 600),
    textoOpcional(b.obs, 'Observação', 500),
  ];
}

async function criarOpcao(env: Env, req: Request, itemId: number): Promise<Response> {
  const b = await corpo(req);
  await lerItem(env, itemId);
  const n = await env.DB.prepare('SELECT count(*) AS n FROM opcoes WHERE item_id = ?').bind(itemId).first<{ n: number }>();
  if ((n?.n ?? 0) >= MAX_OPCOES) throw new Erro(409, `Até ${MAX_OPCOES} opções por item.`);
  const nova = await env.DB.prepare(
    `INSERT INTO opcoes (item_id, nome, preco_centavos, link, largura_cm, altura_cm, profundidade_cm, obs)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  ).bind(itemId, ...camposOpcao(b)).first<{ id: number }>();
  return json(await lerOpcao(env, nova!.id), 201);
}

async function editarOpcao(env: Env, req: Request, opcaoId: number): Promise<Response> {
  const b = await corpo(req);
  const o = await env.DB.prepare(
    `UPDATE opcoes SET nome = ?, preco_centavos = ?, link = ?, largura_cm = ?, altura_cm = ?, profundidade_cm = ?, obs = ?
     WHERE id = ? RETURNING id`,
  ).bind(...camposOpcao(b), opcaoId).first<{ id: number }>();
  if (!o) throw new Erro(404, 'Opção não encontrada.');
  return json(await lerOpcao(env, o.id));
}

/** Põe uma opção (ou o próprio item, com null) na maquete. */
async function provar(env: Env, req: Request, itemId: number): Promise<Response> {
  const b = await corpo(req);
  const opcao = b.opcao_id ?? null;
  if (opcao !== null) {
    if (!Number.isInteger(opcao)) throw new Erro(400, 'Opção inválida.');
    const o = await env.DB.prepare('SELECT item_id FROM opcoes WHERE id = ?').bind(opcao).first<{ item_id: number }>();
    if (!o || o.item_id !== itemId) throw new Erro(400, 'Essa opção não é deste item.');
  }
  const i = await env.DB.prepare('UPDATE itens SET opcao_ativa = ? WHERE id = ? RETURNING id').bind(opcao, itemId).first();
  if (!i) throw new Erro(404, 'Item não encontrado.');
  return json(await lerItem(env, itemId));
}

/**
 * "É essa": os dados da opção (preço, link, medidas, foto) passam para o item,
 * e a opção sai da lista, porque agora ela é o item. O nome do item fica.
 */
async function escolherOpcao(env: Env, opcaoId: number): Promise<Response> {
  const o = await env.DB.prepare('SELECT * FROM opcoes WHERE id = ?').bind(opcaoId).first<{
    item_id: number; preco_centavos: number | null; link: string | null;
    largura_cm: number | null; altura_cm: number | null; profundidade_cm: number | null;
  }>();
  if (!o) throw new Erro(404, 'Opção não encontrada.');
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE itens SET estimado_centavos = coalesce(?, estimado_centavos), link = coalesce(?, link),
         largura_cm = coalesce(?, largura_cm), altura_cm = coalesce(?, altura_cm),
         profundidade_cm = coalesce(?, profundidade_cm), opcao_ativa = NULL, atualizado_em = ?
       WHERE id = ?`,
    ).bind(o.preco_centavos, o.link, o.largura_cm, o.altura_cm, o.profundidade_cm, agora(), o.item_id),
    env.DB.prepare(
      `INSERT INTO fotos (item_id, tipo, dados, atualizado_em)
       SELECT ?, tipo, dados, ? FROM fotos_opcoes WHERE opcao_id = ?
       ON CONFLICT (item_id) DO UPDATE SET tipo = excluded.tipo, dados = excluded.dados, atualizado_em = excluded.atualizado_em`,
    ).bind(o.item_id, agora(), opcaoId),
    env.DB.prepare('DELETE FROM opcoes WHERE id = ?').bind(opcaoId),
  ]);
  return json(await lerItem(env, o.item_id));
}

// ---------- ler a página do produto ----------

const NAVEGADOR = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  'accept-language': 'pt-BR,pt;q=0.9,en;q=0.5',
};

/** Busca com tempo e tamanho limitados. Devolve os bytes e o endereço final (depois dos redirecionamentos). */
async function buscar(url: URL, aceita: string, maxBytes: number): Promise<{ bytes: Uint8Array<ArrayBuffer>; tipo: string; final: string }> {
  let r: Response;
  try {
    r = await fetch(url.href, { headers: { ...NAVEGADOR, accept: aceita }, redirect: 'follow', signal: AbortSignal.timeout(8000) });
  } catch {
    throw new Erro(502, 'A loja não respondeu. Tente de novo ou preencha à mão.', 'link');
  }
  if (!r.ok) {
    throw new Erro(502, r.status === 403 || r.status === 429
      ? 'Essa loja bloqueia a leitura automática. Preencha à mão.'
      : `A loja respondeu com erro (${r.status}).`, 'link');
  }
  const final = enderecoPublico(r.url || url.href);
  if (!final) throw new Erro(400, 'O link levou para um endereço que não dá para ler.', 'link');
  const tamanho = Number(r.headers.get('content-length') ?? 0);
  if (tamanho > maxBytes) throw new Erro(413, 'Arquivo grande demais.', 'link');
  const leitor = r.body!.getReader();
  const pedacos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await leitor.cancel();
      // Página enorme: o que importa (cabeçalho, JSON-LD) costuma estar no começo.
      if (aceita.startsWith('text/html')) break;
      throw new Erro(413, 'Arquivo grande demais.', 'link');
    }
    pedacos.push(value);
  }
  const bytes = new Uint8Array(new ArrayBuffer(Math.min(total, maxBytes)));
  let pos = 0;
  for (const p of pedacos) {
    bytes.set(p.subarray(0, bytes.length - pos), pos);
    pos += p.length;
    if (pos >= bytes.length) break;
  }
  return { bytes, tipo: (r.headers.get('content-type') ?? '').toLowerCase(), final: final.href };
}

async function lerLink(req: Request): Promise<Response> {
  const b = await corpo(req);
  const url = enderecoPublico(b.url);
  if (!url) throw new Erro(400, 'Cole o endereço completo da página do produto.', 'link');
  const { bytes, tipo, final } = await buscar(url, 'text/html,application/xhtml+xml', 3_000_000);
  if (!tipo.includes('html')) throw new Erro(400, 'Esse link não é uma página de produto.', 'link');
  const html = new TextDecoder().decode(bytes);
  const p = lerProduto(html, final);
  if (!p.nome && !p.preco_centavos && !p.imagem) {
    throw new Erro(422, 'Não achei os dados do produto nessa página. Algumas lojas só mostram para navegador de verdade; preencha à mão.', 'link');
  }
  return json({ ...p, link: url.href });
}

/** A foto do produto passa por aqui para o app poder recortar o fundo (sem isso, o navegador bloqueia). */
async function imagemDoLink(url: URL): Promise<Response> {
  const alvo = enderecoPublico(url.searchParams.get('url'));
  if (!alvo) throw new Erro(400, 'Endereço de imagem inválido.', 'link');
  const { bytes, tipo } = await buscar(alvo, 'image/avif,image/webp,image/png,image/jpeg,image/*', 6_000_000);
  if (!tipo.startsWith('image/') || tipo.includes('svg')) throw new Erro(400, 'Esse endereço não é uma foto.', 'link');
  return new Response(bytes, { headers: { 'content-type': tipo.split(';')[0], 'cache-control': 'private, max-age=600' } });
}

// ---------- posição dos móveis na maquete ----------

const CHAVE_LAYOUT = /^(peca:[a-z0-9_]{1,20}:[a-z0-9_]{1,30}|item:\d{1,9})$/;

async function salvarLayout(env: Env, req: Request): Promise<Response> {
  const b = await corpo(req);
  if (typeof b.chave !== 'string' || !CHAVE_LAYOUT.test(b.chave)) throw new Erro(400, 'Móvel inválido.');
  if (typeof b.area !== 'string' || !AREAS.some((a) => a.id === b.area)) throw new Erro(400, 'Cômodo inválido.');
  const num = (v: unknown, max: number) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max) throw new Erro(400, 'Posição inválida.');
    return Math.round(v * 1000) / 1000;
  };
  const rot = b.rot ?? 0;
  if (!Number.isInteger(rot) || (rot as number) < 0 || (rot as number) > 3) throw new Erro(400, 'Rotação inválida.');
  const l = await env.DB.prepare(
    `INSERT INTO layout (chave, area, x, z, rot, atualizado_em) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (chave) DO UPDATE SET area = excluded.area, x = excluded.x, z = excluded.z, rot = excluded.rot,
       atualizado_em = excluded.atualizado_em
     RETURNING chave, area, x, z, rot`,
  ).bind(b.chave, b.area, num(b.x, LARGURA), num(b.z, FUNDO), rot, agora()).first();
  return json(l);
}

// ---------- cômodos ----------

const CAMPOS_COMODO = 'id, nome, icone, ordem, ativo, area';

async function erroDeNomeRepetido<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (String(e).includes('comodos.area')) throw new Erro(409, 'Outro cômodo já usa esse lugar da planta.');
    if (String(e).includes('UNIQUE')) throw new Erro(409, 'Já existe um cômodo com esse nome.');
    throw e;
  }
}

async function criarComodo(env: Env, req: Request): Promise<Response> {
  const b = await corpo(req);
  const nome = texto(b.nome, 'o nome', 40);
  const ic = icone(b.icone);
  const c = await erroDeNomeRepetido(() =>
    env.DB.prepare(
      `INSERT INTO comodos (nome, icone, ordem) VALUES (?, ?, (SELECT coalesce(max(ordem), 0) + 1 FROM comodos))
       RETURNING ${CAMPOS_COMODO}`,
    ).bind(nome, ic).first(),
  );
  return json(c, 201);
}

async function editarComodo(env: Env, req: Request, comodoId: number): Promise<Response> {
  const b = await corpo(req);
  const atual = await env.DB.prepare(`SELECT ${CAMPOS_COMODO} FROM comodos WHERE id = ?`).bind(comodoId)
    .first<{ nome: string; icone: string; ativo: number; area: string | null }>();
  if (!atual) throw new Erro(404, 'Cômodo não encontrado.');
  const nome = b.nome === undefined ? atual.nome : texto(b.nome, 'o nome', 40);
  const ic = b.icone === undefined ? atual.icone : icone(b.icone);
  let ativo = atual.ativo;
  if (b.ativo !== undefined) {
    if (b.ativo !== 0 && b.ativo !== 1) throw new Erro(400, 'Valor inválido.');
    ativo = b.ativo;
  }
  let area = atual.area;
  if (b.area !== undefined) {
    if (b.area !== null && !AREAS.some((a) => a.id === b.area)) throw new Erro(400, 'Lugar da planta inválido.');
    area = b.area as string | null;
  }
  const c = await erroDeNomeRepetido(() =>
    env.DB.prepare(`UPDATE comodos SET nome = ?, icone = ?, ativo = ?, area = ? WHERE id = ? RETURNING ${CAMPOS_COMODO}`)
      .bind(nome, ic, ativo, area, comodoId).first(),
  );
  return json(c);
}

async function ordenarComodos(env: Env, req: Request): Promise<Response> {
  const b = await corpo(req);
  const ids = b.ids;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100 || !ids.every((x) => Number.isInteger(x) && x > 0)) {
    throw new Erro(400, 'Ordem inválida.');
  }
  await env.DB.batch(ids.map((cid, i) => env.DB.prepare('UPDATE comodos SET ordem = ? WHERE id = ?').bind(i + 1, cid)));
  return json({ ok: true });
}

async function apagarComodo(env: Env, comodoId: number): Promise<Response> {
  const n = await env.DB.prepare('SELECT count(*) AS n FROM itens WHERE comodo_id = ?').bind(comodoId).first<{ n: number }>();
  if (n && n.n > 0) throw new Erro(409, 'Esse cômodo tem itens. Arquive em vez de apagar, ou mova os itens antes.');
  await env.DB.prepare('DELETE FROM comodos WHERE id = ?').bind(comodoId).run();
  return json({ ok: true });
}

// ---------- login com usuário e senha ----------

async function entrar(env: Env, req: Request): Promise<Response> {
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';
  if (bloqueado(await falhasRecentes(env, ip))) {
    throw new Erro(429, 'Muitas tentativas erradas. Espere 15 minutos e tente de novo.');
  }
  const b = await corpo(req);
  const usuario = typeof b.usuario === 'string' ? b.usuario.slice(0, 60) : '';
  const senha = typeof b.senha === 'string' ? b.senha.slice(0, 200) : '';
  if (!usuario.trim() || !senha) throw new Erro(400, 'Preencha usuário e senha.');
  const certo = await conferirSenha(env, usuario, senha);
  if (!certo) {
    await registrarFalha(env, ip);
    throw new Erro(401, 'Usuário ou senha incorretos.');
  }
  await limparFalhas(env, ip);
  return json({ usuario: certo }, 200, { 'set-cookie': await abrirSessao(env, certo) });
}

// ---------- rotas ----------

async function api(req: Request, env: Env, ctx: AccessCtx): Promise<Response> {
  const url = new URL(req.url);
  const partes = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const [recurso, param, acao] = partes;
  const m = req.method;

  // Proteção contra outro site usando a sessão de vocês (CSRF).
  if (m !== 'GET' && req.headers.get('origin') && req.headers.get('origin') !== url.origin) {
    throw new Erro(403, 'Origem não permitida.');
  }

  // Entrar e sair não exigem estar logado.
  if (recurso === 'entrar' && m === 'POST') return entrar(env, req);
  if (recurso === 'sair' && m === 'POST') return json({ ok: true }, 200, { 'set-cookie': await fecharSessao(env, req) });

  const email = await quemEsta(env, ctx, req);

  if (recurso === 'eu' && m === 'GET') return json({ email, porSenha: !ctx.access });

  // Tudo de uma vez: a lista inteira cabe numa resposta pequena.
  if (recurso === 'dados' && m === 'GET') {
    const [comodos, itens, layout, opcoes] = await env.DB.batch([
      env.DB.prepare(`SELECT ${CAMPOS_COMODO} FROM comodos ORDER BY ordem, nome`),
      env.DB.prepare(`SELECT ${CAMPOS_ITEM} FROM itens ORDER BY id LIMIT 5000`),
      env.DB.prepare('SELECT chave, area, x, z, rot FROM layout'),
      env.DB.prepare(`SELECT ${CAMPOS_OPCAO} FROM opcoes ORDER BY item_id, id LIMIT 5000`),
    ]);
    return json({ comodos: comodos.results, itens: itens.results, layout: layout.results, opcoes: opcoes.results });
  }

  if (recurso === 'itens') {
    if (!param && m === 'POST') return criarItem(env, req, email);
    if (param && !acao && m === 'GET') return json(await lerItem(env, id(param)));
    if (param && !acao && m === 'PUT') return editarItem(env, req, id(param));
    if (param && !acao && m === 'DELETE') {
      const iid = id(param);
      // A foto sai junto (ON DELETE CASCADE); a posição na maquete, aqui.
      await env.DB.batch([
        env.DB.prepare('DELETE FROM itens WHERE id = ?').bind(iid),
        env.DB.prepare('DELETE FROM layout WHERE chave = ?').bind(`item:${iid}`),
      ]);
      return json({ ok: true });
    }
    if (param && acao === 'comprar' && m === 'POST') return comprar(env, req, email, id(param));
    if (param && acao === 'foto' && m === 'PUT') {
      await lerItem(env, id(param));
      await guardarFoto(env, req, 'fotos', id(param));
      return json(await lerItem(env, id(param)));
    }
    if (param && acao === 'opcoes' && m === 'POST') return criarOpcao(env, req, id(param));
    if (param && acao === 'provar' && m === 'POST') return provar(env, req, id(param));
    if (param && acao === 'foto' && m === 'DELETE') {
      await env.DB.prepare('DELETE FROM fotos WHERE item_id = ?').bind(id(param)).run();
      return json(await lerItem(env, id(param)));
    }
    if (param && acao === 'desfazer' && m === 'POST') return desfazerCompra(env, id(param));
  }

  if (recurso === 'fotos' && param && m === 'GET') return verFoto(env, 'fotos', id(param));

  if (recurso === 'opcoes' && param) {
    const oid = id(param);
    if (!acao && m === 'PUT') return editarOpcao(env, req, oid);
    if (!acao && m === 'DELETE') {
      // Se era a que estava na maquete, o item volta a aparecer (ON DELETE SET NULL).
      await env.DB.prepare('DELETE FROM opcoes WHERE id = ?').bind(oid).run();
      return json({ ok: true });
    }
    if (acao === 'escolher' && m === 'POST') return escolherOpcao(env, oid);
    if (acao === 'foto' && m === 'GET') return verFoto(env, 'fotos_opcoes', oid);
    if (acao === 'foto' && m === 'PUT') {
      await lerOpcao(env, oid);
      await guardarFoto(env, req, 'fotos_opcoes', oid);
      return json(await lerOpcao(env, oid));
    }
    if (acao === 'foto' && m === 'DELETE') {
      await env.DB.prepare('DELETE FROM fotos_opcoes WHERE opcao_id = ?').bind(oid).run();
      return json(await lerOpcao(env, oid));
    }
  }

  if (recurso === 'ler-link' && m === 'POST') return lerLink(req);
  if (recurso === 'link-imagem' && m === 'GET') return imagemDoLink(url);

  if (recurso === 'layout') {
    if (!param && m === 'PUT') return salvarLayout(env, req);
    if (param && m === 'DELETE') {
      const chave = decodeURIComponent(param);
      if (!CHAVE_LAYOUT.test(chave)) throw new Erro(400, 'Móvel inválido.');
      await env.DB.prepare('DELETE FROM layout WHERE chave = ?').bind(chave).run();
      return json({ ok: true });
    }
  }

  if (recurso === 'comodos') {
    if (!param && m === 'POST') return criarComodo(env, req);
    if (param === 'ordem' && m === 'POST') return ordenarComodos(env, req);
    if (param && m === 'PATCH') return editarComodo(env, req, id(param));
    if (param && m === 'DELETE') return apagarComodo(env, id(param));
  }

  throw new Erro(404, 'Rota não encontrada.');
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext & AccessCtx): Promise<Response> {
    try {
      return await api(req, env, ctx);
    } catch (e) {
      if (e instanceof Erro) return json({ erro: e.message, codigo: e.codigo }, e.status);
      console.error(e);
      return json({ erro: 'Erro inesperado. Tente de novo.' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
