"""Mostra os links de acesso ao ForexVybe (este PC e a rede local, ex: MacBook)."""
import secrets
import socket
from pathlib import Path

p = Path(__file__).resolve().parent.parent / "dados" / "chave_acesso.txt"
p.parent.mkdir(parents=True, exist_ok=True)
if not p.exists():
    p.write_text(secrets.token_urlsafe(16), "utf-8")
chave = p.read_text("utf-8").strip()

try:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.connect(("10.255.255.255", 1))  # não envia nada; só descobre o IP da rede local
    ip = s.getsockname()[0]
    s.close()
except OSError:
    ip = "IP-DESTE-PC"

print("=" * 64)
print(" FOREXVYBE")
print(f" Neste PC:      http://127.0.0.1:8710")
print(f" No celular/Mac:http://{ip}:8710/?chave={chave}")
print("   (abra uma vez com a chave; depois basta http://%s:8710)" % ip)
print(" Se o Windows perguntar sobre o Firewall: permita em REDE PRIVADA.")
print("=" * 64)
