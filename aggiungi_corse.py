"""Aggiunge a attivita.json e battiti.json le attivita' scaricate una per una
(Strava "Esporta originale" o Garmin Connect: file .fit, oppure .gpx), messe nella cartella nuove_corse.
Uso: python aggiungi_corse.py <cartella con i file> <attivita.json> <battiti.json>
Un'attivita' gia' presente (stesso giorno e stessa distanza) viene saltata.
Le funzioni si possono anche importare (le usa sincronizza_garmin.py)."""
import gzip, io, json, os, sys
from collections import defaultdict
from datetime import timedelta, timezone
import fitparse, gpxpy

SPORT = {"running": "Run", "cycling": "Ride", "swimming": "Swim", "walking": "Walk", "hiking": "Hike"}
PAUSA_MAX = 30


def fasce_battito(pts):
    fasce = defaultdict(float)
    for (t0, hr), (t1, _) in zip(pts, pts[1:]):
        dt = (t1 - t0).total_seconds()
        if 0 < dt <= PAUSA_MAX and 60 <= hr <= 230:
            fasce[hr // 5 * 5] += dt / 60
    return fasce


def fine_utc(inizio, minuti):
    """Quando e' finita l'attivita', in UTC (serve per le ore dall'ultima corsa)."""
    if inizio.tzinfo:
        inizio = inizio.astimezone(timezone.utc)
    return (inizio + timedelta(minutes=minuti or 0)).strftime("%Y-%m-%dT%H:%M:%SZ")


def da_fit(raw):
    ff = fitparse.FitFile(io.BytesIO(raw))
    s = next(m.get_values() for m in ff.get_messages("session"))
    pts = [(v["timestamp"], v["heart_rate"]) for v in (m.get_values() for m in ff.get_messages("record"))
           if v.get("heart_rate") and v.get("timestamp")]
    sport = SPORT.get(str(s.get("sport")), "Workout")
    cad = s.get("avg_running_cadence") or s.get("avg_cadence")
    return {
        "data": s["start_time"].strftime("%Y-%m-%d"), "sport": sport,
        "km": round((s.get("total_distance") or 0) / 1000, 2),
        "minuti": round((s.get("total_timer_time") or 0) / 60, 1),
        "minuti_totali": round((s.get("total_elapsed_time") or 0) / 60, 1),
        "fc_media": float(s["avg_heart_rate"]) if s.get("avg_heart_rate") else None,
        "fc_max": float(s["max_heart_rate"]) if s.get("max_heart_rate") else None,
        "dislivello_m": round(s.get("total_ascent") or 0),
        "cadenza_spm": round(cad * 2) if cad and sport == "Run" else None,  # FIT: per piede
        "fine": fine_utc(s["start_time"], (s.get("total_elapsed_time") or 0) / 60),  # nei FIT l'ora e' UTC
    }, pts


def da_gpx(raw):
    g = gpxpy.parse(raw.decode("utf-8", "replace"))
    pts = []
    for t in g.tracks:
        for seg in t.segments:
            for p in seg.points:
                for e in p.extensions:
                    for c in e.iter():
                        if c.tag.endswith("hr") and c.text and p.time:
                            pts.append((p.time, int(float(c.text))))
    mov = g.get_moving_data()
    inizio, fine = g.get_time_bounds()
    hrs = [h for _, h in pts]
    tipo = (g.tracks[0].type or "running") if g.tracks else "running"
    salita = g.get_uphill_downhill().uphill or 0
    return {
        "data": inizio.strftime("%Y-%m-%d"), "sport": SPORT.get(tipo, "Run"),
        "km": round(g.length_2d() / 1000, 2), "minuti": round(mov.moving_time / 60, 1),
        "minuti_totali": round((fine - inizio).total_seconds() / 60, 1),
        "fc_media": round(sum(hrs) / len(hrs)) if hrs else None, "fc_max": max(hrs) if hrs else None,
        "dislivello_m": round(salita), "cadenza_spm": None, "fine": fine_utc(fine, 0),
    }, pts


def aggiungi(raw, nome_file, att, bat, nome=None, id_attivita=None):
    """Aggiunge un file (bytes) ai dati. Ritorna la riga aggiunta, oppure None se gia' presente o non leggibile."""
    if nome_file.endswith(".gz"):
        raw, nome_file = gzip.decompress(raw), nome_file[:-3]
    base = os.path.splitext(os.path.basename(nome_file))[0]
    if nome_file.lower().endswith(".fit"):
        riga, pts = da_fit(raw)
    elif nome_file.lower().endswith(".gpx"):
        riga, pts = da_gpx(raw)
    else:
        return None
    if any(r["data"] == riga["data"] and abs(r["km"] - riga["km"]) < 0.3 for r in att["rows"]):
        return None
    riga = {"id": id_attivita or "file-" + base, "nome": nome or base.replace("_", " "), "scarpe": None, **riga}
    att["rows"].append(riga)
    for bpm, minuti in sorted(fasce_battito(sorted(pts, key=lambda p: p[0])).items()):
        bat["rows"].append({"id": riga["id"], "data": riga["data"], "sport": riga["sport"], "bpm": bpm, "minuti": round(minuti, 2)})
    att["rows"].sort(key=lambda r: r["data"])
    return riga


def leggi(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def scrivi(p, dati):
    with open(p, "w", encoding="utf-8") as f:
        json.dump(dati, f, ensure_ascii=False)


if __name__ == "__main__":
    cartella, f_att, f_bat = sys.argv[1:4]
    att, bat = leggi(f_att), leggi(f_bat)
    aggiunte = 0
    for nome in sorted(os.listdir(cartella)):
        with open(os.path.join(cartella, nome), "rb") as f:
            riga = aggiungi(f.read(), nome, att, bat)
        if riga:
            aggiunte += 1
            print("aggiunta:", nome, riga["data"], riga["sport"], riga["km"], "km")
        else:
            print("saltata (gia' presente o formato non letto):", nome)
    scrivi(f_att, att)
    scrivi(f_bat, bat)
    print(aggiunte, "attivita' aggiunte")
