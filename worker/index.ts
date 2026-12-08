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
import { AREAS, LARGURA, FUNDO, type MedidasReais } from '../shared/planta';
import { validarProjeto, type Projeto } from '../shared/projeto';
import type { Prioridade } from '../shared/tipos';
import { lerProduto, lerPreco, enderecoPublico, ehTelaDeBloqueio, slugVtex, lerVtex, nomeDoEndereco, nomeDaLoja, type Produto } from './link';

/** A porta interna do Nossas Finanças (classe NossoAp do worker financas-casal). */
interface Financas {
  opcoes(): Promise<{ categorias: unknown[]; cartoes: unknown[]; hoje: string }>;
  lancar(d: Record<string, unknown>, quem: 'vinicius' | 'sofia'): Promise<{ ok: true; id: number; repetido: boolean } | { ok: false; erro: string }>;
}

interface Env {
  DB: D1Database;
  EMAILS_PERMITIDOS: string;
  /** Service binding para o financas-casal. Sem ele, o botão de lançar avisa. */
  FINANCAS?: Financas;
}

interface AccessCtx {
  access?: { aud: string; getIdentity(): Promise<{ email?: string } | undefined> };
}

const PRIORIDADES: Prioridade[] = ['essencial', 'logo', 'um_dia'];

const CAMPOS_ITEM = `id, comodo_id, nome, quantidade, prioridade, estimado_centavos, pago_centavos,
  link, obs, comprado, comprado_em, criado_em, largura_cm, altura_cm, profundidade_cm, opcao_ativa,
  conferido_em, conferido_erro, financas_id, presente, guardar_em,
  (SELECT atualizado_em FROM fotos f WHERE f.item_id = itens.id) AS foto`;

const CAMPOS_OPCAO = `id, item_id, nome, preco_centavos, link, largura_cm, altura_cm, profundidade_cm, obs, criado_em,
  conferido_em, conferido_erro,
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

function zeroOuUm(v: unknown, padrao: number): number {
  if (v === undefined) return padrao;
  if (v !== 0 && v !== 1 && v !== true && v !== false) throw new Erro(400, 'Valor inválido.');
  return v === 1 || v === true ? 1 : 0;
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

/** Armário, gaveta ou bancada escolhido para o item (id de um módulo da planta). Vazio = automático. */
function guardarEm(v: unknown, atual: string | null): string | null {
  if (v === undefined) return atual;
  if (v === null || v === '') return null;
  // Também os armários novos que vocês desenharam (ids do projeto): um id que
  // não existe mais só faz o item voltar ao automático na maquete.
  if (typeof v !== 'string' || !/^[a-z0-9_]{1,24}$/.test(v)) throw new Erro(400, 'Lugar para guardar inválido.');
  return v;
}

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
       largura_cm, altura_cm, profundidade_cm, presente, guardar_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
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
    zeroOuUm(b.presente, 0),
    guardarEm(b.guardar_em, null),
  ).first<{ id: number }>();
  return json(await lerItem(env, novo!.id), 201);
}

async function editarItem(env: Env, req: Request, itemId: number): Promise<Response> {
  const b = await corpo(req);
  const atual = await env.DB.prepare('SELECT comodo_id, comprado, link, presente, guardar_em FROM itens WHERE id = ?').bind(itemId)
    .first<{ comodo_id: number; comprado: number; link: string | null; presente: number; guardar_em: string | null }>();
  if (!atual) throw new Erro(404, 'Item não encontrado.');
  // Item pode continuar num cômodo que foi arquivado depois; só não pode ir para um.
  const comodo = b.comodo_id === atual.comodo_id ? atual.comodo_id : await comodoAtivo(env, b.comodo_id);
  const item = await env.DB.prepare(
    `UPDATE itens SET comodo_id = ?, nome = ?, quantidade = ?, prioridade = ?, estimado_centavos = ?,
       pago_centavos = ?, link = ?, obs = ?, largura_cm = ?, altura_cm = ?, profundidade_cm = ?, presente = ?,
       guardar_em = ?, atualizado_em = ?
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
    zeroOuUm(b.presente, atual.presente),
    guardarEm(b.guardar_em, atual.guardar_em),
    agora(),
    itemId,
  ).first<{ id: number }>();
  // Link novo é outro produto: o histórico de preço do antigo não vale mais.
  if (link(b.link) !== atual.link) await esquecerPreco(env, 'item', itemId);
  return json(await lerItem(env, item!.id));
}

