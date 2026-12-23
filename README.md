# Report corsa

Sito personale con le statistiche di corsa, pubblicato con GitHub Pages: https://davebaze.github.io/report-sport/

I dati (attività e battito) sono **criptati** in `dati/dati.enc` (AES-256-GCM, chiave ricavata dalla password con PBKDF2, 600.000 giri). Il codice è pubblico, i dati si leggono solo con la password, che si inserisce nella pagina e non viene inviata a nessuno.

## Aggiornamento

Ogni sera alle 21 (22 con l'ora legale) il workflow **Sincronizza Garmin** scarica le attività nuove dalla Garmin Personal API, le aggiunge ai dati criptati e salva il file nel repository. GitHub Pages pubblica poi il sito aggiornato.

Per forzare l'aggiornamento: scheda **Actions** → **Sincronizza Garmin** → **Run workflow** (funziona anche dall'app GitHub sul telefono).

## Secrets (Settings → Secrets and variables → Actions)

| Nome | Contenuto |
|---|---|
| `GARMIN_API_KEY` | la chiave personale di Garmin Connect |
| `SITE_PASSWORD` | la password del sito, la stessa usata con `cripta.py` |

## File

- `index.html` e `sito/`: la pagina (grafici con d3, calcoli in `sito/calcoli.js`, disegni in `sito/disegni.js`, apertura dei dati in `sito/sblocca.js`).
- `sincronizza_cloud.py`: scarica da Garmin e aggiorna `dati/dati.enc`.
- `aggiungi_corse.py`: legge i file FIT/GPX (km, tempi, battito, minuti per fascia di battito).
- `cripta.py`: cifratura; da terminale crea `dati/dati.enc` dallo storico in chiaro (che non va mai nel repository).
- `sito/misure.js`: misure inserite a mano, criptate in `dati/misure.enc`. Per salvarle dal sito serve un token GitHub con il solo permesso Contents su questo repository, che resta nel browser.

## Quando la chiave Garmin scade

Crea una nuova chiave su https://connect.garmin.com/app/settings/personalApiToken e aggiorna il secret `GARMIN_API_KEY`. Il workflow fallisce con un messaggio chiaro finché non lo fai, e GitHub ti manda un'email.

## Cambiare la password

Ricrea `dati/dati.enc` con la nuova password (decifrando con la vecchia) e aggiorna il secret `SITE_PASSWORD` nello stesso momento.
