// Login com usuário e senha, além do Cloudflare Access.
//
// - A senha fica só como hash PBKDF2-SHA256 com sal, na tabela `acessos`
//   (criada por scripts/criar-acesso.mjs, nunca no código).
// - Ao entrar, o navegador recebe um token aleatório num cookie HttpOnly. No
//   banco fica só o SHA-256 do token: quem ler o banco não abre sessão.
// - Mais de 8 senhas erradas do mesmo IP em 15 minutos: bloqueia por um tempo.

export interface EnvAcesso {
  DB: D1Database;
}

export const COOKIE = 'nossoap_sessao';
const DIAS_DE_SESSAO = 60;
const LIMITE_FALHAS = 8;
const JANELA_MIN = 15;

const texto = new TextEncoder();

function base64(bytes: ArrayBuffer | Uint8Array): string {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const b of u) s += String.fromCharCode(b);
  return btoa(s);
}

function deBase64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const u = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

async function sha256(valor: string): Promise<string> {
  return base64(await crypto.subtle.digest('SHA-256', texto.encode(valor)));
}

/** PBKDF2-SHA256, 32 bytes: o mesmo cálculo de scripts/criar-acesso.mjs. */
async function derivar(senha: string, sal: Uint8Array<ArrayBuffer>, iteracoes: number): Promise<Uint8Array> {
  const chave = await crypto.subtle.importKey('raw', texto.encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteracoes }, chave, 256);
  return new Uint8Array(bits);
}

function iguais(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  // Comparação em tempo constante: não revela quantos bytes acertou.
  return (crypto.subtle as SubtleCrypto & { timingSafeEqual(a: ArrayBufferView, b: ArrayBufferView): boolean }).timingSafeEqual(a, b);
}

// Sal e hash fixos para usuário inexistente: o cálculo acontece do mesmo
// jeito, então o tempo de resposta não entrega se o usuário existe.
const SAL_FALSO = new Uint8Array(16);
const HASH_FALSO = new Uint8Array(32);

export async function conferirSenha(env: EnvAcesso, usuario: string, senha: string): Promise<string | null> {
  const u = usuario.trim().toLowerCase();
  const linha = await env.DB.prepare('SELECT usuario, hash, sal, iteracoes FROM acessos WHERE usuario = ?')
    .bind(u).first<{ usuario: string; hash: string; sal: string; iteracoes: number }>();
  if (!linha) {
    iguais(await derivar(senha, SAL_FALSO, 100_000), HASH_FALSO);
    return null;
  }
  const calculado = await derivar(senha, deBase64(linha.sal), linha.iteracoes);
  return iguais(calculado, deBase64(linha.hash)) ? linha.usuario : null;
}

/** Quantas senhas erradas este IP errou nos últimos minutos. */
export async function falhasRecentes(env: EnvAcesso, ip: string): Promise<number> {
  const desde = new Date(Date.now() - JANELA_MIN * 60_000).toISOString();
  const r = await env.DB.prepare('SELECT count(*) AS n FROM tentativas WHERE ip = ? AND quando > ?').bind(ip, desde).first<{ n: number }>();
  return r?.n ?? 0;
}

export const bloqueado = (falhas: number) => falhas >= LIMITE_FALHAS;

export async function registrarFalha(env: EnvAcesso, ip: string): Promise<void> {
  const ontem = new Date(Date.now() - 86_400_000).toISOString();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO tentativas (ip) VALUES (?)').bind(ip),
    // Faxina: tentativa com mais de um dia não serve para nada.
    env.DB.prepare('DELETE FROM tentativas WHERE quando < ?').bind(ontem),
  ]);
}

export async function limparFalhas(env: EnvAcesso, ip: string): Promise<void> {
  await env.DB.prepare('DELETE FROM tentativas WHERE ip = ?').bind(ip).run();
}

function cookie(valor: string, maxAge: number): string {
  return `${COOKIE}=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

/** Abre uma sessão e devolve o cabeçalho Set-Cookie. */
export async function abrirSessao(env: EnvAcesso, usuario: string): Promise<string> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const token = base64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const agora = new Date();
  const expira = new Date(agora.getTime() + DIAS_DE_SESSAO * 86_400_000).toISOString();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO sessoes (token_hash, usuario, expira_em) VALUES (?, ?, ?)').bind(await sha256(token), usuario, expira),
    env.DB.prepare('DELETE FROM sessoes WHERE expira_em < ?').bind(agora.toISOString()),
  ]);
  return cookie(token, DIAS_DE_SESSAO * 86_400);
}

function tokenDo(req: Request): string | null {
  const c = req.headers.get('cookie') ?? '';
  for (const parte of c.split(';')) {
    const [nome, ...resto] = parte.trim().split('=');
    if (nome === COOKIE) return resto.join('=') || null;
  }
  return null;
}

/** Usuário da sessão aberta neste navegador, ou null. */
export async function usuarioDaSessao(env: EnvAcesso, req: Request): Promise<string | null> {
  const token = tokenDo(req);
  if (!token || token.length > 100) return null;
  const r = await env.DB.prepare('SELECT usuario FROM sessoes WHERE token_hash = ? AND expira_em > ?')
    .bind(await sha256(token), new Date().toISOString()).first<{ usuario: string }>();
  return r?.usuario ?? null;
}

/** Fecha a sessão deste navegador e devolve o Set-Cookie que apaga o cookie. */
export async function fecharSessao(env: EnvAcesso, req: Request): Promise<string> {
  const token = tokenDo(req);
  if (token) await env.DB.prepare('DELETE FROM sessoes WHERE token_hash = ?').bind(await sha256(token)).run();
  return cookie('', 0);
}
