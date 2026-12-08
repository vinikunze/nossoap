-- Planejados desenhados por vocês (pedido do Vini em 08/12/2026): a lista de
-- armários de cada cômodo, em JSON (shared/projeto.ts). Cômodo sem linha aqui
-- = o projeto original, com o ajuste automático aos eletros. Uma tabela
-- própria porque `ajustes.valor` só aceita 200 caracteres.
CREATE TABLE projeto (
  area TEXT PRIMARY KEY CHECK (area IN ('cozinha', 'servico', 'sala', 'bwc', 'quarto1', 'quarto2')),
  valor TEXT NOT NULL CHECK (length(valor) BETWEEN 2 AND 100000),
  atualizado_em TEXT NOT NULL
);
