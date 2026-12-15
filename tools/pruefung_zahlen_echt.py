"""Zahlen-Prüfung mit den ECHTEN Daten (V9.99.102, zahlen-echt-1.0): rechnet Fitness, Ermüdung, Training Status, Wochenlast, Wochenstunden, Jahresziele und die Wochen der
Zyklus-Karte aus den entschlüsselten Einheiten UNABHÄNGIG nach (Referenz aus `tools/pruefung_zahlen.py`) und vergleicht mit den reinen Modulen der Seite.

Aufruf:  SPUREN_PW=… node tools/crypt.mjs decrypt data.enc.json work/data.json
         python3 -I tools/pruefung_zahlen_echt.py work/data.json [--heute JJJJ-MM-TT]      danach:  rm work/data.json
         python3 -I tools/pruefung_zahlen_echt.py --selbsttest                              (erfundene Einheiten, ohne Passwort; läuft im Test)
Ausgabe: nur «ok» oder «FEHLER» je Prüfung, Anzahlen und Abweichungen – nie Werte, Namen oder Daten aus den Einheiten (Ausgabe darf in den Chat, nicht ins Repository).
Die Effizienz-Quelle (Blöcke oder ganze Einheiten) wird nur gemeldet, nicht bewertet. Exit-Code 1 bei Abweichungen."""
import datetime as dt
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import pruefung_zahlen as Z  # noqa: E402

SEITE = os.path.join(ROOT, "tools", "pruefung_zahlen_echt_seite.cjs")


def _node(eingabe):
    env = dict(os.environ, TZ="Europe/Zurich")
    p = subprocess.run(["node", SEITE], input=json.dumps(eingabe), capture_output=True, text=True, env=env, cwd=ROOT)
    if p.returncode:
        raise SystemExit("Seitenlogik (Node) fehlgeschlagen: " + p.stderr[-300:])
    return json.loads(p.stdout)


