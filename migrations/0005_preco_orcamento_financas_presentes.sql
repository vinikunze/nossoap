-- Pedido do Vini em 07/12/2026: acompanhar preço, orçamento por cômodo,
-- ligar ao Nossas Finanças e lista de presentes. Só acrescenta.

-- Preço lido na página da loja. Uma linha só quando o preço muda (a primeira
-- leitura também entra), então o histórico fica curto.
CREATE TABLE precos (
  id INTEGER PRIMARY KEY,
  item_id INTEGER REFERENCES itens (id) ON DELETE CASCADE,
  opcao_id INTEGER REFERENCES opcoes (id) ON DELETE CASCADE,
  preco_centavos INTEGER NOT NULL CHECK (preco_centavos BETWEEN 1 AND 100000000000),
  lido_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  -- De um item OU de uma opção, nunca dos dois nem de nenhum.
  CHECK ((item_id IS NULL) != (opcao_id IS NULL))
);
CREATE INDEX precos_item ON precos (item_id);
CREATE INDEX precos_opcao ON precos (opcao_id);

-- Última tentativa de ler o preço, e o motivo se não deu.
ALTER TABLE itens ADD COLUMN conferido_em TEXT;
ALTER TABLE itens ADD COLUMN conferido_erro TEXT CHECK (conferido_erro IS NULL OR length(conferido_erro) <= 200);
ALTER TABLE opcoes ADD COLUMN conferido_em TEXT;
ALTER TABLE opcoes ADD COLUMN conferido_erro TEXT CHECK (conferido_erro IS NULL OR length(conferido_erro) <= 200);

-- Quanto querem gastar no cômodo (opcional).
ALTER TABLE comodos ADD COLUMN orcamento_centavos INTEGER
  CHECK (orcamento_centavos IS NULL OR orcamento_centavos BETWEEN 1 AND 100000000000);

-- Id do lançamento no Nossas Finanças (no cartão, o da 1ª parcela).
ALTER TABLE itens ADD COLUMN financas_id INTEGER CHECK (financas_id IS NULL OR financas_id > 0);

-- Lista de presentes: o item aparece no link público.
ALTER TABLE itens ADD COLUMN presente INTEGER NOT NULL DEFAULT 0 CHECK (presente IN (0, 1));

-- Quem disse "eu dou esse". O código de desfazer fica só no aparelho de quem
-- reservou; aqui, só o SHA-256 dele.
CREATE TABLE reservas (
  item_id INTEGER PRIMARY KEY REFERENCES itens (id) ON DELETE CASCADE,
  nome TEXT NOT NULL CHECK (length(trim(nome)) BETWEEN 1 AND 60),
  recado TEXT CHECK (recado IS NULL OR length(recado) <= 300),
  codigo_hash TEXT NOT NULL CHECK (length(codigo_hash) = 64),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Ajustes gerais (por enquanto, o código do link de presentes).
CREATE TABLE ajustes (
  chave TEXT PRIMARY KEY CHECK (length(chave) BETWEEN 1 AND 40),
  valor TEXT NOT NULL CHECK (length(valor) <= 200)
);
