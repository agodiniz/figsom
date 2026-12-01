#!/bin/sh
# Garante que a pasta da sessão exista e seja do usuário node (discos montados chegam como root),
# depois roda o bot sem privilégios de root.
set -e
AUTH_DIR="${AUTH_DIR:-/data/sessao}"
mkdir -p "$AUTH_DIR"
chown -R node:node "$AUTH_DIR"
exec setpriv --reuid=node --regid=node --init-groups node --import tsx src/main.ts
