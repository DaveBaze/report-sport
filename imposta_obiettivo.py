"""Salva il peso obiettivo dentro i dati criptati del sito (dati/dati.enc): nel codice pubblico non compare mai.

Uso:  python imposta_obiettivo.py
Ti chiede il peso obiettivo e la password del sito (nessuno dei due si vede mentre lo digiti)."""
import getpass, sys
import cripta


def main():
    try:
        kg = float(getpass.getpass("Peso obiettivo in kg: ").strip().replace(",", "."))
    except ValueError:
        sys.exit("Scrivi solo un numero.")
    if not 40 <= kg <= 200:
        sys.exit("Valore fuori scala, riprova.")
    password = getpass.getpass("Password del sito: ")
    try:
        dati = cripta.carica(password)
    except Exception:
        sys.exit("Password sbagliata o dati/dati.enc mancante.")
    prima = {k: len(v) for k, v in dati.items() if isinstance(v, list)}
    dati["obiettivi"] = {**dati.get("obiettivi", {}), "peso_kg": kg}
    cripta.salva(dati, password)
    dopo = cripta.carica(password)
    assert dopo["obiettivi"]["peso_kg"] == kg and all(len(dopo[k]) == n for k, n in prima.items())
    print("Fatto: obiettivo salvato nei dati criptati, il resto e' invariato.")


if __name__ == "__main__":
    main()
