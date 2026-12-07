-- Maquete personalizável (pedido do Vini em 07/12/2026):
-- medidas reais e foto de cada item, e a posição dos móveis arrastados.

-- Medidas do produto, em centímetros. NULL = não informada.
ALTER TABLE itens ADD COLUMN largura_cm INTEGER CHECK (largura_cm IS NULL OR largura_cm BETWEEN 1 AND 600);
ALTER TABLE itens ADD COLUMN altura_cm INTEGER CHECK (altura_cm IS NULL OR altura_cm BETWEEN 1 AND 300);
ALTER TABLE itens ADD COLUMN profundidade_cm INTEGER CHECK (profundidade_cm IS NULL OR profundidade_cm BETWEEN 1 AND 600);

-- Foto do produto, já reduzida e com o fundo tirado no aparelho. Em base64:
-- D1 aceita até 2 MB por linha, e a tela manda no máximo uns 900 KB.
CREATE TABLE fotos (
  item_id INTEGER PRIMARY KEY REFERENCES itens (id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('image/webp', 'image/png', 'image/jpeg')),
  dados TEXT NOT NULL,
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Onde cada coisa foi arrastada na maquete. chave:
--   'peca:<cômodo>:<peça>' para um móvel do lugar (sofá, cama, geladeira…);
--   'item:<id>' para um item solto (pacotinho ou foto) que foi arrastado.
-- x e z são o centro, em metros da planta; rot são quartos de volta.
CREATE TABLE layout (
  chave TEXT PRIMARY KEY CHECK (length(chave) BETWEEN 6 AND 80),
  area TEXT NOT NULL CHECK (area IN ('cozinha', 'servico', 'sala', 'bwc', 'quarto1', 'quarto2')),
  x REAL NOT NULL,
  z REAL NOT NULL,
  rot INTEGER NOT NULL DEFAULT 0 CHECK (rot BETWEEN 0 AND 3),
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
