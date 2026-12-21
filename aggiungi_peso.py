"""Aggiunge le pesate esportate da Renpho Health (CSV) ai dati criptati del sito (dati/dati.enc).
Tiene solo data, ora, peso e BMI: niente percentuali di grasso, muscoli o acqua (stime della bilancia poco affidabili).
Il CSV resta sul tuo PC: nel repository finisce solo il file criptato.

Uso:  python aggiungi_peso.py "C:\\percorso\\RENPHO Health-xxxx.csv"
La password del sito la scrivi tu (non si vede mentre la digiti)."""
import csv, getpass, sys
import cripta


def leggi_csv(percorso):
    righe = []
    with open(percorso, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            try:
                kg = float(r["Weight(kg)"])
            except (KeyError, TypeError, ValueError):
                continue
            data = (r.get("Date") or "").strip().replace(".", "-")
            ora = (r.get("Time") or "").strip()[:5]
            if len(data) != 10:
                continue
            try:
                bmi = float(r.get("BMI") or "")
            except ValueError:
                bmi = None
            righe.append({"data": data, "ora": ora, "kg": round(kg, 2), "bmi": bmi, "fonte": "renpho"})
    return righe


def main():
    if len(sys.argv) < 2:
        sys.exit('Uso: python aggiungi_peso.py "percorso del CSV di Renpho"')
    nuove = leggi_csv(sys.argv[1])
    if not nuove:
        sys.exit("Nel CSV non ho trovato pesate (manca la colonna Weight(kg)?).")
    password = getpass.getpass("Password del sito: ")
    try:
        dati = cripta.carica(password)
    except Exception:
        sys.exit("Password sbagliata o dati/dati.enc mancante.")
    gia = {(r["data"], r["ora"]) for r in dati.get("peso", [])}
    aggiunte = [r for r in nuove if (r["data"], r["ora"]) not in gia]
    dati["peso"] = sorted(dati.get("peso", []) + aggiunte, key=lambda r: (r["data"], r["ora"]))
    cripta.salva(dati, password)
    controllo = cripta.carica(password)
    assert len(controllo["peso"]) == len(dati["peso"]) and len(controllo["attivita"]) == len(dati["attivita"])
    print(f"Fatto: {len(aggiunte)} pesate nuove, {len(dati['peso'])} in tutto, "
          f"dal {dati['peso'][0]['data']} al {dati['peso'][-1]['data']}. Attivita' invariate: {len(dati['attivita'])}.")


if __name__ == "__main__":
    main()