const CAMPOS_RESERVA = 'item_id, nome, recado, criado_em, recebido_em, agradecido_em, pelo_link';

async function comprar(env: Env, req: Request, email: string, itemId: number): Promise<Response> {
  const b = await corpo(req);
  // Ganharam de presente: não houve pagamento, e o nome de quem deu fica na reserva.
  const presenteDe = b.presente_de === undefined || b.presente_de === null ? null : texto(b.presente_de, 'quem deu', 60);
  const item = await env.DB.prepare(
    `UPDATE itens SET comprado = 1, comprado_em = ?, comprado_por = ?, pago_centavos = ?, atualizado_em = ?
     WHERE id = ? RETURNING id`,
  ).bind(agora(), email, presenteDe ? null : centavosOpcional(b.pago_centavos, true), agora(), itemId).first<{ id: number }>();
  if (!item) throw new Erro(404, 'Item não encontrado.');
  let reserva = null;
  if (presenteDe) {
    // Já reservado pelo link: marca como recebido (e corrige o nome, se mudou).
    // Senão, anota aqui mesmo, com um código que ninguém tem (não dá para desfazer pelo link).
    reserva = await env.DB.prepare(
      `INSERT INTO reservas (item_id, nome, codigo_hash, recebido_em, pelo_link) VALUES (?, ?, ?, ?, 0)
       ON CONFLICT (item_id) DO UPDATE SET nome = excluded.nome, recebido_em = excluded.recebido_em, agradecido_em = NULL
       RETURNING ${CAMPOS_RESERVA}`,
    ).bind(itemId, presenteDe, await sha256(codigoNovo()), agora()).first();
  }
  return json({ ...(await lerItem(env, item.id)), ...(presenteDe ? { reserva } : {}) });
}

async function agradecer(env: Env, req: Request, itemId: number): Promise<Response> {
  const b = await corpo(req);
  if (typeof b.agradecido !== 'boolean') throw new Erro(400, 'Pedido inválido.');
  const r = await env.DB.prepare(
    `UPDATE reservas SET agradecido_em = ? WHERE item_id = ? AND recebido_em IS NOT NULL RETURNING ${CAMPOS_RESERVA}`,
  ).bind(b.agradecido ? agora() : null, itemId).first();
  if (!r) throw new Erro(404, 'Esse presente ainda não foi marcado como recebido.');
  return json(r);
}

