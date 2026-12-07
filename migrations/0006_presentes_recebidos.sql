-- Presentes recebidos e agradecimentos (pedido do Vini em 07/12/2026).
-- recebido_em: o presente chegou (o item foi marcado como comprado "de presente").
-- agradecido_em: vocês já agradeceram.
-- pelo_link: 1 = a pessoa reservou pelo link; 0 = vocês anotaram na hora de
-- marcar como recebido (presente que não passou pelo link). Desfazer o
-- recebimento apaga a anotação, mas mantém a reserva feita pelo link.
ALTER TABLE reservas ADD COLUMN recebido_em TEXT;
ALTER TABLE reservas ADD COLUMN agradecido_em TEXT;
ALTER TABLE reservas ADD COLUMN pelo_link INTEGER NOT NULL DEFAULT 1 CHECK (pelo_link IN (0, 1));
