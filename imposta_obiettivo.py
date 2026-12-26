"""Salva il peso obiettivo dentro i dati criptati del sito (dati/dati.enc) e li pubblica.
Nel repository il numero non compare mai in chiaro.

Uso:  python imposta_obiettivo.py [kg]
Ti chiede la password del sito (non si vede mentre la digiti) e, se non lo passi, il peso."""
import getpass, os, subprocess, sys
import cripta

CARTELLA = os.path.dirname(os.path.abspath(__file__))


def git(*args):
    subprocess.run(["git", "-C", CARTELLA, *args], check=True)


def main():
    try:
        kg = float((sys.argv[1] if len(sys.argv) > 1 else getpass.getpass("Peso obiettivo in kg: ")).strip().replace(",", "."))
    except ValueError:
        sys.exit("Scrivi solo un numero.")
    if not 40 <= kg <= 200:
        sys.exit("Valore fuori scala, riprova.")
    git("pull", "-q", "--rebase")  # parte dai dati piu' recenti
    for _ in range(3):
        password = getpass.getpass("Password del sito: ")
        try:
            dati = cripta.carica(password)
            break
        except Exception:
            print("Password sbagliata.")
    else:
        sys.exit("Niente e' stato cambiato.")
    prima = {k: v for k, v in dati.items() if k != "obiettivi"}
    dati["obiettivi"] = {**dati.get("obiettivi", {}), "peso_kg": kg}
    cripta.salva(dati, password)
    dopo = cripta.carica(password)
    assert dopo["obiettivi"]["peso_kg"] == kg and all(dopo[k] == v for k, v in prima.items())
    git("commit", "-q", "-m", "Dati criptati aggiornati", "--", "dati/dati.enc")
    git("push", "-q")
    print("Fatto: obiettivo salvato nei dati criptati e pubblicato. Tra un minuto lo vedi sul sito.")


if __name__ == "__main__":
    main()
