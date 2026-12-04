-- Quem abriu o link de um pacote (/pacotes/<id>), sem contar o dono. A home mostra ao dono quantas pessoas abriram,
-- e o pacote ganha "figurinheiro do grupo" quando alguém abre. Com conta, "u:<id>"; sem conta, "ip:<hash do IP>".
-- Uma linha por pessoa e pacote: abrir de novo só atualiza a hora.
CREATE TABLE IF NOT EXISTS pack_views (
  "packId" TEXT NOT NULL REFERENCES packs (id) ON DELETE CASCADE,
  viewer TEXT NOT NULL,
  "seenAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("packId", viewer)
);
