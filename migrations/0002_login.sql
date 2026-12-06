-- Login com usuário e senha (pedido do Vini em 06/12/2026), para outras
-- pessoas entrarem sem estar no Cloudflare Access.
--
-- A senha NUNCA fica no código (o repositório é público): só o hash PBKDF2,
-- com sal próprio, gravado direto no banco por scripts/criar-acesso.mjs.

CREATE TABLE acessos (
  usuario TEXT PRIMARY KEY CHECK (length(usuario) BETWEEN 3 AND 40),
  -- PBKDF2-SHA256 em base64.
  hash TEXT NOT NULL,
  sal TEXT NOT NULL,
  iteracoes INTEGER NOT NULL CHECK (iteracoes BETWEEN 10000 AND 100000),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Sessão aberta: o navegador guarda o token num cookie; aqui só o SHA-256
-- dele, então quem ler o banco não consegue se passar por ninguém.
CREATE TABLE sessoes (
  token_hash TEXT PRIMARY KEY,
  usuario TEXT NOT NULL REFERENCES acessos (usuario) ON DELETE CASCADE,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expira_em TEXT NOT NULL
);
CREATE INDEX sessoes_expira ON sessoes (expira_em);

-- Tentativas erradas, para barrar quem fica chutando senha.
CREATE TABLE tentativas (
  id INTEGER PRIMARY KEY,
  ip TEXT NOT NULL,
  quando TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX tentativas_ip ON tentativas (ip, quando);