async function desfazerCompra(env: Env, itemId: number): Promise<Response> {
  const item = await env.DB.prepare(
    `UPDATE itens SET comprado = 0, comprado_em = NULL, comprado_por = NULL, pago_centavos = NULL, atualizado_em = ?
     WHERE id = ? RETURNING id`,
  ).bind(agora(), itemId).first<{ id: number }>();
  if (!item) throw new Erro(404, 'Item não encontrado.');
  // Se tinha chegado de presente: a anotação feita na hora sai; a reserva do
  // link volta a ser só reserva.
  await env.DB.batch([
    env.DB.prepare('DELETE FROM reservas WHERE item_id = ? AND pelo_link = 0').bind(itemId),
    env.DB.prepare('UPDATE reservas SET recebido_em = NULL, agradecido_em = NULL WHERE item_id = ?').bind(itemId),
  ]);
  const reserva = await env.DB.prepare(`SELECT ${CAMPOS_RESERVA} FROM reservas WHERE item_id = ?`).bind(itemId).first();
  return json({ ...(await lerItem(env, item.id)), reserva: reserva ?? null });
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
  const antes = await env.DB.prepare('SELECT link FROM opcoes WHERE id = ?').bind(opcaoId).first<{ link: string | null }>();
  if (antes && link(b.link) !== antes.link) await esquecerPreco(env, 'opcao', opcaoId);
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
    // O histórico de preço da opção passa a ser o do item (se ela tinha link).
    ...(o.link ? [
      env.DB.prepare('DELETE FROM precos WHERE item_id = ?').bind(o.item_id),
      env.DB.prepare('UPDATE precos SET item_id = ?, opcao_id = NULL WHERE opcao_id = ?').bind(o.item_id, opcaoId),
      env.DB.prepare(
        `UPDATE itens SET (conferido_em, conferido_erro) = (SELECT conferido_em, conferido_erro FROM opcoes WHERE id = ?) WHERE id = ?`,
      ).bind(opcaoId, o.item_id),
    ] : []),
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
  const vazio: Produto = { nome: null, preco_centavos: null, imagem: null, largura_cm: null, altura_cm: null, profundidade_cm: null };
  let p: Produto = vazio;
  let bloqueada = false;
  let erroDaLoja = '';
  try {
    const { bytes, tipo, final } = await buscar(url, 'text/html,application/xhtml+xml', 3_000_000);
    if (ehTelaDeBloqueio(url, new URL(final))) bloqueada = true;
    else if (tipo.includes('html')) p = lerProduto(new TextDecoder().decode(bytes), final);
  } catch (e) {
    if (!(e instanceof Erro)) throw e;
    bloqueada = e.status === 502 && /bloqueia/.test(e.message);
    erroDaLoja = e.message;
  }
  // Loja VTEX: a ficha técnica (medidas) só vem pela consulta de catálogo.
  const slug = slugVtex(url);
  const faltaMedida = !p.largura_cm || !p.altura_cm || !p.profundidade_cm;
  if (slug && (faltaMedida || !p.preco_centavos || !p.nome)) {
    try {
      const api = new URL(`/api/catalog_system/pub/products/search/${encodeURIComponent(slug)}/p`, url.origin);
      const { bytes, tipo } = await buscar(api, 'application/json', 1_000_000);
      const v = tipo.includes('json') ? lerVtex(JSON.parse(new TextDecoder().decode(bytes)), url) : null;
      if (v) {
        const temFicha = !!(v.largura_cm || v.altura_cm || v.profundidade_cm);
        p = {
          nome: p.nome ?? v.nome,
          preco_centavos: p.preco_centavos ?? v.preco_centavos,
          imagem: p.imagem ?? v.imagem,
          // A ficha é mais confiável que caçar medidas no texto da página.
          largura_cm: temFicha ? v.largura_cm : p.largura_cm,
          altura_cm: temFicha ? v.altura_cm : p.altura_cm,
          profundidade_cm: temFicha ? v.profundidade_cm : p.profundidade_cm,
        };
      }
    } catch {
      /* não é VTEX, ou a consulta está fechada: segue com o que tem */
    }
  }
  // Loja que não deixa ler: o nome vem do próprio link.
  let nomeDoLink = false;
  if (!p.nome) {
    p = { ...p, nome: nomeDoEndereco(url) };
    nomeDoLink = !!p.nome;
  }
  if (!p.nome && !p.preco_centavos && !p.imagem) {
    throw new Erro(422, erroDaLoja ||
      'Não achei os dados do produto nessa página. Algumas lojas só mostram para navegador de verdade; preencha à mão.', 'link');
  }
  const aviso = bloqueada || (nomeDoLink && erroDaLoja)
    ? `${nomeDaLoja(url)} não deixa o app ler a página (bloqueia leitura automática). Peguei o nome pelo link; preço e medidas, preencham à mão.`
    : nomeDoLink ? 'Não achei os dados nessa página; peguei o nome pelo link.' : null;
  return json({ ...p, link: url.href, aviso, nome_do_link: nomeDoLink });
}

/** A foto do produto passa por aqui para o app poder recortar o fundo (sem isso, o navegador bloqueia). */
async function imagemDoLink(url: URL): Promise<Response> {
  const alvo = enderecoPublico(url.searchParams.get('url'));
  if (!alvo) throw new Erro(400, 'Endereço de imagem inválido.', 'link');
  const { bytes, tipo } = await buscar(alvo, 'image/avif,image/webp,image/png,image/jpeg,image/*', 6_000_000);
  if (!tipo.startsWith('image/') || tipo.includes('svg')) throw new Erro(400, 'Esse endereço não é uma foto.', 'link');
  return new Response(bytes, { headers: { 'content-type': tipo.split(';')[0], 'cache-control': 'private, max-age=600' } });
}