def pruefe(daten, heute):
    """daten = entschlüsseltes data.json (Dictionary). Gibt (anzahl_ok, anzahl_fehler) zurück und druckt eine Zeile je Prüfung."""
    acts = [dict(a) for a in daten.get("activities", []) if a.get("date")]
    for a in acts:
        a["tss"] = a.get("tss") or 0
    acts.sort(key=lambda a: (a["date"], a.get("start") or ""))
    erste, h0 = acts[0]["date"], dt.date.fromisoformat(heute)
    stichtage = [heute] + [(h0 - dt.timedelta(days=n)).isoformat() for n in (1, 8, 15, 30)]
    pmc_heute = (h0 - dt.timedelta(days=14)).isoformat()
    szenario = {"pmc": {"acts": acts, "bis": heute, "heute": [pmc_heute]}, "summen": {"acts": acts, "heute": stichtage, "daten": [heute]}, "hist": [], "kraft": [], "ringe": {"acts": acts, "heute": heute},
                "erholung": [], "zeit": [], "pace": [], "bl_zeit": [], "bl_parse": []}
    O = Z.lauf_seite(szenario)
    N = _node({"daten": daten, "heute": heute})
    erg = []

    def m(name, ok, info=""):
        erg.append(ok)
        print(("ok      " if ok else "FEHLER  ") + name + ("" if ok else f"  [{info}]"))

    print(f"Einheiten: {len(acts)} (Werte werden nicht ausgegeben)")
    L = Z.tageslast(acts)
    ref = Z.pmc_ref(L, erste, heute)
    P = O["pmc"]
    m("Fitness/Ermüdung: gleiche Tage, lückenlos", len(P) == len(ref) and all(p["date"] == q["date"] for p, q in zip(P, ref)), f"{len(P)} gegen {len(ref)} Tage")
    dmax = max(max(abs(p["ctl"] - q["ctl"]), abs(p["atl"] - q["atl"])) for p, q in zip(P, ref))
    m("Fitness (42 Tage) und Ermüdung (7 Tage) = Faltungssumme an allen Tagen", dmax < 1e-6, f"grösste Abweichung {dmax:.2e}")
    m("Last je Tag = Summe der Einheiten des Tages", all(p["last"] == L.get(p["date"], 0) for p in P))
    m("Anzeige: gerundete Fitness und Ermüdung, Form = Differenz der gerundeten Werte", all((p["fitness"], p["ermuedung"], p["form"]) == (Z.rnd_js(q["ctl"]), Z.rnd_js(q["atl"]), Z.rnd_js(q["ctl"]) - Z.rnd_js(q["atl"])) for p, q in zip(O["anzeige"], ref)))
    schlecht = 0
    for st, q in zip(O["status"], ref):
        f, e = Z.rnd_js(q["ctl"]), Z.rnd_js(q["atl"])
        w = Z.rnd_js(e / f * 100) / 100 if f >= 1 else None
        if st["wert"] != w or st["stufe"] != Z.stufe_status(w) or st["v6"] != Z.stufe_form(f - e):
            schlecht += 1
    m("Training Status (Ermüdung ÷ Fitness) und Form-Stufen an allen Tagen", schlecht == 0, f"{schlecht} Tage abweichend")
    schlecht = 0
    for w in O["wochenlast"]:
        h = w["heute"]
        m0 = dt.date.fromisoformat(Z.montag_von(h)) - dt.timedelta(weeks=11)
        for i, wk in enumerate(w["wochen"]):
            von = m0 + dt.timedelta(weeks=i)
            soll = sum(a["tss"] for a in acts if von.isoformat() <= a["date"] <= (von + dt.timedelta(days=6)).isoformat() and a["date"] <= h)
            if wk["von"] != von.isoformat() or wk["summe"] != soll:
                schlecht += 1
    m(f"Wochenlast (Trainingsumfang): 12 Wochen, Montag–Sonntag, {len(stichtage)} Stichtage", schlecht == 0, f"{schlecht} Wochen abweichend")
    schlecht = 0
    for w in O["woche6"]:
        mo = dt.date.fromisoformat(Z.montag_von(w["heute"]))
        tw = [(mo + dt.timedelta(days=i)).isoformat() for i in range(7)]
        soll = sum((a["mv"] if a.get("mv") is not None else a.get("dur") or 0) for a in acts if a["date"] in tw and a["sport"] in ("schwimm", "rad", "lauf"))
        if w["tage"] != tw or w["s_ist"] != soll:
            schlecht += 1
    m(f"Wochenstunden (Schwimmen + Rad + Laufen, Bewegungszeit), {len(stichtage)} Stichtage", schlecht == 0, f"{schlecht} Wochen abweichend")
    schlecht = 0
    for j in O["jahre"]:
        h = j["heute"]
        Y = int(h[:4])
        vor = f"{Y - 1}-{h[5:]}" if h[5:] != "02-29" else f"{Y - 1}-02-28"
        zeit = lambda a: (a["mv"] if a.get("mv") is not None else a.get("dur") or 0) / 3600
        sh = sum(zeit(a) for a in acts if f"{Y}-01-01" <= a["date"] <= h)
        sv = sum(zeit(a) for a in acts if f"{Y - 1}-01-01" <= a["date"] <= vor)
        z = [x for x in j["ziele"] if x["key"] == "h"][0]
        if not (Z.nahe(z["wert"], sh) and Z.nahe(z["vorher"], sv)):
            schlecht += 1
    m("Jahresziele (Stunden seit 1. Januar und gleiches Datum im Vorjahr)", schlecht == 0, f"{schlecht} Stichtage abweichend")
    # Zyklus-Karte (Plan-Übersicht): Stunden und Training Load je Woche, Schwimmen + Rad + Laufen
    ref_w = {}
    for a in acts:
        if a["sport"] not in ("schwimm", "rad", "lauf") or not a["date"] <= heute:
            continue
        x = dt.date.fromisoformat(a["date"])
        w = ref_w.setdefault((x - dt.timedelta(days=x.weekday())).isoformat(), [0.0, 0.0])
        w[0] += (a["mv"] if isinstance(a.get("mv"), (int, float)) else a["dur"] if isinstance(a.get("dur"), (int, float)) else 0) / 3600
        w[1] += a["tss"] if isinstance(a.get("tss"), (int, float)) else 0
    seite_w = N["wochen"]
    schlecht = sum(1 for k in set(ref_w) | set(seite_w) if k not in ref_w or k not in seite_w or abs(seite_w[k][0] - ref_w[k][0]) > 1e-6 or abs(seite_w[k][1] - ref_w[k][1]) > 1e-6)
    m(f"Zyklus-Karte: Stunden und Training Load je Woche ({len(ref_w)} Wochen)", schlecht == 0, f"{schlecht} Wochen abweichend")
    q = N["effizienz"]
    print(f"Hinweis (nur gemeldet): Effizienz-Quelle Rad drinnen {q['quelle']['rad']['drinnen']}, Rad draussen {q['quelle']['rad']['draussen']}, Laufen {q['quelle']['lauf']}; Einheiten mit Block: Rad {q['rad_bloecke']} von {q['rad']}, Laufen {q['lauf_bloecke']} von {q['lauf']}")
    ok = sum(1 for x in erg if x)
    print(f"ZAHLEN-PRÜFUNG (echte Daten): {'bestanden' if ok == len(erg) else 'FEHLER'} ({ok} von {len(erg)})")
    return ok, len(erg) - ok


def main():
    a = sys.argv[1:]
    heute = a[a.index("--heute") + 1] if "--heute" in a else dt.date.today().isoformat()
    if "--selbsttest" in a:
        daten = {"activities": Z.baue_aktivitaeten()}
        heute = "2026-12-13"
    else:
        pfade = [x for x in a if not x.startswith("--") and x != heute]
        if not pfade:
            raise SystemExit("Aufruf: python3 -I tools/pruefung_zahlen_echt.py work/data.json [--heute JJJJ-MM-TT]  oder  --selbsttest")
        with open(pfade[0], encoding="utf-8") as f:
            daten = json.load(f)
    ok, schlecht = pruefe(daten, heute)
    sys.exit(1 if schlecht else 0)


if __name__ == "__main__":
    main()
