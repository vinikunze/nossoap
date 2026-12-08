-- Onde guardar na maquete (pedido do Vini em 07/12/2026): o armário, gaveta
-- ou bancada que o casal escolheu para o item, pelo id do módulo
-- (shared/planta.ts). NULL = automático, pelo nome do item.
ALTER TABLE itens ADD COLUMN guardar_em TEXT CHECK (guardar_em IS NULL OR length(guardar_em) BETWEEN 1 AND 30);