// ---------- acompanhar o preço na loja ----------
//
// Sem agendamento (cron): o plano gratuito dá 5 por conta, e estourar isso
// faria a publicação inteira falhar. Em vez disso, cada abertura do app
// confere, em segundo plano, até 2 links que não são lidos há 20 horas, e
// há o "Conferir agora" no item. Só itens não comprados (e suas opções).

const INTERVALO_PRECO_H = 20;

type Alvo = { tipo: 'item' | 'opcao'; id: number; link: string };

async function esquecerPreco(env: Env, tipo: Alvo['tipo'], alvoId: number) {
  const tabela = tipo === 'item' ? 'itens' : 'opcoes';
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM precos WHERE ${tipo}_id = ?`).bind(alvoId),
    env.DB.prepare(`UPDATE ${tabela} SET conferido_em = NULL, conferido_erro = NULL WHERE id = ?`).bind(alvoId),
  ]);
}

/** Lê o preço da página e guarda se mudou. Devolve o erro (texto) ou null. */
async function conferirPreco(env: Env, a: Alvo): Promise<string | null> {
  const tabela = a.tipo === 'item' ? 'itens' : 'opcoes';
  let erro: string | null = null;
  try {
    const url = enderecoPublico(a.link);
    if (!url) throw new Erro(400, 'Link que não dá para ler.');
    const { bytes, tipo } = await buscar(url, 'text/html,application/xhtml+xml', 1_500_000);
    if (!tipo.includes('html')) throw new Erro(400, 'O link não é uma página de produto.');
    const preco = lerPreco(new TextDecoder().decode(bytes));
    if (!preco) throw new Erro(422, 'Não achei o preço na página.');
    const ultimo = await env.DB.prepare(`SELECT preco_centavos FROM precos WHERE ${a.tipo}_id = ? ORDER BY id DESC LIMIT 1`)
      .bind(a.id).first<{ preco_centavos: number }>();
    if (ultimo?.preco_centavos !== preco) {
      await env.DB.prepare(`INSERT INTO precos (${a.tipo}_id, preco_centavos, lido_em) VALUES (?, ?, ?)`).bind(a.id, preco, agora()).run();
    }
  } catch (e) {
    erro = (e instanceof Erro ? e.message : 'Não deu para ler a página.').slice(0, 200);
  }
  await env.DB.prepare(`UPDATE ${tabela} SET conferido_em = ?, conferido_erro = ? WHERE id = ?`).bind(agora(), erro, a.id).run();
  return erro;
}

/** Os links mais antigos sem conferir. Cada um é "reservado" antes, para duas aberturas não lerem o mesmo. */
async function conferirAntigos(env: Env, quantos: number): Promise<void> {
  const limite = new Date(Date.now() - INTERVALO_PRECO_H * 3600_000).toISOString();
  const { results } = await env.DB.prepare(
    `SELECT 'item' AS tipo, id, link, conferido_em FROM itens
       WHERE link IS NOT NULL AND comprado = 0 AND (conferido_em IS NULL OR conferido_em < ?1)
     UNION ALL
     SELECT 'opcao', o.id, o.link, o.conferido_em FROM opcoes o JOIN itens i ON i.id = o.item_id
       WHERE o.link IS NOT NULL AND i.comprado = 0 AND (o.conferido_em IS NULL OR o.conferido_em < ?1)
     ORDER BY conferido_em IS NOT NULL, conferido_em LIMIT ?2`,
  ).bind(limite, quantos).all<Alvo & { conferido_em: string | null }>();
  for (const a of results) {
    const tabela = a.tipo === 'item' ? 'itens' : 'opcoes';
    const meu = await env.DB.prepare(
      `UPDATE ${tabela} SET conferido_em = ? WHERE id = ? AND (conferido_em IS NULL OR conferido_em < ?) RETURNING id`,
    ).bind(agora(), a.id, limite).first();
    if (meu) await conferirPreco(env, a);
  }
}

async function conferirAgora(env: Env, tipo: Alvo['tipo'], alvoId: number): Promise<Response> {
  const tabela = tipo === 'item' ? 'itens' : 'opcoes';
  const r = await env.DB.prepare(`SELECT link FROM ${tabela} WHERE id = ?`).bind(alvoId).first<{ link: string | null }>();
  if (!r) throw new Erro(404, 'Não encontrado.');
  if (!r.link) throw new Erro(400, 'Sem link da loja para conferir.');
  await conferirPreco(env, { tipo, id: alvoId, link: r.link });
  const { results: precos } = await env.DB.prepare(
    `SELECT item_id, opcao_id, preco_centavos, lido_em FROM precos WHERE ${tipo}_id = ? ORDER BY id`,
  ).bind(alvoId).all();
  return json({ [tipo]: tipo === 'item' ? await lerItem(env, alvoId) : await lerOpcao(env, alvoId), precos });
}

// ---------- Nossas Finanças ----------

const FORMAS_PAGAMENTO = ['pix', 'debito', 'credito', 'dinheiro', 'boleto'];

function financas(env: Env): Financas {
  if (!env.FINANCAS) throw new Erro(503, 'O Nossas Finanças não está ligado a este app.');
  return env.FINANCAS;
}

/** Chamada à outra app: se ela não responde (fora do ar, ou no computador), vira um aviso claro. */
async function chamarFinancas<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof Erro) throw e;
    console.error(e);
    throw new Erro(502, 'O Nossas Finanças não respondeu. Tente de novo daqui a pouco.');
  }
}

async function lancarNasFinancas(env: Env, req: Request, itemId: number): Promise<Response> {
  const b = await corpo(req);
  const item = await env.DB.prepare('SELECT nome, comprado, financas_id FROM itens WHERE id = ?').bind(itemId)
    .first<{ nome: string; comprado: number; financas_id: number | null }>();
  if (!item) throw new Erro(404, 'Item não encontrado.');
  if (!item.comprado) throw new Erro(400, 'Marque como comprado antes de lançar.');
  if (item.financas_id) throw new Erro(409, 'Esse item já foi lançado no Nossas Finanças.');
  if (b.quem !== 'vinicius' && b.quem !== 'sofia') throw new Erro(400, 'Diga quem pagou.');
  if (!FORMAS_PAGAMENTO.includes(b.forma as string)) throw new Erro(400, 'Escolha a forma de pagamento.');
  // O resto (valor, data, categoria, cartão, parcelas) o Finanças valida, com as regras dele.
  const r = await chamarFinancas(() => financas(env).lancar({
    // Uma chave por item: mandar de novo (a rede caiu) não lança duas vezes.
    chave: `nossoap-item-${itemId}`,
    descricao: typeof b.descricao === 'string' && b.descricao.trim() ? b.descricao : item.nome,
    valor_centavos: b.valor_centavos,
    data: b.data,
    categoria_id: b.categoria_id,
    forma: b.forma,
    cartao_id: b.cartao_id,
    parcelas: b.parcelas,
  }, b.quem as 'vinicius' | 'sofia'));
  if (!r.ok) throw new Erro(400, r.erro);
  await env.DB.prepare('UPDATE itens SET financas_id = ? WHERE id = ?').bind(r.id, itemId).run();
  return json(await lerItem(env, itemId));
}

// ---------- lista de presentes ----------
//
// Um link público (/presentes/<código>) mostra só os itens marcados como
// "pode ser presente" e ainda não comprados: nome, cômodo, foto e link da
// loja. Sem preço estimado, observação, nem o resto da lista. Quem abre diz
// "eu dou esse" com o nome; o código para desfazer fica no aparelho da pessoa.

async function codigoDosPresentes(env: Env): Promise<string | null> {
  const r = await env.DB.prepare(`SELECT valor FROM ajustes WHERE chave = 'presentes'`).first<{ valor: string }>();
  return r?.valor ?? null;
}

function codigoNovo(bytes = 18): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256(t: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Confere o código do link (comparando sem atalho, para não vazar por tempo). */
async function conviteValido(env: Env, codigo: string | undefined): Promise<void> {
  const certo = await codigoDosPresentes(env);
  if (!certo || !codigo || codigo.length !== certo.length) throw new Erro(404, 'Este link de presentes não existe mais.');
  let dif = 0;
  for (let i = 0; i < certo.length; i++) dif |= certo.charCodeAt(i) ^ codigo.charCodeAt(i);
  if (dif) throw new Erro(404, 'Este link de presentes não existe mais.');
}

async function presenteAberto(env: Env, itemId: unknown): Promise<number> {
  if (typeof itemId !== 'number' || !Number.isInteger(itemId)) throw new Erro(400, 'Item inválido.');
  const i = await env.DB.prepare('SELECT presente, comprado FROM itens WHERE id = ?').bind(itemId).first<{ presente: number; comprado: number }>();
  if (!i || !i.presente) throw new Erro(404, 'Esse item não está na lista de presentes.');
  if (i.comprado) throw new Erro(409, 'Esse já foi comprado.');
  return itemId;
}

/** As rotas do link público. Não pedem login: o código no endereço é a chave. */
async function convite(env: Env, req: Request, codigo: string | undefined, acao: string | undefined, extra: string | undefined): Promise<Response> {
  await conviteValido(env, codigo);
  const m = req.method;
  if (!acao && m === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT i.id, i.nome, i.quantidade, i.link, c.nome AS comodo, c.icone,
         (SELECT atualizado_em FROM fotos f WHERE f.item_id = i.id) AS foto,
         r.item_id IS NOT NULL AS reservado
       FROM itens i JOIN comodos c ON c.id = i.comodo_id LEFT JOIN reservas r ON r.item_id = i.id
       WHERE i.presente = 1 AND i.comprado = 0 ORDER BY c.ordem, i.nome LIMIT 500`,
    ).all();
    return json({ itens: results });
  }
  if (acao === 'fotos' && extra && m === 'GET') {
    const itemId = id(extra);
    await presenteAberto(env, itemId);
    return verFoto(env, 'fotos', itemId);
  }
  if (acao === 'reservar' && m === 'POST') {
    const b = await corpo(req);
    const itemId = await presenteAberto(env, b.item_id);
    const codigoDesfazer = codigoNovo(12);
    const r = await env.DB.prepare(
      `INSERT INTO reservas (item_id, nome, recado, codigo_hash) VALUES (?, ?, ?, ?) ON CONFLICT (item_id) DO NOTHING RETURNING item_id`,
    ).bind(itemId, texto(b.nome, 'seu nome', 60), textoOpcional(b.recado, 'O recado', 300), await sha256(codigoDesfazer)).first();
    if (!r) throw new Erro(409, 'Alguém já reservou esse. Escolha outro?');
    return json({ codigo: codigoDesfazer }, 201);
  }
  if (acao === 'desfazer' && m === 'POST') {
    const b = await corpo(req);
    if (typeof b.codigo !== 'string' || typeof b.item_id !== 'number') throw new Erro(400, 'Pedido inválido.');
    // Depois que o presente chegou, a reserva não se desfaz mais pelo link.
    const r = await env.DB.prepare('DELETE FROM reservas WHERE item_id = ? AND codigo_hash = ? AND recebido_em IS NULL RETURNING item_id')
      .bind(b.item_id, await sha256(b.codigo)).first();
    if (!r) throw new Erro(404, 'Não achei essa reserva (ou ela já foi desfeita).');
    return json({ ok: true });
  }
  throw new Erro(404, 'Rota não encontrada.');
}

