#!/bin/bash
# Liga o ForexVybe neste Mac (precos reais se o servico ForexLinPonte estiver ligado no MT5) e abre no navegador. Feche esta janela para desligar.
cd "$(dirname "$0")" || exit 1
if curl -s -o /dev/null http://127.0.0.1:8710/api/status; then open http://127.0.0.1:8710; exit 0; fi
(sleep 3; open http://127.0.0.1:8710) &
exec .venv/bin/python -m uvicorn backend.app:app --host 127.0.0.1 --port 8710
