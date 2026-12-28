"""Gira su GitHub Actions: scarica da Garmin (Personal API) le attivita' nuove e le aggiunge ai dati criptati
del sito (dati/dati.enc). Il workflow poi salva il file nel repository e GitHub Pages pubblica il sito aggiornato.

Variabili d'ambiente (GitHub Secrets):
  GARMIN_API_KEY   la chiave personale di Garmin Connect
  SITE_PASSWORD    la password del sito (la stessa usata con cripta.py)
Opzionale: GIORNI (quanti giorni guardare indietro, predefinito 14)."""
import io, json, os, sys, urllib.error, urllib.parse, urllib.request, zipfile
from datetime import date, datetime, timedelta

QUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, QUI)
from aggiungi_corse import aggiungi, fine_utc  # noqa: E402
import cripta  # noqa: E402

BASE = "https://personal.connectapi.garmin.com"


def env(nome):
    v = os.environ.get(nome, "").strip()
    if not v:
        sys.exit(f"Manca il secret {nome} nelle impostazioni del repository GitHub.")
    return v


def garmin(metodo, percorso, intestazioni, params=None):
    url = BASE + percorso + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, method=metodo, headers=intestazioni)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        if e.code == 401:
            sys.exit("Garmin ha rifiutato la chiave (401): e' scaduta o sbagliata. Creane una nuova e aggiorna il secret GARMIN_API_KEY.")
        sys.exit(f"Errore da Garmin: {e.code} su {percorso}")


def token_garmin(chiave):
    return garmin("POST", "/personalapitoken-service/personal-api/personal-api-key/token",
                  {"Accept": "*/*", "Authorization": "ApiKey " + chiave}).decode().strip()


def completa_orari(elenco, righe):
    """Aggiunge l'ora di fine alle attivita' salvate prima che la registrassimo. Ritorna quante ne ha completate."""
    per_id, n = {r["id"]: r for r in righe}, 0
    for a in elenco:
        r = per_id.get("garmin-" + str(a.get("activityId")))
        if not r or r.get("fine"):
            continue
        try:
            inizio = datetime.strptime(str(a.get("startTimeGMT"))[:19].replace("T", " "), "%Y-%m-%d %H:%M:%S")
        except ValueError:
            continue
        r["fine"] = fine_utc(inizio, r.get("minuti_totali"))
        n += 1
    return n


def main():
    chiave, password = env("GARMIN_API_KEY"), env("SITE_PASSWORD")
    giorni = int(os.environ.get("GIORNI") or 14)
    try:
        dati = cripta.carica(password)
    except FileNotFoundError:
        sys.exit("Manca dati/dati.enc: crealo con cripta.py e caricalo nel repository.")
    except Exception:
        sys.exit("Non riesco ad aprire dati/dati.enc: il secret SITE_PASSWORD non corrisponde alla password usata con cripta.py.")
    att, bat = {"rows": dati["attivita"]}, {"rows": dati["battiti"]}
    gia = set(dati.get("scaricate", []))

    tok = token_garmin(chiave)
    h = {"Authorization": "Bearer " + tok}
    ultima = max(r["data"] for r in att["rows"])
    da = min(date.fromisoformat(ultima) - timedelta(days=3), date.today() - timedelta(days=giorni))
    elenco, inizio = [], 0
    while True:
        risposta = json.loads(garmin("GET", "/activitylist-service/activities/search/activities", {**h, "Accept": "application/json"},
                                     {"start": inizio, "limit": 50, "startDate": da.isoformat(), "endDate": date.today().isoformat()}) or b"[]")
        lotto = risposta if isinstance(risposta, list) else (risposta.get("activities") or risposta.get("activityList") or [])
        elenco += lotto
        if len(lotto) < 50:
            break
        inizio += 50

    nuove = 0
    for a in elenco:
        gid = str(a.get("activityId"))
        if not gid.isdigit() or gid in gia:
            continue
        z = garmin("GET", f"/download-service/files/activity/{gid}",
                   {**h, "Accept": "application/zip, application/x-zip-compressed, application/octet-stream"})
        gia.add(gid)
        nome = a.get("activityName") or a.get("title") or None
        try:
            archivio = zipfile.ZipFile(io.BytesIO(z))
            file_dentro = [(n, archivio.read(n)) for n in archivio.namelist()]
        except zipfile.BadZipFile:
            file_dentro = [(f"{gid}.fit", z)]
        for n, raw in file_dentro:
            try:
                riga = aggiungi(raw, n, att, bat, nome=nome, id_attivita="garmin-" + gid)
            except Exception as e:  # file non leggibile: lo segnalo e vado avanti
                print("non letto:", gid, n, e)
                continue
            if riga:
                nuove += 1
                print("aggiunta:", riga["data"], riga["sport"], riga["km"], "km")
            break

    orari = completa_orari(elenco, att["rows"])
    print(f"Attivita' trovate su Garmin dal {da}: {len(elenco)}")
    print(f"NUOVE: {nuove}")
    print(f"Orari completati: {orari}")
    if nuove or orari or gia != set(dati.get("scaricate", [])):
        cripta.salva({**dati, "attivita": att["rows"], "battiti": bat["rows"], "scaricate": sorted(gia)}, password)  # tiene anche peso e altro
        print("Dati criptati aggiornati.")


if __name__ == "__main__":
    main()