// ---------- posição dos móveis na maquete ----------

const CHAVE_LAYOUT = /^(peca:[a-z0-9_]{1,20}:[a-z0-9_]{1,30}|item:\d{1,9})$/;

// ---------- medidas reais da planta ----------
// Guardadas em ajustes como JSON: { cozinha: { largura_cm, fundo_cm }, ... }.
// Quem estica a planta é o navegador (shared/planta.ts, aplicarMedidas).

function lerMedidas(valor: string | undefined): MedidasReais | null {
  if (!valor) return null;
  try {
    return JSON.parse(valor) as MedidasReais;
  } catch {
    return null;
  }
}

async function salvarMedidas(env: Env, req: Request): Promise<Response> {
  const b = await corpo(req);
  const limpas: MedidasReais = {};
  for (const a of AREAS) {
    const v = b[a.id] as Record<string, unknown> | undefined;
    if (v === undefined || v === null) continue;
    if (typeof v !== 'object') throw new Erro(400, 'Medidas inválidas.');
    const cm = (x: unknown, rotulo: string) => {
      if (x === undefined || x === null || x === '') return null;
      if (typeof x !== 'number' || !Number.isInteger(x) || x < 50 || x > 2000) {
        throw new Erro(400, `${rotulo} de ${a.nome}: use centímetros, entre 50 e 2000.`);
      }
      return x;
    };
    const largura_cm = cm(v.largura_cm, 'Largura'), fundo_cm = cm(v.fundo_cm, 'Fundo');
    if (largura_cm || fundo_cm) limpas[a.id] = { largura_cm, fundo_cm };
  }
  if (Object.keys(limpas).length) {
    await env.DB.prepare(`INSERT INTO ajustes (chave, valor) VALUES ('medidas', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor`)
      .bind(JSON.stringify(limpas)).run();
  } else {
    await env.DB.prepare(`DELETE FROM ajustes WHERE chave = 'medidas'`).run();
  }
  return json({ medidas: Object.keys(limpas).length ? limpas : null });
}

