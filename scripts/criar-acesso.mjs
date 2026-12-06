// Gera o SQL para criar (ou trocar a senha de) um acesso com usuário e senha.
// A senha não vai para o repositório: só o hash, e direto no banco.
//
// Uso:
//   node scripts/criar-acesso.mjs <usuario> <senha> > /tmp/acesso.sql
//   npx wrangler d1 execute nosso-ap --remote --file /tmp/acesso.sql
// (ou cole o SQL no console do D1 pelo painel da Cloudflare)
//
// Trocar a senha também derruba as sessões abertas desse usuário.

import { pbkdf2Sync, randomBytes } from 'node:crypto';

const [usuario, senha] = process.argv.slice(2);
if (!usuario || !senha) {
  console.error('Uso: node scripts/criar-acesso.mjs <usuario> <senha>');
  process.exit(1);
}
if (!/^[a-z0-9._-]{3,40}$/i.test(usuario)) {
  console.error('Usuário: de 3 a 40 letras, números, ponto, hífen ou sublinhado.');
  process.exit(1);
}

// O mesmo cálculo que o Worker faz no login (worker/acesso.ts). A Cloudflare
// aceita no máximo 100 mil iterações de PBKDF2.
const ITERACOES = 100_000;
const sal = randomBytes(16);
const hash = pbkdf2Sync(senha, sal, ITERACOES, 32, 'sha256');

const u = usuario.toLowerCase();
console.log(`DELETE FROM sessoes WHERE usuario = '${u}';
INSERT INTO acessos (usuario, hash, sal, iteracoes) VALUES ('${u}', '${hash.toString('base64')}', '${sal.toString('base64')}', ${ITERACOES})
  ON CONFLICT (usuario) DO UPDATE SET hash = excluded.hash, sal = excluded.sal, iteracoes = excluded.iteracoes;`);
