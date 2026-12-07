-- Provador de opções (pedido do Vini em 07/12/2026): vários candidatos para o
-- mesmo item (o sofá A, o B, o C), cada um com preço, link, medidas e foto,
-- para comparar na maquete antes de comprar.

CREATE TABLE opcoes (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES itens (id) ON DELETE CASCADE,
  nome TEXT NOT NULL CHECK (length(trim(nome)) BETWEEN 1 AND 120),
  -- Por unidade, como o preço estimado do item.
  preco_centavos INTEGER CHECK (preco_centavos IS NULL OR preco_centavos BETWEEN 1 AND 100000000000),
  link TEXT CHECK (link IS NULL OR (length(link) <= 2000 AND (link LIKE 'https://%' OR link LIKE 'http://%'))),
  largura_cm INTEGER CHECK (largura_cm IS NULL OR largura_cm BETWEEN 1 AND 600),
  altura_cm INTEGER CHECK (altura_cm IS NULL OR altura_cm BETWEEN 1 AND 300),
  profundidade_cm INTEGER CHECK (profundidade_cm IS NULL OR profundidade_cm BETWEEN 1 AND 600),
  obs TEXT CHECK (obs IS NULL OR length(obs) <= 500),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX opcoes_item ON opcoes (item_id);

-- Foto de cada opção, igual à tabela fotos (base64, até 1 MB).
CREATE TABLE fotos_opcoes (
  opcao_id INTEGER PRIMARY KEY REFERENCES opcoes (id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('image/webp', 'image/png', 'image/jpeg')),
  dados TEXT NOT NULL,
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- A opção que está "sendo provada" na maquete. NULL = o próprio item.
ALTER TABLE itens ADD COLUMN opcao_ativa INTEGER REFERENCES opcoes (id) ON DELETE SET NULL;