// ---------- planejados desenhados por vocês ----------
// Tabela projeto (migração 0008): uma linha por cômodo, com o JSON de
// shared/projeto.ts. Quem desenha é o navegador; aqui só se confere e guarda.

function lerProjeto(linhas: { area: string; valor: string }[]): Projeto | null {
  const p: Projeto = {};
  for (const l of linhas) {
    try {
      p[l.area as keyof Projeto] = JSON.parse(l.valor);
    } catch { /* linha estragada: o cômodo volta ao original */ }
  }
  return Object.keys(p).length ? p : null;
}

async function salvarProjeto(env: Env, req: Request): Promise<Response> {
  const texto = await req.text();
  if (texto.length > 400_000) throw new Erro(413, 'Projeto grande demais.');
  let limpo: Projeto;
  try {
    limpo = validarProjeto(JSON.parse(texto));
  } catch (e) {
    throw new Erro(400, e instanceof SyntaxError ? 'Corpo da requisição inválido.' : (e as Error).message);
  }
  // O projeto inteiro de uma vez: cômodo que não veio volta ao original.
  const quando = agora();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM projeto'),
    ...Object.entries(limpo).map(([area, p]) =>
      env.DB.prepare('INSERT INTO projeto (area, valor, atualizado_em) VALUES (?, ?, ?)').bind(area, JSON.stringify(p), quando)),
  ]);
  return json({ projeto: Object.keys(limpo).length ? limpo : null });
}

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
  ).bind(b.chave, b.area, num(b.x, LARGURA * 1.5), num(b.z, FUNDO * 1.5), rot, agora()).first();
  return json(l);
}

