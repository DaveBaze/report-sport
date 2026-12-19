"""Cifratura dei dati del sito: AES-256-GCM con chiave ricavata dalla password (PBKDF2-SHA256, 600.000 giri).
Lo stesso formato lo legge la pagina (sito/sblocca.js) con le funzioni crittografiche del browser.

Uso da terminale, una volta sola, per creare dati/dati.enc dallo storico in chiaro:
  python cripta.py dati_iniziali/attivita.json dati_iniziali/battiti.json
La password la scrivi tu (non si vede mentre la digiti); poi la stessa va nel secret SITE_PASSWORD su GitHub."""
import base64, getpass, gzip, json, os, sys
from datetime import datetime, timezone
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

GIRI = 600_000
FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dati", "dati.enc")


def _chiave(password, sale, giri):
    return PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sale, iterations=giri).derive(password.encode())


def cifra(dati, password):
    sale, iv = os.urandom(16), os.urandom(12)
    corpo = gzip.compress(json.dumps(dati, ensure_ascii=False, separators=(",", ":")).encode())
    blocco = AESGCM(_chiave(password, sale, GIRI)).encrypt(iv, corpo, None)
    e = lambda b: base64.b64encode(b).decode()
    return {"v": 1, "iter": GIRI, "salt": e(sale), "iv": e(iv), "dati": e(blocco),
            "aggiornato": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")}


def decifra(contenitore, password):
    d = lambda s: base64.b64decode(s)
    corpo = AESGCM(_chiave(password, d(contenitore["salt"]), contenitore["iter"])).decrypt(d(contenitore["iv"]), d(contenitore["dati"]), None)
    return json.loads(gzip.decompress(corpo))


def salva(dati, password):
    os.makedirs(os.path.dirname(FILE), exist_ok=True)
    with open(FILE, "w", encoding="utf-8") as f:
        json.dump(cifra(dati, password), f)


def carica(password):
    with open(FILE, encoding="utf-8") as f:
        return decifra(json.load(f), password)


if __name__ == "__main__":
    f_att, f_bat = sys.argv[1:3]
    p1 = getpass.getpass("Scegli la password del sito: ")
    p2 = getpass.getpass("Riscrivila: ")
    if p1 != p2:
        sys.exit("Le due password non coincidono, riprova.")
    if len(p1) < 12:
        sys.exit("Usa almeno 12 caratteri: i dati criptati sono pubblici, la password li protegge da soli.")
    att = json.load(open(f_att, encoding="utf-8"))["rows"]
    bat = json.load(open(f_bat, encoding="utf-8"))["rows"]
    salva({"attivita": att, "battiti": bat, "scaricate": []}, p1)
    assert len(carica(p1)["attivita"]) == len(att)
    print(f"Fatto: {FILE} creato con {len(att)} attivita'. Ora metti la stessa password nel secret SITE_PASSWORD su GitHub.")