// ---------- cômodos ----------

const CAMPOS_COMODO = 'id, nome, icone, ordem, ativo, area, orcamento_centavos';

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
    .first<{ nome: string; icone: string; ativo: number; area: string | null; orcamento_centavos: number | null }>();
  if (!atual) throw new Erro(404, 'Cômodo não encontrado.');
  const nome = b.nome === undefined ? atual.nome : texto(b.nome, 'o nome', 40);
  const ic = b.icone === undefined ? atual.icone : icone(b.icone);
  let ativo = atual.ativo;
  if (b.ativo !== undefined) {
    if (b.ativo !== 0 && b.ativo !== 1) throw new Erro(400, 'Valor inválido.');
    ativo = b.ativo;
  }
  const orcamento = b.orcamento_centavos === undefined ? atual.orcamento_centavos : centavosOpcional(b.orcamento_centavos, false);
  let area = atual.area;
  if (b.area !== undefined) {
    if (b.area !== null && !AREAS.some((a) => a.id === b.area)) throw new Erro(400, 'Lugar da planta inválido.');
    area = b.area as string | null;
  }
  const c = await erroDeNomeRepetido(() =>
    env.DB.prepare(`UPDATE comodos SET nome = ?, icone = ?, ativo = ?, area = ?, orcamento_centavos = ? WHERE id = ? RETURNING ${CAMPOS_COMODO}`)
      .bind(nome, ic, ativo, area, orcamento, comodoId).first(),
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

async function api(req: Request, env: Env, ctx: ExecutionContext & AccessCtx): Promise<Response> {
  const url = new URL(req.url);
  const partes = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const [recurso, param, acao] = partes;
  const m = req.method;

  // Proteção contra outro site usando a sessão de vocês (CSRF).
  if (m !== 'GET' && req.headers.get('origin') && req.headers.get('origin') !== url.origin) {
    throw new Erro(403, 'Origem não permitida.');
  }

  // O link público da lista de presentes não pede login: o código é a chave.
  if (recurso === 'convite') return convite(env, req, param, acao, partes[3]);

  // Entrar e sair não exigem estar logado.
  if (recurso === 'entrar' && m === 'POST') return entrar(env, req);
  if (recurso === 'sair' && m === 'POST') return json({ ok: true }, 200, { 'set-cookie': await fecharSessao(env, req) });

  const email = await quemEsta(env, ctx, req);

  // financas: a porta para o Nossas Finanças está ligada (wrangler.jsonc → services)?
  if (recurso === 'eu' && m === 'GET') return json({ email, porSenha: !ctx.access, financas: !!env.FINANCAS });

  // Tudo de uma vez: a lista inteira cabe numa resposta pequena.
  if (recurso === 'dados' && m === 'GET') {
    const [comodos, itens, layout, opcoes, precos, reservas, medidas, projeto] = await env.DB.batch([
      env.DB.prepare(`SELECT ${CAMPOS_COMODO} FROM comodos ORDER BY ordem, nome`),
      env.DB.prepare(`SELECT ${CAMPOS_ITEM} FROM itens ORDER BY id LIMIT 5000`),
      env.DB.prepare('SELECT chave, area, x, z, rot FROM layout'),
      env.DB.prepare(`SELECT ${CAMPOS_OPCAO} FROM opcoes ORDER BY item_id, id LIMIT 5000`),
      env.DB.prepare('SELECT item_id, opcao_id, preco_centavos, lido_em FROM precos ORDER BY id LIMIT 20000'),
      env.DB.prepare(`SELECT ${CAMPOS_RESERVA} FROM reservas`),
      env.DB.prepare(`SELECT valor FROM ajustes WHERE chave = 'medidas'`),
      env.DB.prepare('SELECT area, valor FROM projeto'),
    ]);
    // Depois de responder, confere o preço de até 2 links antigos.
    ctx.waitUntil?.(conferirAntigos(env, 2).catch((e) => console.error('preços', e)));
    return json({
      comodos: comodos.results, itens: itens.results, layout: layout.results, opcoes: opcoes.results,
      precos: precos.results, reservas: reservas.results,
      medidas: lerMedidas((medidas.results[0] as { valor?: string } | undefined)?.valor),
      projeto: lerProjeto(projeto.results as { area: string; valor: string }[]),
    });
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
    if (param && acao === 'conferir-preco' && m === 'POST') return conferirAgora(env, 'item', id(param));
    if (param && acao === 'financas' && m === 'POST') return lancarNasFinancas(env, req, id(param));
    if (param && acao === 'agradecer' && m === 'POST') return agradecer(env, req, id(param));
    if (param && acao === 'reserva' && m === 'DELETE') {
      await env.DB.prepare('DELETE FROM reservas WHERE item_id = ?').bind(id(param)).run();
      return json({ ok: true });
    }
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
    if (acao === 'conferir-preco' && m === 'POST') return conferirAgora(env, 'opcao', oid);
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

  if (recurso === 'financas' && !param && m === 'GET') return json(await chamarFinancas(() => financas(env).opcoes()));

  if (recurso === 'presentes' && param === 'link') {
    if (m === 'GET') return json({ codigo: await codigoDosPresentes(env) });
    // Criar ou trocar: o link antigo para de funcionar na hora.
    if (m === 'POST') {
      const codigo = codigoNovo();
      await env.DB.prepare(`INSERT INTO ajustes (chave, valor) VALUES ('presentes', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor`)
        .bind(codigo).run();
      return json({ codigo });
    }
    if (m === 'DELETE') {
      await env.DB.prepare(`DELETE FROM ajustes WHERE chave = 'presentes'`).run();
      return json({ codigo: null });
    }
  }
  if (recurso === 'medidas' && !param && m === 'PUT') return salvarMedidas(env, req);
  if (recurso === 'projeto' && !param && m === 'PUT') return salvarProjeto(env, req);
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
