"""Abnahmetests V5 für die Python-Werkzeuge – nur synthetische, frei erfundene Werte.

  python3 -I tests/test_tools.py
"""
import copy
import datetime as dt_mod
import json
import os
import re
import subprocess
import sys
import tempfile
import zoneinfo as zoneinfo_mod

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import merge_daily  # noqa: E402
import migrate_v5  # noqa: E402
import schwellen  # noqa: E402

FAILS = []


def check(name, cond, info=""):
    print(("ok   " if cond else "FAIL ") + name + (f"  ({info})" if info and not cond else ""))
    if not cond:
        FAILS.append(name)


def curve(xs, f):
    return [round(f(x), 2) for x in xs]


# --- Schwellen: synthetischer ausbelasteter Radtest, nicht ausbelasteter Test, Lauftest ---
XS = list(range(100, 361, 20))
LA = curve(XS, lambda x: 0.9 + 0.00000035 * max(0, x - 140) ** 3.1)
m = schwellen.methods(XS, LA, True)
check("Schwellen: alle Methoden bei Ausbelastung", all(m[k] is not None for k in ("somc", "basis05", "loglog", "dickhuth", "moddmax", "dmax")), m)
check("Schwellen: LT1 vor LT2", m["basis05"] < m["dickhuth"] < XS[-1], m)
m2 = schwellen.methods(XS[:8], LA[:8], False)
check("Schwellen: ohne Ausbelastung kein Dmax", m2["moddmax"] is None and m2["dmax"] is None, m2)
check("Schwellen: keine Extrapolation über die letzte Stufe", all(v is None or v <= XS[7] for v in m2.values()), m2)
flat = schwellen.methods([8, 9, 10, 11, 12], [1.1, 1.1, 1.2, 1.3, 1.6], False)
check("Schwellen: Kurve erreicht Dickhuth-Ziel nicht → None", flat["dickhuth"] is None and flat["fix4"] is None, flat)


def demo_data(n=11):
    rows = [{"stufe": i + 1, "x": x, "la": la, "hf": 110 + i * 6, "quelle": {"blatt": "Demo", "x": f"C{9 + i}"}} for i, (x, la) in enumerate(zip(XS[:n], LA[:n]))]
    return {"activities": [{"id": "a1", "date": "2026-01-10", "sport": "rad"}],
            "laktat_vorschau": [{"id": "demo-test", "status": "vorschau", "art": "stufentest", "sport": "rad", "datum": "2026-01-10",
                                 "zeilen": rows, "hinweise": [], "aktivitaet": "a1", "datei": "demo.xlsx"}],
            "stufen": [{"id": "a1", "start": 100, "schritt": 20, "stufe_s": 300}], "lactate": []}


S = schwellen.rechne(demo_data())
t = S["tests"][0]
check("Schwellen: 2/4 mmol nie als LT", t["methoden"]["fix2"]["gueltig"] is False and "fix4" not in t["lt2"]["methoden"])
check("Schwellen: LT2 ohne Ausbelastung nur Dickhuth, Status vorläufig", t["lt2"]["methoden"] == ["dickhuth"] and t["lt2"]["status"] == "vorläufig", t["lt2"])
check("Schwellen: Unsicherheitsband vorhanden", t["methoden"]["basis05"]["band80"] is not None)
t10 = schwellen.rechne(demo_data(10))["tests"][0]
check("Schwellen: Test ohne gültige LT2 → null und «nicht bestimmbar»", t10["lt2"]["status"] == "nicht bestimmbar" and t10["lt2"]["lo"] is None, t10["lt2"])
check("Schwellen: Protokoll erkannt", t["protokoll"] == "rad-stufen-120-20-5" or t["protokoll"] in ("unbekannt",), t["protokoll"])

# --- Datenmodell: Migration wiederholbar, IDs bleiben, Rückweg ---
with tempfile.TemporaryDirectory() as tmp:
    p = os.path.join(tmp, "data.json")
    json.dump(demo_data(), open(p, "w"))
    os.makedirs(os.path.join(tmp, "work"), exist_ok=True)
    json.dump([{"id": "demo-zonen", "name": "Beispielzonen", "status": "aktiv", "gueltig_ab": "2026-01-01", "skalen": []}], open(os.path.join(tmp, "work", "zonen-start.json"), "w"))
    cwd = os.getcwd()
    os.chdir(tmp)
    try:
        sys.argv = ["migrate_v5.py", p]
        migrate_v5.main()
        D1 = json.load(open(p))
        migrate_v5.main()
        D2 = json.load(open(p))
        check("Migration: Listen und Zonenprofil angelegt", all(k in D1 for k in ("koppel", "fueling", "befinden", "zonen", "schwellen")))
        check("Migration: zweiter Lauf ändert nichts Wesentliches", len(D2["zonen"]) == 1 and D1["activities"] == D2["activities"])
        backups = sorted(os.listdir(os.path.join(tmp, "work", "backup")))
        sys.argv = ["migrate_v5.py", p, "--rollback", os.path.join(tmp, "work", "backup", backups[0])]
        migrate_v5.main()
        check("Migration: Rückweg stellt den Stand davor her", "schema" not in json.load(open(p)))
    finally:
        os.chdir(cwd)

# --- Nacht-/Eingaben-Import: Fueling ohne Doppel, Korrektur mit Audit, B1 ---
D = demo_data()
migrate_v5.migrate(D)
fu = {"id": "f1", "activity_id": "a1", "date": "2026-01-10", "sport": "rad", "status": "protokolliert",
      "events": [{"id": "e1", "t_min": 30, "kh_g": 40, "anteil": 0.5}]}
merge_daily.v5_merge(D, {"fueling_add": [fu]})
merge_daily.v5_merge(D, {"fueling_add": [fu]})
check("Fueling: zweiter Import ohne Doppel", len(D["fueling"]) == 1)
fu2 = copy.deepcopy(fu)
fu2["events"][0]["anteil"] = 0.75
merge_daily.v5_merge(D, {"fueling_add": [fu2]})
check("Fueling: spätere Korrektur ersetzt, alte Fassung im Audit", D["fueling"][0]["events"][0]["anteil"] == 0.75 and any(a.get("was") == "fueling ersetzt" for a in D["audit"]))
cs = {"id": "css-1", "datum": "2026-01-12", "t400": 540, "t200": 260, "becken": 25, "validiert": True, "quelle": "von Hand gestoppt"}
merge_daily.v5_merge(D, {"css_add": [cs]})
cs2 = dict(cs, t200=262, korrigiert="2026-01-13T08:00:00")
merge_daily.v5_merge(D, {"css_add": [cs2]})
check("A06: CSS-Test von Hand gespeichert, Korrektur ersetzt, alte Zeiten im Audit",
      len(D["css_tests"]) == 1 and D["css_tests"][0]["t200"] == 262 and any(a.get("was") == "css_tests ersetzt" and a.get("alt", {}).get("t200") == 260 for a in D["audit"]),
      [a.get("was") for a in D["audit"]])
merge_daily.v5_merge(D, {"fehler_add": [{"id": "fb-1", "datum": "2026-01-12", "kategorie": "ellbogen", "beobachtung": "Ellbogen fällt ab", "status": "offen"}]})
check("Fehlerboard: Eintrag übernommen", D["fehlerboard"][0]["status"] == "offen")
merge_daily.v5_merge(D, {"fueling_quellen": {"datum": "2026-01-12", "v": "fueling-quellen-1.0", "befunde": ["FIT: keine Nachricht mit Mengen"]}})
check("A15: geprüfte Fueling-Quellen gespeichert, ohne Fueling-Einträge zu erzeugen", D["fueling_quellen"]["befunde"] and not any(f.get("quelle") == "Garmin" for f in D.get("fueling", [])))
merge_daily.v5_merge(D, {"befinden_add": [{"date": "2026-01-11", "muede": 4}], "koppel_set": [{"bike": "b", "run": "r", "status": "getrennt"}]})
check("Befinden und Koppel-Entscheid gespeichert", D["befinden"][0]["muede"] == 4 and D["koppel"][0]["status"] == "getrennt")
merge_daily.v5_merge(D, {"zonen_add": [{"id": "z-neu", "gueltig_ab": "2026-02-01", "skalen": []}]})
check("Zonen: ohne Freigabe nicht übernommen", not any(z["id"] == "z-neu" for z in D["zonen"]))
# V9.99.5 rennen-erfassen-1.0: Rennen von der Seite (erfundene Werte)
_aid = str(D["activities"][0]["id"])
_rn = {"id": "demo-rennen-1", "name": "Demo-Rennen", "datum": "2026-01-12", "sport": "lauf", "aktivitaeten": [_aid]}
_m = merge_daily.v5_merge(D, {"rennen_add": [_rn]})
check("Rennen: gültiges Rennen übernommen", any(r["id"] == "demo-rennen-1" for r in D.get("rennen_ergebnisse", [])), str(_m))
merge_daily.v5_merge(D, {"rennen_add": [dict(_rn, name="Demo-Rennen neu")]})
check("Rennen: gleiche Kennung ersetzt, nichts doppelt, alte Fassung im Audit", [r["name"] for r in D["rennen_ergebnisse"]] == ["Demo-Rennen neu"] and any(a.get("was") == "Rennen ersetzt" for a in D["audit"]))
merge_daily.v5_merge(D, {"rennen_add": [dict(_rn, id="schlecht-1", aktivitaeten=["gibt-es-nicht"]), dict(_rn, id="Schlecht 2"), dict(_rn, id="schlecht-3", sport="ski"), dict(_rn, id="schlecht-4", datum="12.1.2026")]})
check("Rennen: unbekannte Aktivität, falsche Kennung, Sportart oder Datum werden abgelehnt", len(D["rennen_ergebnisse"]) == 1)
merge_daily.v5_merge(D, {"rennen_entfernt": ["demo-rennen-1", "gibt-es-nicht"]})
check("Rennen: entfernt (mit Audit), Unbekanntes stört nicht", D["rennen_ergebnisse"] == [] and any(a.get("was") == "Rennen entfernt" for a in D["audit"]))
# V6.4 modell-1.0: Trainingsmodell von der Seite (ersetzt mit Audit, unbekanntes Modell oder kein Datum abgelehnt)
_m1 = {"id": "modell", "modell": "kombiniert", "wechsel": "2027-02-01", "v": "modell-1.0", "geaendert": "2026-11-13T10:00:00Z"}
merge_daily.v5_merge(D, {"modell_add": [_m1]})
check("V6.4 Trainingsmodell übernommen", D.get("plan_modell") == [_m1], json.dumps(D.get("plan_modell")))
merge_daily.v5_merge(D, {"modell_add": [dict(_m1, modell="pyramidal", geaendert="2026-11-14T10:00:00Z")]})
check("V6.4 Trainingsmodell ersetzt, alte Wahl im Audit", D["plan_modell"][0]["modell"] == "pyramidal" and len(D["plan_modell"]) == 1
      and any(a.get("was") == "Trainingsmodell ersetzt" and a.get("alt", {}).get("modell") == "kombiniert" for a in D["audit"]))
merge_daily.v5_merge(D, {"modell_add": [dict(_m1, modell="erfunden"), dict(_m1, wechsel="Februar"), dict(_m1, id="anders")]})
check("V6.4 Trainingsmodell: unbekannt, ohne Datum oder fremde ID abgelehnt", D["plan_modell"][0]["modell"] == "pyramidal" and len(D["plan_modell"]) == 1)
# V6.4.2 intensitaet-1.0: Intensität je Sportart im selben Eintrag (nur bekannte Sportarten und Stufen)
_m2 = dict(_m1, modell="kombiniert", intensitaet={"schwimm": "schwelle", "rad": "alles", "lauf": "locker"}, vi="intensitaet-1.0", geaendert="2026-11-15T10:00:00Z")
merge_daily.v5_merge(D, {"modell_add": [_m2]})
check("V6.4.2 Intensität je Sportart übernommen", D["plan_modell"][0].get("intensitaet") == {"schwimm": "schwelle", "rad": "alles", "lauf": "locker"})
merge_daily.v5_merge(D, {"modell_add": [dict(_m2, intensitaet={"rad": "maximal"}), dict(_m2, intensitaet={"kraft": "alles"}), dict(_m2, intensitaet="alles")]})
check("V6.4.2 Intensität: unbekannte Stufe, Sportart oder Form abgelehnt", D["plan_modell"][0].get("intensitaet", {}).get("lauf") == "locker" and len(D["plan_modell"]) == 1)
check("V6.4.2 Intensität: Prüfung nennt den Grund", merge_daily.modell_pruefen(dict(_m2, intensitaet={"rad": "maximal"})) == "unbekannte Intensität 'maximal' (rad)")
# V8.5 automatisch-1.0: «Automatisch» ist ein gültiges Modell (mit Wechsel wie «kombiniert»); Liste wie V64.MODELLE in js/v64.js
_js_modelle = re.findall(r"^    ([a-z]+): \{ name: ", open(os.path.join(ROOT, "js", "v64.js"), encoding="utf-8").read(), re.M)
check("V8.5 Modell «Automatisch» angenommen; Modelle wie in js/v64.js", merge_daily.modell_pruefen(dict(_m1, modell="automatisch")) is None
      and sorted(_js_modelle) == sorted(merge_daily.MODELLE), json.dumps(_js_modelle))
check("Trainingsmodell (Audit V6.4 B22): Wechsel nur als JJJJ-MM-TT – andere ISO-Formen abgelehnt",
      [merge_daily.modell_pruefen(dict(_m1, wechsel=w)) for w in ("20270315", "2027-W11-1", "2027-02-01")] == ["Wechsel ist kein Datum", "Wechsel ist kein Datum", None])
merge_daily.v5_merge(D, {"laktat_bestaetigt": ["demo-test"]})
check("B1: Vorschau nach Bestätigung als Laktatmessung", len(D["lactate"]) == 1 and D["lactate"][0]["stages"][0]["quelle"] and D["laktat_vorschau"][0]["status"] == "übernommen")
S2 = schwellen.rechne(D)
check("B1: Schwellen rechnen danach mit bestätigten Werten", S2["tests"][0]["datenstatus"] == "bestätigt", S2["tests"][0]["datenstatus"])
merge_daily.v5_merge(D, {"laktat_bestaetigt": ["demo-test"]})
check("B1: zweite Bestätigung ohne Doppel", len(D["lactate"]) == 1)

# --- Kalibrierung Routenplaner (kalibrierung-1.0) – synthetische Sekundenreihen ---
import numpy as np  # noqa: E402
import kalibrierung as KAL  # noqa: E402

rng = np.random.default_rng(7)


def fake_ride(watts, hr0=120.0, n=3600, hr_per_w=0.25):
    t = np.arange(n, dtype=float)
    pw = np.array([watts(i) for i in range(n)], float) + rng.normal(0, 8, n)
    hr = hr0 + hr_per_w * pw + np.minimum(t, 300) / 300 * 2
    return {"t": t, "pw": pw, "hr": hr, "spd": np.full(n, 9.0), "dist": t * 9.0, "alt": np.full(n, 500.0)}


steady = KAL.bike_blocks(fake_ride(lambda i: 200))
check("Kalibrierung: konstante Fahrt ergibt 10-min-Blöcke", len(steady) >= 4 and all(abs(b["w"] - 200) < 5 for b in steady), steady[:2])
inter = KAL.bike_blocks(fake_ride(lambda i: 300 if (i // 60) % 2 else 120))
check("Kalibrierung: Intervalle (1 min hart/locker) ergeben keine Blöcke", len(inter) == 0, len(inter))
items = []
for k in range(40):
    w = 150 + 3 * k
    items.append({"act": f"a{k}", "date": f"2026-{1 + k // 4:02d}-{1 + k % 4 * 7:02d}", "hr": (w + 60) / 1.75 + rng.normal(0, 2), "w": w})
rep = KAL.regress_report(items, "hr", "w", 20, 5, "W")
check("Kalibrierung: linearer Zusammenhang erkannt, Hold-out-Fehler klein", rep["ok"] and rep["mae"] < rep["mae_konstant"] and abs(rep["b"] - 1.75) < 0.2, {k: rep.get(k) for k in ("ok", "mae", "b")})
check("Kalibrierung: Hold-out sind die jüngsten Einheiten", rep["hold_out"]["von"] >= max(i["date"] for i in items[:30]), rep["hold_out"])
noise = [{"act": f"n{k}", "date": f"2026-{1 + k // 4:02d}-{1 + k % 4 * 7:02d}", "hr": float(rng.uniform(120, 170)), "w": float(rng.uniform(150, 250))} for k in range(40)]
check("Kalibrierung: reines Rauschen wird nicht als Modell freigegeben", not KAL.regress_report(noise, "hr", "w", 20, 5, "W")["ok"])
few = KAL.regress_report(items[:6], "hr", "w", 20, 5, "W")
check("Kalibrierung: zu wenige Blöcke → nicht ok mit Grund", not few["ok"] and "wenige" in few["grund"], few)
n = 2400
t = np.arange(n, dtype=float)
flat_run = {"t": t, "hr": np.full(n, 150.0), "dist": t * 3.0, "alt": np.full(n, 600.0), "spd": np.full(n, 3.0), "pw": np.full(n, np.nan)}
hill_run = dict(flat_run, alt=600 + t * 3.0 * 0.06)
check("Kalibrierung: flacher gleichmässiger Lauf ergibt Blöcke", len(KAL.run_blocks(flat_run)) >= 3)
check("Kalibrierung: Lauf mit 6 % Steigung ergibt keine Flachblöcke", len(KAL.run_blocks(hill_run)) == 0)
up, dn = KAL.climb_blocks({"t": t, "hr": np.full(n, 140.0), "dist": t * 0.8, "alt": 1500 + t * 0.8 * 0.15, "spd": np.full(n, 0.8), "pw": np.full(n, np.nan)}, 0.08)
check("Kalibrierung: Aufstieg 15 % mit 0,8 m/s ≈ 432 Hm/h", up and abs(up[0]["vam"] - 432) < 5, up[:1])
# gleiche Physik wie im Browser (js/formkurve.js + js/route.js)
js = "const FK=require('./js/formkurve.js');const r=[];for(const [P,g] of [[200,0],[250,0.08],[0,-0.06],[180,-0.03]])" \
     "r.push(FK.speedFromPower(P,{m:83,cda:0.3,crr:0.004,grade:g,rho:FK.rho(15,500),wind:0,eta:0.976,vmax:60/3.6}));console.log(JSON.stringify(r))"
jsv = json.loads(subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, text=True).stdout)
pyv = [KAL.speed_from_power(P, g, 83, 0.3, 0.004, KAL.rho(15, 500), 60 / 3.6) for P, g in [(200, 0), (250, 0.08), (0, -0.06), (180, -0.03)]]
check("Kalibrierung: Physik in Python = Physik im Browser", all(abs(a - b) < 0.01 for a, b in zip(jsv, pyv)), (jsv, pyv))
jsm = json.loads(subprocess.run(["node", "-e", "const RT=require('./js/route.js');console.log(JSON.stringify([-0.2,0,0.1,0.3].map(RT.minetti)))"], cwd=ROOT, capture_output=True, text=True).stdout)
check("Kalibrierung: Minetti in Python = im Browser", all(abs(a - KAL.minetti(g)) < 1e-9 for a, g in zip(jsm, [-0.2, 0, 0.1, 0.3])))

# --- Bestleistungen Laufen (best-1.0) – synthetisch ---
import bestleistungen as BL  # noqa: E402
tt = np.arange(0, 1200.0)
vv = np.where((tt >= 300) & (tt < 500), 5.0, 3.0)
dd = np.concatenate([[0.0], np.cumsum(vv[1:])])
check("Bestleistung: schnellster 1-km-Abschnitt gefunden", abs(BL.best_for(tt, dd, 1000) - 200.0) < 0.6, BL.best_for(tt, dd, 1000))
dj = dd.copy(); dj[800:] += 400                       # GPS-Sprung um 400 m
check("Bestleistung: Abschnitt mit GPS-Sprung wird nicht gewertet", abs(BL.best_for(tt, dj, 1000) - 200.0) < 0.6, BL.best_for(tt, dj, 1000))
check("Bestleistung: zu kurze Strecke → keine Zeit", BL.best_for(tt[:100], dd[:100], 1000) is None)

# --- Meine Entwicklung: gleichmässige Blöcke (eb-1.0) – synthetische Sessions ---
import kennzahlen as KZ  # noqa: E402
import series as SER  # noqa: E402


def sess(sport, n, pw=None, hr=None, spd=None, alt=None):
    S = SER.Session()
    S.sport, S.start, S.elapsed, S.timer = sport, 1_700_000_000, n, n
    S.ts = [S.start + i for i in range(n)]
    S.pw = [pw(i) if pw else None for i in range(n)]
    S.hr = [hr(i) if hr else None for i in range(n)]
    S.spd = [spd(i) if spd else None for i in range(n)]
    d, S.dist = 0.0, []
    for i in range(n):
        d += S.spd[i] or 0.0
        S.dist.append(d)
    S.alt = [alt(i) if alt else 500.0 for i in range(n)]
    S.cad, S.temp, S.target = [90] * n, [18] * n, [None] * n
    return S


r = rng
ride = sess(2, 3600, pw=lambda i: 140 if i < 600 else 200 + float(r.normal(0, 6)), hr=lambda i: 120 if i < 600 else 142 + (i - 600) / 3000 * 2)
eb = KZ.bloecke(ride)
check("Blöcke: 50 min bei 200 W ab Minute 10 → Blöcke mit Ø Leistung und Puls", eb and eb["art"] == "rad200" and eb["n"] >= 4 and abs(eb["w"] - 200) < 3 and 141 < eb["hr"] < 145, eb)
check("Blöcke: Aufwärmen (erste 10 min) zählt nie", eb and min(eb["s0"]) >= 600, eb and eb["s0"])
inter = sess(2, 3600, pw=lambda i: 320 if (i // 60) % 2 else 80, hr=lambda i: 150)
check("Blöcke: Intervalle (Ø 200 W, aber 1 min hart/locker) → kein Block", KZ.bloecke(inter) is None, KZ.bloecke(inter))
low = sess(2, 3600, pw=lambda i: 170 + float(r.normal(0, 5)), hr=lambda i: 135)
check("Blöcke: gleichmässig, aber 170 W (ausserhalb 190–210 W) → kein Block", KZ.bloecke(low) is None)
nohr = sess(2, 3600, pw=lambda i: 200)
check("Blöcke: ohne Puls → nichts (kein Schätzen)", KZ.bloecke(nohr) is None)
run_flat = sess(1, 2700, hr=lambda i: 150, spd=lambda i: 1000 / 330)
run_hill = sess(1, 2700, hr=lambda i: 150, spd=lambda i: 1000 / 330, alt=lambda i: 500 + i * (1000 / 330) * 0.05)
ef = KZ.bloecke(run_flat)
check("Blöcke: flacher Lauf 5:30/km → Block mit Pace 330 s/km", ef and ef["art"] == "lauf330" and abs(ef["pace"] - 330) < 2 and ef["hr"] == 150, ef)
check("Blöcke: Lauf mit 5 % Steigung → kein Flachblock", KZ.bloecke(run_hill) is None)
fast = sess(1, 2700, hr=lambda i: 160, spd=lambda i: 1000 / 290)
check("Blöcke: Lauf 4:50/km (ausserhalb 5:20–5:40) → kein Block", KZ.bloecke(fast) is None)

# --- Repo-Schutz: keine entschlüsselten Daten, keine Schlüssel im Repo ---
tracked = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True).stdout.split()
check("Repo: data.json und work/ nicht versioniert", "data.json" not in tracked and not any(f.startswith("work/") for f in tracked))
TOKEN_PATTERNS = ["gh" + "p_", "github" + "_pat_", "sk" + "-ant-", "AK" + "IA"]     # zusammengesetzt, damit diese Datei sich nicht selbst meldet
pw_path = "/home/claude/.spuren_pw"
if os.path.exists(pw_path):
    pw = open(pw_path).read().strip()
    leak = [f for f in tracked if os.path.isfile(os.path.join(ROOT, f)) and pw in open(os.path.join(ROOT, f), errors="ignore").read()]
    check("Repo: Passwort in keiner Datei", not leak, leak)
import re as _re  # noqa: E402
# V5.9.3: echte Schlüssel-Formen statt nur Präfixe (die Seite nennt «github_pat_» als Hinweis für die Eingabe des eigenen Schlüssels)
_TOKEN_RE = [_re.compile(TOKEN_PATTERNS[0] + r"[A-Za-z0-9]{30,}"), _re.compile(TOKEN_PATTERNS[1] + r"[A-Za-z0-9_]{40,}"),
             _re.compile(TOKEN_PATTERNS[2] + r"[A-Za-z0-9_-]{20,}"), _re.compile(TOKEN_PATTERNS[3] + r"[0-9A-Z]{16}")]
_tok = [f for f in tracked if f.endswith((".js", ".html", ".md", ".py", ".mjs", ".json", ".txt")) and os.path.isfile(os.path.join(ROOT, f))
        and any(r.search(open(os.path.join(ROOT, f), errors="ignore").read()) for r in _TOKEN_RE)]
check("Repo: keine Schlüssel (Token) in Dateien", not _tok, _tok)
check("Token-Prüfung erkennt einen Schlüssel", any(r.search("x " + TOKEN_PATTERNS[1] + "A" * 60) for r in _TOKEN_RE) and not any(r.search('placeholder="' + TOKEN_PATTERNS[1] + '…"') for r in _TOKEN_RE))

# --- V5.6 tools/serien.py: Raster, Workout-Abgleich, Ermüdungsresistenz (synthetisch) ---
import series as _series  # noqa: E402
import serien  # noqa: E402
S6 = _series.Session(); S6.sport, S6.start = 2, 1700000000
for i in range(4 * 3600):
    blk = (i // 600) % 2
    S6.ts.append(1700000000 + i); S6.pw.append(200 if blk == 0 else 250); S6.hr.append(130 + 5 * i / 3600 + (10 if blk else 0))
    S6.cad.append(90); S6.spd.append(9.0); S6.dist.append(9.0 * i); S6.alt.append(500.0); S6.temp.append(None); S6.target.append(None)
R6 = serien.raster(S6, 2)
check("Serie: 2-s-Raster ohne Lücke, Mittelwerte", R6["seg"] == [[0, 7200]] and R6["w"][0] == 200 and R6["v"][0] == 900 and "tw" not in R6, str(R6["seg"]))
S6b = _series.Session(); S6b.sport, S6b.start = 5, 1700000000
for i in range(120):
    S6b.ts.append(1700000000 + i); S6b.hr.append(120); S6b.pw.append(None); S6b.cad.append(None); S6b.spd.append(None); S6b.dist.append(None); S6b.alt.append(None); S6b.temp.append(None); S6b.target.append(None)
R6b = serien.raster(S6b, 2)
check("Serie ohne Tempo: Formatversion unter ver, kein Feld v (v ist der Tempokanal)", R6b.get("ver") == "serie-1.0" and "v" not in R6b and len(R6b["hr"]) == 60, str({k: R6b[k] for k in R6b if k != "hr"}))
F6 = serien.ermuedung(S6, "rad", 4 * 3600)
fr_b = [b for b in F6["bl"] if b[1] == 200]
check("Ermüdungsresistenz: Blöcke bei 200 W früh und spät mit Startminute und Puls", fr_b and fr_b[0][0] < 90 and fr_b[-1][0] >= 150 and fr_b[-1][2] > fr_b[0][2], str(fr_b[:2]))
# 10 min 200 W / 10 min 250 W im Wechsel → jede 20-min-Spanne 225 W; nach 4 h bleibt keine 20-min-Spanne (Fahrt dauert 4 h)
check("Ermüdungsresistenz: beste 20 min ab 0/2/3/4/5 h", F6["p20"] == [225, 225, 225, None, None], str(F6["p20"]))
steps = [{"i": 0, "typ": "einlaufen", "dauer": "zeit", "s": 600}, {"i": 1, "typ": "aktiv", "dauer": "zeit", "s": 300}, {"i": 2, "typ": "erholung", "dauer": "zeit", "s": 120},
         {"i": 3, "dauer": "wiederholen", "ab": 1, "mal": 3}, {"i": 4, "typ": "auslaufen", "dauer": "zeit", "s": 300}]
check("Plan: Gesamtdauer mit Wiederholungen (600 + 3 × 420 + 300)", serien.plan_gesamt(steps) == 2160, str(serien.plan_gesamt(steps)))
swim = [{"i": 0, "typ": "einlaufen", "dauer": "distanz", "m": 200}, {"i": 1, "typ": "aktiv", "dauer": "distanz", "m": 50}, {"i": 2, "typ": "pause", "dauer": "zeit", "s": 15},
        {"i": 3, "dauer": "wiederholen", "ab": 1, "mal": 4}, {"i": 4, "typ": "auslaufen", "dauer": "offen"}]
check("Plan: Schwimm-Workout nach Distanz – Plandauer unbekannt statt Teilsumme, Distanz 200 + 4 × 50 m",
      serien.plan_gesamt(swim) is None and serien.plan_distanz(swim) == 400, f"{serien.plan_gesamt(swim)} {serien.plan_distanz(swim)}")
FE = 631065600
W6 = {"name": "Test", "geraet": {"ftp": 200}, "steps": [{"i": 0, "typ": "aktiv", "ziel": "leistung", "lo": 190, "hi": 260, "einheit": "W?", "s": 1200}],
      "laps": [(1700000000 - FE, 1700000000 - FE + 1200, 1200000, 0)]}
A6 = serien.abgleich(S6, W6)
check("Plan: Enduco-Watt ohne Versatz als Watt gelesen (passt zur gefahrenen Leistung)", A6["schritte"][0]["einheit"] == "W" and A6["schritte"][0]["lo"] == 190 and "Watt gelesen" in A6["schritte"][0]["bezug"], str(A6["schritte"][0]))
check("Plan: Zeit im Zielbereich (10-s-Mittel) nur aus vorhandenen Werten", A6["im_ziel"] == 100, str(A6["im_ziel"]))
_tmp = tempfile.mkdtemp()
json.dump({"messages": [{"global_message_number": 26, "fields": [{"definition_number": 8, "raw_value": "Fatmax"}]},
                        {"global_message_number": 27, "fields": [{"definition_number": 254, "raw_value": 0}, {"definition_number": 1, "raw_value": 0}, {"definition_number": 2, "raw_value": 370000},
                                                                 {"definition_number": 3, "raw_value": 0}, {"definition_number": 5, "raw_value": 1904}, {"definition_number": 6, "raw_value": 2899}, {"definition_number": 7, "raw_value": 2}]}]},
          open(os.path.join(_tmp, "m.json"), "w"))
WG = serien.workout_garmin(os.path.join(_tmp, "m.json"))
check("Plan aus der Garmin-Verbindung: gleiche Rohwerte wie FIT (Tempo m/s, Dauer s)", WG["name"] == "Fatmax" and WG["steps"][0]["lo"] == 1.904 and WG["steps"][0]["s"] == 370.0, str(WG["steps"][0]))
# Uhr schreibt in jede Runde den Aktivitätsstart als Zeitstempel → Ende aus Start + verstrichener Zeit (sonst leeres Fenster, kein Abgleich)
RL = [serien._runde({2: 1000, 253: 1000, 7: 332000, 8: 300000, 71: 0}), serien._runde({2: 1332, 253: 1000, 7: None, 8: 316000, 71: 1}),
      serien._runde({2: 2000, 253: 2500, 7: 400000, 8: 400000, 71: 2}), serien._runde({2: 3000, 71: 3})]
check("Plan: Rundenende bei falschem Zeitstempel aus verstrichener Zeit bzw. Timer, gültiger Zeitstempel bleibt", RL == [(1000, 1332, 300000, 0), (1332, 1648, 316000, 1), (2000, 2500, 400000, 2), (3000, None, None, 3)], str(RL))
W7 = {"name": "Lauf", "geraet": {}, "steps": [{"i": 0, "typ": "aktiv", "ziel": "tempo", "lo": 8.5, "hi": 9.5, "einheit": "m/s", "s": 1200}],
      "laps": [serien._runde({2: 1700000000 - FE, 253: 1700000000 - FE, 7: 1200000, 8: 1200000, 71: 0})]}
A7 = serien.abgleich(S6, W7)
check("Plan: Lauf-Workout mit Tempoziel trotz falschem Runden-Zeitstempel abgeglichen", A7 and A7["schritte"][0]["im_ziel"] == 100 and A7["schritte"][0]["ist_s"] == 1200, str(A7 and A7["schritte"]))
merge_daily.v5_merge(D, {"rpe_add": [{"id": "a1", "act": "a1", "datum": "2026-01-10", "rpe": 6}], "laktat_punkte_add": [{"id": "lp-a1-600", "act": "a1", "t": 600, "la": 1.8, "status": "vorschau"}]})
check("Eingaben V5.6: RPE und Laktatpunkte gespeichert (Laktat bleibt Vorschau)", D["rpe"][0]["rpe"] == 6 and D["laktat_punkte"][0]["status"] == "vorschau")

# ---------- V5.7 Smart Training Routes: Eingaben, Nacht-Update ----------
merge_daily.v5_merge(D, {"startorte": [{"id": "o1", "name": "Zuhause", "lon": 9.5, "lat": 46.8}], "trainingsrouten_add": [{"id": "tr-2026-11-09-x", "datum": "2026-11-09", "vorschlag": "A"}]})
merge_daily.v5_merge(D, {"startorte": [{"id": "o1", "name": "Zuhause", "lon": 9.51, "lat": 46.81}, {"id": "o2", "name": "Arbeit", "lon": 9.6, "lat": 46.9}],
                         "trainingsrouten_add": [{"id": "tr-2026-11-09-x", "datum": "2026-11-09", "vorschlag": "B"}]})
check("V5.7: Startorte als ganze Liste ersetzt (alte Fassung im Audit), Trainingsroute mit gleicher ID ersetzt",
      len(D["startorte"]) == 2 and any(a.get("was") == "Startorte ersetzt" for a in D["audit"]) and len(D["trainingsrouten"]) == 1 and D["trainingsrouten"][0]["vorschlag"] == "B")
_t7 = tempfile.mkdtemp()
_d7 = {"activities": [], "days": [], "config": {}, "planned": [{"date": "2026-11-01", "title": "alt", "sport": "rad", "dur_s": 60}]}
json.dump(_d7, open(os.path.join(_t7, "d.json"), "w"))
json.dump({"activities": [{"garmin_id": 77, "name": "Runde", "type": "road_biking", "start_local": "2026-11-09T10:00:00", "duration_s": 3600, "distance_m": 30000, "elev_gain_m": 300, "avg_hr": 140, "avg_power": 200, "np": 205}],
           "planned": [{"date": "2026-11-10", "title": "Lange VO2max Intervalle", "sport": "rad", "dur_s": 5199, "wid": 1743810739, "quelle": "Enduco über Garmin",
                        "steps": [{"type": "warmup", "end_condition": "time", "end_condition_value": 571, "target_type": "power.zone", "target_value_low": 71.4, "target_value_high": 200}]}],
           "planned_range": ["2026-11-09", "2026-11-23"], "workouts_neu": [{"wid": 1, "title": "Neu", "sport": "cycling", "steps": []}]}, open(os.path.join(_t7, "n.json"), "w"))
open(os.path.join(_t7, "f.jsonl"), "w").write(json.dumps({"garmin_id": 77, "ok": True, "fit": {"mv": 3500, "poly": "_p~iF~ps|U_ulLnnqC"}}) + "\n")
merge_daily.main(os.path.join(_t7, "d.json"), os.path.join(_t7, "n.json"), os.path.join(_t7, "f.jsonl"))
_r7 = json.load(open(os.path.join(_t7, "d.json")))
check("V5.7 Nacht-Update: Workout-Schritte im Plan, alte Pläne ausserhalb des Bereichs bleiben, neue Enduco-Workouts, GPS-Spur aus der Garmin-Verbindung",
      _r7["planned"][-1]["steps"][0]["end_condition_value"] == 571 and _r7["planned"][0]["title"] == "alt" and _r7["workouts_neu"][0]["wid"] == 1
      and _r7["activities"][0]["poly"] == "_p~iF~ps|U_ulLnnqC" and _r7["activities"][0]["mv"] == 3500, json.dumps(_r7)[:300])
import fit_nacht  # noqa: E402
_S7 = _series.Session()
_S7.sport, _S7.lat, _S7.lon = 2, [46.85, 46.851, 46.852, None, 46.853], [9.53, 9.531, 9.532, None, 9.533]
_p7 = fit_nacht.spur(_S7)
_S7.manu = 260
check("V5.7: GPS-Spur draussen wie im Monatsexport (Polyline), drinnen keine", isinstance(_p7, str) and len(_p7) > 4 and fit_nacht.spur(_S7) is None, str(_p7))

# ---------- V5.7.1 Nacht-Update mit Sekundenreihen (serien/): neu, wiederholt, geändert, Fehler, Monatsexport, Datenschutz ----------
import hashlib  # noqa: E402
import secrets  # noqa: E402
import shutil  # noqa: E402
_t8 = tempfile.mkdtemp()
_PW8 = "nur-ein-test-passwort"                      # erfunden – nie das Seitenpasswort
os.makedirs(os.path.join(_t8, "tools")); os.makedirs(os.path.join(_t8, "work", "serien"))
for _f in ("serienlib.mjs", "serien_crypt.mjs", "serien_pruefen.mjs", "crypt.mjs", "datenformat.mjs"):
    shutil.copy(os.path.join(ROOT, "tools", _f), os.path.join(_t8, "tools", _f))


def _run(*a, pw=_PW8):
    env = {k: v for k, v in os.environ.items() if k != "SPUREN_PW"}
    if pw is not None:
        env["SPUREN_PW"] = pw
    r = subprocess.run(list(a), cwd=_t8, capture_output=True, text=True, env=env)
    return r.returncode, r.stdout + r.stderr


def _git(*a):
    return _run("git", "-c", "user.name=Test", "-c", "user.email=test@example.invalid", *a)[1]


def _reihe(aid, n, laps=1):
    return json.dumps({"ver": "serie-1.0", "id": aid, "sport": "rad", "dt": 2, "seg": [[0, n]], "w": [200] * n, "hr": [130] * n,
                       "laps": [[0, 2 * n, None]] * laps}, separators=(",", ":"))


def _daten(acts):
    json.dump({"serien_salz": _salz8, "activities": acts}, open(os.path.join(_t8, "data.json"), "w"))
    return _run("node", "tools/crypt.mjs", "encrypt", "data.json", "data.enc.json")[0]


def _bytes():
    return {f: open(os.path.join(_t8, "serien", f), "rb").read() for f in sorted(os.listdir(os.path.join(_t8, "serien")))}


def _work(name, text):
    for f in os.listdir(os.path.join(_t8, "work", "serien")):
        os.remove(os.path.join(_t8, "work", "serien", f))
    if name:
        open(os.path.join(_t8, "work", "serien", name), "w").write(text)


_salz8 = secrets.token_hex(16)
_A1 = {"id": "1001", "date": "2026-10-01", "start": "08:00", "sport": "rad", "ser": {"dt": 2, "n": 100}}
_A2 = {"id": "g555", "gid": "g555", "date": "2026-11-08", "start": "10:00", "sport": "rad", "ser": {"dt": 2, "n": 50}}
_name = lambda key: hashlib.sha256(f"{_salz8}:{key}".encode()).hexdigest()[:24] + ".bin"  # noqa: E731
_run("git", "init", "-q")
open(os.path.join(_t8, ".gitignore"), "w").write("data.json\nwork/\n")
_daten([_A1])
_work("1001.json", _reihe("1001", 100))
_rc0, _o0 = _run("node", "tools/serien_crypt.mjs")                       # Monatsexport: Ausgangslage mit einer Reihe
_git("add", "-A"); _git("commit", "-qm", "Basis")
_B0 = _bytes()
# Nacht 1: neue Aktivität
_daten([_A1, _A2]); _work("g555.json", _reihe("g555", 50))
_rc1, _o1 = _run("node", "tools/serien_crypt.mjs", "--nacht")
_p1, _po1 = _run("node", "tools/serien_pruefen.mjs", "--nacht", "--git")
_B1 = _bytes()
_neu = _B1.get(_name("g555"))
check("Reihen Nacht 1: neue Aktivität → genau 1 neue Datei, bestehende Byte für Byte unverändert, Prüfung bestanden",
      _rc0 == 0 and _rc1 == 0 and _p1 == 0 and len(_B1) == 2 and _B1[_name("1001")] == _B0[_name("1001")] and _neu is not None and "1 neu" in _o1, _o1 + _po1)
check("Reihen: neue Datei verschlüsselt (SPS2) und auf eine Zweierpotenz ≥ 16 KiB aufgefüllt; Name aus Salz und gid, nicht aus der ID allein",
      _neu[:4] == b"SPS2" and len(_neu) >= 16384 and (len(_neu) & (len(_neu) - 1)) == 0 and b'"seg"' not in _neu and b"g555" not in _neu
      and _name("g555") != hashlib.sha256(b"g555").hexdigest()[:24] + ".bin", str(len(_neu)))
_git("add", "-A"); _git("commit", "-qm", "Nacht 1")
# Nacht 2: dieselbe Aktivität noch einmal importiert
_rc2, _o2 = _run("node", "tools/serien_crypt.mjs", "--nacht")
_p2, _po2 = _run("node", "tools/serien_pruefen.mjs", "--nacht", "--git")
check("Reihen Nacht 2: wiederholter Import derselben Aktivität → nichts neu, nichts geändert, keine Doppel, Git unverändert",
      _rc2 == 0 and _p2 == 0 and "0 neu, 0 geändert" in _o2 and "1 unverändert" in _o2 and _bytes() == _B1 and _git("status", "--porcelain", "serien") == "", _o2 + _po2)
# tatsächlich geänderte Reihe: gleiche Datei, neuer Inhalt
_work("g555.json", _reihe("g555", 50, laps=2))
_rc3, _o3 = _run("node", "tools/serien_crypt.mjs", "--nacht")
_p3, _po3 = _run("node", "tools/serien_pruefen.mjs", "--nacht", "--git")
check("Reihen: geänderte Reihe → dieselbe Datei neu geschrieben, keine zweite", _rc3 == 0 and _p3 == 0 and "1 geändert" in _o3 and len(_bytes()) == 2
      and _bytes()[_name("g555")] != _B1[_name("g555")], _o3 + _po3)
_git("checkout", "-q", "--", "serien")
# Fehler: beschädigte Eingabe bzw. falsches Passwort → bisherige Dateien bleiben (Wiederherstellen wie im Nacht-Update)
_work("g555.json", _reihe("g555", 50)[:40])
_rc4, _o4 = _run("node", "tools/serien_crypt.mjs", "--nacht")
_p4, _po4 = _run("node", "tools/serien_pruefen.mjs", "--nacht", "--git")
_git("checkout", "-q", "--", "serien"); _git("clean", "-fdq", "--", "serien")
_rc5, _o5 = _run("node", "tools/serien_crypt.mjs", "--nacht", pw="falsch")
_p5, _po5 = _run("node", "tools/serien_pruefen.mjs", "--nacht", "--git", pw="falsch")
check("Reihen: Import schlägt fehl (Eingabe beschädigt, falsches Passwort) → Abbruch mit Fehler, Prüfung nicht bestanden, bisherige Dateien unverändert",
      _rc4 == 1 and _p4 == 1 and _rc5 == 2 and _p5 == 1 and _bytes() == _B1 and not any(".tmp" in f for f in os.listdir(os.path.join(_t8, "serien"))), _o4 + _o5)
# Prüfung erkennt Klartext, Rest eines Abbruchs, Doppel unter altem Namen, Namen ohne Salz
_work("g555.json", _reihe("g555", 50))
_run("node", "tools/serien_crypt.mjs", "--nacht")
open(os.path.join(_t8, "serien", "0123456789abcdef01234567.bin"), "w").write(_reihe("x", 3))
open(os.path.join(_t8, "serien", _name("g555") + ".tmp-1"), "wb").write(b"x")
shutil.copy(os.path.join(_t8, "serien", _name("g555")), os.path.join(_t8, "serien", hashlib.sha256(b"g555").hexdigest()[:24] + ".bin"))
_p6, _po6 = _run("node", "tools/serien_pruefen.mjs", "--nacht", "--git")
check("Reihen-Prüfung erkennt unverschlüsselte Datei, Rest eines Abbruchs und Dateinamen ohne Salz",
      _p6 == 1 and "unverschlüsselter Inhalt" in _po6 and "fremde Datei" in _po6 and "ohne Salz" in _po6, _po6)
_git("checkout", "-q", "--", "serien"); _git("clean", "-fdq", "--", "serien")
# Monatsexport: Nacht-ID g555 wird zur FIT-ID, gid bleibt → gleicher Dateiname, nichts verwaist, kein Neuimport
_A2m = dict(_A2, id="4990001")
_daten([_A1, _A2m]); _work(None, "")
_rc7, _o7 = _run("node", "tools/serien_crypt.mjs")
_p7, _po7 = _run("node", "tools/serien_pruefen.mjs", "--git", "--bericht", "work/serien_lauf.json")
check("Reihen Monatsexport: neue ID mit gleicher gid → Reihe bleibt unter ihrem Namen, nichts gelöscht, keine Doppel",
      _rc7 == 0 and _p7 == 0 and "0 verwaist entfernt" in _o7 and _bytes() == _B1 and _git("status", "--porcelain", "serien") == "", _o7 + _po7)
# Alter Name (Aktivitäts-ID statt gid) wird beim Monatsexport einmal umbenannt, Inhalt unverändert
_git("mv", "serien/" + _name("g555"), "serien/" + _name("4990001")); _git("commit", "-qm", "alter Name")
_rc8, _o8 = _run("node", "tools/serien_crypt.mjs")
check("Reihen: alter Name wird umbenannt (Inhalt Byte für Byte gleich)", _rc8 == 0 and "1 umbenannt" in _o8 and _bytes() == _B1, _o8)
# Nacht-Update löscht nie: Aktivität fehlt in den Daten → Reihe bleibt, wird nur gemeldet
_daten([_A1]); _work(None, "")
_rc9, _o9 = _run("node", "tools/serien_crypt.mjs", "--nacht")
check("Reihen Nacht-Update: verwaiste Reihe wird nicht gelöscht, nur gemeldet", _rc9 == 0 and len(_bytes()) == 2 and "verwaist (nicht gelöscht)" in _o9, _o9)

# ---------- V5.7.2 Garmin-Ernährungsprotokoll → Fueling (erfundene Werte) ----------
import garmin_ernaehrung as GE  # noqa: E402
_KR = {"id": "g88", "gid": "g88", "date": "2026-03-01", "start": "13:00", "sport": "andere", "el": 2700, "dur": 2700, "mv": 2700}
_DK = {"activities": [_KR], "fueling": [{"id": "fg-g88", "activity_id": "g88", "date": "2026-03-01", "status": "protokolliert", "events": []}]}
GE.einlesen(_DK, [{"date": "2026-03-01", "dailyCalories": 114, "dailyCarbs": 4.0, "items": [{"logId": "w", "foodName": "Whey", "brandName": None, "servingQty": 1.5,
             "numberOfUnits": 30.0, "servingUnit": "G", "calories": 76, "carbs": 2.7, "sodium": None, "mealName": "SNACKS", "mealTime": "13:40:00", "logTimestamp": "2026-03-01T13:00:00.000Z"}]}])
GE.fueling_ableiten(_DK)
check("Garmin-Ernährung: nur Rad und Laufen ab 40 min (Shake am Ende eines Krafttrainings ist kein Fueling; früherer Eintrag entfernt)", _DK["fueling"] == [])
def _it(lid, name, qty, kh, kc, zeit, erfasst_utc, units=1.0, unit="SERVING", na=None):
    return {"logId": lid, "foodName": name, "brandName": None, "servingQty": qty, "numberOfUnits": units, "servingUnit": unit, "calories": kc, "carbs": kh,
            "sodium": na, "mealName": "SNACKS", "mealTime": zeit, "logTimestamp": erfasst_utc}
_IT = [_it("a", "Gel Test (1 Gel)", 2.0, 25.0, 100, "09:30:00", "2026-03-01T12:00:00.000Z"),             # während, nachträglich erfasst
       _it("b", "Pulver Test", 1.0, 50.0, 200, "10:30:00", "2026-03-01T12:00:00.000Z", units=60.0, unit="G", na=300.0),
       _it("c", "Riegel geplant", 1.0, 40.0, 180, "10:00:00", "2026-03-01T07:00:00.000Z"),           # während, aber vorher erfasst (geplant)
       _it("d", "Frühstück", 1.0, 80.0, 400, "07:30:00", "2026-03-01T06:40:00.000Z"),                 # vor der Einheit
       _it("e", "Mittag", 1.0, 90.0, 600, "12:30:00", "2026-03-01T12:00:00.000Z")]                    # nach der Einheit
_TAG = {"date": "2026-03-01", "dailyCalories": 200 + 200 + 180 + 400 + 600, "dailyCarbs": 50 + 50 + 40 + 80 + 90, "items": _IT}
_ACT = {"id": "g77", "gid": "g77", "date": "2026-03-01", "start": "09:00", "sport": "rad", "el": 7200, "dur": 7000, "mv": 6900}
_D8 = {"activities": [_ACT], "fueling": []}
GE.einlesen(_D8, [_TAG], "2026-03-01"); _n8, _h8 = GE.fueling_ableiten(_D8)
_e8 = _D8["fueling"][0] if _D8["fueling"] else {}
check("Garmin-Ernährung: Tag gegen Tageswerte geprüft, nur nachträglich erfasste Einträge mit Uhrzeit in der Einheit zählen",
      _D8["ernaehrung_garmin"]["2026-03-01"]["pruefung"] == "ok" and _e8.get("id") == "fg-g77" and [x["garmin_log_id"] for x in _e8["events"]] == ["a", "b"]
      and [x["kh_g"] for x in _e8["events"]] == [50.0, 50.0] and [x["t_min"] for x in _e8["events"]] == [30, 90] and [x["garmin_log_id"] for x in _e8["unsicher"]] == ["c"]
      and _e8["events"][0]["wasser_ml"] is None and _e8["events"][0]["natrium_mg"] is None and _e8["events"][1]["natrium_mg"] == 300, json.dumps(_e8)[:300])
_a8 = len(_D8.get("audit", []))
GE.einlesen(_D8, [_TAG], "2026-03-02"); GE.fueling_ableiten(_D8)
check("Garmin-Ernährung: wiederholter Abruf → kein Doppel, kein neuer Audit-Eintrag", len(_D8["fueling"]) == 1 and len(_D8.get("audit", [])) == _a8)
_T2 = dict(_TAG, items=[dict(_IT[0], servingQty=3.0)] + _IT[1:], dailyCarbs=_TAG["dailyCarbs"] + 25, dailyCalories=_TAG["dailyCalories"] + 100)
GE.einlesen(_D8, [_T2]); GE.fueling_ableiten(_D8)
check("Garmin-Ernährung: in Garmin geändert → derselbe Eintrag ersetzt, alte Fassung im Audit", len(_D8["fueling"]) == 1 and _D8["fueling"][0]["events"][0]["kh_g"] == 75.0
      and any(a.get("was") == "Fueling aus Garmin ersetzt" for a in _D8["audit"]))
_D9 = {"activities": [_ACT], "fueling": []}
GE.einlesen(_D9, [dict(_TAG, dailyCarbs=_TAG["dailyCarbs"] - 30)]); _n9, _h9 = GE.fueling_ableiten(_D9)
check("Garmin-Ernährung: Tageswerte passen nicht (unvollständig/falsch übertragen) → nichts zugeordnet, Hinweis", not _D9["fueling"] and _h9 and "nicht vollständig" in _h9[0]["text"])
_man = {"id": "fu-g77", "v": "fueling-1.0", "activity_id": "g77", "date": "2026-03-01", "status": "protokolliert", "events": [{"t_min": 20, "kh_g": 30}]}
_D10 = {"activities": [_ACT], "fueling": [dict(_man)]}
GE.einlesen(_D10, [_TAG]); _n10, _h10 = GE.fueling_ableiten(_D10)
check("Garmin-Ernährung: eigener Eintrag zur Einheit hat Vorrang → Garmin nicht übernommen, eigener unverändert, Hinweis",
      _D10["fueling"] == [_man] and _h10 and "manueller Fueling-Eintrag" in _h10[0]["text"])
_D11 = {"activities": [_ACT], "fueling": []}
GE.einlesen(_D11, [_TAG]); GE.fueling_ableiten(_D11)
_D11["fueling"][0]["gi"] = [{"t_min": 60, "schwere": 2}]; _D11["fueling"][0]["geaendert"] = "2026-03-02T08:00:00"
GE.einlesen(_D11, [_T2]); GE.fueling_ableiten(_D11)
check("Garmin-Ernährung: auf der Seite bearbeiteter Garmin-Eintrag wird nie überschrieben", _D11["fueling"][0]["gi"] and _D11["fueling"][0]["events"][0]["kh_g"] == 50.0)
_D12 = {"activities": [_ACT], "fueling": []}
GE.einlesen(_D12, [_TAG]); GE.fueling_ableiten(_D12)
GE.einlesen(_D12, [dict(_TAG, items=_IT[3:], dailyCarbs=170, dailyCalories=1000)]); GE.fueling_ableiten(_D12)
check("Garmin-Ernährung: Einträge in Garmin gelöscht → abgeleiteter Eintrag entfernt (Audit)", not _D12["fueling"] and any(a.get("was") == "Fueling aus Garmin entfernt" for a in _D12["audit"]))
# V9.99.123 mahlzeit-nie-verpflegung-1.0 (Plan-Prüfung 4.4): ein Abendessen im Zeitfenster der Einheit ist nie Verpflegung
def _mz(lid, name, meal, zeit, kh=90.0, kc=700):
    return dict(_it(lid, name, 1.0, kh, kc, zeit, "2026-03-01T20:00:00.000Z"), mealName=meal)
_ITM = [_IT[0], _IT[1], _mz("m1", "Abendessen Pasta", "DINNER", "10:20:00")]                    # Gel + Pulver (SNACKS) und ein Abendessen mitten in der Einheit, später erfasst
_TM = {"date": "2026-03-01", "dailyCalories": 200 + 200 + 700, "dailyCarbs": 50 + 50 + 90, "items": _ITM}
_D14 = {"activities": [_ACT], "fueling": []}
GE.einlesen(_D14, [_TM]); _n14, _h14 = GE.fueling_ableiten(_D14)
_e14 = _D14["fueling"][0] if _D14["fueling"] else {}
check("Garmin-Ernährung 4.4: Abendessen im Zeitfenster zählt nie als Verpflegung (nur Gel und Pulver), Hinweis nennt die Mahlzeit",
      [x["garmin_log_id"] for x in _e14.get("events", [])] == ["a", "b"] and sum(x["kh_g"] for x in _e14["events"]) == 100.0
      and not any(x["garmin_log_id"] == "m1" for x in _e14.get("unsicher", [])) and any("1 Mahlzeit" in h["text"] for h in _h14), json.dumps(_e14)[:300])
for _mn in ("BREAKFAST", "LUNCH", "Abendessen", "Frühstück", "Mittagessen"):
    check(f"Garmin-Ernährung 4.4: «{_mn}» ist eine Mahlzeit", GE.ist_mahlzeit({"mealName": _mn}))
check("Garmin-Ernährung 4.4: «SNACKS», fehlender Name und Zwischenverpflegung sind keine Mahlzeit", not any(GE.ist_mahlzeit({"mealName": m}) for m in ("SNACKS", None, "", "Snacks", "Sport")))
_D15 = {"activities": [_ACT], "fueling": []}                                                    # nur ein Abendessen in der Einheit → kein Eintrag, kein Hinweis auf Verpflegung
GE.einlesen(_D15, [dict(date="2026-03-01", dailyCalories=700, dailyCarbs=90, items=[_ITM[2]])]); _n15, _h15 = GE.fueling_ableiten(_D15)
check("Garmin-Ernährung 4.4: nur ein Abendessen in der Einheit → kein Fueling-Eintrag (nie 145 g/h aus einer Mahlzeit)", not _D15["fueling"] and _n15 == 0 and any("Mahlzeit" in h["text"] for h in _h15))
# alter Stand: der Eintrag enthält das Abendessen als Einnahme (vor der Regel abgeleitet) → beim nächsten Update entfernt (Audit), Gel und Pulver bleiben
_D16 = {"activities": [_ACT], "fueling": [{"id": "fg-g77", "v": "fueling-1.0", "activity_id": "g77", "date": "2026-03-01", "sport": "rad", "status": "protokolliert", "quelle": GE.QUELLE,
                                         "events": [{"t_min": 80, "kh_g": 90.0, "garmin_log_id": "m1", "produkt": "Abendessen Pasta"}], "unsicher": [], "gi": [], "notiz": ""}]}
GE.einlesen(_D16, [dict(date="2026-03-01", dailyCalories=700, dailyCarbs=90, items=[_ITM[2]])]); GE.fueling_ableiten(_D16)
check("Garmin-Ernährung 4.4: früher aus einem Abendessen abgeleiteter Eintrag verschwindet beim nächsten Update (Audit)", not _D16["fueling"] and any("nur Mahlzeiten" in a.get("was", "") for a in _D16["audit"]))
_t13 = tempfile.mkdtemp()
json.dump({"activities": [], "days": [], "config": {}}, open(os.path.join(_t13, "d.json"), "w"))
json.dump({"activities": [{"garmin_id": 77, "name": "Runde", "type": "road_biking", "start_local": "2026-03-01T09:00:00", "duration_s": 7000, "distance_m": 60000,
                           "elev_gain_m": 300, "avg_hr": 140, "avg_power": 200, "np": 205}], "food_logs": [_TAG]}, open(os.path.join(_t13, "n.json"), "w"))
open(os.path.join(_t13, "f.jsonl"), "w").write(json.dumps({"garmin_id": 77, "ok": True, "fit": {"mv": 6900, "el": 7200, "t0": int(dt_mod.datetime(2026, 3, 1, 9, 0, tzinfo=zoneinfo_mod.ZoneInfo("Europe/Zurich")).timestamp())}}) + "\n")
merge_daily.main(os.path.join(_t13, "d.json"), os.path.join(_t13, "n.json"), os.path.join(_t13, "f.jsonl"))
_r13 = json.load(open(os.path.join(_t13, "d.json")))
check("Nacht-Update: Ernährungsprotokoll übernommen und Einnahmen der neuen Aktivität im Fueling", "2026-03-01" in _r13.get("ernaehrung_garmin", {})
      and [e["id"] for e in _r13.get("fueling", [])] == ["fg-g77"] and sum(x["kh_g"] for x in _r13["fueling"][0]["events"]) == 100.0, json.dumps(_r13.get("fueling"))[:300])

# ---------- V5.9.3 Eingaben direkt gespeichert (eingang/): einlesen, zusammenführen, prüfen, aufräumen (erfundene Werte) ----------
_t9 = tempfile.mkdtemp()
os.makedirs(os.path.join(_t9, "tools")); os.makedirs(os.path.join(_t9, "js"))
for _f in ("eingang.mjs", "eingaben_lib.mjs", "crypt.mjs", "datenformat.mjs"):
    shutil.copy(os.path.join(ROOT, "tools", _f), os.path.join(_t9, "tools", _f))
shutil.copy(os.path.join(ROOT, "js", "eingang.js"), os.path.join(_t9, "js", "eingang.js"))


def _run9(*a, pw=_PW8):
    env = {k: v for k, v in os.environ.items() if k != "SPUREN_PW"}
    if pw is not None:
        env["SPUREN_PW"] = pw
    r = subprocess.run(list(a), cwd=_t9, capture_output=True, text=True, env=env)
    return r.returncode, r.stdout + r.stderr


_D9 = {"activities": [], "routes": [{"id": "u-r0", "name": "Alt", "coords": [[9.5, 46.8], [9.6, 46.9]]}],
       "laktat_vorschau": [{"id": "check-test", "art": "check", "sport": "rad", "datum": "2026-11-04", "status": "vorschau", "aktivitaet": "g2", "datei": "Chat",
                            "zeilen": [{"x": 225, "la": 1.2, "hf": 146, "quelle": {"stelle": "Chat"}}], "kandidaten": [{"hr": 146, "hr_max": 150, "np": 226, "drift": 1.0}]}]}
json.dump(_D9, open(os.path.join(_t9, "data.json"), "w"))
_run9("node", "tools/crypt.mjs", "encrypt", "data.json", "data.enc.json")
_lp9 = {"id": "lp-g1-600", "act": "g1", "datum": "2026-11-09", "sport": "rad", "t": 600, "la": 1.6, "status": "vorschau", "quelle": "von Hand im Explorer",
        "abschnitt": {"von": 0, "bis": 600, "w": 220, "np": 225, "hr": 140, "pace": None, "grund": "gleichmässiger Block"}}
_spec9 = [
    {"name": "20261110T060000Z-00000001.bin", "art": "eingaben", "zeit": "2026-11-10T06:00:00Z", "daten": {"befinden": [{"date": "2026-11-10", "muede": 2, "muskel": 3, "stress": 1}],
     "routen": [{"id": "u-r1", "name": "Runde", "coords": [[9.5, 46.8], [9.51, 46.81]]}], "laktat_punkte": [_lp9],
     "garmin_verlauf": {"format": "spuren-garmin-verlauf-1", "id": "0123456789abcdef", "tage": [{"date": "2026-11-01", "sleepH": 7.5, "readiness": 66, "readinessLevel": "HIGH"}]},
     "modell": [{"id": "modell", "modell": "schwelle", "wechsel": "2027-02-01", "v": "modell-1.0", "geaendert": "2026-11-10T06:00:00Z"}],
     "planwahl": [{"id": "pw-2026-11-11", "date": "2026-11-11", "wahl": "vorschlag", "v": "planwahl-1.0"}],
     "garmin_senden": [{"id": "gs-2026-11-12", "date": "2026-11-12", "modus": "aus", "erstellt": "2026-11-10T06:00:00Z", "v": "garmin-senden-1.0", "einheiten": [], "ohne": []}],
     "planwoche": [{"id": "wo-2026-11-09", "montag": "2026-11-09", "v": "eigenplan-1.0", "geaendert": "2026-11-10T06:00:00Z",
                    "tage": {"2026-11-12": {"einheiten": [{"uid": "e-1", "quelle": "eigen", "vorlage": "rad_locker", "sport": "rad", "dauer": 75}], "gesperrt": False},
                             "2026-11-14": {"einheiten": [], "gesperrt": True}}}],
     "zonen": [{"id": "zonen-20261110", "status": "aktiv", "gueltig_ab": "2026-11-10", "freigabe": {"datum": "2026-11-10"}, "methodik": {"art": "zonenvorschlag-1.0", "je_sportart": {"rad": {"test": "t-unbekannt"}}},
                "skalen": [{"key": "rad_w", "disziplin": "rad", "metrik": "leistung", "zonen": [{"z": "Z1", "von": None, "bis": 150}, {"z": "Z2", "von": 150, "bis": None}]}]}]}},
    {"name": "20261110T061000Z-00000002.bin", "art": "eingaben", "zeit": "2026-11-10T06:10:00Z", "daten": {"befinden": [{"date": "2026-11-10", "muede": 2, "muskel": 3, "stress": 3}],
     "routen_entfernt": ["u-r0"], "css": [{"id": "css-2026-11-10-t", "datum": "2026-11-10", "t400": 400, "t200": 190, "css_s": 105, "becken": 25, "validiert": True, "v": "css-2.0"}],
     "garmin_verlauf": {"format": "spuren-garmin-verlauf-1", "id": "fedcba9876543210", "tage": [{"date": "2026-11-02", "sleepH": 6.9}]}}},
    {"name": "20261110T062000Z-00000003.bin", "art": "bestaetigung", "zeit": "2026-11-10T06:20:00Z", "daten": {"laktat_punkte_bestaetigt": ["lp-g1-600"], "laktat_bestaetigt": ["check-test"]}},
    {"name": "20261110T062100Z-00000004.bin", "art": "probe", "zeit": "2026-11-10T06:21:00Z", "daten": {"probe": True}},
    {"name": "20261110T062200Z-00000005.bin", "art": "eingaben", "zeit": "2026-11-10T06:22:00Z", "demo": True, "daten": {"befinden": [{"date": "2026-11-10", "muede": 5, "muskel": 5, "stress": 5}]}},
]
_js9 = """const EG = require("./js/eingang.js"); const fs = require("fs"); const { pbkdf2Sync } = require("node:crypto");
(async () => { const p = JSON.parse(fs.readFileSync("data.enc.json", "utf8"));
  const key = await crypto.subtle.importKey("raw", pbkdf2Sync(process.env.SPUREN_PW, Buffer.from(p.salt, "base64"), p.iter, 32, "sha256"), "AES-GCM", false, ["encrypt", "decrypt"]);
  fs.mkdirSync("eingang", { recursive: true });
  for (const s of JSON.parse(process.argv[1])) { const o = EG.inhalt(s.daten, s.art, new Date(s.zeit)); if (s.demo) o.demo = true; fs.writeFileSync("eingang/" + s.name, await EG.schliessen(key, o)); }
})();"""
_rc9, _o9 = _run9("node", "-e", _js9, json.dumps(_spec9))
open(os.path.join(_t9, "eingang", "20261110T063000Z-0000000f.bin"), "wb").write(secrets.token_bytes(16384))
_rc9b, _o9b = _run9("node", "tools/eingang.mjs", "einlesen")
_L9 = json.load(open(os.path.join(_t9, "work", "eingang_dateien.json")))
_A9 = json.load(open(os.path.join(_t9, "work", "eingang_a.json")))
check("Eingang: Seite verschlüsselt (EGS1), Werkzeug liest – Eingaben, Bestätigung, Test getrennt; Demo und fremde Datei abgelehnt",
      _rc9 == 0 and _rc9b == 0 and _L9["a"] == ["20261110T060000Z-00000001.bin", "20261110T061000Z-00000002.bin"] and _L9["b"] == ["20261110T062000Z-00000003.bin"]
      and _L9["probe"] == ["20261110T062100Z-00000004.bin"] and sorted(x["name"] for x in _L9["abgelehnt"]) == ["20261110T062200Z-00000005.bin", "20261110T063000Z-0000000f.bin"], _o9 + _o9b)
check("Eingang: gleiche ID → spätere Eingabe gewinnt; gelöschte Route geht mit", _A9["befinden_add"] == [{"date": "2026-11-10", "muede": 2, "muskel": 3, "stress": 3}]
      and [r["id"] for r in _A9["routen_add"]] == ["u-r1"] and _A9["routen_entfernt"] == ["u-r0"], json.dumps(_A9)[:300])
check("Eingang: auf der Seite bestätigte Zonen gehen als zonen_add ins Update", [z["id"] for z in _A9.get("zonen_add", [])] == ["zonen-20261110"], json.dumps(_A9.get("zonen_add"))[:200])
check("Eingang: Garmin-Verläufe von der Seite gehen unverändert ins Update – zwei vor einem Update beide (Audit V6.4 B9)",
      [g["id"] for g in _A9.get("garmin_verlauf") or []] == ["0123456789abcdef", "fedcba9876543210"], json.dumps(_A9.get("garmin_verlauf"))[:200])
check("Eingang: gewähltes Trainingsmodell geht als modell_add ins Update (V6.4)", [m["modell"] for m in _A9.get("modell_add", [])] == ["schwelle"], json.dumps(_A9.get("modell_add")))
check("Eingang: Wahl je Tag, Mein Plan und Garmin-Auftrag gehen als planwahl_add, planwoche_add und garmin_senden_add ins Update (V6.5, V6.6)",
      [w["id"] for w in _A9.get("planwahl_add", [])] == ["pw-2026-11-11"] and [w["id"] for w in _A9.get("planwoche_add", [])] == ["wo-2026-11-09"]
      and [g["id"] for g in _A9.get("garmin_senden_add", [])] == ["gs-2026-11-12"],
      json.dumps({k: _A9.get(k) for k in ("planwahl_add", "planwoche_add")})[:300])
merge_daily.main(os.path.join(_t9, "data.json"), os.path.join(_t9, "work", "eingang_a.json"))
_R9 = json.load(open(os.path.join(_t9, "data.json")))
check("Eingang A eingespielt: Befinden, Route auf alle Geräte, alte Route entfernt (Audit), Laktatpunkt als Vorschau, CSS-Test vom Handy in css_tests",
      _R9["befinden"][0]["stress"] == 3 and [r["id"] for r in _R9["routes"]] == ["u-r1"] and any(a.get("was") == "Route entfernt" for a in _R9["audit"])
      and _R9["laktat_punkte"][0]["status"] == "vorschau" and not _R9.get("lactate") and [c["css_s"] for c in _R9.get("css_tests", [])] == [105]
      and [m["modell"] for m in _R9.get("plan_modell", [])] == ["schwelle"])
check("Eingang A eingespielt: Wahl je Tag in plan_wahl, Mein Plan in plan_woche (mit gesperrtem Tag), Garmin-Auftrag offen",
      [w["wahl"] for w in _R9.get("plan_wahl", [])] == ["vorschlag"] and [w["id"] for w in _R9.get("plan_woche", [])] == ["wo-2026-11-09"]
      and [(g["id"], g["status"]) for g in _R9.get("garmin_auftraege", [])] == [("gs-2026-11-12", "offen")]
      and _R9["plan_woche"][0]["tage"]["2026-11-14"]["gesperrt"] is True and _R9["plan_woche"][0]["tage"]["2026-11-12"]["einheiten"][0]["dauer"] == 75,
      json.dumps({k: _R9.get(k) for k in ("plan_wahl", "plan_woche")})[:300])
check("Eingang A eingespielt: beide Garmin-Verläufe eingespielt (Audit V6.4 B9)", sorted(g["id"] for g in _R9.get("garmin_export", [])) == ["0123456789abcdef", "fedcba9876543210"],
      str(_R9.get("garmin_export")))
check("Eingang A: Zonen aus einem nicht bestätigten Test werden nicht übernommen", not any(z["id"] == "zonen-20261110" for z in _R9.get("zonen", [])))
check("Eingang A: Garmin-Verlauf eingespielt (Tag mit Schlaf und Readiness)", any(d.get("date") == "2026-11-01" and d.get("readiness") == 66 and d.get("sleepH") == 7.5 for d in _R9.get("days", []))
      and _R9["garmin_export"][0]["id"] == "0123456789abcdef")
merge_daily.main(os.path.join(_t9, "data.json"), os.path.join(_t9, "work", "eingang_b.json"))
_R9 = json.load(open(os.path.join(_t9, "data.json")))
_k9 = {l["id"]: l for l in _R9.get("lactate", [])}
check("Eingang B (Bestätigungen): Explorer-Laktat als Kurzcheck, Vorschau als Messung, Status «übernommen»",
      _k9.get("lp-g1-600", {}).get("kind") == "check" and _k9["lp-g1-600"]["w"] == 220 and _k9["lp-g1-600"]["lactate"] == 1.6 and "aus Explorer" in _k9["lp-g1-600"]["note"]
      and _k9.get("check-test", {}).get("lactate") == 1.2 and _R9["laktat_punkte"][0]["status"] == "übernommen", json.dumps(_R9.get("lactate"))[:300])
merge_daily.main(os.path.join(_t9, "data.json"), os.path.join(_t9, "work", "eingang_a.json"))
check("Eingang: dieselbe Datei noch einmal → nichts doppelt, übernommener Laktatpunkt bleibt übernommen",
      len(json.load(open(os.path.join(_t9, "data.json")))["laktat_punkte"]) == 1 and json.load(open(os.path.join(_t9, "data.json")))["laktat_punkte"][0]["status"] == "übernommen")
_p9, _po9 = _run9("node", "tools/eingang.mjs", "pruefen")
for _f in ("20261110T062200Z-00000005.bin", "20261110T063000Z-0000000f.bin"):
    os.remove(os.path.join(_t9, "eingang", _f))
open(os.path.join(_t9, "eingang", "notiz.txt"), "w").write("klartext")
_p9b, _po9b = _run9("node", "tools/eingang.mjs", "pruefen")
os.remove(os.path.join(_t9, "eingang", "notiz.txt"))
_run9("git", "init", "-q"); _run9("git", "-c", "user.name=T", "-c", "user.email=t@example.invalid", "add", "-A"); _run9("git", "-c", "user.name=T", "-c", "user.email=t@example.invalid", "commit", "-qm", "x")
_p9c, _po9c = _run9("node", "tools/eingang.mjs", "pruefen", "--git")
_p9d, _po9d = _run9("node", "tools/eingang.mjs", "pruefen", pw="falsch")
check("Eingang-Prüfung: Demo, fremde und unverschlüsselte Dateien → nicht bestanden; nur gültige → bestanden; falsches Passwort → nicht bestanden",
      _p9 == 1 and "Demo" in _po9 and "kein EGS1" in _po9 and _p9b == 1 and "fremde Datei" in _po9b and _p9c == 0 and "PRÜFUNG EINGANG: bestanden" in _po9c and _p9d == 1, _po9 + _po9b + _po9c)
_a9, _ao9 = _run9("node", "tools/eingang.mjs", "aufraeumen", "work/eingang_dateien.json")
_rest9 = sorted(os.listdir(os.path.join(_t9, "eingang")))
check("Eingang aufräumen: nur eingespielte Dateien und Test entfernt, Bestätigung bleibt ohne --mit-b liegen",
      _a9 == 0 and _rest9 == ["20261110T062000Z-00000003.bin"] and "1 Bestätigung(en) bleiben liegen" in _ao9, _ao9 + str(_rest9))

# ---------- V5.9.2 Morgen-Update (morgen-1.0): nur Tageswerte, Workouts und Plan; das Nacht-Update danach ersetzt statt ergänzt ----------
_t10 = tempfile.mkdtemp()
json.dump({"activities": [], "days": [{"date": "2026-11-09", "hrv": 70, "rhr": 50, "sleepH": 7.5, "sleepScore": 80, "kcalOut": 2900}], "config": {},
           "planned": [{"date": "2026-11-09", "title": "Alt", "sport": "rad", "dur_s": 3600}, {"date": "2026-11-10", "title": "Alt morgen", "sport": "lauf", "dur_s": 1800}],
           "workouts_neu": [{"wid": 1, "title": "alt"}]}, open(os.path.join(_t10, "d.json"), "w"))
_morgen = {"lauf": "morgen", "days": [{"date": "2026-11-10", "hrv": 66, "rhr": 51, "sleepH": 6.9, "sleepScore": 71}],
           "planned": [{"date": "2026-11-10", "title": "Lauf locker", "sport": "lauf", "dur_s": 3000, "wid": 5, "quelle": "Enduco über Garmin", "steps": []}],
           "planned_range": ["2026-11-10", "2026-11-24"], "workouts_neu": [{"wid": 7, "title": "Rad Grundlage", "sport": "cycling", "dur_s": 5400}]}
json.dump(_morgen, open(os.path.join(_t10, "m.json"), "w"))
merge_daily.main(os.path.join(_t10, "d.json"), os.path.join(_t10, "m.json"))
_m10 = json.load(open(os.path.join(_t10, "d.json")))
_nacht = {"lauf": "nacht", "days": [{"date": "2026-11-10", "hrv": 66, "rhr": 51, "sleepH": 6.9, "sleepScore": 71, "kcalOut": 2750}],
          "planned": [{"date": "2026-11-10", "title": "Lauf locker", "sport": "lauf", "dur_s": 3000, "wid": 5, "quelle": "Enduco über Garmin", "steps": []},
                      {"date": "2026-11-11", "title": "Rad", "sport": "rad", "dur_s": 3600}], "planned_range": ["2026-11-10", "2026-11-24"],
          "workouts_neu": [{"wid": 7, "title": "Rad Grundlage", "sport": "cycling", "dur_s": 5400}]}
json.dump(_nacht, open(os.path.join(_t10, "n.json"), "w"))
merge_daily.main(os.path.join(_t10, "d.json"), os.path.join(_t10, "n.json"))
_n10 = json.load(open(os.path.join(_t10, "d.json")))
check("Morgen-Update: Werte der Nacht und Workout des Tages da, Stand «Morgen-Update», kein Verbrauch für den laufenden Tag",
      [d["date"] for d in _m10["days"]] == ["2026-11-09", "2026-11-10"] and _m10["days"][1]["hrv"] == 66 and "kcalOut" not in _m10["days"][1]
      and [p["title"] for p in _m10["planned"]] == ["Alt", "Lauf locker"] and _m10["workouts_neu"][0]["wid"] == 7 and _m10.get("updated_lauf") == "Morgen-Update")
check("Nacht-Update danach: gleiche Tage und Workouts ersetzt, nicht ergänzt",
      [d["date"] for d in _n10["days"]] == ["2026-11-09", "2026-11-10"] and _n10["days"][1]["kcalOut"] == 2750
      and [p["title"] for p in _n10["planned"]] == ["Alt", "Lauf locker", "Rad"] and len(_n10["workouts_neu"]) == 1 and _n10.get("updated_lauf") == "Nacht-Update")

# ---------- V9.7 Tag-Update (tag-update-1.0): Einheiten bis jetzt ohne FIT-Daten; das Nacht-Update danach ergänzt dieselbe Einheit, nichts doppelt ----------
_t11 = tempfile.mkdtemp()
json.dump({"activities": [], "days": [], "config": {}}, open(os.path.join(_t11, "d.json"), "w"))
_akt = {"garmin_id": 4711, "type": "running", "name": "Lauf am Mittag", "start_local": "2026-11-10 12:05:00", "duration_s": 3600,
        "distance_m": 10500, "avg_hr": 150, "hr_zones_s": [300, 3000, 300, 0, 0]}
json.dump({"lauf": "tag", "activities": [_akt], "days": [{"date": "2026-11-10", "hrv": 66, "rhr": 51}]}, open(os.path.join(_t11, "t.json"), "w"))
merge_daily.main(os.path.join(_t11, "d.json"), os.path.join(_t11, "t.json"))
_tg = json.load(open(os.path.join(_t11, "d.json")))
check("Tag-Update: Einheit von heute mit Last da (ohne FIT), Stand «Tag-Update»",
      len(_tg["activities"]) == 1 and _tg["activities"][0]["id"] == "g4711" and _tg["activities"][0]["tss"] > 0 and "mv" not in _tg["activities"][0]
      and _tg.get("updated_lauf") == "Tag-Update")
json.dump({"lauf": "tag", "activities": [_akt]}, open(os.path.join(_t11, "t2.json"), "w"))
merge_daily.main(os.path.join(_t11, "d.json"), os.path.join(_t11, "t2.json"))
json.dump({"lauf": "nacht", "activities": [_akt]}, open(os.path.join(_t11, "n.json"), "w"))
merge_daily.main(os.path.join(_t11, "d.json"), os.path.join(_t11, "n.json"))
_tn = json.load(open(os.path.join(_t11, "d.json")))
check("Tag-Update zweimal und Nacht-Update danach: dieselbe Einheit, nicht doppelt, Last unverändert",
      len(_tn["activities"]) == 1 and _tn["activities"][0]["tss"] == _tg["activities"][0]["tss"] and _tn.get("updated_lauf") == "Nacht-Update")

# V9.57.0 akt-stand-1.0: Tag- und Nacht-Update führen den Stand der Einheiten, das Morgen-Update lässt ihn stehen
check("Stand der Einheiten (akt_stand): Tag- und Nacht-Update setzen ihn", re.fullmatch(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}", str(_tg.get("akt_stand"))) is not None and re.fullmatch(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}", str(_tn.get("akt_stand"))) is not None)
_tn["akt_stand"] = "2026-12-05 10:15"; json.dump(_tn, open(os.path.join(_t11, "d.json"), "w"))
json.dump({"lauf": "morgen", "days": [{"date": "2026-11-10", "hrv": 67}]}, open(os.path.join(_t11, "m.json"), "w"))
merge_daily.main(os.path.join(_t11, "d.json"), os.path.join(_t11, "m.json"))
_tm = json.load(open(os.path.join(_t11, "d.json")))
check("Morgen-Update lässt den Stand der Einheiten stehen", _tm.get("akt_stand") == "2026-12-05 10:15" and _tm.get("updated_lauf") == "Morgen-Update")

# V9.99.103 akt-stand-2.0 (H4b): der Stand der Einheiten rückt nur vor, wenn der Abruf der Aktivitäten eine Antwort brachte (auch eine leere Liste)
json.dump({"lauf": "tag", "days": [{"date": "2026-11-10", "hrv": 68}]}, open(os.path.join(_t11, "t3.json"), "w"))
merge_daily.main(os.path.join(_t11, "d.json"), os.path.join(_t11, "t3.json"))
_t3 = json.load(open(os.path.join(_t11, "d.json")))
check("Tag-Update ohne «activities» (Abruf fehlgeschlagen): Stand der Einheiten bleibt, Lauf wird trotzdem vermerkt", _t3.get("akt_stand") == "2026-12-05 10:15" and _t3.get("updated_lauf") == "Tag-Update")
json.dump({"lauf": "nacht", "days": [{"date": "2026-11-10", "hrv": 69}]}, open(os.path.join(_t11, "n2.json"), "w"))
merge_daily.main(os.path.join(_t11, "d.json"), os.path.join(_t11, "n2.json"))
check("Nacht-Update ohne «activities»: Stand der Einheiten bleibt", json.load(open(os.path.join(_t11, "d.json"))).get("akt_stand") == "2026-12-05 10:15")
json.dump({"lauf": "tag", "activities": [], "days": [{"date": "2026-11-10", "hrv": 70}]}, open(os.path.join(_t11, "t4.json"), "w"))
merge_daily.main(os.path.join(_t11, "d.json"), os.path.join(_t11, "t4.json"))
check("Tag-Update mit leerer Liste (Abruf ok, keine Einheiten): Stand der Einheiten rückt vor", json.load(open(os.path.join(_t11, "d.json"))).get("akt_stand") != "2026-12-05 10:15")
_tn2 = json.load(open(os.path.join(_t11, "d.json"))); _tn2["akt_stand"] = "2026-12-05 10:15"; json.dump(_tn2, open(os.path.join(_t11, "d.json"), "w"))
json.dump({"lauf": "nacht", "activities": [], "days": [{"date": "2026-11-10", "hrv": 71}]}, open(os.path.join(_t11, "n3.json"), "w"))
merge_daily.main(os.path.join(_t11, "d.json"), os.path.join(_t11, "n3.json"))
check("Nacht-Update mit leerer Liste: Stand der Einheiten rückt vor", json.load(open(os.path.join(_t11, "d.json"))).get("akt_stand") != "2026-12-05 10:15")

# ---------- V5.9.6 Laktat-Einzelmessungen über die Zeit (laktat-drift-1.0, erfundene Sekundenreihe) ----------
import series as SER14  # noqa: E402
import laktat_vorschau as LV14  # noqa: E402
_S14 = SER14.Session()
_S14.sport, _S14.start = 2, 1_000_000
_ts, _pw = [], []
for _i in range(0, 600):                     # 10 min fahren (Timer läuft)
    _ts.append(_S14.start + _i); _pw.append(220)
for _i in range(600, 640):                   # 40 s angehalten, Timer läuft weiter (0 W)
    _ts.append(_S14.start + _i); _pw.append(0)
_t = _S14.start + 640 + 90                   # 90 s Lücke: Timer gestoppt für die Messung
for _i in range(0, 120):                     # weiterfahren
    _ts.append(_t + _i); _pw.append(215)
_S14.ts, _S14.pw = _ts, _pw
_S14.cad = [85 if p_ else 0 for p_ in _pw]
_S14.hr = [140] * len(_ts)
_z14 = LV14.zeitpunkt(_S14, _S14.start + 599)
check("Laktat-Zeitpunkt: Fahrzeit bis zum Blockende, Pause bis zum Weiterfahren und gestoppter Timer",
      _z14 == {"t_s": 600, "el_s": 599, "pause_s": 40 + 90, "pause_timer_s": 90}, str(_z14))
_D14 = {"laktat_vorschau": [{"id": "check-z", "art": "check", "status": "vorschau", "sport": "rad", "datum": "2026-05-10", "aktivitaet": "g9", "datei": "Notiz",
        "fenster": ["18:00:00", "18:09:59"], "zeilen": [{"x": 220, "la": 1.4, "quelle": {"stelle": "Notiz"}}],
        "kandidaten": [{"x": 220, "hr": 140, "np": 221, "uhr": "18:10", "kj_vor": 120, "win_s": 600, "hr30": 141, **_z14}]}], "lactate": [], "audit": []}
merge_daily.laktat_uebernehmen(_D14, "check-z")
_e14 = _D14["lactate"][0]
check("Bestätigung (B1) nimmt Zeitpunkt, Pause und Fenster mit", _e14["t_s"] == 600 and _e14["pause_timer_s"] == 90 and _e14["fenster"] == ["18:00:00", "18:09:59"] and _e14["uhr"] == "18:10", str(_e14))

# ---------- V5.9.4 Testkalender mit CSS-Tests (css-2.0) ----------
_t13 = tempfile.mkdtemp()
json.dump({"activities": [], "days": [], "config": {}, "updated": "08.11.2026 23:26", "tests": [{"date": "2026-11-21", "kind": "check", "note": "x", "status": "vorschlag"}]}, open(os.path.join(_t13, "d.json"), "w"))
json.dump({"tests": [{"date": "2026-12-03", "kind": "css", "note": "erster", "status": "geplant"}, {"date": "2026-11-21", "kind": "check", "note": "x", "status": "vorschlag"}]},
          open(os.path.join(_t13, "n.json"), "w"))
merge_daily.main(os.path.join(_t13, "d.json"), os.path.join(_t13, "n.json"))
_d13 = json.load(open(os.path.join(_t13, "d.json")))
check("Testkalender: CSS-Termine über «tests» (ganze Liste), Stand bleibt", [t["kind"] for t in _d13["tests"]] == ["css", "check"] and _d13["updated"] == "08.11.2026 23:26")

# ---------- V5.9.1 Trainingslast mit LT2 (last-2.0, erfundene Werte) ----------
import last as LAST  # noqa: E402
_cfg11 = {"ftp": 300, "last_ref": {"rad": [{"ab": "2026-05-01", "lt2_w": 250, "status": "vorläufig", "quelle": "Test"}]}}
_A11 = [{"id": "r1", "date": "2026-11-08", "sport": "rad", "dur": 9000, "np": 210, "tss": 123, "indoor": True},
        {"id": "r0", "date": "2025-06-01", "sport": "rad", "dur": 3600, "np": 250, "tss": 80, "indoor": True},
        {"id": "l1", "date": "2026-11-07", "sport": "lauf", "dur": 3600, "tss": 70},
        {"id": "w1", "date": "2026-11-06", "sport": "wandern", "dur": 14400, "tss": 90},
        {"id": "r2", "date": "2026-11-05", "sport": "rad", "dur": 3600, "tss": 50}]
_D11 = {"config": _cfg11, "activities": copy.deepcopy(_A11)}
_n11 = LAST.alle(_D11)
_t11 = {a["id"]: a.get("tl2") for a in _D11["activities"]}
check("Trainingslast last-2.0: Fahrt NP 210 W, Timer 2:30:00 mit LT2 250 W → 176 ± 1 (Garmin-Last 123 bleibt)", abs(_t11["r1"] - 176) <= 1, str(_t11))
check("Trainingslast: vor dem ersten Test gilt der erste (gekennzeichnet), Lauf/Wandern/Rad ohne NP wie bisher, tss nie überschrieben",
      _t11["r0"] == 100 and LAST.ref_fuer(_cfg11, "2025-06-01")[1] is True and _t11["l1"] == 70 and _t11["w1"] == 90 and _t11["r2"] == 50
      and [a["tss"] for a in _D11["activities"]] == [a["tss"] for a in _A11] and _n11 == 2 and _D11["versions"]["last"]["v"] == "last-2.1", str(_t11))
# last-2.1 (Prüfbericht 13.11.2026, Befunde 5–7): eine LT2 gilt nur für ihr System; draussen ohne eigene LT2 nach Puls (Schwellenpuls Rad)
_cfg21 = {"ftp": 300, "lthr": {"rad": 170, "default": 175}, "last_ref": {"rad": [{"ab": "2026-05-01", "lt2_w": 250, "system": "rolle"}]}}
_A21 = [{"id": "z", "date": "2026-11-08", "sport": "rad", "dur": 3600, "np": 225, "hr": 140, "tss": 56, "indoor": True},
        {"id": "d", "date": "2026-11-08", "sport": "rad", "dur": 10800, "np": 229, "hr": 153, "tss": 150},
        {"id": "d0", "date": "2026-11-07", "sport": "rad", "dur": 3600, "np": 200, "tss": 40},
        {"id": "dk", "date": "2026-11-06", "sport": "rad", "dur": 3600, "hr": 130, "tss": 58},
        {"id": "dh", "date": "2026-11-05", "sport": "rad", "dur": 3600, "np": 260, "hr": 200, "tss": 75}]
_D21 = {"config": _cfg21, "activities": copy.deepcopy(_A21)}
_n21 = LAST.alle(_D21)
_t21 = {a["id"]: (a.get("tl2"), a.get("tl2q")) for a in _D21["activities"]}
check("Trainingslast last-2.1: Rolle gegen die LT2 der Rolle, draussen nach Puls statt mit der Rolle-LT2",
      _t21["z"] == (round((225 / 250) ** 2 * 100), "lt2-rolle") and _t21["d"] == (round(3 * (153 / 170) ** 2 * 100), "puls") and _n21 == 3, str(_t21))
check("Trainingslast last-2.1: draussen ohne Puls bleibt wie geliefert (gekennzeichnet), ohne Leistung wie bisher, Puls über der Schwelle höchstens 1,15²",
      _t21["d0"] == (40, "wie geliefert") and _t21["dk"] == (58, "wie geliefert") and _t21["dh"] == (round(1.15 ** 2 * 100), "puls")
      and [a["tss"] for a in _D21["activities"]] == [a["tss"] for a in _A21], str(_t21))
_cfg21b = dict(_cfg21, last_ref={"rad": [{"ab": "2026-05-01", "lt2_w": 250, "system": "rolle"}, {"ab": "2026-10-01", "lt2_w": 262, "system": "draussen"}]})
_D21b = {"config": _cfg21b, "activities": copy.deepcopy(_A21)}
LAST.alle(_D21b)
_t21b = {a["id"]: (a.get("tl2"), a.get("tl2q")) for a in _D21b["activities"]}
check("Trainingslast last-2.1: eigene LT2 für draussen gilt nur draussen; Einträge ohne System gelten für die Rolle",
      _t21b["d"] == (round(3 * (229 / 262) ** 2 * 100), "lt2-draussen") and _t21b["z"][1] == "lt2-rolle"
      and LAST.ref_fuer({"last_ref": {"rad": [{"ab": "2026-01-01", "lt2_w": 250}]}}, "2026-11-01", "rolle")[0]["lt2_w"] == 250
      and LAST.ref_fuer({"last_ref": {"rad": [{"ab": "2026-01-01", "lt2_w": 250}]}}, "2026-11-01", "draussen")[0] is None, str(_t21b))
_cfg11b = dict(_cfg11, last_ref={"rad": [{"ab": "2026-05-01", "lt2_w": 250}, {"ab": "2026-12-05", "lt2_w": 262}]})
check("Trainingslast: je Datum gilt der letzte Test davor", LAST.ref_fuer(_cfg11b, "2026-12-04")[0]["lt2_w"] == 250 and LAST.ref_fuer(_cfg11b, "2026-12-05")[0]["lt2_w"] == 262)
_V11 = LAST.vergleich(_D11, 2, "2026-11-08")
check("Trainingslast: Vergleich je Woche und Sportart bisher → neu (nur Rad ändert)", _V11["2026-11-02"]["rad"] == [123 + 50, 176 + 50] and _V11["2026-11-02"]["lauf"] == [70, 70], json.dumps(_V11))
_t12 = tempfile.mkdtemp()
json.dump({"activities": [], "days": [], "config": {"ftp": 300}}, open(os.path.join(_t12, "d.json"), "w"))
json.dump({"config": {"last_ref": _cfg11["last_ref"]}, "activities": [{"garmin_id": 88, "name": "Rolle", "type": "virtual_ride", "start_local": "2026-11-09T18:00:00",
           "duration_s": 3600, "distance_m": 30000, "elev_gain_m": 0, "avg_hr": 140, "avg_power": 220, "np": 230}]}, open(os.path.join(_t12, "n.json"), "w"))
merge_daily.main(os.path.join(_t12, "d.json"), os.path.join(_t12, "n.json"))
_a12 = json.load(open(os.path.join(_t12, "d.json")))["activities"][0]
check("Nacht-Update: neue Radeinheit bekommt tl2 gleich mit, tss weiter mit der Garmin-FTP", _a12["tss"] == round((230 / 300) ** 2 * 100) and _a12["tl2"] == round((230 / 250) ** 2 * 100), str(_a12))
_d12 = json.load(open(os.path.join(_t12, "d.json")))
_d12["updated"] = "08.11.2026 23:26"; json.dump(_d12, open(os.path.join(_t12, "d.json"), "w"))
json.dump({"config": {"last_ref": {"rad": [{"ab": "2026-04-29", "lt2_w": 270}]}}}, open(os.path.join(_t12, "c.json"), "w"))
merge_daily.main(os.path.join(_t12, "d.json"), os.path.join(_t12, "c.json"))
_e12 = json.load(open(os.path.join(_t12, "d.json")))
check("Nur config eingespielt: tl2 neu gerechnet, «Daten vom …» bleibt beim letzten Garmin-Abruf",
      _e12["activities"][0]["tl2"] == round((230 / 270) ** 2 * 100) and _e12["updated"] == "08.11.2026 23:26", str(_e12.get("updated")))


# ---------- V6.1 Garmin-Notizen (notizen-1.0) und Tageswerte (wellness-1.0) – erfundene Notiz und Werte ----------
import notizen as NZ  # noqa: E402
import wellness as WL  # noqa: E402
_NOTIZ = """Verpflegung / Train your Gut:
- Ca. 15 min vor Start: Riegel X (50 g, 25 g KH)
- Min 35: Gel A (25 g KH)
- Min 70: Gel B (25 g KH)
- Während der Fahrt: 1 Bidon 500 ml mit Pulver Y (20 g KH, 300 mg Natrium), Trinkzeitpunkte nicht erfasst
- 2 Gels C à 22 g KH
Total während der Fahrt: 114 g KH in 1:55 h ≈ 59 g KH/h
Vorher: 4 Reiswaffeln (~30 g KH) ca. 2 h vor Start

Laktat (Messgerät Z, Rolle Q):
- Min 40: 1,7 mmol/l | 10 min davor (30–40): Ø 205 W, Ø HF 138 | Pause 3:10 min, 2× gestochen
- Min 95: 2,1 mmol/l | 10 min Fahren davor (84:20–94:20): Ø 204 W, Ø HF 143 | Stopp ab 94:20, Pause 0:55 min
Wert jeweils ca. 1 min nach Abstechen.

Gefühl: gut"""
_r = NZ.lesen(_NOTIZ)
_la = _r["laktat"]
check("Notiz lesen: zwei Laktatmessungen mit Block, Ø W, Ø HF und Pause laut Notiz",
      [(e["t_min"], e["la"], e["w"], e["hr"], e["von_s"], e["bis_s"], e["pause_s"]) for e in _la] == [(40, 1.7, 205, 138, 1800, 2400, 190), (95, 2.1, 204, 143, 5060, 5660, 55)], str(_la))
check("Notiz lesen: Bemerkung im Laktat-Abschnitt gilt für jede Messung, Stiche und Stopp wörtlich als Hinweis",
      all("Notiz: Wert jeweils ca. 1 min nach Abstechen." in e["hinweise"] for e in _la) and "Notiz: Pause 3:10 min, 2× gestochen" in _la[0]["hinweise"]
      and "Notiz: Stopp ab 94:20, Pause 0:55 min" in _la[1]["hinweise"], str([e["hinweise"] for e in _la]))
_fu = _r["fueling"]
check("Notiz lesen: Verpflegung während der Fahrt mit und ohne Zeitpunkt, «2 × 22 g», Wasser und Natrium nur wo genannt",
      [(e["t_min"], e["kh_g"]) for e in _fu["waehrend"]] == [(35, 25), (70, 25), (None, 20), (None, 44)] and _fu["waehrend"][2]["wasser_ml"] == 500
      and _fu["waehrend"][2]["natrium_mg"] == 300 and _fu["waehrend"][0]["wasser_ml"] is None and _fu["waehrend"][3].get("rechnung") == "2 × 22 g KH", str(_fu["waehrend"]))
check("Notiz lesen: «vor Start» und «Vorher» nie mitgezählt (Zeitpunkt negativ, ungefähr gekennzeichnet), Total mit Dauer",
      [(e["t_min"], e["kh_g"], e.get("ungefaehr", False)) for e in _fu["vorher"]] == [(-15, 25, False), (-120, 30, True)]
      and _fu["total"]["kh_g"] == 114 and _fu["total"]["dauer_s"] == 6900, str(_fu["vorher"]))
check("Notiz lesen: Text ausserhalb der Abschnitte wird nicht gelesen", not any("Gefühl" in str(x) for x in (_fu["bemerkungen"], _la)))

_t20 = tempfile.mkdtemp()
_D20 = {"activities": [{"id": "g501", "gid": "g501", "sport": "rad", "typ": "Zwift", "name": "Rolle", "date": "2026-11-03", "start": "18:00", "km": 60, "hm": 0, "dur": 7000, "mv": 6950},
                       {"id": "f777", "gid": "g777", "sport": "rad", "typ": "Rennrad", "name": "Ausfahrt", "date": "2026-10-20", "start": "09:00", "km": 80, "hm": 900, "dur": 10800},
                       {"id": "g888", "gid": "g888", "sport": "schwimm", "typ": "Schwimmbad", "name": "Technik", "date": "2026-11-02", "start": "07:00", "km": 2, "hm": 0, "dur": 3000},
                       {"id": "g999", "gid": "g999", "sport": "rad", "typ": "Rennrad", "name": "Kurz", "date": "2026-11-01", "start": "12:00", "km": 20, "hm": 100, "dur": 1800}],
        "days": [], "config": {}, "lactate": [{"id": "alt1", "kind": "check", "date": "2026-10-20", "activity": "g777", "t_s": 3610, "lactate": 1.4, "w": 200}],
        "fueling": [], "audit": []}
json.dump(_D20, open(os.path.join(_t20, "d.json"), "w"))
_N20 = {"lauf": "nacht",
        "activities": [{"garmin_id": 501, "name": "Rolle", "type": "virtual_ride", "start_local": "2026-11-03T18:00:00", "duration_s": 7000, "notiz": _NOTIZ}],
        "notizen_garmin": {"777": "Laktat:\n- Min 60: 1,4 mmol/l | 10 min davor (50–60): Ø 200 W, Ø HF 135\n- Min 120: 1,9 mmol/l | 10 min davor (110–120): Ø 201 W, Ø HF 140",
                           "g888": "Verpflegung:\n- Min 20: Gel (25 g KH)", "999": "Verpflegung:\n- Min 10: Gel (25 g KH)\nTotal: 25 g KH", "12345": None},
        "days": [{"date": "2026-11-03", "readiness": 64, "readinessLevel": "MODERATE", "bodyBattery": 71, "bbSleep": 48, "stress": 31, "stressHighMin": 40,
                  "bbHigh": 90, "bbLow": 18, "sleepStress": 19}, {"date": "2026-11-02", "hrv": None, "stress": None}]}
json.dump(_N20, open(os.path.join(_t20, "n.json"), "w"))
merge_daily.main(os.path.join(_t20, "d.json"), os.path.join(_t20, "n.json"))
_d20 = json.load(open(os.path.join(_t20, "d.json")))
_G20 = _d20["garmin_notizen"]
check("Notizen: wörtlich je Garmin-ID gespeichert (nicht in der Aktivität), leere Notiz als «ohne Text» abgerufen",
      _G20["g501"]["text"] == _NOTIZ and _G20["g12345"]["text"] is None and "notiz" not in _d20["activities"][-1] and set(_G20) == {"g501", "g777", "g888", "g999", "g12345"}, str(list(_G20)))
_lv20 = {p["id"]: p for p in _d20["laktat_vorschau"]}
check("Notizen → Laktat: Vorschau je Messung mit Werten laut Notiz, Zeitpunkt = Blockende, Fenster, Pause und Quelle",
      set(_lv20) == {"ln-g501-40", "ln-g501-95", "ln-g777-120"} and _lv20["ln-g501-40"]["kandidaten"] == [{"x": 205, "hr": 138, "np": None, "t_s": 2400, "win_s": 600, "pause_s": 190}]
      and _lv20["ln-g501-95"]["block"] == "Min 84:20–94:20" and _lv20["ln-g501-40"]["status"] == "vorschau"
      and "nicht aus FIT nachgerechnet" in _lv20["ln-g501-40"]["hinweise"][0] and _lv20["ln-g501-40"]["zeilen"][0]["quelle"]["stelle"].startswith("Garmin-Notiz der Aktivität: «Min 40: 1,7"), str(_lv20.get("ln-g501-40")))
check("Notizen → Laktat: dieselbe Messung schon in lactate (gleiche Aktivität über die gid, ±2 min) → keine Vorschau, Hinweis",
      "ln-g777-60" not in _lv20 and any("Min 60: schon als Laktatmessung erfasst" in h["text"] for h in _d20["notizen_hinweise"]), str(_d20["notizen_hinweise"]))
_fv20 = {p["id"]: p for p in _d20.get("fueling_vorschau", [])}
check("Notizen → Verpflegung: Vorschau nur für Rad/Laufen ab 40 min; Summe 114 g = Total, vorher nicht gezählt",
      set(_fv20) == {"fn-g501"} and _fv20["fn-g501"]["pruefung"] == "ok" and _fv20["fn-g501"]["summe_kh_g"] == 114 and len(_fv20["fn-g501"]["vorher"]) == 2
      and _fv20["fn-g501"]["status"] == "vorschau" and _d20["fueling"] == [], str(_fv20))
check("Tageswerte: Readiness, Body Battery, Stress und Schlaf-Stress übernommen, leere Tage ohne Eintrag, Version wellness-1.0",
      _d20["days"] == [{"date": "2026-11-03", "readiness": 64, "readinessLevel": "MODERATE", "bodyBattery": 71, "bbSleep": 48, "stress": 31, "stressHighMin": 40,
                        "bbHigh": 90, "bbLow": 18, "sleepStress": 19}] and _d20["versions"]["wellness"]["v"] == "wellness-1.0" and _d20["versions"]["notizen"]["v"] == "notizen-1.0", str(_d20["days"]))
# B1: Laktat aus der Notiz bestätigen; Verpflegung auf der Seite gespeichert (fueling «fn-…»)
_ev = copy.deepcopy(_fv20["fn-g501"]["events"])
json.dump({"laktat_bestaetigt": ["ln-g501-40"], "fueling_add": [{"id": "fn-g501", "v": "fueling-1.0", "activity_id": "g501", "date": "2026-11-03", "sport": "rad",
           "status": "protokolliert", "quelle": "Garmin-Notiz der Aktivität", "events": _ev, "gi": [], "notiz": ""}]}, open(os.path.join(_t20, "b.json"), "w"))
merge_daily.main(os.path.join(_t20, "d.json"), os.path.join(_t20, "b.json"))
_d21 = json.load(open(os.path.join(_t20, "d.json")))
_l21 = next(l for l in _d21["lactate"] if l["id"] == "ln-g501-40")
check("Notizen → B1: Messung übernommen mit Zeitpunkt, Block, Pause und Quelle laut Notiz; Vorschau «übernommen» und nicht neu angelegt",
      _l21["lactate"] == 1.7 and _l21["w"] == 205 and _l21["hr_avg"] == 138 and _l21["t_s"] == 2400 and _l21["win_s"] == 600 and _l21["pause_s"] == 190
      and _l21["activity"] == "g501" and "nicht aus FIT" in _l21["note"]
      and [p["status"] for p in _d21["laktat_vorschau"] if p["id"] == "ln-g501-40"] == ["übernommen"], str(_l21))
check("Notizen → Verpflegung auf der Seite gespeichert: Vorschau «übernommen», Eintrag zählt als eigener (Garmin-Protokoll tritt zurück)",
      [p["status"] for p in _d21["fueling_vorschau"]] == ["übernommen"] and [e["id"] for e in _d21["fueling"]] == ["fn-g501"], str(_d21.get("fueling_vorschau")))
# Notiz in Garmin geändert bzw. gelöscht: eigene Vorschauen folgen (alte Fassung im Audit), übernommene bleiben
json.dump({"notizen_garmin": {"501": _NOTIZ.replace("2,1 mmol/l", "2,3 mmol/l"), "777": ""}}, open(os.path.join(_t20, "c.json"), "w"))
merge_daily.main(os.path.join(_t20, "d.json"), os.path.join(_t20, "c.json"))
_d22 = json.load(open(os.path.join(_t20, "d.json")))
_lv22 = {p["id"]: p for p in _d22["laktat_vorschau"]}
check("Notiz geändert: Vorschau neu (2,3 statt 2,1 mmol/l), übernommene Messung unverändert; gelöschte Notiz entfernt ihre Vorschau – alles im Audit",
      _lv22["ln-g501-95"]["zeilen"][0]["la"] == 2.3 and _lv22["ln-g501-40"]["status"] == "übernommen" and "ln-g777-120" not in _lv22
      and _d22["garmin_notizen"]["g777"]["text"] is None
      and {a["was"] for a in _d22["audit"]} >= {"Garmin-Notiz geändert", "Garmin-Notiz gelöscht", "Laktat-Vorschau ersetzt (Notiz geändert)", "Laktat-Vorschau entfernt (nicht mehr in der Notiz)"},
      str({a["was"] for a in _d22["audit"]}))
# Audit V6.4 B2: aus FIT nachgerechnete Vorschau mit derselben ID (laktat_vorschau.py --extra) bleibt beim nächsten Update stehen
_d23 = copy.deepcopy(_d22)
_fit = {"id": "ln-g501-95", "status": "vorschau", "art": "check", "sport": "rad", "datum": "2026-11-03", "aktivitaet": "g501", "datei": "Garmin-Verbindung",
        "zeilen": [{"x": 203, "la": 2.3, "quelle": {"stelle": "Chat"}}], "zuordnung": "unklar", "regel": "1 Blöcke bei 203 W in der Aktivität; Zuordnung offen",
        "kandidaten": [{"x": 203, "hr": 144, "np": 205, "t_s": 5660, "uhr": "19:34", "hr30": 146}], "fenster": ["19:24:20", "19:34:20"], "hinweise": []}
_d23["laktat_vorschau"] = [p for p in _d23["laktat_vorschau"] if p["id"] != "ln-g501-95"] + [copy.deepcopy(_fit)]
_n23 = len(_d23.get("audit", []))
NZ.ableiten(_d23)
_p23 = next(p for p in _d23["laktat_vorschau"] if p["id"] == "ln-g501-95")
check("Notizen (Audit V6.4 B2): aus FIT nachgerechnete Vorschau mit gleicher ID wird nicht durch die Notiz-Fassung ersetzt und nicht entfernt",
      _p23 == _fit and not any("Laktat-Vorschau" in a["was"] for a in _d23["audit"][_n23:]), str(_p23.get("regel")))
check("Notizen offen: Aktivitäten mit Garmin-ID ohne abgerufene Notiz, neueste zuerst",
      NZ.offen({"activities": [{"gid": "g1", "date": "2026-01-01"}, {"gid": "g2", "date": "2026-02-01"}, {"id": "x", "date": "2026-03-01"}, {"gid": "g3", "date": "2025-12-01"}],
                "garmin_notizen": {"g3": {"text": None}}}, 5) == (["2", "1"], 2))
check("Notiz nur mit Total: ein Eintrag ohne Zeitpunkt, so wie er dasteht",
      NZ._fueling_vorschau({"date": "2026-11-01", "sport": "rad"}, NZ.lesen("Verpflegung:\nTotal: 50 g KH in 1:40 h")["fueling"], "g1")["events"][0]["kh_g"] == 50)
check("Notiz mit zwei KH-Angaben in einer Zeile: nicht gezählt, Hinweis statt Rate",
      NZ.lesen("Verpflegung:\n- Min 30: 2 Gels (je 25 g KH, zusammen 50 g KH)")["fueling"]["waehrend"][0]["kh_g"] is None)
check("Lauf-Messung aus der Notiz: Pace als km/h und Pace mitgeführt",
      NZ._laktat_vorschau({"sport": "lauf", "date": "2026-11-01"}, NZ.lesen("Laktat:\n- Min 30: 2,0 mmol/l | 10 min davor (20–30): Ø 5:00 /km, Ø HF 150")["laktat"][0], "g5")["zeilen"][0]
      == {"x": 12.0, "la": 2.0, "hf": 150, "quelle": {"stelle": "Garmin-Notiz der Aktivität: «Min 30: 2,0 mmol/l | 10 min davor (20–30): Ø 5:00 /km, Ø HF 150»"}, "pace_s": 300})

_us = {"bodyBatteryAtWakeTime": 77, "bodyBatteryDuringSleep": 52, "averageStressLevel": 28, "highStressDuration": 3660, "bodyBatteryHighestValue": 95, "bodyBatteryLowestValue": 21}
check("Tageswerte aus get_user_summary: Aufwachen und Schlaf immer, Stress und Höchst-/Tiefstwert nur für abgeschlossene Tage",
      WL.aus_summary(_us) == {"bodyBattery": 77, "bbSleep": 52, "stress": 28, "stressHighMin": 61, "bbHigh": 95, "bbLow": 21}
      and WL.aus_summary(_us, abgeschlossen=False) == {"bodyBattery": 77, "bbSleep": 52}, str(WL.aus_summary(_us)))
check("Tageswerte: negative oder fehlende Garmin-Werte bleiben leer, Readiness nur mit Score",
      WL.aus_summary({"averageStressLevel": -1, "bodyBatteryAtWakeTime": None}) == {} and WL.aus_readiness({"score": 58, "level": "MODERATE"}) == {"readiness": 58, "readinessLevel": "MODERATE"}
      and WL.aus_readiness("No morning training readiness data found") == {})
check("Nachholen mit der kleinen Abfrage: nur das Tagesmittel, «zu wenig Daten» (negativ) bleibt leer",
      WL.aus_stress_summary({"avg_stress_level": 23, "max_stress_level": 90}) == {"stress": 23} and WL.aus_stress_summary({"avg_stress_level": -1}) == {})
_o = WL.offen({"config": {}}, "2026-11-13")
check("Tageswerte rückwirkend: ohne Zeiger die 20 Tage vor gestern; Readiness erst ab 1.8.2024; Ende bei 2020",
      _o["tage"][0] == "2026-11-11" and _o["tage"][-1] == "2026-10-23" and _o["neuer_zeiger"] == "2026-10-23"
      and WL.offen({"config": {"wellness_backfill": "2024-08-05"}}, "2026-11-13")["readiness"] == ["2024-08-04", "2024-08-03", "2024-08-02", "2024-08-01"]
      and WL.offen({"config": {"wellness_backfill": "2020-01-04"}}, "2026-11-13")["tage"] == ["2020-01-03", "2020-01-02", "2020-01-01"]
      and WL.offen({"config": {"wellness_backfill": "2020-01-01"}}, "2026-11-13")["fertig"] is True, str(_o))
# V9.47.0 alltag-1.0: aktive Kilokalorien und Schritte je Tag aus get_stats_range (erfundene Werte) – nur abgeschlossene Tage, nichts geschätzt, nur Anzeige
check("Alltag: kcalAktiv = active_calories, schritte = steps; unfertige Tage, Tage ohne Daten und unmögliche Werte fehlen",
      WL.aus_stats({"date": "2026-12-03", "total_calories": 3467, "active_calories": 1363, "resting_calories": 2104, "steps": 4580, "has_data": True, "is_partial": False})
      == {"date": "2026-12-03", "kcalAktiv": 1363, "schritte": 4580}
      and WL.aus_stats({"date": "2026-12-04", "active_calories": 50, "steps": 100, "has_data": True, "is_partial": True}) == {}
      and WL.aus_stats({"date": "2026-12-02", "active_calories": 50, "steps": 100, "has_data": False}) == {}
      and WL.aus_stats({"date": "2026-12-02", "active_calories": -1, "steps": None, "has_data": True, "is_partial": False}) == {}
      and WL.aus_stats({"date": "2026-12-02", "active_calories": 99999, "steps": 300000}) == {}
      and WL.aus_stats({"date": "2026-12-02", "active_calories": 0, "steps": 0}) == {"date": "2026-12-02", "kcalAktiv": 0, "schritte": 0}
      and WL.aus_stats({"date": "2026-12-02", "active_calories": 812.4}) == {"date": "2026-12-02", "kcalAktiv": 812}
      and WL.aus_stats(None) == {} and WL.aus_stats({"active_calories": 5}) == {})
_ar = {"start_date": "2026-12-01", "end_date": "2026-12-03", "days": [
    {"date": "2026-12-01", "active_calories": 515, "steps": 5003, "has_data": True, "is_partial": False},
    {"date": "2026-12-02", "has_data": False}, {"date": "2026-12-03", "active_calories": 1363, "steps": 4580, "has_data": True, "is_partial": False}]}
check("Alltag: ganze Antwort von get_stats_range → Tage für new.json (Tage ohne Wert fehlen)",
      WL.aus_stats_antwort(_ar) == [{"date": "2026-12-01", "kcalAktiv": 515, "schritte": 5003}, {"date": "2026-12-03", "kcalAktiv": 1363, "schritte": 4580}]
      and WL.aus_stats_antwort(None) == [] and WL.aus_stats_antwort({"days": None}) == [])
_ta = tempfile.mkdtemp()
json.dump(_ar, open(os.path.join(_ta, "stats.json"), "w"))
_ca = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "wellness.py"), "alltag", os.path.join(_ta, "stats.json")], capture_output=True, text=True)
check("Alltag: wellness.py alltag <datei> gibt die Tage für new.json aus", _ca.returncode == 0 and json.loads(_ca.stdout) == {"days": WL.aus_stats_antwort(_ar)}, _ca.stdout + _ca.stderr)
json.dump({"activities": [], "days": [{"date": "2026-12-01", "hrv": 70, "rhr": 50, "kcalOut": 2637}], "config": {}}, open(os.path.join(_ta, "d.json"), "w"))
json.dump({"days": WL.aus_stats_antwort(_ar)}, open(os.path.join(_ta, "n.json"), "w"))
merge_daily.main(os.path.join(_ta, "d.json"), os.path.join(_ta, "n.json"))
_ma = json.load(open(os.path.join(_ta, "d.json")))
check("Alltag: Zusammenführen ergänzt die Tage (bestehende Werte bleiben), Version alltag-1.0, keine Ampel-Version angefasst",
      _ma["days"] == [{"date": "2026-12-01", "hrv": 70, "rhr": 50, "kcalOut": 2637, "kcalAktiv": 515, "schritte": 5003}, {"date": "2026-12-03", "kcalAktiv": 1363, "schritte": 4580}]
      and _ma["versions"]["alltag"]["v"] == "alltag-1.0" and "wellness" not in _ma["versions"], str(_ma))
# V9.59.0 alltag-puls-1.0: 2-Minuten-Reihe von get_heart_rates (erfundene Werte) → Pulsverteilung des Tages, Fenster der Einheiten ausgenommen
_ms0 = 1796425200000                                  # 2026-12-05 00:00 Ortszeit
def _reihe(werte, ms0=_ms0):
    return [[ms0 + 120000 * i, w] for i, w in enumerate(werte)]
_pw = [50] * 30 + [75, 82, 91, 104, 112] + [64] * 5 + [150, 152, 148, 160, 171] + [88, 89]            # 47 Punkte à 2 min
_pa = {"calendarDate": "2026-12-05", "heartRateValues": _reihe(_pw)}
_fenster_lauf = [(_ms0 + 120000 * 40, _ms0 + 120000 * 45)]                                              # die fünf Punkte 150..171 liegen in einer Einheit
_pp = WL.aus_puls(_pa, _fenster_lauf)
_h = _pp["pulsAlltag"]["h"]
check("Alltags-Puls: Minuten je 5-bpm-Stufe ab 70, Einheitenfenster ausgenommen, Schlaf und Sitzen zählen nicht",
      _pp["date"] == "2026-12-05" and len(_h) == WL.PULS_STUFEN and _h[:9] == [0, 2, 2, 4, 2, 0, 2, 0, 2] and sum(_h[9:]) == 0 and round(sum(_h)) == 14
      and _pp["pulsAlltag"]["ex"] == 10 and _pp["pulsAlltag"]["min"] == 84 and _pp["pulsAlltag"]["v"] == 1 and _pp["pulsAlltag"]["bis"] == "01:32", str(_pp))
_pg = WL.aus_puls(_pa, [])
check("Alltags-Puls: ohne Fenster zählt auch der hohe Puls (letzte Stufe «160 und mehr»)",
      _pg["pulsAlltag"]["h"][15] == 2 and _pg["pulsAlltag"]["h"][16] == 4 and _pg["pulsAlltag"]["h"][18] == 4 and _pg["pulsAlltag"]["ex"] == 0 and _pg["pulsAlltag"]["min"] == 94, str(_pg))
_pl = WL.aus_puls({"calendarDate": "2026-12-05", "heartRateValues": [[_ms0, 90], [_ms0 + 3600000, 90]] + _reihe([None] * 4, _ms0 + 7200000)}, [])
check("Alltags-Puls: Lücken zählen höchstens 4 Minuten je Punkt, ungültige Werte zählen nicht", _pl["pulsAlltag"]["h"][4] == 8.0 and _pl["pulsAlltag"]["min"] == 8, str(_pl))
check("Alltags-Puls: leere oder fremde Antworten ergeben keinen Tag", WL.aus_puls(None) == {} and WL.aus_puls({"calendarDate": "2026-12-05", "heartRateValues": []}) == {} and WL.aus_puls({"heartRateValues": _reihe(_pw)}) == {})
_fl = WL._fenster({"activities": [{"date": "2026-12-05", "t0": 1796450000, "el": 3600, "dur": 3500}, {"date": "2026-12-05", "start": "17:35", "dur": 1800},
                                   {"date": "2026-12-04", "t0": 1796350000, "el": 3600}, {"date": "2026-12-05", "t0": 1796460000, "dur": 120}]}, "2026-12-05")
_sz = dt_mod.datetime(2026, 12, 5, 16, 35, tzinfo=dt_mod.timezone.utc).timestamp() * 1000                         # 17:35 Ortszeit im Winter
check("Fenster der Einheiten: t0 mit verstrichener Zeit, sonst Startzeit in Zürcher Ortszeit mit Dauer; andere Tage und Kurzes fehlen",
      len(_fl) == 2 and _fl[0] == (1796450000000.0, 1796450000000.0 + 3600000.0) and _fl[1] == (_sz, _sz + 1800000.0), str(_fl))
_tp = tempfile.mkdtemp()
json.dump({"activities": [{"date": "2026-12-05", "t0": (_ms0 + 120000 * 40) // 1000, "el": 600, "dur": 600}], "days": [{"date": "2026-12-05", "rhr": 46}], "config": {}}, open(os.path.join(_tp, "d.json"), "w"))
json.dump(_pa, open(os.path.join(_tp, "hr.json"), "w"))
_cp = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "wellness.py"), "puls", os.path.join(_tp, "d.json"), os.path.join(_tp, "hr.json")], capture_output=True, text=True)
_dp = json.load(open(os.path.join(_tp, "d.json")))
check("Alltags-Puls: wellness.py puls ergänzt den Tag in data.json (Ruhepuls bleibt), nimmt das Fenster der Einheit aus und führt die Version",
      _cp.returncode == 0 and _cp.stdout.startswith("PULS: 2026-12-05") and _dp["days"][0]["rhr"] == 46 and _dp["days"][0]["pulsAlltag"]["ex"] == 10 and sum(_dp["days"][0]["pulsAlltag"]["h"]) == 14
      and _dp["versions"]["alltag_puls"]["v"] == "alltag-puls-1.0" and len(_dp["activities"]) == 1, _cp.stdout + _cp.stderr + str(_dp.get("days")))
_cp2 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "wellness.py"), "puls", os.path.join(_tp, "d.json"), os.path.join(_tp, "fehlt.json")], capture_output=True, text=True)
check("Alltags-Puls: fehlende Antwort bricht nichts ab, data.json bleibt unverändert", _cp2.returncode == 0 and "übersprungen" in _cp2.stdout and json.load(open(os.path.join(_tp, "d.json"))) == _dp, _cp2.stdout + _cp2.stderr)
json.dump({"lauf": "morgen", "days": [{"date": "2026-12-05", "hrv": 70}]}, open(os.path.join(_tp, "m.json"), "w"))
merge_daily.main(os.path.join(_tp, "d.json"), os.path.join(_tp, "m.json"))
check("Alltags-Puls: ein späteres Update (Morgen/Tag/Nacht) lässt die Pulsverteilung des Tages stehen",
      json.load(open(os.path.join(_tp, "d.json")))["days"][0].get("pulsAlltag", {}).get("ex") == 10)
# V8.4 nacht-1.0: Nachtwerte aus get_sleep_data (erfundene Werte) – Hauttemperatur nur mit skinTempDataExists, nichts geschätzt
_sd = {"dailySleepDTO": {"calendarDate": "2026-11-18", "averageRespirationValue": 13.4, "averageSpO2Value": 95.6, "lowestSpO2Value": 87,
                         "sleepNeed": {"baseline": 450, "actual": 465}}, "avgSkinTempDeviationC": 0.34, "skinTempDataExists": True}
_n1 = WL.aus_schlafdaten(_sd)
_n2 = WL.aus_schlafdaten({**_sd, "skinTempDataExists": False})
_n3 = WL.aus_schlafdaten({"dailySleepDTO": {"calendarDate": "2026-11-18", "averageRespirationValue": None}})
check("Nachtwerte (nacht-1.0): Atemfrequenz, Hauttemperatur, SpO2, Schlafbedarf; ohne Hauttemperatur-Daten kein Wert; ohne Werte kein Tag",
      _n1 == {"date": "2026-11-18", "atem": 13.4, "haut": 0.3, "spo2": 96, "spo2min": 87, "schlafBedarf": 465} and "haut" not in _n2 and _n3 == {}
      and WL.NACHT_FELDER == ("atem", "haut", "spo2", "spo2min", "schlafBedarf"), str((_n1, _n2, _n3)))

# --- V6.2.3 garmin-export-1.0: Garmin-Datenexport → Verlauf (Format wie im echten Export, erfundene Werte) ---
import garmin_export as GX  # noqa: E402
_gx = tempfile.mkdtemp()
os.makedirs(os.path.join(_gx, "w")); os.makedirs(os.path.join(_gx, "m"))
json.dump([
    {"calendarDate": "2026-01-10", "sleepWindowConfirmationType": "ENHANCED_CONFIRMED_FINAL", "deepSleepSeconds": 3600, "lightSleepSeconds": 14400,
     "remSleepSeconds": 5400, "awakeSleepSeconds": 900, "avgSleepStress": 12.34, "sleepScores": {"overallScore": 88}},
    {"calendarDate": "2026-01-11", "sleepWindowConfirmationType": "OFF_WRIST", "deepSleepSeconds": 0, "lightSleepSeconds": 0, "awakeSleepSeconds": 0},
    {"calendarDate": "2026-01-12", "sleepWindowConfirmationType": "UNCONFIRMED"},
    {"calendarDate": "2021-03-01", "sleepWindowConfirmationType": "ENHANCED_CONFIRMED_FINAL", "deepSleepSeconds": 7200, "lightSleepSeconds": 18000, "awakeSleepSeconds": 600},
    {"napList": [{"napTimeSec": 1200, "calendarDate": "2026-01-10"}], "retro": False}], open(os.path.join(_gx, "w", "2026-01-01_2026-04-01_12345678_sleepData.json"), "w"))
json.dump([{"calendarDate": "2026-01-10", "metrics": [{"type": "HRV", "value": 80.0}, {"type": "HR", "value": 48.0}, {"type": "SPO2", "value": 96.0}]}],
          open(os.path.join(_gx, "w", "2026-01-01_2026-04-01_12345678_healthStatusData.json"), "w"))
json.dump([
    {"calendarDate": "2026-01-10", "timestamp": "2026-01-10T05:30:00.0", "inputContext": "AFTER_WAKEUP_RESET", "score": 71, "level": "HIGH"},
    {"calendarDate": "2026-01-10", "timestamp": "2026-01-10T09:00:00.0", "inputContext": "UPDATE_REALTIME_VARIABLES", "score": 60, "level": "MODERATE"},
    {"calendarDate": "2026-01-11", "timestamp": "2026-01-11T05:30:00.0", "inputContext": "AFTER_WAKEUP_RESET", "score": 70, "level": "HIGH"},
    {"calendarDate": "2026-01-11", "timestamp": "2026-01-11T13:00:00.0", "inputContext": "AFTER_WAKEUP_RESET", "score": 90, "level": "PRIME"},
    {"calendarDate": "2026-01-12", "timestamp": "2026-01-12T17:00:00.0", "inputContext": "AFTER_POST_EXERCISE_RESET", "score": 40, "level": "LOW"},
    {"calendarDate": "2024-09-01", "timestamp": "2024-09-01T06:00:00.0", "score": 30, "level": "LOW"}], open(os.path.join(_gx, "m", "TrainingReadinessDTO_20260101_20260401_12345678.json"), "w"))
_G = GX.lesen([_gx], erstellt="2026-11-13T12:00:00+01:00")
_T = {t["date"]: t for t in _G["tage"]}
check("Garmin-Export: Schlaf ohne Wachzeit (Tief + Leicht + REM), Schlafwert, Stress im Schlaf; ohne REM nur Tief + Leicht",
      _T["2026-01-10"]["sleepH"] == 6.5 and _T["2026-01-10"]["sleepScore"] == 88 and _T["2026-01-10"]["sleepStress"] == 12.3
      and _T["2021-03-01"]["sleepH"] == 7.0 and "sleepScore" not in _T["2021-03-01"], str(_G["tage"]))
check("Garmin-Export: Nacht ohne Uhr (OFF_WRIST) und unbestätigte Nacht ohne Schlafwerte; HRV aus dem Gesundheitsstatus, dessen «HR» nie als Ruhepuls",
      "sleepH" not in _T.get("2026-01-11", {}) and "2026-01-12" not in _T and _T["2026-01-10"]["hrv"] == 80 and "rhr" not in _T["2026-01-10"]
      and "hrv" not in GX.lesen([_gx], mit_gesundheit=False)["tage"][-1])
check("Garmin-Export: Readiness nach dem Aufwachen; zwei verschiedene Aufwach-Werte → Tag leer (nicht geraten); nach Training zählt nicht; alter Eintrag ohne inputContext",
      _T["2026-01-10"]["readiness"] == 71 and _T["2026-01-10"]["readinessLevel"] == "HIGH" and "readiness" not in _T.get("2026-01-11", {})
      and "2026-01-12" not in _T and _T["2024-09-01"]["readiness"] == 30 and _G["ausgelassen"] == {"readiness_mehrdeutig": 1}, str(_G))
check("Garmin-Export: gleiche Daten → gleiche ID (Inhalt), Format für die Seite",
      _G["format"] == "spuren-garmin-verlauf-1" and GX.lesen([_gx])["id"] == _G["id"] and _G["zeitraum"] == ["2021-03-01", "2026-01-10"])
_bad = dict(_G, tage=_G["tage"] + [{"date": "2099-01-01", "sleepH": 7}, {"date": "2026-01-13", "sleepH": 40, "readiness": 50}, {"date": "2026-01-14", "foo": 1}])
_ok, _f = GX.pruefen(_bad, "2026-11-13")
check("Garmin-Verlauf prüfen: Datum in der Zukunft, Wert ausserhalb, unbekanntes Feld verworfen; gültige Werte desselben Tags bleiben",
      [t["date"] for t in _ok][-1] == "2026-01-13" and "sleepH" not in _ok[-1] and _ok[-1]["readiness"] == 50 and len(_f) == 2
      and GX.pruefen({"format": "x", "tage": []})[0] == [], str(_f))
_DG = {"days": [{"date": "2026-01-10", "sleepH": 6.4, "hrv": 70}, {"date": "2025-12-01", "rhr": 50}], "config": {}}
_m1 = GX.einspielen(_DG, _G, "2026-11-13")
_d10 = next(d for d in _DG["days"] if d["date"] == "2026-01-10")
check("Garmin-Verlauf einspielen: vorhandene Werte bleiben (Garmin-Verbindung massgebend), fehlende gefüllt, neue Tage, Nachholen läuft weiter",
      _d10["sleepH"] == 6.4 and _d10["sleepScore"] == 88 and _d10["readiness"] == 71 and _d10["hrv"] == 70
      and any(d["date"] == "2021-03-01" for d in _DG["days"]) and _DG["config"]["days_backfill"] == "2025-12-01"
      and _DG["garmin_export"][0]["id"] == _G["id"] and _DG["garmin_export"][0]["neue_tage"] == 2, _m1)
_n1 = len(_DG["days"])
GX.einspielen(_DG, _G, "2026-11-13")
check("Garmin-Verlauf: dieselbe Datei noch einmal → nichts doppelt", len(_DG["days"]) == _n1 and len(_DG["garmin_export"]) == 1 and _DG["garmin_export"][0]["gefuellt"] == {})
_DG2 = {"days": [], "config": {"days_backfill": "2024-01-01"}}
merge_daily.v5_merge(_DG2, {"garmin_verlauf": _G})
check("Garmin-Verlauf über merge_daily (Eingang): eingespielt, gesetzter Zeiger fürs Nachholen bleibt",
      len(_DG2["days"]) == len(_G["tage"]) and _DG2["config"]["days_backfill"] == "2024-01-01" and _DG2["versions"]["garmin_export"]["v"] == "garmin-export-1.0")

# --- V6.2.2 zonenvorschlag-1.0: Zonenprofil von der Seite (erfundene Grenzen) ---
def _skala(key, disziplin, metrik, g):
    zs = [{"z": f"Z{i + 1}", "von": None if i == 0 else g[i - 1], "bis": None if i == 4 else g[i]} for i in range(5)]
    return {"key": key, "disziplin": disziplin, "metrik": metrik, "zonen": zs}


def _zprof(pid, test="t-b", rad=(150, 185, 230, 246), pace=(400, 330, 270, 250)):
    return {"id": pid, "name": "Zonen vom 15.1.2026", "status": "aktiv", "gueltig_ab": "2026-01-15", "gueltig_bis": None,
            "freigabe": {"art": "seite", "datum": "2026-01-15", "durch": "Silas"},
            "methodik": {"art": "zonenvorschlag-1.0", "bestaetigt": True, "je_sportart": {"rad": {"test": test}}},
            "skalen": [_skala("rad_w", "rad", "leistung", rad), _skala("lauf_pace", "lauf", "pace", pace)]}


_DZ = {"zonen": [{"id": "alt", "status": "aktiv", "gueltig_ab": "2025-10-01", "skalen": []}],
       "schwellen": {"tests": [{"test": "t-b", "datenstatus": "bestätigt"}, {"test": "t-v", "datenstatus": "vorschau"}]}}
merge_daily.v5_merge(_DZ, {"zonen_add": [_zprof("zonen-20260115")]})
check("Zonen von der Seite: aus bestätigtem Test übernommen, bisheriges Profil ersetzt (gültig bis zum neuen Datum)",
      [z["id"] for z in _DZ["zonen"]] == ["alt", "zonen-20260115"] and _DZ["zonen"][0]["status"] == "ersetzt" and _DZ["zonen"][0]["gueltig_bis"] == "2026-01-15"
      and _DZ["versions"]["zonenvorschlag"]["v"] == "zonenvorschlag-1.0", str(_DZ["zonen"]))
merge_daily.v5_merge(_DZ, {"zonen_add": [dict(_zprof("zonen-20260115"), name="Zonen vom 15.1.2026 (Rad und Laufen)")]})
check("Zonen: gleiche Fassung am selben Tag erweitert – ersetzt mit Audit, bleibt aktiv",
      len(_DZ["zonen"]) == 2 and _DZ["zonen"][1]["status"] == "aktiv" and _DZ["zonen"][1]["name"].endswith("(Rad und Laufen)")
      and any(a.get("was") == "Zonenprofil ersetzt" for a in _DZ["audit"]))
for _bad, _grund in ((_zprof("z-v", test="t-v"), "nicht bestätigt (B1)"), (_zprof("z-o", rad=(150, 230, 185, 246)), "nicht geordnet"),
                     (_zprof("z-p", pace=(250, 270, 330, 400)), "nicht geordnet"), (dict(_zprof("z-f"), freigabe={}), "ohne Freigabe"),
                     (_zprof("demo-zonen"), "ohne gültige ID")):
    _g = merge_daily.zonen_pruefen(_DZ, _bad)
    merge_daily.v5_merge(_DZ, {"zonen_add": [_bad]})
    check(f"Zonen nicht übernommen: {_grund}", not any(z["id"] == _bad["id"] for z in _DZ["zonen"]) and _DZ["zonen"][1]["status"] == "aktiv"
          and _grund in (_g or ""), str(_g))
_lz = dict(_zprof("z-l"))
_lz["skalen"] = [dict(_lz["skalen"][0], zonen=[{"z": "Z1", "von": None, "bis": 150}, {"z": "Z2", "von": 160, "bis": None}])]
check("Zonen: Lücke zwischen zwei Zonen wird abgelehnt", "nicht lückenlos" in (merge_daily.zonen_pruefen(_DZ, _lz) or ""))
check("Zonen abgelehnt: Grund je Profil in den Daten (für die Seite), je ID nur einmal",
      [x["id"] for x in _DZ.get("zonen_abgelehnt", [])] == ["z-v", "z-o", "z-p", "z-f", "demo-zonen"] and "B1" in _DZ["zonen_abgelehnt"][0]["grund"], str(_DZ.get("zonen_abgelehnt")))

# ---------- V6.4.4 Leck-Prüfung (tools/leck_pruefen.py) mit erfundenen «echten» Werten in einem Test-Repository ----------
_tl = tempfile.mkdtemp()
_DL = {"activities": [{"id": "g10000000123", "gid": "g10000000123", "sport": "lauf", "date": "2026-03-05", "km": 12.34}],
       "zonen": [{"id": "z", "skalen": [{"key": "rad_w", "unit": "W", "zonen": [{"z": "Z1", "von": None, "bis": 143}, {"z": "Z2", "von": 143, "bis": 197, "text": "FatMax 171–183"},
                                                                          {"z": "Z3", "von": 197, "bis": 229}, {"z": "Z4", "von": 229, "bis": 251}, {"z": "Z5", "von": 251, "bis": None}]}]}],
       "schwellen": {"tests": [{"lt2": {"x": 231}}]}, "config": {"ftp": 263},
       "tests": [{"date": "2027-02-18", "kind": "css", "note": "nach dem Lager"}]}
json.dump(_DL, open(os.path.join(_tl, "data.json"), "w"))
os.makedirs(os.path.join(_tl, "repo"))
_files = {"a.js": "// Beispiel: FatMax 171–183\n", "b.md": "Zonen 143, 197 und 229 W\n", "c.py": "ftp = 263  # FTP\n", "d.cjs": 'x("g10000000123")\n',
          "e.md": "Lauf am 5.3.2026: 12,34 km\n", "f.md": "CSS 18.2.2027 nach dem Lager\n", "g.md": "kontakt" + "@" + "beispiel.ch\n", "ok.md": "FatMax a–b, FTP 200, 10 km am 1.1.2026\n"}
for n, t in _files.items():
    open(os.path.join(_tl, "repo", n), "w", encoding="utf-8").write(t)
subprocess.run(["git", "init", "-q"], cwd=os.path.join(_tl, "repo"))
_lk = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "leck_pruefen.py"), os.path.join(_tl, "data.json")], cwd=os.path.join(_tl, "repo"), capture_output=True, text=True)
_lkf = {l.split(":")[0] for l in _lk.stdout.splitlines() if ":" in l and not l.startswith("LECK")}
check("Leck-Prüfung: findet ID, Zonentext, Zonengrenzen, FTP, Distanz mit Datum, Testtermin und E-Mail – nie den Wert in der Ausgabe; erfundene Werte ok",
      _lk.returncode == 1 and _lkf == {"a.js", "b.md", "c.py", "d.cjs", "e.md", "f.md", "g.md"} and "12,34" not in _lk.stdout and "263" not in _lk.stdout, _lk.stdout)

# ---------- V6.5 Wahl je Tag (planwahl-1.0) ----------
_DW = {}
merge_daily.v5_merge(_DW, {"planwahl_add": [{"id": "pw-2026-03-02", "date": "2026-03-02", "wahl": "vorschlag", "v": "planwahl-1.0"},
                                             {"id": "pw-2026-03-03", "date": "2026-03-03", "wahl": "enduco", "v": "planwahl-1.0"},
                                             {"id": "pw-20260304", "date": "20260304", "wahl": "enduco"}, {"id": "pw-2026-03-05", "date": "2026-03-05", "wahl": "beides"},
                                             {"id": "pw-2026-03-01", "date": "2026-03-06", "wahl": "frei"}]})
merge_daily.v5_merge(_DW, {"planwahl_add": [{"id": "pw-2026-03-02", "date": "2026-03-02", "wahl": "enduco", "v": "planwahl-1.0"}]})
check("Wahl je Tag: nur gültiges Datum, passende ID und bekannte Wahl; gleiche ID ersetzt mit Audit",
      [(w["date"], w["wahl"]) for w in _DW.get("plan_wahl", [])] == [("2026-03-02", "enduco"), ("2026-03-03", "enduco")]
      and any(a.get("was") == "Wahl des Plans ersetzt" for a in _DW.get("audit", [])), str(_DW.get("plan_wahl")))

# ---------- V6.6 Mein Plan (eigenplan-1.0, planwoche_pruefen) ----------
_WO = {"id": "wo-2026-03-02", "v": "eigenplan-1.0", "montag": "2026-03-02", "geaendert": "2026-03-04T19:00:00Z",
       "tage": {"2026-03-05": {"gesperrt": False, "einheiten": [{"uid": "v-2026-03-05-0", "vorlage": "rad_schwelle", "dauer": 80, "quelle": "vorschlag"},
                                                               {"uid": "e-1", "vorlage": "kraft", "dauer": 30, "quelle": "eigen"}]},
                "2026-03-07": {"gesperrt": True, "einheiten": None}}}
_DP = {}
merge_daily.v5_merge(_DP, {"planwoche_add": [_WO]})
check("Mein Plan: gültige Woche übernommen", [w["id"] for w in _DP.get("plan_woche", [])] == ["wo-2026-03-02"], str(_DP.get("plan_woche")))
_bad = [dict(_WO, id="wo-2026-03-03", montag="2026-03-03"), dict(_WO, id="wo-2026-03-09"),
        dict(_WO, tage={"2026-03-10": {"gesperrt": False, "einheiten": []}}),
        dict(_WO, tage={"2026-03-05": {"gesperrt": False, "einheiten": [{"uid": "x", "vorlage": "kraft", "dauer": 700, "quelle": "eigen"}]}}),
        dict(_WO, tage={"2026-03-05": {"gesperrt": False, "einheiten": [{"uid": "x", "vorlage": "kraft", "dauer": 30, "quelle": "fremd"}]}}),
        dict(_WO, tage={"2026-03-05": {"gesperrt": False, "einheiten": [{"uid": "x", "dauer": 30, "quelle": "bibliothek", "sport": "rad"}]}})]
check("Mein Plan: falscher Montag, falsche ID, Tag ausserhalb, Dauer, Quelle und Bibliothek ohne Workout abgelehnt",
      all(merge_daily.planwoche_pruefen(w, None) for w in _bad), str([merge_daily.planwoche_pruefen(w, None) for w in _bad]))
# V7.10 eigene-aktivitaet-1.0: eigene Aktivität mit Titel, Sportart und RPE
_eig = lambda **k: dict(_WO, tage={"2026-03-05": {"gesperrt": False, "einheiten": [dict({"uid": "e-9", "vorlage": "eigen", "dauer": 45, "quelle": "eigen", "titel": "Velo zur Arbeit", "sport": "rad", "rpe": 3}, **k)]}})
check("Eigene Aktivität: gültig übernommen, ohne Titel, fremde Sportart oder RPE ausserhalb 1–10 abgelehnt",
      merge_daily.planwoche_pruefen(_eig(), None) is None and all(merge_daily.planwoche_pruefen(_eig(**k), None) for k in ({"titel": " "}, {"titel": "x" * 61}, {"sport": "ski"}, {"rpe": 0}, {"rpe": 11}, {"rpe": True}, {"rpe": 3.5})),
      str([merge_daily.planwoche_pruefen(_eig(**k), None) for k in ({"titel": " "}, {"sport": "ski"}, {"rpe": 0})]))
_gesp = dict(_WO, geaendert="2026-03-05T08:00:00Z", tage=dict(_WO["tage"], **{"2026-03-07": {"gesperrt": True, "einheiten": []}}))
_zur = dict(_WO, geaendert="2026-03-06T08:00:00Z", tage=dict(_WO["tage"], **{"2026-03-05": {"gesperrt": False, "einheiten": []}}))
_ent = dict(_WO, geaendert="2026-03-05T08:00:00Z", tage=dict(_WO["tage"], **{"2026-03-07": {"gesperrt": False, "einheiten": []}}))
check("Mein Plan: gesperrter Tag und vergangene Tage unveränderlich, entsperren und ändern geht",
      "gesperrt" in (merge_daily.planwoche_pruefen(_gesp, _WO) or "") and "zurück" in (merge_daily.planwoche_pruefen(_zur, _WO) or "")
      and merge_daily.planwoche_pruefen(_ent, _WO) is None)
merge_daily.v5_merge(_DP, {"planwoche_add": [_ent]})
check("Mein Plan: gleiche Woche ersetzt mit Audit", _DP["plan_woche"][0]["tage"]["2026-03-07"]["gesperrt"] is False
      and any(a.get("was") == "Mein Plan ersetzt" for a in _DP.get("audit", [])))

# eigenplan-1.1: vergangene Tage dürfen einmal «eingefroren» werden (wie gezeigt), danach nicht mehr geändert
_EF = dict(_ent, geaendert="2026-03-06T08:00:00Z", ganz=True, tage=dict(_ent["tage"], **{"2026-03-03": {"gesperrt": False, "eingefroren": True, "einheiten": [
    {"uid": "v-2026-03-03-0", "vorlage": "lauf_vo2", "dauer": 50, "quelle": "vorschlag"}]}}))
_EF2 = dict(_EF, geaendert="2026-03-07T08:00:00Z", tage=dict(_EF["tage"], **{"2026-03-03": {"gesperrt": False, "eingefroren": True, "einheiten": []}}))
check("Mein Plan: vergangenen Tag einfrieren geht einmal, danach unveränderlich (eigenplan-1.1)",
      merge_daily.planwoche_pruefen(_EF, _ent) is None and "zurück" in (merge_daily.planwoche_pruefen(_EF2, _EF) or "")
      and "zurück" in (merge_daily.planwoche_pruefen(dict(_EF, tage=dict(_EF["tage"], **{"2026-03-03": {"gesperrt": False, "einheiten": []}})), _ent) or ""),
      str([merge_daily.planwoche_pruefen(_EF, _ent), merge_daily.planwoche_pruefen(_EF2, _EF)]))

# ---------- V9.2 umplanen-1.0 (eigenplan-1.3): Streichungen, Anker, ersetzte Vorlage ----------
_ST = dict(_WO, gestrichen=[{"vorlage": "rad_locker", "date": "2026-03-05"}], tage={"2026-03-05": {"gesperrt": False, "einheiten": [
    {"uid": "v-2026-03-05-0", "vorlage": "rad_schwelle", "dauer": 80, "quelle": "vorschlag", "anker": True},
    {"uid": "v-2026-03-05-1", "vorlage": "rad_locker", "dauer": 60, "quelle": "eigen", "statt": "rad_vo2"}]}})
_st_bad = [dict(_ST, gestrichen=[{"vorlage": "Rad Locker", "date": "2026-03-05"}]), dict(_ST, gestrichen=[{"vorlage": "rad_locker", "date": "2026-03-12"}]),
           dict(_ST, gestrichen=[{"vorlage": "rad_locker"}]), dict(_ST, gestrichen=[{"vorlage": "rad_locker", "date": "2026-03-05"}] * 41), dict(_ST, gestrichen="rad_locker"),
           dict(_ST, tage={"2026-03-05": {"gesperrt": False, "einheiten": [{"uid": "x", "vorlage": "rad_locker", "dauer": 60, "quelle": "vorschlag", "anker": "ja"}]}}),
           dict(_ST, tage={"2026-03-05": {"gesperrt": False, "einheiten": [{"uid": "x", "vorlage": "rad_locker", "dauer": 60, "quelle": "eigen", "statt": "Rad VO2"}]}})]
check("V9.2 Mein Plan: Streichungen, Anker und ersetzte Vorlage gültig; falsche Vorlage, Tag ausserhalb, ohne Datum, zu viele, kein Anker-Ja, ersetzte Vorlage ungültig abgelehnt",
      merge_daily.planwoche_pruefen(_ST, None) is None and all(merge_daily.planwoche_pruefen(w, None) for w in _st_bad),
      str([merge_daily.planwoche_pruefen(_ST, None)] + [merge_daily.planwoche_pruefen(w, None) for w in _st_bad]))

# V9.26.3 loeschen-endgueltig-1.0: gelöschte zusätzliche Einheit (Zeit als Ziel) trägt optional zusatz: true
_st_zu = dict(_ST, gestrichen=[{"vorlage": "rad_locker", "date": "2026-03-05", "zusatz": True}])
check("V9.26.3 Mein Plan: Streichung einer zusätzlichen Einheit trägt zusatz: true; zusatz «ja»/false in der Streichung wird abgelehnt",
      merge_daily.planwoche_pruefen(_st_zu, None) is None
      and merge_daily.planwoche_pruefen(dict(_ST, gestrichen=[{"vorlage": "rad_locker", "date": "2026-03-05", "zusatz": "ja"}]), None)
      and merge_daily.planwoche_pruefen(dict(_ST, gestrichen=[{"vorlage": "rad_locker", "date": "2026-03-05", "zusatz": False}]), None),
      str([merge_daily.planwoche_pruefen(_st_zu, None)]))

# ---------- V9.5 zeit-intensitaet-1.0: verdichtet (dicht), zusätzlich (zusatz), «Neu berechnen» (zielAus) ----------
_ZI = dict(_WO, zielAus={"fp": "zf-1a2b3c", "am": "2026-03-04T19:00:00Z"}, tage={"2026-03-05": {"gesperrt": False, "einheiten": [
    {"uid": "v-2026-03-05-0", "vorlage": "rad_locker", "dauer": 95, "quelle": "vorschlag", "dicht": {"z3": 30}},
    {"uid": "v-2026-03-05-1", "vorlage": "schwimm_locker", "dauer": 45, "quelle": "vorschlag", "zusatz": True}]}})
def _zi(**k):
    return dict(_ZI, tage={"2026-03-05": {"gesperrt": False, "einheiten": [dict({"uid": "x", "vorlage": "rad_locker", "dauer": 95, "quelle": "vorschlag"}, **k)]}})
_zi_bad = [_zi(dicht={"z3": 35}), _zi(dicht={"z3": 50}), _zi(dicht={"z3": True}), _zi(dicht=30),
           _zi(zusatz="ja"), _zi(zusatz=False), dict(_ZI, zielAus={"fp": "x"}), dict(_ZI, zielAus="neu")]
check("V9.5 Mein Plan: verdichtet, zusätzlich (auch nach eigener Änderung) und «Neu berechnen» gültig; falsches Tempo, kein Ja, falscher Fingerabdruck abgelehnt",
      merge_daily.planwoche_pruefen(_ZI, None) is None and merge_daily.planwoche_pruefen(_zi(dicht={"z3": 20}, quelle="eigen", zusatz=True), None) is None
      and all(merge_daily.planwoche_pruefen(w, None) for w in _zi_bad),
      str([merge_daily.planwoche_pruefen(_ZI, None)] + [merge_daily.planwoche_pruefen(w, None) for w in _zi_bad]))

# ---------- V7.3 Felder je Einheit (einheit-felder-1.0) ----------
_F_OK = {"uid": "v-2026-03-05-0", "vorlage": "rad_schwelle", "dauer": 80, "quelle": "eigen", "uhrzeit": "06:30", "gesperrt": True,
         "metrik": "puls", "drinnen": False, "ein_min": 20, "pausen": 30}
_WF = dict(_WO, tage={"2026-03-05": {"gesperrt": False, "einheiten": [_F_OK]}})
check("Felder je Einheit: gültige Uhrzeit, Sperre, Metrik, drinnen, Einfahren und Pausen angenommen", merge_daily.planwoche_pruefen(_WF, None) is None,
      str(merge_daily.planwoche_pruefen(_WF, None)))
_F_BAD = [{"uhrzeit": "6:30"}, {"uhrzeit": "06:31"}, {"uhrzeit": "24:00"}, {"gesperrt": "ja"}, {"metrik": "watt"}, {"drinnen": 1},
          {"ein_min": 3}, {"ein_min": 45}, {"ein_min": 12}, {"pausen": 55}, {"pausen": 110}, {"pausen": True}]
_F_ERG = [merge_daily.planwoche_pruefen(dict(_WO, tage={"2026-03-05": {"gesperrt": False, "einheiten": [dict(_F_OK, **x)]}}), None) for x in _F_BAD]
check("Felder je Einheit: falsche Uhrzeit, Sperre, Metrik, drinnen, Einfahren und Pausen abgelehnt", all(_F_ERG), str(_F_ERG))
check("Felder je Einheit: gleiche Regeln wie die Seite (einheit_feld_pruefen)",
      merge_daily.einheit_feld_pruefen("uhrzeit", "23:55") is None and merge_daily.einheit_feld_pruefen("pausen", 0) is None
      and merge_daily.einheit_feld_pruefen("pausen", 100) is None and merge_daily.einheit_feld_pruefen("metrik", "rpe") is None
      and merge_daily.einheit_feld_pruefen("farbe", "rot") is not None and merge_daily.einheit_feld_pruefen("uhrzeit", None) is None)

# ---------- V7.2 Verfügbarkeit (verfuegbarkeit-1.0, verfuegbarkeit_pruefen) ----------
_VF = [{"id": "vf-wt-2", "art": "wochentag", "wt": 2, "min": 60, "sport": ["schwimm"], "v": "verfuegbarkeit-1.0", "geaendert": "2026-03-04T19:00:00Z"},
       {"id": "vf-2026-03-05", "art": "tag", "date": "2026-03-05", "min": 0, "sport": [], "v": "verfuegbarkeit-1.0", "geaendert": "2026-03-04T19:00:00Z"},
       {"id": "vf-2026-03-06", "art": "tag", "date": "2026-03-06", "min": None, "sport": None, "v": "verfuegbarkeit-1.0", "geaendert": "2026-03-04T19:00:00Z"}]
_DV = {}
merge_daily.v5_merge(_DV, {"verfuegbarkeit_add": _VF})
check("Verfügbarkeit: Wochentag und Tage übernommen", sorted(v["id"] for v in _DV.get("plan_verfuegbarkeit", [])) == ["vf-2026-03-05", "vf-2026-03-06", "vf-wt-2"], str(_DV.get("plan_verfuegbarkeit")))
_VFB = [dict(_VF[0], wt=8, id="vf-wt-8"), dict(_VF[0], id="vf-wt-3"), dict(_VF[1], min=61), dict(_VF[1], min=800), dict(_VF[1], sport=["ski"]),
        dict(_VF[1], sport=["rad", "rad"]), dict(_VF[1], date="2026-02-30", id="vf-2026-02-30"), dict(_VF[1], art="monat"), dict(_VF[1], min=True)]
check("Verfügbarkeit: falscher Wochentag, ID, Zeit, Sportart, Datum und Art abgelehnt",
      all(merge_daily.verfuegbarkeit_pruefen(v) for v in _VFB), str([merge_daily.verfuegbarkeit_pruefen(v) for v in _VFB]))
# V9.99.132 verfuegbarkeit-draussen-1.0: nur Aktivitäten draussen an einem Tag (gleiche Entscheide wie V66.vfPruefen)
_VFD = dict(_VF[1], min=180, sport=[], draussen=["langlauf", "skitour"])
check("Verfügbarkeit: nur draussen (Skitour, Langlauf, Traillauf, Wandern) je Tag und Wochentag; unbekannte, doppelte, leere Auswahl, dazu Sportarten oder unter 1 h abgelehnt",
      merge_daily.verfuegbarkeit_pruefen(_VFD) is None and merge_daily.verfuegbarkeit_pruefen(dict(_VF[0], min=None, sport=[], draussen=["trail"])) is None
      and all(merge_daily.verfuegbarkeit_pruefen(dict(_VFD, **x)) for x in ({"draussen": ["golf"]}, {"draussen": []}, {"draussen": ["trail", "trail"]}, {"draussen": "trail"}, {"sport": ["rad"]}, {"sport": None}, {"min": 45}, {"min": 0})))
merge_daily.v5_merge(_DV, {"verfuegbarkeit_add": [{"id": "vf-2026-03-05", "art": "tag", "date": "2026-03-05", "entfernt": True, "v": "verfuegbarkeit-1.0", "geaendert": "2026-03-05T07:00:00Z"}]})
check("Verfügbarkeit: zurücksetzen ersetzt mit Audit", next(v for v in _DV["plan_verfuegbarkeit"] if v["id"] == "vf-2026-03-05").get("entfernt") is True
      and any(a.get("was") == "Verfügbarkeit ersetzt" for a in _DV.get("audit", [])))

# ---------- V6.5 Enduco-Bibliothek (tools/bibliothek.py, bib-1.0) – erfundene Workouts ----------
import bibliothek  # noqa: E402
_S1 = [{"order": 1, "type": "warmup", "end_condition": "time", "end_condition_value": 600.0, "target_type": "power.zone", "target_value_low": 120.0, "target_value_high": 150.0},
       {"order": 2, "type": "repeat", "end_condition": "iterations", "end_condition_value": 3.0, "repeat_count": 3, "step_count": 2, "steps": [
           {"order": 3, "type": "interval", "description": "3 min hart", "end_condition": "time", "end_condition_value": 180.0, "target_type": "power.zone", "target_value_low": 260.0, "target_value_high": 280.0},
           {"order": 4, "type": "recovery", "end_condition": "time", "end_condition_value": 120.0}]}]
_LISTE = {"count": 4, "workouts": [
    {"id": 1000000001, "name": "Beispiel Intervalle", "sport": "cycling", "provider": "Enduco", "created_date": "2026-01-10T20:00:00.0", "description": "Text A über Intervalle.", "estimated_duration_seconds": 3600},
    {"id": 1000000002, "name": "Beispiel Grundlage", "sport": "running", "provider": "Enduco", "created_date": "2026-01-12T20:00:00.0", "description": "Text B.", "estimated_duration_seconds": 2700},
    {"id": 1000000003, "name": "Beispiel Schwimmen", "sport": "swimming", "provider": "Enduco", "created_date": "2026-01-14T20:00:00.0", "description": "Text B."},
    {"id": 1000000009, "name": "Eigenes Workout", "sport": "cycling", "provider": None, "created_date": "2026-01-15T20:00:00.0", "description": "privat"}]}
_DB = {}
_zl = bibliothek.einspielen_liste(_DB, _LISTE, "2026-01-20")
_B = _DB["enduco_bib"]
check("Bibliothek: Liste nur Enduco, Volltext je Text einmal, Sportart übersetzt",
      _zl == {"neu": 3} and sorted(_B["workouts"]) == ["1000000001", "1000000002", "1000000003"] and len(_B["texte"]) == 2
      and _B["workouts"]["1000000003"]["sport"] == "schwimm" and _DB["versions"]["enduco_bib"]["v"] == "bib-1.1", str(_zl))
check("Bibliothek: Liste ein zweites Mal – nichts Neues, nichts doppelt", bibliothek.einspielen_liste(_DB, _LISTE, "2026-01-21") == {}
      and all(len(w["versionen"]) == 1 for w in _B["workouts"].values()))
_p = {"date": "2026-01-22", "title": "Beispiel Intervalle", "sport": "rad", "dur_s": 3600, "wid": 1000000001, "quelle": "Enduco über Garmin",
      "desc": "Text A über Intervalle.", "desc_voll": "Text A über Intervalle.", "geaendert": "2026-01-10T20:00:00.0", "erstellt": "2026-01-10T20:00:00.0", "steps": _S1}
_z = bibliothek.einspielen(_DB, {"planned": [_p]}, "2026-01-21")
_w1 = _B["workouts"]["1000000001"]
check("Bibliothek: Kalender ergänzt die Version aus der Liste (Schritte, Termin, Änderungsdatum) statt eine zweite anzulegen",
      _z == {"ergaenzt": 1} and len(_w1["versionen"]) == 1 and _w1["versionen"][0]["steps"] == _S1 and _w1["termine"] == ["2026-01-22"]
      and _w1["versionen"][0]["geaendert"] == "2026-01-10T20:00:00.0" and _w1["versionen"][0]["steps_quelle"] == "kalender", str(_w1))
_S1b = copy.deepcopy(_S1)
_S1b[1]["steps"][0]["target_value_low"] = 260.0000000001
_S1b[1]["steps"][0].pop("description")
del _S1b[0]["order"]
bibliothek.einspielen(_DB, {"planned": [dict(_p, steps=_S1b, date="2026-01-23")]}, "2026-01-22")
check("Bibliothek: dieselbe Fassung nochmals abgeschrieben (Rundung, ohne Text) – keine neue Version, Schritte bleiben die ersten",
      len(_w1["versionen"]) == 1 and _w1["versionen"][0]["steps"] == _S1 and _w1["termine"] == ["2026-01-22", "2026-01-23"])
_S2 = copy.deepcopy(_S1)
_S2[1]["repeat_count"] = 4
bibliothek.einspielen(_DB, {"planned": [dict(_p, steps=_S2, geaendert="2026-01-24T07:00:00.0", date="2026-01-25")]}, "2026-01-24")
check("Bibliothek: Enduco ändert das Workout (neues Änderungsdatum) – neue Version, die alte bleibt",
      len(_w1["versionen"]) == 2 and _w1["versionen"][0]["steps"] == _S1 and _w1["versionen"][1]["steps"] == _S2 and _w1["versionen"][1]["ab"] == "2026-01-24")
_w2 = _B["workouts"]["1000000002"]
bibliothek.einspielen(_DB, {"planned": [{"date": "2026-01-26", "title": "Beispiel Grundlage", "sport": "lauf", "wid": 1000000002, "quelle": "Enduco über Garmin",
                                          "desc": "Text B.", "steps": _S1}]}, "2026-01-25")
bibliothek.einspielen(_DB, {"planned": [{"date": "2026-01-26", "title": "Beispiel Grundlage", "sport": "lauf", "wid": 1000000002, "quelle": "Enduco über Garmin",
                                          "desc": "Text B.", "steps": _S2}]}, "2026-01-26")
check("Bibliothek: ohne Änderungsdatum zählt der Inhalt – andere Wiederholungen = neue Version, gleicher Text bleibt verknüpft",
      len(_w2["versionen"]) == 2 and _w2["versionen"][1]["steps"] == _S2 and _w2["versionen"][0].get("text_h") and not _w2["versionen"][1].get("kurz"), str(_w2["versionen"]))
check("Bibliothek: nur der erste Satz aus dem Kalender gilt nicht als Volltext", "Text B." in _B["texte"].values() and len(_B["texte"]) == 2)
_o = bibliothek.offen(_DB, 15)
check("Bibliothek: offen = neueste Version ohne Schritte, neueste zuerst", _o["wids"] == [1000000003] and _o["offen"] == 1 and not _o["fertig"], str(_o))
for _i in range(3):
    bibliothek.einspielen(_DB, {"enduco_schritte": [{"wid": 1000000003, "fehlt": True}]}, "2026-01-27")
check("Bibliothek: nach drei Fehlversuchen nicht mehr offen (nie endlos)", bibliothek.offen(_DB)["wids"] == [] and bibliothek.offen(_DB)["fertig"])
bibliothek.einspielen(_DB, {"enduco_schritte": [{"wid": 1000000003, "titel": "Beispiel Schwimmen", "sport": "swimming", "geaendert": "2026-01-14T20:00:00.0",
                                                  "desc_voll": "Text B.", "distanz_m": 2000.0, "pool_m": 25.0,
                                                  "steps": [{"order": 1, "type": "interval", "description": "4 × 50 m | Übung frei | 2:10/100m", "end_condition": "distance",
                                                             "end_condition_value": 50.0, "stroke_type": "free", "equipment_type": "fins"}]}]}, "2026-01-28")
_w3 = _B["workouts"]["1000000003"]
check("Bibliothek: Schritte rückwirkend (Schwimmen mit Übung und Hilfsmittel unverändert)", len(_w3["versionen"]) == 1
      and _w3["versionen"][0]["steps"][0]["equipment_type"] == "fins" and _w3["versionen"][0]["pool_m"] == 25.0 and "versuche" not in _w3, str(_w3))
_L2 = copy.deepcopy(_LISTE)
_L2["workouts"] = [w for w in _L2["workouts"] if w["id"] != 1000000002]
bibliothek.einspielen_liste(_DB, _L2, "2026-01-29")
check("Bibliothek: ein Workout fehlt in der Liste (in Garmin gelöscht) – bleibt erhalten", "1000000002" in _B["workouts"])
_td = tempfile.mkdtemp()
json.dump({"activities": [], "days": [], "planned": []}, open(os.path.join(_td, "d.json"), "w"))
json.dump({"planned": [_p], "planned_range": ["2026-01-20", "2026-02-03"], "workouts_neu": [{"wid": 1000000005, "title": "Neu ohne Termin", "sport": "cycling",
           "dur_s": 1800, "erstellt": "2026-01-21T10:00:00", "desc": "Kurz.", "desc_voll": "Kurz. Und mehr.", "steps": []}]}, open(os.path.join(_td, "n.json"), "w"))
merge_daily.main(os.path.join(_td, "d.json"), os.path.join(_td, "n.json"))
json.dump({"planned": [], "planned_range": ["2026-01-20", "2026-02-03"], "workouts_neu": []}, open(os.path.join(_td, "n.json"), "w"))
merge_daily.main(os.path.join(_td, "d.json"), os.path.join(_td, "n.json"))
_DM = json.load(open(os.path.join(_td, "d.json")))
check("Bibliothek im Nacht-Update: Kalender und neue Workouts bleiben, auch wenn sie aus Kalender und Liste verschwinden",
      sorted(_DM["enduco_bib"]["workouts"]) == ["1000000001", "1000000005"] and _DM["planned"] == [] and _DM["enduco_bib"]["workouts"]["1000000001"]["termine"] == ["2026-01-22"]
      and "Kurz. Und mehr." in _DM["enduco_bib"]["texte"].values(), str(_DM.get("enduco_bib", {}).get("workouts", {}).keys()))

# ---------- V6.6 An Garmin senden (tools/garmin_senden.py, garmin-senden-1.0) – erfundene Zonen und IDs ----------
import garmin_senden as GS  # noqa: E402
_js_gs = r"""const V66 = require("./js/v66.js");
const SK = { rad_w: [{ z: "Z1", von: null, bis: 160 }, { z: "Z2", von: 160, bis: 200 }, { z: "Z3", von: 200, bis: 240 }, { z: "Z4", von: 240, bis: 257 }, { z: "Z5", von: 257, bis: null }],
  lauf_pace: [{ z: "Z1", von: null, bis: 380 }, { z: "Z2", von: 380, bis: 330 }, { z: "Z3", von: 330, bis: 290 }, { z: "Z4", von: 290, bis: 270 }, { z: "Z5", von: 270, bis: null }] };
const E = (o) => V66.einheit(o, {});
const out = {};
for (const id of ["rad_vo2", "rad_laktat", "rad_tempo", "rad_lang_rt", "lauf_vo2", "lauf_laktat", "lauf_koppel", "aktivierung", "rad_locker", "lauf_lang"])
  out[id] = V66.garminAuftrag("2026-03-05", [E({ uid: "u-" + id, vorlage: id, dauer: V66.bereich(id).std, quelle: "eigen" })], SK, "senden", "2026-03-02T19:00:00Z");
out.mix = V66.garminAuftrag("2026-03-05", [E({ uid: "e-a", vorlage: "rad_locker", dauer: 60, quelle: "eigen" }), E({ uid: "e-b", quelle: "bibliothek", wid: 1000000009, sport: "lauf", titel: "Beispiel Lauf", dauer: 40 }),
  E({ uid: "e-c", vorlage: "schwimm_css", dauer: 60, quelle: "eigen" })], SK, "auto", "2026-03-02T19:00:00Z");
out.mix2 = V66.garminAuftrag("2026-03-05", [E({ uid: "e-a", vorlage: "rad_locker", dauer: 75, quelle: "eigen" }), E({ uid: "e-d", vorlage: "lauf_locker", dauer: 30, quelle: "eigen" })], SK, "senden", "2026-03-04T21:00:00Z");
out.weiter = V66.garminAuftrag("2026-03-06", [E({ uid: "e-d", vorlage: "lauf_locker", dauer: 30, quelle: "eigen" })], SK, "senden", "2026-03-04T21:30:00Z");
out.teil = V66.garminAuftrag("2026-03-05", [E({ uid: "e-a", vorlage: "rad_locker", dauer: 60, quelle: "eigen" })], SK, "senden", "2026-03-02T19:00:00Z", { teil: true });
// garmin-senden-1.1: Schwimmen (Bahnlänge 25/50 m, mit und ohne CSS-Test), Puls und RPE (erfundene Pulszonen)
const SW = require("./js/schwimmen.js");
const swim = (pool, css) => ({ schwimm: (e) => SW.einheit(SW.artVon(e.id), { min: e.dauer, css_s: css, pool, ref_s: 130, woche: 47 }) });
for (const [id, pool, css] of [["schwimm_locker", 25, null], ["schwimm_locker", 50, 110], ["schwimm_css", 50, null], ["schwimm_css", 25, 105]])
  out[`sw_${id}_${pool}_${css}`] = V66.garminAuftrag("2026-03-05", [E({ uid: `s-${id}-${pool}`, vorlage: id, dauer: 60, quelle: "eigen" })], SK, "senden", "2026-03-02T19:00:00Z", swim(pool, css));
out.kurs = V66.garminAuftrag("2026-03-05", [E({ uid: "s-kurs", vorlage: "schwimm_kurs", dauer: 50, quelle: "eigen" })], SK, "senden", "2026-03-02T19:00:00Z", swim(25, null));
const SKH = Object.assign({}, SK, { rad_hf: [{ z: "Z1", von: null, bis: 120 }, { z: "Z2", von: 120, bis: 138 }, { z: "Z3", von: 138, bis: 156 }, { z: "Z4", von: 156, bis: 165 }, { z: "Z5", von: 165, bis: null }],
  lauf_hf: [{ z: "Z1", von: null, bis: 125 }, { z: "Z2", von: 125, bis: 145 }, { z: "Z3", von: 145, bis: 160 }, { z: "Z4", von: 160, bis: 170 }, { z: "Z5", von: 170, bis: null }] });
for (const id of ["rad_vo2", "rad_tempo", "lauf_vo2", "lauf_laktat"]) for (const m of ["puls", "rpe"])
  out[`${m}_${id}`] = V66.garminAuftrag("2026-03-05", [E({ uid: `m-${id}`, vorlage: id, dauer: V66.bereich(id).std, quelle: "eigen", metrik: m })], SKH, "senden", "2026-03-02T19:00:00Z");
// V9.99.134 traillauf-uhr-1.0: Traillauf als Lauf-Workout nach Puls, mit lockerer Fassung; V9.99.140 draussen-uhr-1.0: Skitour, Langlauf, Wandern als Typ «other»
const V77 = require("./js/v77.js"), V74 = require("./js/v74.js");
const AK = (art, min, zone) => V77.einheit(V77.eintrag("2026-03-05", { art, min, zone }, "2026-03-02T18:00:00Z"), {});
for (const z of ["z1", "z2", "z3", "z4", "z5"]) for (const d of [60, 105, 240, 600]) out[`trail_${z}_${d}`] = V66.garminAuftrag("2026-03-05", [AK("trail", d, z)], SKH, "auto", "2026-03-02T19:00:00Z", { ampel: (e) => V74.locker(e, {}) });
// V9.99.135 trittfrequenz-1.0: Trittfrequenz als Nebenziel neben Watt; neben Puls nur im Text; lange VO2max-Intervalle beim Laufen
for (const [id, m] of [["rad_tf_wechsel", null], ["rad_berg", null], ["rad_tf_wechsel", "puls"], ["rad_berg", "rpe"], ["lauf_vo2_4x5", null]])
  out[`neu_${id}_${m || "std"}`] = V66.garminAuftrag("2026-03-05", [E(Object.assign({ uid: `n-${id}`, vorlage: id, dauer: V66.bereich(id).std, quelle: "eigen" }, m ? { metrik: m } : {}))], SKH, "senden", "2026-03-02T19:00:00Z");
for (const [a, Z] of [["skitour", ["z1", "z2", "z3", "z4", "z5"]], ["langlauf", ["z1", "z2", "z3", "z4", "z5"]], ["wandern", ["z1", "z2", "z3"]]]) for (const z of Z) for (const d of [60, 180, 600])
  out[`dr_${a}_${z}_${d}`] = V66.garminAuftrag("2026-03-05", [AK(a, d, z)], SKH, "auto", "2026-03-02T19:00:00Z", { ampel: (e) => V74.locker(e, {}) });
console.log(JSON.stringify(out));"""
_rg = subprocess.run(["node", "-e", _js_gs], cwd=ROOT, capture_output=True, text=True)
_GA = json.loads(_rg.stdout)
_einzel = {k: v for k, v in _GA.items() if k not in ("mix", "mix2", "weiter", "teil", "kurs")}
check("Garmin senden: jedes Workout der Seite (alle Rad- und Lauf-Vorlagen, Schwimmen 25/50 m mit und ohne CSS, Puls, RPE) besteht die Prüfung des Werkzeugs",
      all(GS.pruefen(a) is None and len(a["einheiten"]) == 1 for a in _einzel.values()), str({k: GS.pruefen(a) for k, a in _einzel.items()}))
check("Garmin senden (traillauf-uhr-1.0): Traillauf in jeder Intensität und Dauer besteht als Lauf nach Puls, nie mit Tempo-Ziel",
      all(GS.pruefen(_GA[f"trail_{z}_{d}"]) is None and "pace.zone" not in json.dumps(_GA[f"trail_{z}_{d}"]) and _GA[f"trail_{z}_{d}"]["einheiten"][0]["workout"]["sportType"]["sportTypeKey"] == "running"
          for z in ("z1", "z2", "z3", "z4", "z5") for d in (60, 105, 240, 600))
      and _GA["trail_z5_105"]["einheiten"][0]["ampel"]["titel"] == "Traillauf Z1 (Ampel)",
      str({k: GS.pruefen(a) for k, a in _GA.items() if k.startswith("trail")}))
_dr = {k: a for k, a in _GA.items() if k.startswith("dr_")}
_ow = _dr["dr_langlauf_z4_180"]["einheiten"][0]["workout"]


def _ow_mit(f):
    w = copy.deepcopy(_ow)
    f(w)
    return GS.workout_pruefen(w)


def _alle(w):
    return [y for x in w["workoutSegments"][0]["workoutSteps"] for y in (x.get("workoutSteps") or [x])]


check("Garmin senden (draussen-uhr-1.0): Skitour, Langlauf, Wandern bestehen als «other» nach Puls, samt lockerer Fassung; Tempo, Watt, falsche Typ-Nummer und Bibliothek abgelehnt",
      len(_dr) == 39 and all(GS.pruefen(a) is None and a["einheiten"][0]["workout"]["sportType"] == {"sportTypeId": 3, "sportTypeKey": "other"} and (a["einheiten"][0].get("ampel") or "_z1_" in k) for k, a in _dr.items())
      and GS.workout_pruefen(_ow) is None
      and "nur mit Pulszielen" in (_ow_mit(lambda w: _alle(w)[0].update(targetType={"workoutTargetTypeId": 6, "workoutTargetTypeKey": "pace.zone"}, targetValueOne=2.0, targetValueTwo=3.0)) or "")
      and "nur mit Pulszielen" in (_ow_mit(lambda w: _alle(w)[0].update(targetType={"workoutTargetTypeId": 6, "workoutTargetTypeKey": "power.between"}, targetValueOne=100, targetValueTwo=200)) or "")
      and _ow_mit(lambda w: w["sportType"].update(sportTypeId=5)) and _ow_mit(lambda w: w["sportType"].update(sportTypeKey="hiking")) and _ow_mit(lambda w: w.update(sportType={})) and GS.bib_workout_pruefen(_ow) == "nur Rad, Laufen und Schwimmen",
      str({k: GS.pruefen(a) for k, a in _dr.items() if GS.pruefen(a)}))
check("Einspielen (draussen-uhr-1.0): eigene Aktivität «Skitour» (Typ Sonstiges oder Kopie) zählt als Skitour, alles andere wie bisher",
      all(merge_daily.typ_von(t, n) == ("ski", "Skitouren", False) for t, n in [("other", "Skitour"), ("other", "Musterdorf Skitour"), ("hiking", "Skitour(2)"), ("skate_skiing_ws", "skitour Testberg"), ("backcountry_skiing", "Musterdorf")])
      and merge_daily.typ_von("other", "Klettern") == ("andere", "Other", False) and merge_daily.typ_von("other", None) == ("andere", "Other", False) and merge_daily.typ_von("hiking", "Wandern") == ("wandern", "Wandern", False)
      and merge_daily.typ_von("running", "Skitour-Vorbereitung")[0] == "lauf" and merge_daily.typ_von("road_biking", "zur Skitour")[0] == "rad" and merge_daily.typ_von("", "")[0] == "andere")
_tf = _GA["neu_rad_tf_wechsel_std"]["einheiten"][0]["workout"]
_tfs = [y for x in _tf["workoutSegments"][0]["workoutSteps"] for y in (x.get("workoutSteps") or [x])]


def _tf_mit(**feld):
    w = copy.deepcopy(_tf)
    next(y for x in w["workoutSegments"][0]["workoutSteps"] for y in (x.get("workoutSteps") or [x]) if "secondaryTargetType" in y).update(feld)
    return w


check("Garmin senden (trittfrequenz-1.0): Trittfrequenz neben Watt erlaubt und geprüft (Grenzen, Art, nur am Rad); neben Puls und RPE kein Nebenziel; Rücklese vergleicht beide Grenzen",
      all(GS.pruefen(a) is None for k, a in _GA.items() if k.startswith("neu_")) and any("secondaryTargetType" in y for y in _tfs)
      and "secondaryTargetType" not in json.dumps(_GA["neu_rad_tf_wechsel_puls"]) and "secondaryTargetType" not in json.dumps(_GA["neu_rad_berg_rpe"]) and "secondaryTargetType" not in json.dumps(_GA["neu_lauf_vo2_4x5_std"])
      and all(GS.workout_pruefen(_tf_mit(**f)) for f in ({"secondaryTargetValueOne": 20}, {"secondaryTargetValueTwo": 300}, {"secondaryTargetValueTwo": None}, {"secondaryTargetType": {"workoutTargetTypeId": 4, "workoutTargetTypeKey": "heart.rate.zone"}},
                                                         {"targetType": {"workoutTargetTypeId": 1, "workoutTargetTypeKey": "no.target"}, "targetValueOne": None, "targetValueTwo": None}))
      and GS.rueck(_tf, copy.deepcopy(_tf)) == [] and GS.rueck(_tf, _tf_mit(secondaryTargetValueOne=110, secondaryTargetValueTwo=100)) == []
      and any("Trittfrequenz" in x for x in GS.rueck(_tf, _tf_mit(secondaryTargetValueTwo=90))) and GS.rueck(_tf, _tf_mit(secondaryTargetType=None)) != [],
      str({k: GS.pruefen(a) for k, a in _GA.items() if k.startswith("neu_")}))
check("Garmin senden: gemischter Tag – Rad als Workout, Bibliothek nur mit ID, Schwimmen mit Grund nicht gesendet",
      GS.pruefen(_GA["mix"]) is None and [u["quelle"] for u in _GA["mix"]["einheiten"]] == ["eigen", "bibliothek"] and [x["uid"] for x in _GA["mix"]["ohne"]] == ["e-c"])
_w0 = _GA["rad_vo2"]["einheiten"][0]["workout"]


def _mit(f):
    a = copy.deepcopy(_GA["rad_vo2"])
    f(a)
    return GS.pruefen(a)


_falsch = {
    "falsche ID": _mit(lambda a: a.update(id="gs-2026-03-06")),
    "unbekannter Modus": _mit(lambda a: a.update(modus="sofort")),
    "Tag vor dem Erstellen": _mit(lambda a: a.update(date="2026-03-01", id="gs-2026-03-01")),
    "mehr als eine Woche voraus": _mit(lambda a: a.update(date="2026-03-12", id="gs-2026-03-12")),
    "unbekanntes Feld": _mit(lambda a: a["einheiten"][0]["workout"].update(owner="x")),
    "Name leer": _mit(lambda a: a["einheiten"][0]["workout"].update(workoutName="  ")),
    "Kennung fehlt": _mit(lambda a: a["einheiten"][0]["workout"].update(workoutName="Fremd", description="ohne Kennung")),
    "Rad als Schwimmen ohne Bahnlänge": _mit(lambda a: a["einheiten"][0]["workout"].update(sportType={"sportTypeId": 4, "sportTypeKey": "swimming"})),
    "Bahnlänge am Rad": _mit(lambda a: a["einheiten"][0]["workout"].update(poolLength=25, poolLengthUnit={"unitId": 1, "unitKey": "meter", "factor": 100.0})),
    "Puls zu hoch": _mit(lambda a: a["einheiten"][0]["workout"]["workoutSegments"][0]["workoutSteps"][1].update(
        targetType={"workoutTargetTypeId": 4, "workoutTargetTypeKey": "heart.rate.zone"}, targetValueOne=150, targetValueTwo=250)),
    "Watt zu hoch": _mit(lambda a: a["einheiten"][0]["workout"]["workoutSegments"][0]["workoutSteps"][1].update(targetValueTwo=2500)),
    "Tempo-Ziel am Rad": _mit(lambda a: a["einheiten"][0]["workout"]["workoutSegments"][0]["workoutSteps"][1].update(targetType={"workoutTargetTypeId": 6, "workoutTargetTypeKey": "pace.zone"})),
    "Strecke statt Zeit": _mit(lambda a: a["einheiten"][0]["workout"]["workoutSegments"][0]["workoutSteps"][1].update(endCondition={"conditionTypeId": 3, "conditionTypeKey": "distance"})),
    "Reihenfolge": _mit(lambda a: a["einheiten"][0]["workout"]["workoutSegments"][0]["workoutSteps"][1].update(stepOrder=9)),
    "Bibliothek ohne ID": GS.pruefen(dict(_GA["mix"], einheiten=[dict(_GA["mix"]["einheiten"][1], wid=None)])),
    "doppelte Kennung": GS.pruefen(dict(_GA["mix"], einheiten=[_GA["mix"]["einheiten"][0], _GA["mix"]["einheiten"][0]])),
    "teil nicht ja/nein": GS.pruefen(dict(_GA["teil"], teil="ja")),
}
_sw = _GA["sw_schwimm_css_50_null"]["einheiten"][0]["workout"]
_swf = []
for _x in _sw["workoutSegments"][0]["workoutSteps"]:
    _swf += [_x] + (_x.get("workoutSteps") or [])


def _mit_sw(f, key="sw_schwimm_css_50_null"):
    a = copy.deepcopy(_GA[key])
    st = []
    for x in a["einheiten"][0]["workout"]["workoutSegments"][0]["workoutSteps"]:
        st += [x] + (x.get("workoutSteps") or [])
    f(a["einheiten"][0]["workout"], st)
    return GS.pruefen(a)


_ueb = next(i for i, x in enumerate(_swf) if (x.get("stepType") or {}).get("stepTypeKey") == "other")
_pz = next(i for i, x in enumerate(_swf) if (x.get("stepType") or {}).get("stepTypeKey") == "rest")
_falsch_sw = {
    "Bahnlänge 33 m": _mit_sw(lambda w, st: w.update(poolLength=33)),
    "ohne Bahnlänge": _mit_sw(lambda w, st: w.pop("poolLength")),
    "halbe Bahn als Strecke": _mit_sw(lambda w, st: st[_ueb].update(endConditionValue=25)),
    "Zeit statt Strecke": _mit_sw(lambda w, st: st[_ueb].update(endCondition={"conditionTypeId": 2, "conditionTypeKey": "time"})),
    "Delfin (plant die Seite nicht)": _mit_sw(lambda w, st: st[_ueb].update(strokeType={"strokeTypeId": 5, "strokeTypeKey": "fly"})),
    "unbekanntes Hilfsmittel": _mit_sw(lambda w, st: st[_ueb].update(equipmentType={"equipmentTypeId": 5, "equipmentTypeKey": "snorkel"})),
    "Hauptziel Tempo": _mit_sw(lambda w, st: st[_ueb].update(targetType={"workoutTargetTypeId": 6, "workoutTargetTypeKey": "pace.zone"}, targetValueOne=0.8, targetValueTwo=0.9)),
    "CSS-Abstand unmöglich": _mit_sw(lambda w, st: st[_ueb].update(secondaryTargetType={"workoutTargetTypeId": 17, "workoutTargetTypeKey": "swim.css.offset"}, secondaryTargetValueOne=2.0)),
    "Pause ohne fixed.rest": _mit_sw(lambda w, st: st[_pz].update(endCondition={"conditionTypeId": 2, "conditionTypeKey": "time"})),
    "Pause mit Strecke": _mit_sw(lambda w, st: st[_pz].update(preferredEndConditionUnit={"unitId": 1, "unitKey": "meter", "factor": 100.0})),
    "Schwimm-Schrittart am Rad": _mit(lambda a: a["einheiten"][0]["workout"]["workoutSegments"][0]["workoutSteps"][1].update(stepType={"stepTypeId": 7, "stepTypeKey": "other"})),
}
_swst = [x for x in _swf if (x.get("stepType") or {}).get("stepTypeKey") not in ("repeat", "rest")]
check("Garmin senden (1.2): Schwimmen – Stil je Schritt (Übungen Kraul, Rücken am Ende von Ein- und Ausschwimmen), ganze Bahnen, Übungen «other», Pausen fixed.rest, Hilfsmittel nötig = equipmentType, Kurs nicht gesendet",
      _sw["sportType"]["sportTypeId"] == 4 and _sw["poolLength"] == 50
      and {(x.get("equipmentType") or {}).get("equipmentTypeKey") for z in _GA["sw_schwimm_locker_25_null"]["einheiten"][0]["workout"]["workoutSegments"][0]["workoutSteps"]
           for x in [z] + (z.get("workoutSteps") or [])} >= {"kickboard", "pull_buoy"}
      and all(x.get("strokeType") in GS.STILE for x in _swst)
      and all(x.get("strokeType") == GS.KRAUL for x in _swst if x["stepType"]["stepTypeKey"] == "other")
      and [x["strokeType"]["strokeTypeKey"] for x in _swst if x.get("strokeType") != GS.KRAUL] == ["backstroke", "backstroke"]
      and all(("Rücken" in (x.get("description") or "")) == (x.get("strokeType") != GS.KRAUL) for x in _swst)
      and [u["uid"] for u in _GA["kurs"]["ohne"]] == ["s-kurs"] and not _GA["kurs"]["einheiten"] and GS.pruefen(_GA["kurs"]) is None
      and any("secondaryTargetType" in x for x in [y for z in _GA["sw_schwimm_css_25_105"]["einheiten"][0]["workout"]["workoutSegments"][0]["workoutSteps"] for y in [z] + (z.get("workoutSteps") or [])])
      and not any("secondaryTargetType" in x for x in _swf), str({k: GS.pruefen(v) for k, v in _GA.items() if k.startswith("sw_")}))
check("Garmin senden (1.2): Prüfung lehnt beim Schwimmen ab – Bahnlänge, halbe Bahn, Zeit statt Strecke, Stil (nur Kraul, Rücken, Brust), Hilfsmittel, Hauptziel, CSS-Abstand, Pause",
      all(_falsch_sw.values()), str({k: v for k, v in _falsch_sw.items() if not v}))
check("Garmin senden (1.1): Puls als eigener Bereich (heart.rate.zone, bpm), RPE ohne Ziele",
      all(GS.pruefen(_GA[k]) is None for k in _GA if k.startswith(("puls_", "rpe_")))
      and any((x.get("targetType") or {}).get("workoutTargetTypeId") == 4 for x in _GA["puls_rad_vo2"]["einheiten"][0]["workout"]["workoutSegments"][0]["workoutSteps"]
              for x in [x] + (x.get("workoutSteps") or []))
      and all((x.get("targetType") or {}).get("workoutTargetTypeKey") in (None, "no.target") for x in _GA["rpe_lauf_vo2"]["einheiten"][0]["workout"]["workoutSegments"][0]["workoutSteps"]
              for x in [x] + (x.get("workoutSteps") or []) if x.get("type") == "ExecutableStepDTO"))


def _wie_garmin(w):
    """Rücklese, wie Garmin ein Schwimm-Workout speichert (Form wie die raw-Antwort der Enduco-Workouts, Werte erfunden): zusätzliche Felder,
    Zahlen als float, Stil/Hilfsmittel bei Pausen leer, Hauptziel null statt «no.target», Bahnlänge nur auf Workout-Ebene."""
    w = copy.deepcopy(w)
    w.update(workoutId=900000001, ownerId=1, updatedDate="2026-03-04T23:06:00.0", poolLength=float(w["poolLength"]))
    w["poolLengthUnit"] = dict(w["poolLengthUnit"], unitId=1)
    w["sportType"] = dict(w["sportType"], displayOrder=4)
    for seg in w["workoutSegments"]:
        seg.update(poolLength=None, poolLengthUnit=None, description=None)
        def mach(L):
            for x in L:
                x["stepId"] = 1
                x["stepType"] = dict(x["stepType"], displayOrder=x["stepType"]["stepTypeId"])
                x["endCondition"] = dict(x["endCondition"], displayOrder=1, displayable=True)
                x["endConditionValue"] = float(x["endConditionValue"])
                if x.get("type") == "RepeatGroupDTO":
                    mach(x["workoutSteps"])
                    continue
                x.setdefault("strokeType", {"strokeTypeId": 0, "strokeTypeKey": None, "displayOrder": 0})
                x.setdefault("equipmentType", {"equipmentTypeId": 0, "equipmentTypeKey": None, "displayOrder": 0})
                x.setdefault("secondaryTargetType", None)
                x.setdefault("secondaryTargetValueOne", None)
                if (x.get("stepType") or {}).get("stepTypeKey") != "rest":
                    x["targetType"] = None
                x.update(targetValueOne=None, targetValueTwo=None, zoneNumber=None, category=None, exerciseName=None)
        mach(seg["workoutSteps"])
    return w


_sw2 = _GA["sw_schwimm_locker_50_110"]["einheiten"][0]["workout"]       # mit CSS-Abständen und Hilfsmitteln
_ist_sw = _wie_garmin(_sw2)


def _rueck_mit(f):
    x = copy.deepcopy(_ist_sw)
    st = []
    for y in x["workoutSegments"][0]["workoutSteps"]:
        st += [y] + (y.get("workoutSteps") or [])
    f(x, st)
    return GS.rueck(_sw2, x)


_ue2 = next(i for i, x in enumerate(_ist_sw["workoutSegments"][0]["workoutSteps"]) if x.get("type") == "RepeatGroupDTO")
_rueck_falsch = {
    "Text gekürzt": _rueck_mit(lambda x, st: st[0].update(description=st[0]["description"][:20])),
    "Hilfsmittel fehlt": _rueck_mit(lambda x, st: [y.update(equipmentType={"equipmentTypeId": 0, "equipmentTypeKey": None}) for y in st if (y.get("equipmentType") or {}).get("equipmentTypeKey")]),
    "Bahnlänge": _rueck_mit(lambda x, st: x.update(poolLength=25.0 if _sw2["poolLength"] == 50 else 50.0)),
    "CSS-Abstand": _rueck_mit(lambda x, st: [y.update(secondaryTargetValueOne=y["secondaryTargetValueOne"] + 0.05) for y in st if y.get("secondaryTargetValueOne")][:1]),
    "Nebenziel weg": _rueck_mit(lambda x, st: [y.update(secondaryTargetType=None) for y in st if y.get("secondaryTargetType")]),
    "Strecke": _rueck_mit(lambda x, st: st[0].update(endConditionValue=st[0]["endConditionValue"] + _sw2["poolLength"])),
}
check("Garmin senden (1.1): Rücklese Schwimmen – so wie Garmin speichert = gleich; gekürzter Text, Hilfsmittel, Bahnlänge, CSS-Abstand, Strecke = abweichend",
      GS.rueck(_sw2, _ist_sw) == [] and all(_rueck_falsch.values()), str(GS.rueck(_sw2, _ist_sw)) + str({k: v for k, v in _rueck_falsch.items() if not v}))
check("Garmin senden (V7.3): Auftrag für eine einzelne Einheit trägt «teil» und besteht die Prüfung; ohne Auswahl kein «teil»",
      _GA["teil"].get("teil") is True and GS.pruefen(_GA["teil"]) is None and "teil" not in _GA["mix"], str(GS.pruefen(_GA["teil"])))
check("Garmin senden: Prüfung lehnt ab – ID, Modus, Tag zurück oder zu weit voraus, fremde Felder, Name, Sportart, Werte, Ziel, Ende, Reihenfolge, Bibliothek, Kennung",
      all(_falsch.values()), str({k: v for k, v in _falsch.items() if not v}))
_tg = tempfile.mkdtemp()
json.dump({"activities": [], "days": []}, open(os.path.join(_tg, "d.json"), "w"))
json.dump({"garmin_senden_add": [_GA["mix"], dict(_GA["rad_vo2"], date="2026-03-01", id="gs-2026-03-01")]}, open(os.path.join(_tg, "n.json"), "w"))
merge_daily.main(os.path.join(_tg, "d.json"), os.path.join(_tg, "n.json"))
merge_daily.main(os.path.join(_tg, "d.json"), os.path.join(_tg, "n.json"))
_DG = json.load(open(os.path.join(_tg, "d.json")))
check("Garmin senden: Auftrag eingespielt (offen), ungültiger abgelehnt (mit Grund für die Seite), dieselbe Datei nochmals → nichts doppelt",
      [(a["id"], a["status"]) for a in _DG.get("garmin_auftraege", [])] == [("gs-2026-03-05", "offen")]
      and [a["id"] for a in _DG.get("garmin_abgelehnt", [])] == ["gs-2026-03-01"] and _DG["garmin_abgelehnt"][0]["grund"], str(_DG.get("garmin_auftraege"))[:200])
_jz = lambda s: dt_mod.datetime.fromisoformat(s).replace(tzinfo=GS.TZ)  # noqa: E731
_P1 = GS.plan(_DG, _jz("2026-03-04T22:58"))
check("Garmin senden: automatisch erst ab 23:00 am Vortag (vorher warten, nichts tun)", not _P1["aktionen"] and _P1["warten_bis"], str(_P1)[:200])
check("Garmin senden: zwei Tage vorher noch nichts (automatisch erst am Vortag)", not GS.plan(_DG, _jz("2026-03-03T23:30"))["aktionen"])
_P2 = GS.plan(_DG, _jz("2026-03-04T23:05"))
check("Garmin senden: am Vortag nach 23 Uhr – Rad hochladen, Bibliothek nur einplanen, Schwimmen nicht",
      [(x["art"], x["uid"]) for x in _P2["aktionen"]] == [("hochladen", "e-a"), ("einplanen", "e-b")] and _P2["aktionen"][1]["wid"] == 1000000009
      and "workout" not in _P2["aktionen"][1], str(_P2["aktionen"])[:300])
_ip = json.load(open(os.path.join(_tg, "d.json")))
_m, _f = GS.eintragen(_ip, _P2, [{"nr": 1, "ok": True, "workout_id": 5001, "scheduled_id": 7001}, {"nr": 2, "ok": True, "scheduled_id": 7002, "vorhanden": False}],
                      _jz("2026-03-04T23:07"))
check("Garmin senden: Ergebnis eingetragen – Vermerk je Einheit, Auftrag erledigt, Audit",
      [(g["uid"], g["workout_id"], g["scheduled_id"]) for g in _ip["plan_garmin"]] == [("e-a", 5001, 7001), ("e-b", 1000000009, 7002)]
      and _ip["garmin_auftraege"][0]["status"] == "erledigt" and sum(1 for a in _ip["audit"] if str(a.get("was", "")).startswith("Garmin:")) == 2 and not _f, str(_ip.get("plan_garmin")))
check("Garmin senden: erledigter Auftrag wird nicht nochmals gesendet", not GS.plan(_ip, _jz("2026-03-04T23:30"))["aktionen"])
_ip["garmin_auftraege"].append(dict(_GA["mix2"], status="offen"))
_ip["garmin_auftraege"] = [a for a in _ip["garmin_auftraege"] if a["erstellt"] == _GA["mix2"]["erstellt"]]
_ip["garmin_auftraege"].append(dict(_GA["weiter"], status="offen"))
_P3 = GS.plan(_ip, _jz("2026-03-04T23:40"))
_a3 = [(x["art"], x["uid"], x["date"], x.get("loeschen")) for x in _P3["aktionen"]]
check("Garmin senden: geänderte Einheit zuerst neu senden, dann die alte austragen; entfernte austragen (Bibliothek nie löschen)",
      _a3[:3] == [("hochladen", "e-a", "2026-03-05", None), ("austragen", "e-a", "2026-03-05", True), ("austragen", "e-b", "2026-03-05", False)]
      and _P3["aktionen"][1].get("nach") == 1, str(_a3))
check("Garmin senden: verschoben (neuerer Auftrag an einem anderen Tag) – nur am neuen Tag senden",
      [(x["art"], x["date"]) for x in _P3["aktionen"] if x["uid"] == "e-d"] == [("hochladen", "2026-03-06")], str(_a3))
_m4, _f4 = GS.eintragen(_ip, _P3, [{"nr": 1, "ok": False, "fehler": "Rücklese abweichend"}, {"nr": 2, "ok": False, "fehler": "übersprungen"}, {"nr": 3, "ok": True}],
                        _jz("2026-03-04T23:42"))
check("Garmin senden: neue Fassung scheitert → Auftrag «fehler» mit Grund, die alte Fassung bleibt in Garmin und im Vermerk",
      _ip["garmin_auftraege"][0]["status"] == "fehler" and any("Rücklese" in x for x in _ip["garmin_auftraege"][0]["fehler"])
      and not next(g for g in _ip["plan_garmin"] if g["uid"] == "e-a").get("entfernt") and next(g for g in _ip["plan_garmin"] if g["uid"] == "e-b").get("entfernt"),
      str(_ip["garmin_auftraege"][0])[:300])
_mv = {"garmin_auftraege": [dict(_GA["weiter"], status="offen")],
       "plan_garmin": [{"uid": "e-d", "date": "2026-03-05", "quelle": "eigen", "fassung": "alt", "workout_id": 5100, "scheduled_id": 7100}]}
_Pm = GS.plan(_mv, _jz("2026-03-04T23:10"))
check("Garmin senden: verschoben, schon gesendet – zuerst am neuen Tag senden, dann am alten austragen (nur wenn das geklappt hat)",
      [(x["art"], x["date"], x.get("nach")) for x in _Pm["aktionen"]] == [("hochladen", "2026-03-06", None), ("austragen", "2026-03-05", 1)]
      and _Pm["aktionen"][1]["loeschen"] is True, str(_Pm["aktionen"]))
_mv2 = copy.deepcopy(_mv)
_mv2["garmin_auftraege"].insert(0, {"id": "gs-2026-03-05", "date": "2026-03-05", "modus": "senden", "erstellt": "2026-03-04T21:20:00Z", "einheiten": [], "ohne": [],
                                     "status": "offen"})
_Pm2 = GS.plan(_mv2, _jz("2026-03-04T23:10"))
check("Garmin senden: verschoben, alter Tag auch im Auftrag – trotzdem erst nach dem Senden am neuen Tag austragen",
      [(x["art"], x["date"], x.get("nach")) for x in _Pm2["aktionen"]] == [("hochladen", "2026-03-06", None), ("austragen", "2026-03-05", 1)], str(_Pm2["aktionen"]))
_ip2 = {"garmin_auftraege": [dict(_GA["rad_vo2"], status="offen")], "plan_garmin": []}
check("Garmin senden: Tag schon da → verpasst (nicht mehr senden)", GS.plan(_ip2, _jz("2026-03-05T22:58"))["abschluesse"][0]["status"] == "verpasst")
# ---------- V9.24.4 heute-senden-1.0: Knopf «Heute senden» (Modus «heute», Tag-Update 13–21 Uhr, Nacht-Update) ----------
_hz = lambda d, w=5001: {"id": "gs-" + d, "date": d, "modus": "heute", "erstellt": d + "T12:10:00+01:00", "v": "garmin-senden-1.2", "ohne": [],  # noqa: E731
                         "einheiten": [{"uid": "h-1", "quelle": "bibliothek", "titel": "Beispiel Rad", "sport": "rad", "wid": w, "fassung": f"bib-{w}"}]}
check("Heute senden: Prüfung nimmt «heute» am Tag des Erstellens an, lehnt anderes Datum ab",
      GS.pruefen(_hz("2026-03-05")) is None and GS.pruefen(dict(_hz("2026-03-06"), erstellt="2026-03-05T12:10:00+01:00")) and GS.pruefen(dict(_hz("2026-03-04"), erstellt="2026-03-05T12:10:00+01:00")),
      str(GS.pruefen(dict(_hz("2026-03-06"), erstellt="2026-03-05T12:10:00+01:00"))))
_hd = {"garmin_auftraege": [dict(_hz("2026-03-05"), status="offen"), dict(_GA["weiter"], date="2026-03-06", id="gs-2026-03-06", status="offen")], "plan_garmin": []}
_h1 = GS.plan(_hd, _jz("2026-03-05T14:58"), nur_heute=True)
check("Heute senden: Tag-Update (nur_heute) plant nur den Auftrag «heute» von heute – der Auftrag für morgen bleibt liegen",
      [(x["art"], x["date"], x["uid"]) for x in _h1["aktionen"]] == [("einplanen", "2026-03-05", "h-1")] and not _h1["abschluesse"], str(_h1)[:300])
_h2 = GS.plan(_hd, _jz("2026-03-05T22:56"))
check("Heute senden: das Nacht-Update (22:56, noch heute) sendet ihn mit den Aufträgen für morgen; am nächsten Morgen ist er «verpasst»",
      [x["date"] for x in _h2["aktionen"]] == ["2026-03-05", "2026-03-06"]
      and [s["status"] for s in GS.plan(_hd, _jz("2026-03-06T07:00"))["abschluesse"] if s["auftrag"] == "gs-2026-03-05"] == ["verpasst"], str(_h2)[:300])
check("Heute senden: ein Auftrag «senden» für heute bleibt «verpasst» (nur «heute» gilt am selben Tag); «Aus» der Automatik ändert am Knopf nichts",
      GS.plan({"garmin_auftraege": [dict(_hz("2026-03-05"), modus="senden", status="offen")], "plan_garmin": []}, _jz("2026-03-05T14:58"))["abschluesse"][0]["status"] == "verpasst"
      and GS.plan({"garmin_auftraege": [dict(_hz("2026-03-05"), status="offen")], "plan_garmin": [], "planeinstellung": [{"id": "pe-garmin", "modus": "aus"}]}, _jz("2026-03-05T14:58"), nur_heute=True)["aktionen"])
_hz_e = {"garmin_auftraege": [dict(_hz("2026-03-05"), status="offen")], "plan_garmin": []}
_hm, _hf = GS.eintragen(_hz_e, GS.plan(_hz_e, _jz("2026-03-05T14:58"), nur_heute=True), [{"nr": 1, "ok": True, "scheduled_id": 9001, "vorhanden": False}], _jz("2026-03-05T15:00"))
check("Heute senden: Ergebnis eingetragen (Vermerk heute, Auftrag erledigt); danach nichts nochmals und keine Aktion im Nacht-Update",
      _hz_e["plan_garmin"][0]["date"] == "2026-03-05" and _hz_e["garmin_auftraege"][0]["status"] == "erledigt" and not _hf
      and not GS.plan(_hz_e, _jz("2026-03-05T22:56"))["aktionen"], str(_hz_e)[:300])
_hw = {"garmin_auftraege": [dict(_hz("2026-03-05"), einheiten=[], erstellt="2026-03-05T16:00:00+01:00", status="offen")], "plan_garmin": _hz_e["plan_garmin"]}
check("Heute senden: «Aus Garmin austragen» (Auftrag ohne die Einheit) trägt im nächsten Update den eigenen Vermerk aus",
      [(x["art"], x["date"]) for x in GS.plan(_hw, _jz("2026-03-05T16:58"), nur_heute=True)["aktionen"]] == [("austragen", "2026-03-05")], str(GS.plan(_hw, _jz("2026-03-05T16:58"), nur_heute=True)))
_N = {"garmin_senden_add": [_hz("2026-03-05"), dict(_hz("2026-03-05"), erstellt="2026-03-05T13:00:00+01:00"), _hz("2026-03-06"), dict(_GA["weiter"], date="2026-03-05", id="gs-2026-03-05"), "x"], "planwahl_add": [{"id": "z"}]}
_hl = GS.heute_filtern(_N, _jz("2026-03-05T14:58"))
check("Heute senden: aus dem Eingang kommt nur der Auftrag «heute» von heute (neueste Fassung), nie anderes",
      len(_hl) == 1 and _hl[0]["erstellt"] == "2026-03-05T13:00:00+01:00" and _hl[0]["modus"] == "heute" and not GS.heute_filtern({"garmin_senden_add": [_hz("2026-03-06")]}, _jz("2026-03-05T14:58")),
      str(_hl)[:200])
_th = tempfile.mkdtemp()
json.dump(_N, open(os.path.join(_th, "a.json"), "w"))
json.dump({"activities": [], "days": []}, open(os.path.join(_th, "d.json"), "w"))
_hc = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "heute_filtern", os.path.join(_th, "a.json"), os.path.join(_th, "h.json"), "--jetzt", "2026-03-05T14:58"],
                     capture_output=True, text=True)
_hn = json.load(open(os.path.join(_th, "h.json")))
check("Heute senden: Befehl heute_filtern schreibt nur «garmin_senden_add» (nichts anderes aus dem Eingang)",
      _hc.returncode == 0 and "HEUTE-AUFTRÄGE: 1" in _hc.stdout and list(_hn) == ["garmin_senden_add"] and len(_hn["garmin_senden_add"]) == 1, _hc.stdout + _hc.stderr)
merge_daily.main(os.path.join(_th, "d.json"), os.path.join(_th, "h.json"))
_Dh = json.load(open(os.path.join(_th, "d.json")))
_ph = GS.plan(_Dh, _jz("2026-03-05T14:58"), nur_heute=True)
GS.eintragen(_Dh, _ph, [{"nr": 1, "ok": True, "scheduled_id": 9002, "vorhanden": False}], _jz("2026-03-05T15:00"))
json.dump(_Dh, open(os.path.join(_th, "d.json"), "w"))
merge_daily.main(os.path.join(_th, "d.json"), os.path.join(_th, "h.json"))                 # das Nacht-Update spielt dieselbe Eingabe nochmals ein
_Dh = json.load(open(os.path.join(_th, "d.json")))
check("Heute senden: wird dieselbe Eingabe später nochmals eingespielt, bleibt der Auftrag «erledigt» und nichts wird doppelt gesendet",
      [(a["id"], a["status"]) for a in _Dh["garmin_auftraege"]] == [("gs-2026-03-05", "erledigt")] and len(_Dh["plan_garmin"]) == 1
      and not GS.plan(_Dh, _jz("2026-03-05T22:56"))["aktionen"], str(_Dh.get("garmin_auftraege"))[:200])
_hr = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "plan", os.path.join(_th, "d.json"), "--heute", "--jetzt", "2026-03-05T16:58"], capture_output=True, text=True)
check("Heute senden: Befehl «plan --heute» läuft und liefert eine leere Liste, wenn nichts offen ist", _hr.returncode == 0 and json.loads(_hr.stdout)["aktionen"] == [], _hr.stdout[:200] + _hr.stderr[:200])
_soll = _w0
_ist = copy.deepcopy(_w0)
check("Garmin senden: Rücklese gleich", GS.rueck(_soll, _ist) == [])
# V9.99.120 ruecklese-lesbar-1.0: die Rücklese liest die Antwort in jeder Form, in der sie ankommt; Unlesbares ist nie «abweichend» (nie löschen)
_rl = tempfile.mkdtemp()
def _rl_datei(name, inhalt):
    pf = os.path.join(_rl, name)
    open(pf, "w", encoding="utf-8").write(inhalt if isinstance(inhalt, str) else json.dumps(inhalt))
    return pf
_rl_formen = {
    "objekt": _ist, "workout-huelle": {"workout": _ist}, "text": json.dumps(_ist), "doppelt": json.dumps(json.dumps(_ist)),
    "bloecke": [{"type": "text", "text": json.dumps(_ist)}], "content": {"content": [{"type": "text", "text": json.dumps(_ist)}]},
    "result": {"result": json.dumps(_ist)}, "mit-prosa": "Hier ist das Workout:\n" + json.dumps(_ist) + "\nFertig.",
}
_rl_ok = {k: (GS.rueck_laden(_rl_datei(k + ".json", v)) is not None and GS.rueck(_soll, GS.rueck_laden(_rl_datei(k + ".json", v))) == []) for k, v in _rl_formen.items()}
check("Rücklese lesen: Objekt, Hülle, JSON-Text, doppelt verpackt, Textblöcke, content, result und Text mit Prosa werden gelesen", all(_rl_ok.values()), str({k: v for k, v in _rl_ok.items() if not v}))
_rl_leer = {k: GS.rueck_laden(_rl_datei(k + ".txt", v)) for k, v in {"leer": "", "text": "Antwort kam nicht als Datei", "ohne-workout": {"fehler": "nicht gefunden"}, "kaputt": "{\"workoutSegments\": [", "liste": []}.items()}
check("Rücklese lesen: eine Antwort ohne Workout ist «unlesbar» (None), nie «abweichend»", all(v is None for v in _rl_leer.values()) and GS.rueck_laden(os.path.join(_rl, "gibtsnicht.json")) is None, str(_rl_leer))
_rl_plan = {"aktionen": [{"nr": 1, "art": "hochladen", "workout": _soll}]}
_rl_cli = lambda pf: subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "rueck", _rl_datei("plan.json", _rl_plan), "1", pf], capture_output=True, text=True)
_rl_r1, _rl_r2, _rl_r3 = _rl_cli(_rl_datei("t1.json", json.dumps(_ist))), _rl_cli(_rl_datei("t2.txt", "Antwort kam nicht als Datei")), _rl_cli(_rl_datei("t3.json", _ist2 if "_ist2" in dir() else {}))
check("Rücklese (Befehl): lesbar und gleich = Ausgang 0; unlesbar = Ausgang 3 mit «NICHT löschen»; gelesen und anders = «abweichend»",
      _rl_r1.returncode == 0 and "gleich" in _rl_r1.stdout and _rl_r2.returncode == 3 and "NICHT löschen" in _rl_r2.stdout and _rl_r3.returncode in (1, 3), _rl_r1.stdout + _rl_r2.stdout + _rl_r3.stdout)
_ist2 = copy.deepcopy(_w0)
_ist2["workoutSegments"][0]["workoutSteps"][1]["targetValueOne"] = 150
_ist3 = copy.deepcopy(_GA["lauf_vo2"]["einheiten"][0]["workout"])
for _s in _ist3["workoutSegments"][0]["workoutSteps"]:
    if _s.get("targetValueOne") is not None:
        _s["targetValueOne"], _s["targetValueTwo"] = _s["targetValueTwo"], _s["targetValueOne"]
check("Garmin senden: Rücklese erkennt andere Zielwerte und vertauschte Tempo-Grenzen",
      GS.rueck(_soll, _ist2) and GS.rueck(_GA["lauf_vo2"]["einheiten"][0]["workout"], _ist3), str(GS.rueck(_soll, _ist2)))
_ist4 = copy.deepcopy(_w0)
_n4 = 0
for _s in _ist4["workoutSegments"][0]["workoutSteps"]:
    for _x in ([_s] + (_s.get("workoutSteps") or [])):
        if (_x.get("targetType") or {}).get("workoutTargetTypeKey") == "power.between":
            _x["targetType"] = {"workoutTargetTypeId": 6, "workoutTargetTypeKey": "pace.zone"}; _n4 += 1
_ist5 = copy.deepcopy(_ist4)
for _s in _ist5["workoutSegments"][0]["workoutSteps"]:
    for _x in ([_s] + (_s.get("workoutSteps") or [])):
        if _x.get("targetValueOne") is not None and _x["targetType"]["workoutTargetTypeKey"] == "pace.zone":
            _x["targetValueOne"] += 40; break
check("Garmin senden (V9.25.1): Rücklese – Garmin legt Watt-Bereiche als «pace.zone» ab: gleiche Werte gelten als gleich, andere Werte werden weiter erkannt",
      _n4 > 0 and GS.rueck(_soll, _ist4) == [] and GS.rueck(_soll, _ist5), f"{_n4} {GS.rueck(_soll, _ist4)} {GS.rueck(_soll, _ist5)}")
_tc = tempfile.mkdtemp()
json.dump({"garmin_auftraege": [dict(_GA["rad_vo2"], status="offen")], "plan_garmin": []}, open(os.path.join(_tc, "d.json"), "w"))
_r1 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "plan", os.path.join(_tc, "d.json"), "--jetzt", "2026-03-04T23:10"],
                     capture_output=True, text=True)
open(os.path.join(_tc, "p.json"), "w").write(_r1.stdout)
json.dump(_w0, open(os.path.join(_tc, "r.json"), "w"))
_r2 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "rueck", os.path.join(_tc, "p.json"), "1", os.path.join(_tc, "r.json")],
                     capture_output=True, text=True)
json.dump({"garmin_ergebnis": [{"nr": 1, "ok": True, "workout_id": 6001, "scheduled_id": 8001}]}, open(os.path.join(_tc, "e.json"), "w"))
_r3 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "eintragen", os.path.join(_tc, "d.json"), os.path.join(_tc, "p.json"),
                      os.path.join(_tc, "e.json")], capture_output=True, text=True)
_dc = json.load(open(os.path.join(_tc, "d.json")))
check("Garmin senden (Aufrufe): plan → rueck «gleich» → eintragen; data.json mit Vermerk, Auftrag erledigt, keine Restdatei",
      _r1.returncode == 0 and json.loads(_r1.stdout)["aktionen"][0]["art"] == "hochladen" and _r2.returncode == 0 and "RÜCKLESEN: gleich" in _r2.stdout
      and _r3.returncode == 0 and _dc["plan_garmin"][0]["workout_id"] == 6001 and _dc["garmin_auftraege"][0]["status"] == "erledigt"
      and _dc["plan_garmin"][0].get("name") == json.loads(_r1.stdout)["aktionen"][0]["workout"]["workoutName"]
      and sorted(os.listdir(_tc)) == ["d.json", "e.json", "p.json", "r.json"], _r1.stderr + _r2.stdout + _r2.stderr + _r3.stdout + _r3.stderr)
_ts = tempfile.mkdtemp()
json.dump({"garmin_auftraege": [dict(_GA["sw_schwimm_locker_50_110"], status="offen")], "plan_garmin": []}, open(os.path.join(_ts, "d.json"), "w"))
_s1 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "plan", os.path.join(_ts, "d.json"), "--jetzt", "2026-03-04T23:10"],
                     capture_output=True, text=True)
open(os.path.join(_ts, "p.json"), "w").write(_s1.stdout)
json.dump(_wie_garmin(json.loads(_s1.stdout)["aktionen"][0]["workout"]), open(os.path.join(_ts, "r.json"), "w"))
_s2 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "rueck", os.path.join(_ts, "p.json"), "1", os.path.join(_ts, "r.json")],
                     capture_output=True, text=True)
check("Garmin senden (1.1, Aufrufe): Schwimm-Auftrag → hochladen, Rücklese wie Garmin speichert «gleich»",
      _s1.returncode == 0 and json.loads(_s1.stdout)["aktionen"][0]["art"] == "hochladen" and json.loads(_s1.stdout)["v"] == "garmin-senden-1.3"
      and _s2.returncode == 0 and "RÜCKLESEN: gleich" in _s2.stdout, _s1.stderr + _s2.stdout + _s2.stderr)
_DB2 = {"plan_garmin": [{"quelle": "bibliothek", "wid": 1000000009, "date": "2026-03-05", "vorhanden": False}]}
bibliothek.einspielen(_DB2, {"planned": [{"date": "2026-03-05", "title": "Beispiel Lauf", "sport": "lauf", "dur_s": 2400, "wid": 1000000009, "quelle": "Enduco über Garmin"}]}, "2026-03-04")
check("Bibliothek (bib-1.1): selbst eingeplante Einheit ist kein Enduco-Termin", not (_DB2.get("enduco_bib", {}).get("workouts", {}).get("1000000009") or {}).get("termine"),
      str(_DB2.get("enduco_bib")))

# punkte-1.1: Kategorie von Hand bleibt beim neuen GPX-Import (erfundene Punkte und Orte)
_tp = tempfile.mkdtemp()
json.dump({"points": [{"id": "gpx-1", "name": "Felsblock", "cat": "jagd", "cat_hand": True, "lat": 46.0, "lon": 8.0},
                      {"id": "gpx-2", "name": "Lichtung", "cat": "sonst", "lat": 46.01, "lon": 8.01},
                      {"id": "eigen-1", "name": "Eigener Punkt", "cat": "cafe", "lat": 46.1, "lon": 8.1}]}, open(os.path.join(_tp, "d.json"), "w"))
open(os.path.join(_tp, "g.gpx"), "w").write('<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1">'
    '<wpt lat="46.0002" lon="8.0001"><name>Felsblock</name></wpt><wpt lat="46.4" lon="8.4"><name>Felsblock</name></wpt>'
    '<wpt lat="46.01" lon="8.01"><name>Lichtung</name></wpt><wpt lat="46.02" lon="8.02"><name>Post Beispiel</name></wpt></gpx>')
_rp = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "import_points.py"), os.path.join(_tp, "d.json"), os.path.join(_tp, "g.gpx")],
                     capture_output=True, text=True)
_dp = json.load(open(os.path.join(_tp, "d.json")))
_pk = {(p["name"], round(p["lat"], 1)): p for p in _dp["points"]}
check("Punkte (punkte-1.1): Kategorie von Hand bleibt (gleicher Name, ≤ 50 m), gleicher Name weit weg und andere Punkte nach Name, eigene Punkte bleiben",
      _rp.returncode == 0 and _pk[("Felsblock", 46.0)]["cat"] == "jagd" and _pk[("Felsblock", 46.0)].get("cat_hand") is True
      and _pk[("Felsblock", 46.4)]["cat"] == "sonst" and "cat_hand" not in _pk[("Felsblock", 46.4)] and _pk[("Lichtung", 46.0)]["cat"] == "sonst"
      and _pk[("Post Beispiel", 46.0)]["cat"] == "jagd" and _pk[("Eigener Punkt", 46.1)]["cat"] == "cafe" and len(_dp["points"]) == 5
      and "Kategorie von Hand behalten: 1" in _rp.stdout and _dp["versions"]["punkte"]["v"] == "punkte-1.1", _rp.stdout + _rp.stderr)

# zeit-1.1 (V7.1): übrige Aktivitäten draussen mit GPS-Strecke wie Wandern; nicht im Wasser; Nachrechnen aus der 2-s-Reihe (erfundene Werte)
import series as _series  # noqa: E402
import zeit as _zeit  # noqa: E402
def _sess(sport, n_geh=600, n_steh=600, rest=300):
    S = _series.Session(); S.sport = sport; S.start = 1700000000; S.timer = S.elapsed = n_geh + n_steh + rest
    d = 0.0
    for i in range(n_geh + n_steh + rest):
        d += 0.0 if n_geh <= i < n_geh + n_steh else 1.3
        S.ts.append(S.start + i); S.dist.append(d); S.alt.append(500.0); S.spd.append(None); S.pw.append(None); S.cad.append(None); S.hr.append(None)
    return S
_z0 = _zeit.zeit(_sess(0)); _zw = _zeit.zeit(_sess(41))
check("zeit-1.1: Navigieren/Tracker (FIT-Sportart allgemein) mit 10 min Stehen → Stopp abgezogen, Regel wie Wandern",
      _z0["regel"] == "wandern" and _z0["stop"] >= 540 and _z0["mov"] <= 960 and _zeit.VERSION == "zeit-1.1", str(_z0))
check("zeit-1.1: Kajak (Wasser) ohne Bewegungsregel – Timer-Zeit bleibt", _zw["regel"] == "keine" and _zw["mov"] == 1500, str(_zw))
_R = {"dt": 2, "t0": 1700000000, "seg": [[0, 750]], "d": [], "alt": []}
_dd = 0.0
for _i in range(750):
    _dd += 0.0 if 300 <= _i < 600 else 2.6
    _R["d"].append(round(_dd)); _R["alt"].append(5000)
_zr = _zeit.zeit_reihe(_R, 1500, 1500)
check("zeit-1.1 aus der 2-s-Reihe: 10 min Stehen erkannt (gleiche Regel wie aus der FIT-Datei)", _zr["nstop"] == 1 and 540 <= _zr["stop"] <= 620 and _zr["mov"] == 1500 - _zr["stop"], str(_zr))

# ---------- V7.4 ampel-plan-1.0 (Etappe 6): Entscheid speichern, Morgen-Update ersetzt die harte Fassung (Entscheid A7) – erfundene Werte ----------
_js_aa = r"""const V66 = require("./js/v66.js"), V74 = require("./js/v74.js");
const SK = { rad_w: [{ z: "Z1", von: null, bis: 160 }, { z: "Z2", von: 160, bis: 200 }, { z: "Z3", von: 200, bis: 240 }, { z: "Z4", von: 240, bis: 257 }, { z: "Z5", von: 257, bis: null }],
  lauf_pace: [{ z: "Z1", von: null, bis: 380 }, { z: "Z2", von: 380, bis: 330 }, { z: "Z3", von: 330, bis: 290 }, { z: "Z4", von: 290, bis: 270 }, { z: "Z5", von: 270, bis: null }] };
const E = (o) => V66.einheit(o, {});
const L = [E({ uid: "a-vo2", vorlage: "lauf_vo2", dauer: 50, quelle: "vorschlag" }), E({ uid: "a-rad", vorlage: "rad_locker", dauer: 60, quelle: "vorschlag" }),
  E({ uid: "a-bib", quelle: "bibliothek", wid: 1000000011, sport: "rad", titel: "Beispiel Intervalle", dauer: 70 })];
L[2].stufe = "alles";
const out = { auftrag: V66.garminAuftrag("2026-03-05", L, SK, "auto", "2026-03-03T19:00:00Z", { ampel: (e) => V74.locker(e, {}) }) };
const e = V74.entscheid({ datum: "2026-03-05", status: "vorsichtig", alle_gruende: [{ w: 7, txt: "HRV deutlich unter Referenz", kind: "hrv" }], indikatoren: {} }, { morgenwerte: true });
out.eintrag = V74.eintrag(e, { quelle: "morgen-update", jetzt: "2026-03-05T06:05:00Z" });
out.js_pruefen = V74.pruefen(out.eintrag);
console.log(JSON.stringify(out));"""
_ra = subprocess.run(["node", "-e", _js_aa], cwd=ROOT, capture_output=True, text=True)
_AA = json.loads(_ra.stdout or "{}")
_au = _AA.get("auftrag") or {"einheiten": []}
check("Ampel (garmin-senden): Auftrag mit lockerer Fassung besteht die Prüfung; lockere Einheit ohne zweite Fassung; Bibliothek mit lockerer eigener",
      GS.pruefen(_au) is None and _au["einheiten"][0].get("ampel", {}).get("workout", {}).get("workoutName", "") == "Locker (Ampel)"
      and not _au["einheiten"][1].get("ampel") and _au["einheiten"][2]["quelle"] == "bibliothek" and _au["einheiten"][2].get("ampel"), _ra.stderr + str(GS.pruefen(_au)))
_au2 = copy.deepcopy(_au)
_au2["einheiten"][0]["ampel"]["workout"].update(workoutName="Fremd", description="ohne Kennung")
_au3 = copy.deepcopy(_au)
_au3["einheiten"][0]["ampel"]["fassung"] = ""
check("Ampel (garmin-senden): lockere Fassung ohne Kennung (und ohne «IN · ») oder ohne Fassung wird abgelehnt",
      "(locker)" in (GS.pruefen(_au2) or "") and "lockere Fassung ungültig" in (GS.pruefen(_au3) or ""), str([GS.pruefen(_au2), GS.pruefen(_au3)]))
_ae = _AA.get("eintrag") or {}
check("Ampel: Eintrag in Python gleich geprüft wie auf der Seite (V74.pruefen)", merge_daily.ampel_pruefen(_ae) is None and _AA.get("js_pruefen") is None, str(merge_daily.ampel_pruefen(_ae)))
_aa_falsch = {k: merge_daily.ampel_pruefen(dict(_ae, **v)) for k, v in {
    "ID": {"id": "aa-2026-03-06"}, "Entscheid": {"status": "hart"}, "Ampel": {"ampel": "rot"}, "Gründe": {"gruende": ["x" * 400]},
    "Quelle": {"quelle": "chat"}, "Zeit": {"geaendert": "2026-03-09T06:00:00Z"}, "Trotzdem": {"trotzdem": {"an": "ja", "am": "2026-03-05T07:00:00Z"}},
    "Morgenwerte": {"morgenwerte": "ja"}}.items()}
check("Ampel: ungültige Einträge abgelehnt (ID, Entscheid, Stand, Gründe, Quelle, anderer Tag, Trotzdem, Morgenwerte)", all(_aa_falsch.values()), str(_aa_falsch))
_tq = tempfile.mkdtemp()
json.dump({"activities": [], "days": []}, open(os.path.join(_tq, "d.json"), "w"))
_seite = dict(_ae, quelle="seite", geaendert="2026-03-05T05:30:00Z", trotzdem={"an": True, "am": "2026-03-05T05:31:00Z"})
for _x in (_seite, _ae, dict(_ae, status="falsch")):
    json.dump({"ampel_add": [_x]}, open(os.path.join(_tq, "n.json"), "w"))
    merge_daily.main(os.path.join(_tq, "d.json"), os.path.join(_tq, "n.json"))
_DQ = json.load(open(os.path.join(_tq, "d.json")))
check("Ampel (merge_daily): ein Eintrag je Tag – Entscheid aus dem neueren (Morgen-Update), «Trotzdem» vom Handy bleibt, Ungültiges abgelehnt",
      len(_DQ.get("ampel_anpassung", [])) == 1 and _DQ["ampel_anpassung"][0]["quelle"] == "morgen-update" and _DQ["ampel_anpassung"][0]["trotzdem"]["an"] is True
      and any(a.get("was") == "Ampel-Entscheid ersetzt" for a in _DQ.get("audit", [])), str(_DQ.get("ampel_anpassung")))
_u0 = _au["einheiten"][0]
# V9.8 ampel-plan-1.3: «vorsichtig» ist ein Vorschlag – das Morgen-Update ersetzt erst nach «Akzeptieren» (alte Einträge bis 1.2 wie bisher)
_ae_ok = dict(_ae, angenommen={"an": True, "am": "2026-03-05T06:20:00Z"})
_DA = {"ampel_anpassung": [_ae_ok], "garmin_auftraege": [dict(_au, status="erledigt")],
       "plan_garmin": [{"uid": "a-vo2", "date": "2026-03-05", "quelle": "vorschlag", "titel": _u0["titel"], "sport": "lauf", "fassung": _u0["fassung"], "workout_id": 6101, "scheduled_id": 8101},
                       {"uid": "a-rad", "date": "2026-03-05", "quelle": "vorschlag", "titel": "Rad locker", "sport": "rad", "fassung": _au["einheiten"][1]["fassung"], "workout_id": 6102, "scheduled_id": 8102},
                       {"uid": "a-vo2", "date": "2026-03-06", "quelle": "vorschlag", "titel": "anderer Tag", "sport": "lauf", "fassung": "x", "workout_id": 6103, "scheduled_id": 8103}]}
_jt = dt_mod.datetime(2026, 3, 5, 7, 5, tzinfo=zoneinfo_mod.ZoneInfo("Europe/Zurich"))
_PA = GS.ampel(_DA, _jt)
check("Ampel (Morgen-Update, A7): nur heute, nur die harte eigene Einheit – lockere Fassung hochladen, danach die harte austragen und löschen",
      [x["art"] for x in _PA["aktionen"]] == ["hochladen", "austragen"] and _PA["aktionen"][0]["workout"] == _u0["ampel"]["workout"] and _PA["aktionen"][0]["ampel"] is True
      and _PA["aktionen"][1]["nach"] == 1 and _PA["aktionen"][1]["loeschen"] is True and _PA["aktionen"][1]["workout_id"] == 6101, json.dumps(_PA)[:400])
_PO = GS.ampel(dict(_DA, ampel_anpassung=[_ae]), _jt)
_PALT = GS.ampel(dict(_DA, ampel_anpassung=[dict(_ae, v="ampel-plan-1.2")]), _jt)
check("V9.8 Ampel (Morgen-Update): «vorsichtig» ohne «Akzeptieren» ersetzt nichts; ein Eintrag vor ampel-plan-1.3 wie bisher",
      _ae.get("status") == "vorsichtig" and not _PO["aktionen"] and "nicht akzeptiert" in " ".join(_PO["hinweise"])
      and [x["art"] for x in _PALT["aktionen"]] == ["hochladen", "austragen"], str([_PO["hinweise"], _PALT["aktionen"][:1]]))
check("V9.8 Ampel: «Akzeptieren» geprüft und wie «Trotzdem» zusammengeführt (die zuletzt gedrückte Antwort zählt)",
      merge_daily.ampel_pruefen(_ae_ok) is None and merge_daily.ampel_pruefen(dict(_ae, angenommen={"an": "ja", "am": "2026-03-05T06:20:00Z"})) is not None
      and merge_daily.ampel_zusammen(_ae_ok, dict(_ae, geaendert="2026-03-05T06:40:00Z"))["angenommen"]["an"] is True
      and merge_daily.ampel_zusammen(_ae_ok, dict(_ae, angenommen={"an": False, "am": "2026-03-05T06:50:00Z"}))["angenommen"]["an"] is False)
_PT = GS.ampel(dict(_DA, ampel_anpassung=[dict(_ae_ok, trotzdem={"an": True, "am": "2026-03-05T06:30:00Z"})]), _jt)
_PW = GS.ampel(dict(_DA, ampel_anpassung=[dict(_ae_ok, status="wie_geplant")]), _jt)
_PM = GS.ampel(_DA, dt_mod.datetime(2026, 3, 6, 7, 5, tzinfo=zoneinfo_mod.ZoneInfo("Europe/Zurich")))
check("Ampel (Morgen-Update): «Trotzdem wie geplant», «wie geplant» oder ein anderer Tag → nichts ersetzen",
      not _PT["aktionen"] and not _PW["aktionen"] and not _PM["aktionen"], str([_PT["hinweise"], _PW["hinweise"], _PM["hinweise"]]))
_tg = tempfile.mkdtemp()
json.dump(_DA, open(os.path.join(_tg, "d.json"), "w"))
json.dump(_PA, open(os.path.join(_tg, "p.json"), "w"))
json.dump({"garmin_ergebnis": [{"nr": 1, "ok": True, "workout_id": 6201, "scheduled_id": 8201}, {"nr": 2, "ok": True}]}, open(os.path.join(_tg, "e.json"), "w"))
_ge = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "eintragen", os.path.join(_tg, "d.json"), os.path.join(_tg, "p.json"), os.path.join(_tg, "e.json")],
                     capture_output=True, text=True)
_DG = json.load(open(os.path.join(_tg, "d.json")))
_neu = [g for g in _DG["plan_garmin"] if g.get("workout_id") == 6201]
check("Ampel (eintragen): lockere Fassung mit Vermerk «ampel», harte ausgetragen; zweiter Lauf um 11 Uhr ersetzt nichts mehr",
      _ge.returncode == 0 and len(_neu) == 1 and _neu[0].get("ampel") is True and next(g for g in _DG["plan_garmin"] if g.get("workout_id") == 6101).get("entfernt")
      and not GS.ampel(_DG, _jt)["aktionen"], _ge.stdout + _ge.stderr)
# Werkzeug für das Morgen-Update: erfundene Morgenwerte, Check-in «belastet» → «vorsichtig»; nach dem Einspielen nichts Neues
_tz = tempfile.mkdtemp()
_days = []
for _i in range(70, -1, -1):
    _d = (dt_mod.date(2026, 3, 5) - dt_mod.timedelta(days=_i)).isoformat()
    _days.append({"date": _d, "hrv": 60 + ((_i * 7) % 9) - 4, "rhr": 50 + (_i % 3) - 1, "sleepH": 7.4 + ((_i % 5) - 2) / 10})
json.dump({"days": _days, "activities": [], "befinden": [{"date": "2026-03-05", "skala": 7, "v": "befinden-2.0", "schlaf": 2, "muede": 7, "muskel": 3, "stress": 2}]},
          open(os.path.join(_tz, "d.json"), "w"))
_ah = subprocess.run(["node", os.path.join(ROOT, "tools", "ampel_heute.mjs"), os.path.join(_tz, "d.json"), "--datum", "2026-03-05", "--jetzt", "2026-03-05T06:05:00Z"],
                     capture_output=True, text=True)
_AH = json.loads(_ah.stdout or "{}")
open(os.path.join(_tz, "a.json"), "w").write(_ah.stdout or "{}")
merge_daily.main(os.path.join(_tz, "d.json"), os.path.join(_tz, "a.json"))
_ah2 = subprocess.run(["node", os.path.join(ROOT, "tools", "ampel_heute.mjs"), os.path.join(_tz, "d.json"), "--datum", "2026-03-05", "--jetzt", "2026-03-05T10:05:00Z"],
                      capture_output=True, text=True)
check("Ampel (tools/ampel_heute.mjs): Morgenwerte und Check-in «belastet» → «vorsichtig», gespeichert; beim zweiten Lauf (11 Uhr) unverändert",
      _AH.get("status") == "vorsichtig" and _AH.get("morgenwerte") is True and len(_AH.get("ampel_add", [])) == 1 and _AH["ampel_add"][0]["quelle"] == "morgen-update"
      and json.load(open(os.path.join(_tz, "d.json")))["ampel_anpassung"][0]["status"] == "vorsichtig" and "ampel_add" not in json.loads(_ah2.stdout or "{}"),
      _ah.stdout[:300] + _ah.stderr + _ah2.stderr)

# ---------- V7.5 planeinstellungen-1.0 (Etappe 3): Planeinstellungen prüfen und einspielen, Bahnlänge je Einheit – erfundene Werte ----------
_PE_FAELLE = [
    {"id": "pe-steigerung", "wert": 125, "geaendert": "2026-03-02T08:00:00.000Z"}, {"id": "pe-steigerung", "wert": 127}, {"id": "pe-steigerung", "wert": 155},
    {"id": "pe-steigerung", "wert": True}, {"id": "pe-steigerung", "wert": 100.0}, {"id": "pe-basis", "schwimm": 1.5, "rad": None, "lauf": 2},
    {"id": "pe-basis", "schwimm": 1.2}, {"id": "pe-basis", "rad": 31}, {"id": "pe-basis", "lauf": -0.5},
    {"id": "pe-indoor-rad", "von": "2026-12-01", "bis": "2027-02-28"}, {"id": "pe-indoor-lauf", "von": None, "bis": None},
    {"id": "pe-indoor-rad", "von": "2026-12-01", "bis": None}, {"id": "pe-indoor-rad", "von": "2027-03-01", "bis": "2027-02-01"},
    {"id": "pe-indoor-lauf", "von": "2026-01-01", "bis": "2027-01-02"}, {"id": "pe-indoor-rad", "von": "2026-02-30", "bis": "2026-03-10"},
    {"id": "pe-schwimm", "hilfsmittel": ["brett", "pullbuoy", "flossen", "paddles"], "pool": 50, "stile": ["brust"]},
    {"id": "pe-schwimm", "hilfsmittel": [], "pool": None, "stile": []}, {"id": "pe-schwimm", "hilfsmittel": ["brett", "brett"], "pool": 25, "stile": []},
    {"id": "pe-schwimm", "hilfsmittel": ["schnorchel"], "pool": 25, "stile": []}, {"id": "pe-schwimm", "hilfsmittel": [], "pool": 33, "stile": []},
    {"id": "pe-schwimm", "hilfsmittel": [], "pool": 25, "stile": ["kraul"]}, {"id": "pe-anderes", "wert": 1}, {"id": "pe-steigerung", "wert": 100, "geaendert": "gestern"},
    {"id": "pe-schwimm", "hilfsmittel": ["brett"], "pool": 50, "stile": ["ruecken", "brust"], "anfaenger": True},          # V7.5.1: Anfänger-Modus
    {"id": "pe-schwimm", "hilfsmittel": [], "pool": None, "stile": [], "anfaenger": "ja"}, {"id": "pe-schwimm", "hilfsmittel": [], "pool": None, "stile": ["delfin"]},
    {"id": "pe-schwimm", "hilfsmittel": [], "pool": 25, "stile": ["ruecken", "brust"], "anfaenger": False},
    {"id": "pe-start", "art": "fitness"}, {"id": "pe-start", "art": "aufteilung"}, {"id": "pe-start", "art": "frei"}, {"id": "pe-start"},   # V7.5.2 basis-1.1
    {"id": "pe-basis-rad", "wert": 35}, {"id": "pe-basis-lauf", "wert": None}, {"id": "pe-basis-schwimm", "wert": 200.0}, {"id": "pe-basis-rad", "wert": 2.5},
    {"id": "pe-basis-rad", "wert": 201}, {"id": "pe-basis-lauf", "wert": "30"}, {"id": "pe-basis-schwimm", "wert": True}, {"id": "pe-basis-rad"}]
_rpe = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V75.pruefen(e))));",
                       json.dumps(_PE_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_pe_js = json.loads(_rpe.stdout or "[]")
_pe_py = [merge_daily.planeinstellung_pruefen(e) for e in _PE_FAELLE]
check("Planeinstellungen: Python prüft wie die Seite (V75.pruefen) – gleiche Entscheide in allen Fällen",
      len(_pe_js) == len(_PE_FAELLE) and [x is None for x in _pe_js] == [x is None for x in _pe_py], _rpe.stderr + str(list(zip(_pe_js, _pe_py))))
check("Planeinstellungen: gültig nur Start fitness/aufteilung, Basis-Fitness 0–200 ganz, Steigerung 50–150 in 5er-Schritten, Indoor-Phase höchstens ein Jahr, bekannte Hilfsmittel, Stile Rücken/Brust, Anfänger ja/nein; «pe-basis» (Stunden, V7.5) nicht mehr",
      [x is None for x in _pe_py] == [True, False, False, False, True, False, False, False, False, True, True, False, False, False, False, True, True, False, False, False, False, False, False,
                                      True, False, False, True,
                                      True, True, False, False, True, True, True, False, False, False, False, True], str(_pe_py))
# V9.99.153 kurs-ausfall-1.0: Tage ohne Kurs, Python wie die Seite
_AUS_FAELLE = [{"id": "pe-schwimm", "hilfsmittel": [], "pool": 25, "stile": ["ruecken"], "kurs_aus": x} for x in (["2027-02-16"], [], None, ["2027-02-16", "2027-02-16"], ["16.2.2027"], "2027-02-16", [20270216], ["2027-02-30"], ["2027-03-02"] * 31)]
_raus = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); console.log(JSON.stringify(JSON.parse(process.argv[1]).map((e) => V75.pruefen(e))));", json.dumps(_AUS_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_aus_py = [merge_daily.planeinstellung_pruefen(e) for e in _AUS_FAELLE]
check("Schwimmkurs: Tage ohne Kurs prüft Python wie die Seite", [x is None for x in _aus_py] == [x is None for x in json.loads(_raus.stdout or "[]")] == [True, True, True, False, False, False, False, False, False], str(_aus_py) + _raus.stderr)
# V9.99.124 neopren-tempo-1.0 / kurs-bloecke-1.0: neue Felder von pe-schwimm in Python wie auf der Seite
_NEO_BASIS = {"id": "pe-schwimm", "hilfsmittel": ["brett"], "pool": 50, "stile": ["ruecken"]}
_NEO_FAELLE = [dict(_NEO_BASIS, neo_s=115), dict(_NEO_BASIS, neo_s=None), dict(_NEO_BASIS, neo_s=50), dict(_NEO_BASIS, neo_s=300), dict(_NEO_BASIS, neo_s=49),
               dict(_NEO_BASIS, neo_s=301), dict(_NEO_BASIS, neo_s="1:55"), dict(_NEO_BASIS, neo_s=True), dict(_NEO_BASIS, kurs_von="2027-01-12", kurs_bis="2027-03-30"),
               dict(_NEO_BASIS, kurs_von="2027-04-12", kurs_bis="2027-03-30"), dict(_NEO_BASIS, kurs_von="2027-13-12"), dict(_NEO_BASIS, kurs_gefragt="2026-12-15"), dict(_NEO_BASIS, kurs_gefragt="gestern")]
_rneo = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V75.pruefen(e))));",
                        json.dumps(_NEO_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_neo_js = json.loads(_rneo.stdout or "[]")
_neo_py = [merge_daily.planeinstellung_pruefen(e) for e in _NEO_FAELLE]
check("pe-schwimm: Neopren-Tempo (50–300 s je 100 m) und Kursblock (von/bis/gefragt) in Python wie auf der Seite",
      len(_neo_js) == len(_NEO_FAELLE) and [x is None for x in _neo_js] == [x is None for x in _neo_py]
      and [x is None for x in _neo_py] == [True, True, True, True, False, False, False, False, True, False, False, True, False], _rneo.stderr + str(list(zip(_neo_js, _neo_py))))
# V8.4.1 sportart-1.0: pe-sportart wie V75.pruefen (Triathlon, Rad, Laufen; mit vorher, weil ab der nächsten Woche)
_SA_FAELLE = [{"id": "pe-sportart", "art": "triathlon"}, {"id": "pe-sportart", "art": "rad"}, {"id": "pe-sportart", "art": "lauf"}, {"id": "pe-sportart", "art": "schwimm"},
              {"id": "pe-sportart"}, {"id": "pe-sportart", "art": "lauf", "geaendert": "2026-11-18T22:00:00Z", "vorher": {"art": "triathlon", "geaendert": "2026-11-01T08:00:00Z"}},
              {"id": "pe-sportart", "art": "rad", "vorher": {"art": "duathlon", "geaendert": "2026-11-01T08:00:00Z"}}]
_rsa = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V75.pruefen(e))));",
                       json.dumps(_SA_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_sa_js = json.loads(_rsa.stdout or "[]")
_sa_py = [merge_daily.planeinstellung_pruefen(e) for e in _SA_FAELLE]
check("sportart-1.0: pe-sportart in Python wie auf der Seite (Triathlon, Rad, Laufen; vorher erlaubt)",
      [x is None for x in _sa_py] == [True, True, True, False, False, True, False] and [x is None for x in _sa_js] == [x is None for x in _sa_py], _rsa.stderr + str(list(zip(_sa_js, _sa_py))))
_tp = tempfile.mkdtemp()
json.dump({"activities": [], "days": []}, open(os.path.join(_tp, "d.json"), "w"))
for _x in ({"id": "pe-steigerung", "v": "planeinstellungen-1.0", "wert": 120, "geaendert": "2026-03-02T08:00:00Z"},
           {"id": "pe-steigerung", "v": "planeinstellungen-1.0", "wert": 90, "geaendert": "2026-03-01T08:00:00Z"},      # ältere Fassung (anderes Gerät) – bleibt aussen vor
           {"id": "pe-steigerung", "v": "planeinstellungen-1.0", "wert": 135, "geaendert": "2026-03-03T08:00:00Z"},
           {"id": "pe-schwimm", "v": "planeinstellungen-1.0", "hilfsmittel": ["flossen"], "pool": 50, "stile": ["brust"], "geaendert": "2026-03-03T09:00:00Z"},
           {"id": "pe-basis", "v": "planeinstellungen-1.0", "lauf": 1.2, "geaendert": "2026-03-03T09:00:00Z"}):
    json.dump({"planeinstellung_add": [_x]}, open(os.path.join(_tp, "n.json"), "w"))
    merge_daily.main(os.path.join(_tp, "d.json"), os.path.join(_tp, "n.json"))
_DP = json.load(open(os.path.join(_tp, "d.json")))
_pe = {x["id"]: x for x in _DP.get("plan_einstellungen", [])}
check("Planeinstellungen (merge_daily): je ID ein Eintrag, neuere Fassung ersetzt mit Audit, ältere und ungültige nie",
      len(_DP.get("plan_einstellungen", [])) == 2 and _pe["pe-steigerung"]["wert"] == 135 and _pe["pe-schwimm"]["pool"] == 50 and "pe-basis" not in _pe
      and sum(1 for a in _DP.get("audit", []) if a.get("was") == "Planeinstellung ersetzt") == 1, json.dumps(_DP.get("plan_einstellungen")))
# V7.6 kraft-plan-1.0: Termin (pe-kraft), Ausnahme je Woche (pe-kraft-<Montag>) und die mitgetragene Fassung (vorher) – gleich wie V75.pruefen
_KR_FAELLE = [
    {"id": "pe-kraft", "aktiv": True, "wt": 3, "uhrzeit": "18:00", "dauer": 90, "notiz": "Kniebeugen, Rumpf"},
    {"id": "pe-kraft", "aktiv": False, "wt": None, "uhrzeit": None, "dauer": 90, "notiz": None},
    {"id": "pe-kraft", "aktiv": True, "wt": None}, {"id": "pe-kraft", "aktiv": True, "wt": 8}, {"id": "pe-kraft", "aktiv": True, "wt": 2.5},
    {"id": "pe-kraft", "aktiv": True, "wt": 1, "uhrzeit": "18:03"}, {"id": "pe-kraft", "aktiv": True, "wt": 1, "uhrzeit": "24:00"},
    {"id": "pe-kraft", "aktiv": True, "wt": 7, "dauer": 10}, {"id": "pe-kraft", "aktiv": True, "wt": 7, "dauer": 185}, {"id": "pe-kraft", "aktiv": True, "wt": 7, "dauer": 92},
    {"id": "pe-kraft", "aktiv": True, "wt": 7, "dauer": 180.0}, {"id": "pe-kraft", "aktiv": "ja", "wt": 7}, {"id": "pe-kraft", "aktiv": True, "wt": 5, "notiz": "x" * 501},
    {"id": "pe-kraft-2026-11-30", "aus": True}, {"id": "pe-kraft-2026-11-30", "tag": "2026-12-03", "uhrzeit": "07:30"},
    {"id": "pe-kraft-2026-11-30", "tag": "2026-12-07"}, {"id": "pe-kraft-2026-12-01", "aus": True}, {"id": "pe-kraft-2026-11-30"},
    {"id": "pe-kraft-2026-11-30", "entfernt": True}, {"id": "pe-kraft-2026-11-30", "aus": "ja"}, {"id": "pe-kraft-2026-11-30", "tag": "2026-12-01", "uhrzeit": "7:30"},
    {"id": "pe-kraft", "aktiv": True, "wt": 4, "dauer": 60, "geaendert": "2026-11-18T10:00:00Z",
     "vorher": {"aktiv": True, "wt": 3, "uhrzeit": "18:00", "dauer": 90, "notiz": None, "geaendert": "2026-11-10T10:00:00Z"}},
    {"id": "pe-kraft", "aktiv": True, "wt": 4, "vorher": {"aktiv": True, "wt": 9, "geaendert": "2026-11-10T10:00:00Z"}},
    {"id": "pe-kraft", "aktiv": True, "wt": 4, "vorher": {"aktiv": True, "wt": 3}},
    {"id": "pe-kraft", "aktiv": True, "wt": 4, "vorher": {"aktiv": True, "wt": 3, "geaendert": "2026-11-10T10:00:00Z", "vorher": {"aktiv": False}}},
    {"id": "pe-steigerung", "wert": 100, "vorher": {"wert": 90, "geaendert": "2026-11-10T10:00:00Z"}},
    {"id": "pe-start", "art": "fitness", "vorher": {"art": "aufteilung", "geaendert": "2026-11-10T10:00:00Z"}},
    {"id": "pe-basis-rad", "wert": 40, "vorher": {"wert": None, "geaendert": "2026-11-10T10:00:00Z"}}, {"id": "pe-basis-rad", "wert": 40, "vorher": [1]},
]
_krj = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V75.pruefen(e))));",
                       json.dumps(_KR_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_kr_js = json.loads(_krj.stdout or "[]")
_kr_py = [merge_daily.planeinstellung_pruefen(e) for e in _KR_FAELLE]
check("kraft-plan-1.0: Python prüft Krafttraining, Ausnahmen je Woche und die mitgetragene Fassung wie die Seite (gleiche Entscheide)",
      len(_kr_js) == len(_KR_FAELLE) and [x is None for x in _kr_js] == [x is None for x in _kr_py], _krj.stderr + str(list(zip(_kr_js, _kr_py))))
check("kraft-plan-1.0: gültig Termin mit Wochentag 1–7, Uhrzeit in 5-min-Schritten, Dauer 15–180 in 5er-Schritten, Notiz ≤ 500; Ausnahme nur am Montag, Tag in der Woche, "
      "auslassen oder Tag; vorher nur bei Start, Basis-Fitness und Kraft, mit Zeitpunkt, ohne eigenes vorher",
      [x is None for x in _kr_py] == [True, True, False, False, False, False, False, False, False, False, True, False, False,
                                      True, True, False, False, False, True, False, False,
                                      True, False, False, False, False, True, True, False], str(_kr_py))
_tk = tempfile.mkdtemp()
json.dump({"activities": [], "days": []}, open(os.path.join(_tk, "d.json"), "w"))
for _x in ({"id": "pe-kraft", "v": "planeinstellungen-1.0", "aktiv": True, "wt": 3, "uhrzeit": "18:00", "dauer": 90, "notiz": None, "geaendert": "2026-11-10T10:00:00Z"},
           {"id": "pe-kraft", "v": "planeinstellungen-1.0", "aktiv": True, "wt": 4, "uhrzeit": "18:00", "dauer": 60, "notiz": None, "geaendert": "2026-11-18T10:00:00Z",
            "vorher": {"v": "planeinstellungen-1.0", "aktiv": True, "wt": 3, "uhrzeit": "18:00", "dauer": 90, "notiz": None, "geaendert": "2026-11-10T10:00:00Z"}},
           {"id": "pe-kraft-2026-11-30", "v": "planeinstellungen-1.0", "aus": True, "geaendert": "2026-11-18T10:05:00Z"}):
    json.dump({"planeinstellung_add": [_x]}, open(os.path.join(_tk, "n.json"), "w"))
    merge_daily.main(os.path.join(_tk, "d.json"), os.path.join(_tk, "n.json"))
_DK = {x["id"]: x for x in json.load(open(os.path.join(_tk, "d.json"))).get("plan_einstellungen", [])}
check("kraft-plan-1.0 (merge_daily): neueste Fassung mit der mitgetragenen (vorher) gespeichert, Ausnahme je Woche als eigene ID",
      _DK["pe-kraft"]["wt"] == 4 and _DK["pe-kraft"]["vorher"]["wt"] == 3 and _DK["pe-kraft-2026-11-30"]["aus"] is True, json.dumps(_DK))
# V7.6.1 kraft-plan-1.1 (Tag automatisch: modus, mögliche Tage) und verfuegbarkeit-1.1 (pe-lang, ab der nächsten Woche mit vorher) – gleich wie V75.pruefen
_K11_FAELLE = [
    {"id": "pe-kraft", "aktiv": True, "modus": "auto", "tage": [1, 2, 3, 5, 6, 7], "dauer": 90},
    {"id": "pe-kraft", "aktiv": True, "modus": "fest", "wt": 2},
    {"id": "pe-kraft", "aktiv": True, "modus": "auto", "tage": []},
    {"id": "pe-kraft", "aktiv": True, "modus": "auto"},
    {"id": "pe-kraft", "aktiv": True, "modus": "auto", "tage": [1, 1]},
    {"id": "pe-kraft", "aktiv": True, "modus": "auto", "tage": [0, 3]},
    {"id": "pe-kraft", "aktiv": True, "modus": "immer", "wt": 2},
    {"id": "pe-kraft", "aktiv": True, "modus": "fest"},
    {"id": "pe-kraft", "aktiv": False, "modus": "auto", "tage": []},
    {"id": "pe-kraft", "aktiv": True, "modus": "auto", "tage": [2.0]},                       # ganzzahlig wie 2 (JSON)
    {"id": "pe-lang", "rad": [6, 7], "lauf": [4]},
    {"id": "pe-lang", "rad": [], "lauf": []},
    {"id": "pe-lang", "rad": [6, 6]},
    {"id": "pe-lang", "lauf": [8]},
    {"id": "pe-lang", "lauf": "So"},
    {"id": "pe-lang", "rad": [6], "geaendert": "2026-11-18T10:00:00Z", "vorher": {"rad": [], "lauf": [], "geaendert": "2026-11-10T10:00:00Z"}},
    {"id": "pe-lang", "rad": [6], "vorher": {"rad": [9], "geaendert": "2026-11-10T10:00:00Z"}},
]
_k11j = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V75.pruefen(e))));",
                        json.dumps(_K11_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_k11_js = json.loads(_k11j.stdout or "[]")
_k11_py = [merge_daily.planeinstellung_pruefen(e) for e in _K11_FAELLE]
check("kraft-plan-1.1 / verfuegbarkeit-1.1: Python prüft Tag automatisch, mögliche Tage und Tage für lange Einheiten wie die Seite (gleiche Entscheide)",
      len(_k11_js) == len(_K11_FAELLE) and [x is None for x in _k11_js] == [x is None for x in _k11_py], _k11j.stderr + str(list(zip(_k11_js, _k11_py))))
check("kraft-plan-1.1 / verfuegbarkeit-1.1: gültig automatisch mit möglichen Tagen 1–7 (jeder einmal) oder fest mit Wochentag; lange Einheiten je Sportart 1–7, "
      "leer = keine Vorliebe, vorher erlaubt",
      [x is None for x in _k11_py] == [True, True, False, False, False, False, False, False, True, True, True, True, False, False, False, True, False], str(_k11_py))
# V9.99.128 enduco-gesichert-1.0 (Silas 22.12.2026: «du kannst die Trainings von enduco importieren auf der Webseite und sie auf Garmin löschen»): ein von Hand importierter Eintrag bleibt für den
# Planvergleich stehen, auch wenn er in Garmin (und damit im Kalender der nächsten Updates) nicht mehr steht; steht er wieder im Kalender, gilt der neue, nie doppelt
_EG = {"audit": [], "planned": [{"date": "2026-12-22", "title": "Lauf A", "sport": "lauf", "wid": 11, "quelle": "Enduco über Garmin", "gesichert": True},
                               {"date": "2026-12-23", "title": "Lauf B", "sport": "lauf", "wid": 12, "quelle": "Enduco über Garmin", "gesichert": True},
                               {"date": "2026-12-23", "title": "Alt", "sport": "rad", "wid": 13, "quelle": "Enduco über Garmin"},
                               {"date": "2026-12-01", "title": "Früher", "sport": "rad", "wid": 14, "quelle": "Enduco über Garmin"}]}
with tempfile.TemporaryDirectory() as _teg:
    json.dump(_EG, open(os.path.join(_teg, "d.json"), "w"))
    json.dump({"planned": [{"date": "2026-12-23", "title": "Lauf B neu", "sport": "lauf", "wid": 12}, {"date": "2026-12-24", "title": "Mein Plan", "sport": "rad", "wid": 15}],
               "planned_range": ["2026-12-22", "2027-01-05"]}, open(os.path.join(_teg, "n.json"), "w"))
    merge_daily.main(os.path.join(_teg, "d.json"), os.path.join(_teg, "n.json"))
    _egp = json.load(open(os.path.join(_teg, "d.json")))["planned"]
check("enduco-gesichert-1.0: importierte Einträge bleiben, neue Fassung gewinnt, andere wie bisher ersetzt",
      [(p["date"], p["wid"], p["title"]) for p in _egp] == [("2026-12-01", 14, "Früher"), ("2026-12-22", 11, "Lauf A"), ("2026-12-23", 12, "Lauf B neu"), ("2026-12-24", 15, "Mein Plan")], json.dumps(_egp, ensure_ascii=False))
# V7.7 aktivitaet-plan-1.0: Python prüft Aktivitäten draussen wie die Seite (V77.pruefen) und spielt sie ein (ältere Fassung nie)
_AK = {"id": "ak-2026-12-05", "date": "2026-12-05", "art": "skitour", "min": 300, "zone": "z2", "geaendert": "2026-11-18T07:00:00.000Z"}
_AK_FAELLE = [dict(_AK), dict(_AK, min=305), dict(_AK, min=45), dict(_AK, min=615), dict(_AK, zone="z6"), dict(_AK, art="velo"), dict(_AK, id="ak-2026-12-06"),
              dict(_AK, date="2026-02-30", id="ak-2026-02-30"), dict(_AK, uhrzeit="07:30"), dict(_AK, uhrzeit="07:31"), dict(_AK, notiz="x" * 301), dict(_AK, geaendert="gestern"),
              {"id": "ak-2026-12-05", "date": "2026-12-05", "entfernt": True, "geaendert": "2026-11-18T07:00:00Z"}, dict(_AK, entfernt=False), dict(_AK, art="trail", min=60, zone="z1"), dict(_AK, min=True),
              dict(_AK, zone="z3"), dict(_AK, zone="z5"), dict(_AK, art="wandern", zone="z3"), dict(_AK, art="wandern", zone="z4"), dict(_AK, zone=None), dict(_AK, zone=3)]      # V9.99.129 aktivitaet-intensitaet-1.0
_akj = subprocess.run(["node", "-e", "const V77 = require('./js/v77.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V77.pruefen(e))));",
                       json.dumps(_AK_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_ak_js = json.loads(_akj.stdout or "[]")
_ak_py = [merge_daily.aktivitaet_pruefen(e) for e in _AK_FAELLE]
check("aktivitaet-plan-1.0: Python prüft Aktivitäten draussen wie die Seite (gleiche Entscheide)",
      len(_ak_js) == len(_AK_FAELLE) and [x is None for x in _ak_js] == [x is None for x in _ak_py]
      == [True, False, False, False, False, False, False, False, True, False, False, False, True, False, True, False, True, True, True, False, False, False], _akj.stderr + str(list(zip(_ak_js, _ak_py))))
_AKD = {"audit": []}
merge_daily.v5_merge(_AKD, {"aktivitaet_add": [dict(_AK), dict(_AK, date="2026-12-06", id="ak-2026-12-06", min=7)]})
merge_daily.v5_merge(_AKD, {"aktivitaet_add": [dict(_AK, art="wandern", geaendert="2026-11-17T07:00:00Z")]})          # ältere Fassung: bleibt draussen
_ak1 = [x.get("art") for x in _AKD.get("plan_aktivitaeten", [])]
merge_daily.v5_merge(_AKD, {"aktivitaet_add": [{"id": "ak-2026-12-05", "date": "2026-12-05", "entfernt": True, "geaendert": "2026-11-19T07:00:00Z"}]})
check("aktivitaet-plan-1.0: eingespielt nach plan_aktivitaeten (ungültige abgelehnt, ältere Fassung nie, entfernt mit Audit)",
      _ak1 == ["skitour"] and [x.get("entfernt") for x in _AKD["plan_aktivitaeten"]] == [True] and any("Aktivit" in str(x.get("was", "")) for x in _AKD["audit"]), str(_AKD)[:400])
# V9.99.94 datei-import-1.0: Python prüft importierte Aktivitäten (.fit/.tcx) wie die Seite (AIMP.pruefen) und zählt nie doppelt
_DI = {"id": "f0a1b2c3d", "date": "2026-12-10", "start": "07:30", "sport": "lauf", "typ": "Laufen", "name": "Import · Laufen", "dur": 3000, "km": 8.5, "hm": 40,
       "quelle": "datei", "format": "fit", "geaendert": "2026-12-14T10:00:00.000Z", "hr": 140}
_DI_FAELLE = [dict(_DI), dict(_DI, id="x1"), dict(_DI, date="2026-02-30"), dict(_DI, date="2099-01-01"), dict(_DI, date="1999-12-31"), dict(_DI, start="7:30"),
              dict(_DI, sport="kanu"), dict(_DI, dur=59), dict(_DI, dur=172801), dict(_DI, km=-1), dict(_DI, km=2001), dict(_DI, hm=10001), dict(_DI, quelle="garmin"),
              dict(_DI, format="gpx"), dict(_DI, geaendert="gestern"), dict(_DI, indoor=False), dict(_DI, indoor=True), dict(_DI, hr=20), dict(_DI, watt=3000),
              dict(_DI, np=-5), dict(_DI, fremd=1), dict(_DI, name=""), dict(_DI, typ="x" * 41), dict(_DI, km=0), dict(_DI, dur=True)]
_dij = subprocess.run(["node", "-e", "const A = require('./js/datei-import.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => A.pruefen(e))));",
                       json.dumps(_DI_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_di_js = json.loads(_dij.stdout or "[]")
_di_py = [merge_daily.datei_aktivitaet_pruefen(e) for e in _DI_FAELLE]
check("datei-import-1.0: Python prüft importierte Aktivitäten wie die Seite (gleiche Entscheide in allen Fällen)",
      len(_di_js) == len(_DI_FAELLE) and [x is None for x in _di_js] == [x is None for x in _di_py], _dij.stderr + str(list(zip(_di_js, _di_py))))
check("datei-import-1.0: gültig sind nur der Grundfall, indoor=true und km 0",
      [x is None for x in _di_py] == [True] + [False] * 15 + [True] + [False] * 6 + [True, False], str(_di_py))
_DID = {"config": {}, "activities": [{"id": "g1", "sport": "rad", "date": "2026-12-10", "start": "07:30", "dur": 3600, "tss": 50}]}
import contextlib as _ctx_di, io as _io_di  # noqa: E402
_dibuf = _io_di.StringIO()
with _ctx_di.redirect_stdout(_dibuf):
    merge_daily.v5_merge(_DID, {"datei_aktivitaet_add": [dict(_DI), dict(_DI), dict(_DI, id="f11111111", start="07:32"), dict(_DI, id="f22222222", start="09:00", dur=3600, hr=150),
                                                            dict(_DI, id="f33333333", start="x")]})
_dim = _dibuf.getvalue()
_dia = {x["id"]: x for x in _DID["activities"]}
check("datei-import-1.0: eingespielt – gleiche Einheit nie doppelt (auch nicht gegen Garmin ±3 min), ungültige abgelehnt, mit TSS und Quelle «datei»",
      sorted(_dia) == ["f0a1b2c3d", "f22222222", "g1"] and _dia["f0a1b2c3d"]["src"] == "datei" and _dia["f0a1b2c3d"]["tss"] > 0 and _dia["f0a1b2c3d"]["km"] == 8.5
      and [x["id"] for x in _DID["activities"]] == ["g1", "f0a1b2c3d", "f22222222"] and "nichts doppelt gezählt" in _dim and "nicht übernommen: Start hh:mm" in _dim, str(_dim) + str(_DID)[:400])
_DIG = {"config": {}, "activities": list(_DID["activities"])}
merge_daily.v5_merge(_DIG, {"datei_aktivitaet_add": [dict(_DI)]})
check("datei-import-1.0: dieselbe Datei nochmals eingespielt ändert nichts", _DIG["activities"] == _DID["activities"], str(_DIG)[:300])
# V7.6.2 laktat-hf-1.0: Laktatpunkt mit dem Puls der 10–20 min vor der Messung → Kurzcheck mit Puls max, Pulsanstieg, Zeit und Fenster
import notizen as _notizen_lh  # noqa: E402
_LH = {"lactate": [], "laktat_punkte": [{"id": "lp-g10000000009-5400", "act": "g10000000009", "datum": "2026-12-05", "sport": "skitour", "t": 5400, "t_timer": 5280,
        "la": 1.6, "abschnitt": {"von": 4800, "bis": 5400, "grund": "10 min vor der Messung (Puls aus der Aufzeichnung, laktat-hf-1.0)", "w": None, "np": None,
        "hr": 141, "pace": None, "hr_max": 147, "hr_anstieg": 2.4, "fenster_s": 600}, "notiz": "Notiz: Min 90", "status": "vorschau",
        "quelle": "aus der Garmin-Notiz, Puls aus der Aufzeichnung", "vorschau": "ln-10000000009-90"}], "audit": []}
_lh_ok = merge_daily.laktatpunkt_uebernehmen(_LH, "lp-g10000000009-5400")
_lh = (_LH.get("lactate") or [{}])[0]
check("laktat-hf-1.0: Kurzcheck übernimmt Ø und max Puls, Pulsanstieg, Zeit (seit Start und ohne Timer-Stopps) und das Fenster",
      _lh_ok and _lh.get("hr_avg") == 141 and _lh.get("hr_max") == 147 and _lh.get("drift") == 2.4 and _lh.get("el_s") == 5400 and _lh.get("t_s") == 5280
      and _lh.get("fenster_s") == 600 and "ln-10000000009-90" in _lh.get("note", "") and _LH["laktat_punkte"][0]["status"] == "übernommen", str(_lh))
_lh2 = {"lactate": [], "laktat_vorschau": [], "laktat_punkte": [{"id": "lp-x", "act": "anders", "t": 99999, "vorschau": "ln-10000000009-90"}]}
check("laktat-hf-1.0: eine Notiz-Messung, die im Explorer mit dem Puls erfasst wurde, gibt keine zweite Vorschau",
      bool(_notizen_lh._gleiche_messung(_lh2, {"g10000000009", 10000000009}, 5400, 1.6, "ln-10000000009-90"))
      and not _notizen_lh._gleiche_messung(_lh2, {"g10000000009", 10000000009}, 5400, 1.6, "ln-10000000009-45"))

# V7.6.2 kurs-1.0: Schwimmkurs mit letztem Kurstag und «an Kurstagen nur Schwimmen» – gleich wie V75.pruefen
_KU_BASIS = {"id": "pe-schwimm", "hilfsmittel": ["brett"], "pool": 50, "stile": ["brust"], "anfaenger": False}
_KU_FAELLE = [dict(_KU_BASIS, kurs_bis="2026-12-15", kurs_nur=True), dict(_KU_BASIS, kurs_bis=None, kurs_nur=False), dict(_KU_BASIS, kurs_bis="15.12.2026"),
              dict(_KU_BASIS, kurs_bis="2026-02-30"), dict(_KU_BASIS, kurs_nur="ja"), dict(_KU_BASIS)]
_kuj = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V75.pruefen(e))));",
                       json.dumps(_KU_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_ku_js = json.loads(_kuj.stdout or "[]")
_ku_py = [merge_daily.planeinstellung_pruefen(e) for e in _KU_FAELLE]
check("kurs-1.0: Python prüft letzten Kurstag und «nur Schwimmen» wie die Seite (gleiche Entscheide)",
      len(_ku_js) == len(_KU_FAELLE) and [x is None for x in _ku_js] == [x is None for x in _ku_py] == [True, True, False, False, False, True], _kuj.stderr + str(list(zip(_ku_js, _ku_py))))
check("einheit-felder-1.1: Bahnlänge 25 oder 50 m je Einheit, drinnen false erlaubt (ausdrücklich draussen)",
      merge_daily.einheit_feld_pruefen("pool", 50) is None and merge_daily.einheit_feld_pruefen("pool", 33) and merge_daily.einheit_feld_pruefen("pool", True)
      and merge_daily.einheit_feld_pruefen("drinnen", False) is None and "pool" in merge_daily.EINHEIT_FELDER)

# ---------- V8.1 nachher-1.0: Garmins Selbsteinschätzung (workout_rpe, workout_feel aus get_activity) – erfundene Werte ----------
check("nachher-1.0: selbst_von – Garmin 10–100 bzw. 0–100 in Stufen wie auf der Uhr, ungültig = leer",
      NZ.selbst_von(70, 75) == {"rpe_g": 7, "feel_g": 75} and NZ.selbst_von(45, 37.5) == {"rpe_g": 5, "feel_g": 50}
      and NZ.selbst_von(None, None) == {"rpe_g": None, "feel_g": None} and NZ.selbst_von(True, 101) == {"rpe_g": None, "feel_g": None}
      and NZ.selbst_von(4, -1) == {"rpe_g": None, "feel_g": None})
_t81 = tempfile.mkdtemp()
_h81 = dt_mod.datetime.now(zoneinfo_mod.ZoneInfo("Europe/Zurich")).date()
_d81 = lambda n: (_h81 - dt_mod.timedelta(days=n)).isoformat()
json.dump({"activities": [{"id": "g81000000001", "gid": "g81000000001", "date": _d81(3), "start": "07:00", "sport": "rad", "dur": 3600, "tss": 50},
                          {"id": "g81000000002", "gid": "g81000000002", "date": _d81(200), "start": "07:00", "sport": "lauf", "dur": 1800, "tss": 30}],
           "days": [], "config": {}, "garmin_notizen": {"g81000000002": None}}, open(os.path.join(_t81, "d.json"), "w"))
_o81 = NZ.offen(json.load(open(os.path.join(_t81, "d.json"))))
check("nachher-1.0: offen nennt neue Aktivitäten ohne Notiz bzw. Selbsteinschätzung, ältere als 90 Tage nur ohne Notiz",
      _o81 == (["81000000001"], 1), str(_o81))
json.dump({"lauf": "nacht", "activities": [{"garmin_id": 81000000003, "name": "Lauf", "type": "running", "start_local": _d81(1) + "T18:00:00", "duration_s": 2700,
                                            "distance_m": 8000, "elev_gain_m": 20, "avg_hr": 140, "max_hr": 160, "hr_zones_s": [0, 2700, 0, 0, 0], "notiz": None,
                                            "workout_rpe": 40, "workout_feel": 75}],
           "selbst_garmin": {"81000000001": {"workout_rpe": None, "workout_feel": None}}}, open(os.path.join(_t81, "n.json"), "w"))
merge_daily.main(os.path.join(_t81, "d.json"), os.path.join(_t81, "n.json"))
_D81 = json.load(open(os.path.join(_t81, "d.json")))
_S81 = _D81.get("garmin_selbst") or {}
check("nachher-1.0: Nacht-Update übernimmt workout_rpe/workout_feel je Garmin-ID; «nicht ausgefüllt» wird vermerkt (nicht jede Nacht neu abgefragt)",
      {k: (v["rpe_g"], v["feel_g"]) for k, v in _S81.items()} == {"g81000000003": (4, 75), "g81000000001": (None, None)}
      and all(v.get("abgerufen") for v in _S81.values()) and NZ.offen(_D81)[0] == ["81000000001"], str(_S81))
_alt81 = json.dumps(_S81, sort_keys=True)
check("nachher-1.0: gleiche Werte nochmals → keine Änderung", NZ.selbst_einlesen(_D81, {"g81000000003": {"workout_rpe": 40, "workout_feel": 75}}) == 0
      and json.dumps(_D81["garmin_selbst"], sort_keys=True) == _alt81)

# ---------------- V9.45.0 trainingseffekt-1.0 (tools/notizen.py te_*, merge_daily) – alle Werte erfunden ----------------
check("trainingseffekt-1.0: te_von – 0–5 auf eine Stelle, Label in Grossbuchstaben, alles andere leer",
      NZ.te_von(3.44, 1.2, "lactate_threshold") == {"aerob": 3.4, "anaerob": 1.2, "label": "LACTATE_THRESHOLD"}
      and NZ.te_von(7, -1, "") == {"aerob": None, "anaerob": None, "label": None}
      and NZ.te_von(True, "3", None) == {"aerob": None, "anaerob": None, "label": None}
      and NZ.te_von(0, 0, "recovery") == {"aerob": 0.0, "anaerob": 0.0, "label": "RECOVERY"})
_t945 = tempfile.mkdtemp()
_h945 = dt_mod.datetime.now(zoneinfo_mod.ZoneInfo("Europe/Zurich")).date()
_d945 = lambda n: (_h945 - dt_mod.timedelta(days=n)).isoformat()
json.dump({"activities": [{"id": "g94500000001", "gid": "g94500000001", "date": _d945(2), "start": "07:00", "sport": "rad", "dur": 3600, "tss": 50},
                          {"id": "g94500000002", "gid": "g94500000002", "date": _d945(40), "start": "07:00", "sport": "lauf", "dur": 1800, "tss": 30},
                          {"id": "g94500000004", "gid": "g94500000004", "date": _d945(5), "start": "07:00", "sport": "lauf", "dur": 1800, "tss": 30},
                          {"id": "x-ohne-gid", "date": _d945(1), "start": "07:00", "sport": "rad", "dur": 1800, "tss": 30}],
           "days": [], "config": {}, "garmin_te": {"g94500000004": {"aerob": None, "anaerob": None, "label": None, "abgerufen": _d945(5)}}}, open(os.path.join(_t945, "d.json"), "w"))
_o945 = NZ.te_offen(json.load(open(os.path.join(_t945, "d.json"))))
check("trainingseffekt-1.0: te_offen – neue Aktivitäten der letzten 7 Tage ohne Wert, auch ein leer abgerufener Eintrag; ältere und solche ohne Garmin-ID nicht",
      _o945 == (["94500000001", "94500000004"], 2), str(_o945))
_o945a = NZ.te_offen(json.load(open(os.path.join(_t945, "d.json"))), alle=True)
check("trainingseffekt-1.0: te_offen alle=True (einmaliges Nachholen) – auch ältere Aktivitäten ohne Eintrag", _o945a == (["94500000001", "94500000004", "94500000002"], 3), str(_o945a))
json.dump({"lauf": "nacht", "activities": [{"garmin_id": 94500000003, "name": "Rad", "type": "cycling", "start_local": _d945(1) + "T18:00:00", "duration_s": 2700,
                                            "distance_m": 20000, "elev_gain_m": 100, "avg_hr": 140, "max_hr": 160, "hr_zones_s": [0, 2700, 0, 0, 0], "notiz": None,
                                            "training_effect": 3.44, "anaerobic_training_effect": 1.24, "training_effect_label": "lactate_threshold"}],
           "te_garmin": {"94500000001": {"training_effect": 2.5, "anaerobic_training_effect": 0.0, "training_effect_label": "BASE"},
                         "94500000004": {"training_effect": None, "anaerobic_training_effect": None, "training_effect_label": None}}}, open(os.path.join(_t945, "n.json"), "w"))
merge_daily.main(os.path.join(_t945, "d.json"), os.path.join(_t945, "n.json"))
_D945 = json.load(open(os.path.join(_t945, "d.json")))
_T945 = _D945.get("garmin_te") or {}
check("trainingseffekt-1.0: Nacht-Update übernimmt training_effect/anaerobic_training_effect/training_effect_label je Garmin-ID (Aktivität und Nachholliste)",
      {k: (v["aerob"], v["anaerob"], v["label"]) for k, v in _T945.items() if v.get("aerob") is not None}
      == {"g94500000003": (3.4, 1.2, "LACTATE_THRESHOLD"), "g94500000001": (2.5, 0.0, "BASE")}
      and all(v.get("abgerufen") for v in _T945.values()), str(_T945))
check("trainingseffekt-1.0: «Garmin hat nichts» bleibt leer vermerkt (kein Wert erfunden); in der Liste bleibt die junge Aktivität offen",
      _T945["g94500000004"]["aerob"] is None and NZ.te_offen(_D945)[0] == ["94500000004"], str(NZ.te_offen(_D945)))
_alt945 = json.dumps(_T945, sort_keys=True)
check("trainingseffekt-1.0: gleiche Werte nochmals → keine Änderung; ein Wert wird nie durch «leer» ersetzt",
      NZ.te_einlesen(_D945, {"g94500000003": {"training_effect": 3.44, "anaerobic_training_effect": 1.24, "training_effect_label": "LACTATE_THRESHOLD"}}) == 0
      and NZ.te_einlesen(_D945, {"94500000003": None, "g94500000001": {}}) == 0 and json.dumps(_D945["garmin_te"], sort_keys=True) == _alt945)
check("trainingseffekt-1.0: ändert Garmin den Wert (z. B. nach der Synchronisation), gilt der neue", NZ.te_einlesen(_D945, {"94500000003": {"training_effect": 4.1, "anaerobic_training_effect": 1.2, "training_effect_label": "VO2MAX"}}) == 1
      and _D945["garmin_te"]["g94500000003"]["aerob"] == 4.1 and _D945["garmin_te"]["g94500000003"]["label"] == "VO2MAX")
check("trainingseffekt-1.0: Aktivitäten selbst bekommen keine neuen Felder (nur der Eintrag je Garmin-ID)",
      all("te_aerob" not in a and "training_effect" not in a for a in _D945["activities"]))

# ---------------- V8.1.1 verpflegung-1.0 (tools/verpflegung.py, merge_daily) – alle Produkte erfunden ----------------
import verpflegung as VPY  # noqa: E402
_cf = lambda fid, name, marke, menge, einheit, **n: {"foodMetaData": {"foodId": fid, "foodName": name, "brandName": marke},
                                                      "nutritionContents": [dict({"numberOfUnits": menge, "servingUnit": einheit}, **n)]}
_seiten = [{"customFoods": [_cf("t-gel", "Test-Gel Kirsche", "Testmarke", 1, "serving", calories=100, carbs=25, sodium=-1),
                            _cf("t-iso", "Test-Isodrink (1 Flasche)", "Testmarke", 60, "G", calories=230, carbs=56, sodium=400, potassium=None)],
            "moreDataAvailable": True},
           {"customFoods": [_cf("t-gel", "Test-Gel Kirsche", "Testmarke", 1, "serving", calories=100, carbs=25),
                            {"foodMetaData": {"foodId": "t-leer", "foodName": "ohne Nährwerte"}, "nutritionContents": []},
                            _cf("t/x", "falsche ID", None, 1, "G", carbs=1), _cf("t-ban", "Banane", None, 100, "G", calories=60, carbs=15)],
            "moreDataAvailable": False}]
_lm = VPY.lebensmittel(_seiten)
check("verpflegung-1.0: eigene Lebensmittel aus allen Seiten – je ID einmal, ohne Portion/ungültige ID weg, negative Werte = leer, nach Name sortiert",
      [x["id"] for x in _lm] == ["t-ban", "t-gel", "t-iso"] and _lm[1]["einheit"] == "SERVING" and _lm[1]["natrium"] is None
      and _lm[2]["kh"] == 56.0 and _lm[2]["kalium"] is None and _lm[0]["menge"] == 100.0, str(_lm))
check("verpflegung-1.0: Ausgabe von «liste» lässt sich nochmals einlesen (gleiches Ergebnis)", VPY.lebensmittel(_lm) == _lm)
_vpe = {"id": "vp-2026-12-05-v-2026-12-05-1", "datum": "2026-12-05", "uid": "v-2026-12-05-1", "g_h": 45, "mix": "gel", "v": "verpflegung-1.0",
        "geaendert": "2026-11-18T10:00:00Z"}
check("verpflegung-1.0: Anpassung je Einheit geprüft (Kennung, 5er-Schritte, Auswahl)",
      VPY.pruefen(_vpe) is None and VPY.pruefen(dict(_vpe, g_h=47)) and VPY.pruefen(dict(_vpe, id="vp-x")) and VPY.pruefen(dict(_vpe, mix="bar"))
      and VPY.pruefen(dict(_vpe, g_h=None, mix=None)) == "keine Änderung")
_pev = {"id": "pe-verpflegung", "unterwegs": ["t-gel", "t-iso"], "davor": ["t-ban"], "danach": [], "fruktose": ["t-iso"], "max_g_h": 70,
        "v": "planeinstellungen-1.0", "geaendert": "2026-11-18T10:00:00Z"}
check("verpflegung-1.0: Planeinstellung «pe-verpflegung» (davor/danach, höchstens 30–120 g/h in 10er-Schritten)",
      merge_daily.planeinstellung_pruefen(_pev) is None and merge_daily.planeinstellung_pruefen(dict(_pev, max_g_h=75))
      and merge_daily.planeinstellung_pruefen(dict(_pev, davor=["t-ban", "t-ban"])) and merge_daily.planeinstellung_pruefen(dict(_pev, danach="t-ban")))
_tvp = tempfile.mkdtemp()
json.dump({"activities": [], "days": [], "config": {}}, open(os.path.join(_tvp, "d.json"), "w"))
json.dump({"lauf": "nacht", "garmin_lebensmittel": _seiten}, open(os.path.join(_tvp, "n.json"), "w"))
merge_daily.main(os.path.join(_tvp, "d.json"), os.path.join(_tvp, "n.json"))
json.dump({"verpflegung_add": [_vpe, dict(_vpe, g_h=30, geaendert="2026-11-17T10:00:00Z"), dict(_vpe, id="vp-2026-12-06-u", datum="2026-12-06", uid="u", g_h=33)],
           "planeinstellung_add": [_pev]}, open(os.path.join(_tvp, "e.json"), "w"))
merge_daily.main(os.path.join(_tvp, "d.json"), os.path.join(_tvp, "e.json"))
_DVP = json.load(open(os.path.join(_tvp, "d.json")))
check("verpflegung-1.0 (merge_daily): Lebensmittel aus Garmin als ganze Liste, Anpassung (ältere Fassung nie, ungültige abgelehnt), Planeinstellung",
      [x["id"] for x in _DVP.get("garmin_lebensmittel") or []] == ["t-ban", "t-gel", "t-iso"] and bool(_DVP.get("garmin_lebensmittel_stand"))
      and [(x["id"], x.get("g_h")) for x in _DVP.get("plan_verpflegung") or []] == [(_vpe["id"], 45)]
      and any(x.get("id") == "pe-verpflegung" and x.get("davor") == ["t-ban"] for x in _DVP.get("plan_einstellungen") or []),
      json.dumps({k: _DVP.get(k) for k in ("plan_verpflegung", "plan_einstellungen")})[:400])

# ---------- V8.3 tagescoach-1.0: Entscheide zu Vorschlägen des Coaches (tools/tagescoach.py, merge_daily tagescoach_add → coach_entscheide) ----------
import tagescoach as TC  # noqa: E402
_tce = {"id": "co-2026-12-17-last-v-2026-12-17-0", "v": "tagescoach-1.0", "status": "angenommen", "am": "2026-12-17T06:40:00.000Z", "date": "2026-12-17",
        "anlass": "last", "titel": "Do: «Rad 30/15» nach einer härteren Einheit", "art": "locker", "woche": "2026-12-14", "option": "«Grundlage» 60 min statt «Rad 30/15»",
        "rueck": [{"art": "ersetzen", "date": "2026-12-17", "uid": "v-2026-12-17-0", "einheit": {"uid": "v-2026-12-17-0", "vorlage": "rad_vo2", "dauer": 60, "quelle": "vorschlag"}}],
        "markiert": [{"date": "2026-12-17", "uid": "v-2026-12-17-0", "vorher": "statt «Rad 30/15»"}]}
check("tagescoach-1.0: Entscheid geprüft (ID passt zu Datum und Anlass, Status, Rückweg nur mit bekannten Änderungen, Woche = Montag)",
      TC.pruefen(_tce) is None and TC.pruefen({k: v for k, v in _tce.items() if k not in ("art", "woche", "rueck", "markiert", "option")} | {"status": "abgelehnt"}) is None
      and TC.pruefen(dict(_tce, anlass="morgen")) and TC.pruefen(dict(_tce, woche="2026-12-15")) and TC.pruefen(dict(_tce, rueck=[]))
      and TC.pruefen(dict(_tce, rueck=[{"art": "verschieben", "date": "2026-12-17", "uid": "x"}])) and TC.pruefen(dict(_tce, status="ok")))
_tcd = tempfile.mkdtemp()
json.dump({"activities": [], "days": [], "config": {}}, open(os.path.join(_tcd, "d.json"), "w"))
json.dump({"tagescoach_add": [_tce, dict(_tce, status="zurueck", am="2026-12-17T06:30:00.000Z"), dict(_tce, id="co-2026-12-18-zeit-x", date="2026-12-18", anlass="zeit", woche="2026-12-16")]},
          open(os.path.join(_tcd, "e.json"), "w"))
merge_daily.main(os.path.join(_tcd, "d.json"), os.path.join(_tcd, "e.json"))
_DTC = json.load(open(os.path.join(_tcd, "d.json")))
check("tagescoach-1.0 (merge_daily): Entscheide nach coach_entscheide, der spätere Zeitpunkt gilt, ungültige abgelehnt",
      [(x["id"], x["status"]) for x in _DTC.get("coach_entscheide") or []] == [(_tce["id"], "angenommen")], json.dumps(_DTC.get("coach_entscheide"))[:300])

# ---------- V9.6 garmin-auto-1.0 (Auftrag W5): Planeinstellung «Garmin senden» – erfundene Daten ----------
_pg = lambda modus, ab=None, am="2026-03-01T10:00:00Z": dict({"id": "pe-garmin", "v": "planeinstellungen-1.0", "modus": modus, "geaendert": am}, **({"ab": ab} if ab else {}))  # noqa: E731
_D96 = {"activities": [], "days": [], "garmin_auftraege": [dict(json.loads(json.dumps(_GA["mix"])), status="offen")]}     # Auftrag «auto» für den 5.3.
_D96a = dict(_D96, plan_einstellungen=[_pg("haekchen", "23:30")])
_D96b = dict(_D96, plan_einstellungen=[_pg("alle", "23:30"), _pg("aus", None, "2026-03-02T10:00:00Z")])
_send = dict(_D96["garmin_auftraege"][0], modus="senden")
_D96c = dict(_D96b, garmin_auftraege=[_send])
check("V9.6 Garmin senden: ohne Eintrag wie bisher (nur Tage mit Häkchen, 23:00); ungültige Einträge zählen nicht",
      GS.einstellung(_D96) == ("haekchen", dt_mod.time(23, 0)) and GS.einstellung(dict(_D96, plan_einstellungen=[_pg("alle", "19:00"), _pg("immer")])) == ("haekchen", dt_mod.time(23, 0))
      and GS.einstellung(_D96b) == ("aus", dt_mod.time(23, 0)), str(GS.einstellung(_D96b)))
_w1, _w2, _w3 = GS.plan(_D96a, _jz("2026-03-04T22:58")), GS.plan(_D96a, _jz("2026-03-04T23:10")), GS.plan(_D96a, _jz("2026-03-04T23:40"))
check("V9.6 Garmin senden: «Senden ab» 23:30 – um 22:58 und 23:10 warten bis 23:30, um 23:40 senden; mit 23:00 um 23:10 senden",
      not _w1["aktionen"] and not _w2["aktionen"] and str(_w2["warten_bis"]).startswith("2026-03-04T23:30") and _w3["aktionen"]
      and GS.plan(_D96, _jz("2026-03-04T23:10"))["aktionen"], str(_w2)[:200])
_w4, _w5 = GS.plan(_D96b, _jz("2026-03-04T23:40")), GS.plan(_D96c, _jz("2026-03-04T21:00"))
check("V9.6 Garmin senden: «Aus» – automatischer Auftrag wird nicht gesendet, sondern mit «automatisch senden abgestellt» abgeschlossen; «senden» von Hand geht",
      not _w4["aktionen"] and [(x["status"], x["grund"]) for x in _w4["abschluesse"]] == [("aus", "automatisch senden abgestellt")] and not _w4["warten_bis"]
      and [x["art"] for x in _w5["aktionen"]] == ["hochladen", "einplanen"], str(_w4)[:200] + str(_w5)[:200])
_pe_f = {k: merge_daily.planeinstellung_pruefen(v) for k, v in {"modus": _pg("immer"), "ab_frueh": _pg("alle", "19:45"), "ab_spaet": _pg("alle", "23:45"),
                                                                  "ab_schritt": _pg("alle", "22:10"), "ab_typ": _pg("alle", 2300)}.items()}
check("V9.6 Garmin senden: Eingabe geprüft (merge_daily) – drei Modi, «Senden ab» 20:00–23:30 in 15-min-Schritten",
      all(merge_daily.planeinstellung_pruefen(_pg(m, ab)) is None for m in ("aus", "haekchen", "alle") for ab in (None, "20:00", "22:45", "23:30"))
      and all(_pe_f.values()), str(_pe_f))

# ---------- V9.10 Test-Workouts Lauf und Schwimmen (tools/workouts.py; Auftrag 23.11.2026, Silas: Stufentest wie 12.12.2025 bis zur Ausbelastung) ----------
import workouts  # noqa: E402
_wl = workouts.garmin_lauf(workouts.lauftest("Stufentest Lauf bis Ausbelastung"))
_sl = _wl["workoutSegments"][0]["workoutSteps"]
_iv = [s for s in _sl if s["stepType"]["stepTypeKey"] == "interval"]
check("V9.10/V9.62.0/V9.69.0 Lauf-Stufentest: Name mit «IN · », Sportart Laufen, Einlaufen – 8 Stufen (je zwei Hälften zum Wenden) mit 7 Tastenpausen – Auslaufen",
      _wl["workoutName"].startswith("IN · ") and _wl["sportType"]["sportTypeKey"] == "running" and len(_iv) == 16 and len(_sl) == 25
      and [s["stepType"]["stepTypeKey"] for s in _sl][:4] == ["warmup", "interval", "interval", "rest"] and _sl[-1]["stepType"]["stepTypeKey"] == "cooldown"
      and sum(1 for s in _sl if s["stepType"]["stepTypeKey"] == "rest" and s["endCondition"]["conditionTypeKey"] == "lap.button") == 7, str([s["stepType"]["stepTypeKey"] for s in _sl]))
check("V9.10/V9.69.0 Lauf-Stufentest: wie 12.12.2025 – 270 s je Stufe in zwei Hälften zu 135 s, Start 10,3 km/h, +1 km/h; Tempoziel in m/s (pace.zone) ± 0,06 um die Stufe, aufsteigend",
      all(s["endConditionValue"] == 135.0 and s["targetType"]["workoutTargetTypeKey"] == "pace.zone" and s["targetValueOne"] < s["targetValueTwo"] for s in _iv)
      and [round((_iv[i]["targetValueOne"] + _iv[i]["targetValueTwo"]) / 2 * 3.6, 1) for i in range(0, 16, 2)] == [10.3, 11.3, 12.3, 13.3, 14.3, 15.3, 16.3, 17.3]
      and all(_iv[i]["targetValueOne"] == _iv[i + 1]["targetValueOne"] for i in range(0, 16, 2)) and sum(s["endConditionValue"] for s in _iv) == 8 * 270.0
      and [s["stepOrder"] for s in _sl] == list(range(1, len(_sl) + 1)), str([round((s["targetValueOne"] + s["targetValueTwo"]) / 2 * 3.6, 1) for s in _iv]))
_ws = workouts.garmin_schwimm(workouts.css_test())
_ss = _ws["workoutSegments"][0]["workoutSteps"]
_art = [(s["stepType"]["stepTypeKey"], s["endCondition"]["conditionTypeKey"], s.get("endConditionValue")) for s in _ss]
check("V9.10 CSS-Test: wie das Probe-Workout (400 ein, 4 × 50 m + 15 s, 2 min, TEST 400, Erholung per Taste, TEST 200, 200 aus), Bahn 50 m, 1400 m",
      _art == [("warmup", "distance", 400.0), ("repeat", "iterations", 4.0), ("rest", "fixed.rest", 120.0), ("interval", "distance", 400.0), ("rest", "lap.button", None),
               ("interval", "distance", 200.0), ("cooldown", "distance", 200.0)]
      and [(x["stepType"]["stepTypeKey"], x["endConditionValue"]) for x in _ss[1]["workoutSteps"]] == [("interval", 50.0), ("rest", 15.0)]
      and _ws["poolLength"] == 50.0 and _ws["workoutName"].startswith("IN · "), str(_art))
check("V9.10 Rad-Tests: Namen jetzt mit «IN · »; Stufen unverändert (120–300 W, +20 W)",
      workouts.garmin(dict(workouts.ALL)["stufentest-120-300"])["workoutName"].startswith("IN · ")
      and [s[2] for s in dict(workouts.ALL)["stufentest-120-300"]["steps"] if s[0] == "interval"] == list(range(120, 301, 20)))

# ---------- V9.62.0 Stufentests als Vorlage (stufentest-vorlage-1.0, fenster-ab-1.0): Rad ab 160 W, Lauf 8 Stufen; Schwellen mit Fenster «ab» – erfundene Werte ----------
_rt = dict(workouts.ALL)["stufentest-bis-ausbelastung"]
_rg = workouts.garmin(_rt)["workoutSegments"][0]["workoutSteps"]
check("V9.62.0 Rad-Stufentest: 10 min 120 W und 5 min 140 W Einfahren ohne Laktat, dann 13 Stufen 160–400 W à 5 min (+20 W), 10 min Ausfahren; Garmin ±2 W",
      [(s[0], s[1], s[2]) for s in _rt["steps"][:3]] == [("warmup", 600, 120), ("warmup", 300, 140), ("interval", 300, 160)]
      and [s[2] for s in _rt["steps"] if s[0] == "interval"] == list(range(160, 401, 20)) and _rt["steps"][-1][0] == "cooldown"
      and len(_rg) == 16 and _rg[2]["targetValueOne"] == 158.0 and _rg[2]["targetValueTwo"] == 162.0, str(_rt["steps"][:4]))
check("V9.62.0 Rad-Stufentest (.zwo): ftpOverride 100, erste Stufe 1,2 (= 120 W), Blutentnahme-Hinweis nur in den Stufen ab 160 W",
      "<ftpOverride>100</ftpOverride>" in workouts.zwo(_rt) and 'Power="1.20"' in workouts.zwo(_rt)
      and workouts.zwo(_rt).count("Gleich Blutentnahme") == 13, str(workouts.zwo(_rt).count("Gleich Blutentnahme")))
check("V9.62.0 alter Rad-Test 120–300 W bleibt als Datei unverändert (10 Stufen, ein Einfahren)",
      [s[2] for s in dict(workouts.ALL)["stufentest-120-300"]["steps"] if s[0] == "interval"] == list(range(120, 301, 20))
      and sum(1 for s in dict(workouts.ALL)["stufentest-120-300"]["steps"] if s[0] == "warmup") == 1)
_P = workouts.protokolle()
check("V9.62.0 protokolle(): Rad 16 Schritte, Lauf 17 Schritte (8 Stufen, 7 Tastenpausen ohne Dauer)",
      len(_P["rad"]) == 16 and len(_P["lauf"]) == 17 and sum(1 for k, d, v in _P["lauf"] if k == "rest" and d is None) == 7, str(len(_P["lauf"])))
# Schwellen mit Fenster «ab»: erfundene Stufenfolge mit flacher Basis – SOMC, Basis + 0,5 und Dickhuth ändern sich nicht, log-log wandert nur wenig
_xs = [120, 140, 160, 180, 200, 220, 240, 260, 280, 300, 320, 340]
_la = [1.2, 1.2, 1.2, 1.2, 1.2, 1.3, 1.6, 2.2, 3.1, 4.4, 6.0, 8.0]
_alle, _ab = schwellen.methods(_xs, _la, True), schwellen.methods(_xs[2:], _la[2:], True)
check("V9.62.0 Schwellen ab 160 W: SOMC, Basis + 0,5 und Dickhuth gleich wie mit allen Stufen; log-log wandert höchstens 15 W",
      all(abs(_alle[k] - _ab[k]) < 0.05 for k in ("somc", "basis05", "dickhuth")) and abs(_alle["loglog"] - _ab["loglog"]) <= 15, str((_alle, _ab)))


def _fenster_daten(protokoll, sport="rad", von=120, schritt=20, datum="2026-01-10", nr=""):
    st = [{"w": w, "la": _la[i], "hr": 110 + 4 * i} for i, w in enumerate(range(von, von + schritt * len(_la), schritt))]
    t = {"id": "fenster-t" + nr, "kind": "stufentest", "sport": sport, "date": datum, "stages": st, "ausbelastet": True}
    if protokoll:
        t["protokoll"] = protokoll
    return {"activities": [], "stufen": [], "laktat_vorschau": [], "lactate": [t]}


_f = schwellen.rechne(_fenster_daten("rad-stufen-120-20-5"))["tests"][0]
_o = schwellen.rechne(_fenster_daten("labor-3min-40"))["tests"][0]
_ohne = schwellen.rechne(_fenster_daten(None))["tests"][0]
_vier = schwellen.rechne(_fenster_daten(None, schritt=40))["tests"][0]
check("V9.62.0 Fenster ab 160 W: der Eintrag des Tests bleibt mit allen Stufen gerechnet (12), das Fenster steht daneben (10 Stufen, 2 darunter, Methoden)",
      _f["n_stufen"] == 12 and _f["fenster"]["ab"] == 160 and _f["fenster"]["n_stufen"] == 10 and _f["fenster"]["unter_fenster"] == 2
      and _f["methoden"]["somc"]["x"] == round(_alle["somc"], 1) and _f["fenster"]["methoden"]["somc"]["x"] == round(_ab["somc"], 1)
      and abs(_f["fenster"]["methoden"]["loglog"]["x"] - _f["methoden"]["loglog"]["x"]) <= 15, str(_f.get("fenster")))
check("V9.62.0 Fenster: bestätigter Test ohne Protokollangabe wird an Stufen von 20 W erkannt; Labor-Protokoll, Stufen von 40 W und Laufen ohne Fenster",
      "fenster" in _ohne and "fenster" not in _o and "fenster" not in _vier and "fenster" not in schwellen.rechne(_fenster_daten("lauf-stufen", "lauf", 10))["tests"][0], str((_ohne.get("fenster"), _vier.get("fenster"))))
check("V9.99.123 protokoll-ableiten-1.0: bestätigter Test ohne Protokoll bekommt es aus Sportart und Stufen (Rad 20 W ab 120 = rad-stufen-120-20-5, 40 W = labor-3min-40, Laufen = lauf-stufen, sonst unbekannt); eine Angabe im Test gewinnt",
      _ohne["protokoll"] == "rad-stufen-120-20-5" and _vier["protokoll"] == "labor-3min-40"
      and schwellen.rechne(_fenster_daten(None, "lauf", 10))["tests"][0]["protokoll"] == "lauf-stufen"
      and schwellen.rechne(_fenster_daten(None, von=200))["tests"][0]["protokoll"] == "unbekannt"
      and _o["protokoll"] == "labor-3min-40" and _f["protokoll"] == "rad-stufen-120-20-5",
      str((_ohne["protokoll"], _vier["protokoll"])))
check("V9.99.123 protokoll_von: zu wenige Stufen oder kein Rad/Lauf = unbekannt; Kennung «labor…» = Labor",
      schwellen.protokoll_von("rad", [120, 140]) == "unbekannt" and schwellen.protokoll_von("ski", [1, 2, 3, 4]) == "unbekannt"
      and schwellen.protokoll_von("rad", [100, 200, 300], "labor-1") == "labor-3min-40" and schwellen.protokoll_von("rad", [None, 120, 140, 160, 180]) == "rad-stufen-120-20-5")
_zwei = _fenster_daten("rad-stufen-120-20-5"); _zwei["lactate"].append(_fenster_daten("rad-stufen-120-20-5", datum="2026-03-10", nr="2")["lactate"][0])
_v = schwellen.rechne(_zwei)["vergleiche"]
check("V9.62.0 Vergleiche werden ab dem Fenster gerechnet (fenster_ab 160); gleiche Reihe zweimal → Unterschied 0",
      len(_v) == 1 and _v[0]["fenster_ab"] == 160 and all(abs(m["diff"]) < 1e-9 for m in _v[0]["methoden"].values()), str(_v[0].get("fenster_ab") if _v else None))
_dd = _fenster_daten("rad-stufen-120-20-5"); _dd0 = copy.deepcopy(_dd["lactate"]); schwellen.rechne(_dd)
check("V9.62.0 rechne() ändert die gespeicherten Laktat-Daten nicht", _dd["lactate"] == _dd0)
try:
    schwellen._loglog([100 + 10 * i for i in range(8)], [1.0 + 1e-9 * i for i in range(8)]); _ueber = True
except OverflowError:
    _ueber = False
check("V9.62.0 log-log: fast gleiche Steigungen (Überlauf in exp) stürzen nicht mehr ab", _ueber)

# ---------- V9.14.0 Strecke an Garmin senden (tools/strecken_senden.py, strecken-senden-1.0; Routen 7.2) – erfundene Strecke, keine echte Route ----------
import hashlib  # noqa: E402
import strecken_senden as SS  # noqa: E402


def _gpx(n=40, ele=True, name="Testrunde", extra=""):
    pts = "\n".join(f'<trkpt lat="{10.0 + i * 0.001:.6f}" lon="{10.0 + i * 0.0005:.6f}">' + (f"<ele>{500 + i}.0</ele>" if ele else "") + "</trkpt>" for i in range(n))
    meta = f"<metadata><name>{name}</name></metadata>" if name else "<metadata></metadata>"
    return f'<?xml version="1.0" encoding="UTF-8"?>\n{extra}<gpx version="1.1" creator="Test" xmlns="http://www.topografix.com/GPX/1/1">\n{meta}\n<trk><name>{name}</name><trkseg>\n{pts}\n</trkseg></trk>\n</gpx>'


_g_ok = _gpx()
_g_info = SS.gpx_pruefen(_g_ok)[1]
_g_falsch = {
    "leer": SS.gpx_pruefen("")[0], "kein Name": SS.gpx_pruefen(_gpx(name=""))[0], "ohne Höhen": SS.gpx_pruefen(_gpx(ele=False))[0],
    "ein Punkt": SS.gpx_pruefen(_gpx(n=1))[0], "DOCTYPE": SS.gpx_pruefen(_gpx(extra='<!DOCTYPE gpx [<!ENTITY x "y">]>\n'))[0],
    "kaputt": SS.gpx_pruefen(_g_ok[:-30])[0], "Breite 95": SS.gpx_pruefen(_g_ok.replace('lat="10.020000"', 'lat="95.000000"'))[0],
    "kein gpx": SS.gpx_pruefen("<kml></kml>")[0], "zu gross": SS.gpx_pruefen("x" * (SS.MAX_BYTES + 1))[0],
}
check("V9.14 GPX-Prüfung: gültige Strecke besteht (40 Punkte, Höhen, Länge ≈ 4,8 km)", SS.gpx_pruefen(_g_ok)[0] is None and _g_info["punkte"] == 40 and 4.5 < _g_info["km"] < 5.2, str(_g_info))
check("V9.14 GPX-Prüfung lehnt ab: leer, ohne Name, ohne Höhen, ein Punkt, DOCTYPE/ENTITY, kaputtes XML, Breite 95°, keine GPX, über 2 MB",
      all(_g_falsch.values()), str({k: v for k, v in _g_falsch.items() if not v}))


def _auftrag(**k):
    a = {"id": "sg-u-r1", "v": SS.FORMAT, "route_id": "u-r1", "name": "Testrunde", "sport": "rennrad", "typ": "road_biking", "beschreibung": "Ironman Notebook · Rennrad · 4,8 km",
         "km": _g_info["km"], "hm": 40, "punkte": 40, "pruefsumme": hashlib.sha256(_g_ok.encode("utf-8")).hexdigest(), "bytes": len(_g_ok), "gpx": _g_ok,
         "erstellt": "2030-01-05T10:00:00Z", "ja_am": "2030-01-05T10:00:00Z"}
    a.update(k)
    return a


_a_falsch = {
    "ohne Ja": SS.pruefen({k: v for k, v in _auftrag().items() if k != "ja_am"}), "Ja nach dem Auftrag": SS.pruefen(_auftrag(ja_am="2030-01-05T11:00:00Z")),
    "Prüfsumme": SS.pruefen(_auftrag(pruefsumme="0" * 64)), "Typ": SS.pruefen(_auftrag(typ="flying")), "Name zu lang": SS.pruefen(_auftrag(name="x" * 129)),
    "Name leer": SS.pruefen(_auftrag(name="  ")), "Steuerzeichen": SS.pruefen(_auftrag(name="a\nb")), "Beschreibung": SS.pruefen(_auftrag(beschreibung="x" * 513)),
    "fremdes Feld": SS.pruefen(_auftrag(status="gesendet")), "Format": SS.pruefen(_auftrag(v="x")), "Sportart": SS.pruefen(_auftrag(sport="ufo")),
    "Länge": SS.pruefen(_auftrag(km=50.0)), "ID": SS.pruefen(_auftrag(id="x-u-r1")), "ohne GPX": SS.pruefen({k: v for k, v in _auftrag().items() if k != "gpx"}),
    "Routen-ID": SS.pruefen(_auftrag(route_id="")),
}
check("V9.14 Strecken-Auftrag: gültig besteht; ohne Ja, Ja später, falsche Prüfsumme, Typ, Name, Beschreibung, fremdes Feld, Format, Sportart, Länge, ID, ohne GPX werden abgelehnt",
      SS.pruefen(_auftrag()) is None and all(_a_falsch.values()), str(SS.pruefen(_auftrag())) + str({k: v for k, v in _a_falsch.items() if not v}))
_ts = tempfile.mkdtemp()
json.dump({"activities": [], "days": []}, open(os.path.join(_ts, "d.json"), "w"))
_a2 = _auftrag(id="sg-u-r2", route_id="u-r2", name="Zweite")
json.dump({"strecke_senden_add": [_auftrag(), _a2, _auftrag(id="sg-u-r3", route_id="u-r3", pruefsumme="0" * 64)]}, open(os.path.join(_ts, "n.json"), "w"))
merge_daily.main(os.path.join(_ts, "d.json"), os.path.join(_ts, "n.json"))
merge_daily.main(os.path.join(_ts, "d.json"), os.path.join(_ts, "n.json"))
_DS = json.load(open(os.path.join(_ts, "d.json")))
check("V9.14 Strecken senden: Aufträge eingespielt (offen, mit GPX), fehlerhafter abgelehnt mit Grund für die Seite, dieselbe Datei nochmals → nichts doppelt",
      [(a["id"], a["status"], "gpx" in a) for a in _DS.get("strecken_auftraege", [])] == [("sg-u-r1", "offen", True), ("sg-u-r2", "offen", True)]
      and [a["id"] for a in _DS.get("strecken_abgelehnt", [])] == ["sg-u-r3"] and _DS["strecken_abgelehnt"][0]["grund"], str(_DS.get("strecken_abgelehnt")))
_pl = SS.plan(_DS, os.path.join(_ts, "gpx"), _jz("2030-01-05T23:05"))
check("V9.14 Strecken senden: Plan schreibt je offenem Auftrag eine GPX-Datei (gleicher Inhalt) und eine Aktion mit Name, Typ, Beschreibung, Länge",
      [x["name"] for x in _pl["aktionen"]] == ["Testrunde", "Zweite"] and all(x["typ"] == "road_biking" and os.path.isfile(x["datei"]) and open(x["datei"], encoding="utf-8").read() == _g_ok for x in _pl["aktionen"])
      and not _pl["abschluesse"], str(_pl)[:300])
_erg = [{"nr": 1, "ok": True, "course_id": 4711, "name": "Testrunde", "distanz_m": _g_info["km"] * 1000 + 40, "typ": "road_biking"},
        {"nr": 2, "ok": True, "course_id": 4712, "name": "Zweite", "distanz_m": 9000.0, "typ": "road_biking"}]
_msg, _fe = SS.eintragen(_DS, _pl, _erg, _jz("2030-01-05T23:20"))
_A = {a["id"]: a for a in _DS["strecken_auftraege"]}
check("V9.14 Strecken senden: eintragen – passende Rücklese = gesendet mit Garmin-ID und ohne GPX; abweichende Länge = Fehler (Strecke bleibt vermerkt), Audit ohne GPX",
      _A["sg-u-r1"]["status"] == "gesendet" and _A["sg-u-r1"]["garmin_id"] == "4711" and "gpx" not in _A["sg-u-r1"] and _A["sg-u-r2"]["status"] == "fehler"
      and _A["sg-u-r2"]["garmin_id"] == "4712" and "sg-u-r2" in _fe and not any("gpx" in x for x in _DS["audit"]) and len(_msg) == 1 and "Testrunde" not in _msg[0], str(_msg) + str(_fe))
check("V9.14 Strecken senden: ein zweiter Plan lädt nichts nochmals hoch (gesendet und Fehler werden nie von selbst wiederholt)", not SS.plan(_DS, os.path.join(_ts, "gpx2"), _jz("2030-01-06T23:05"))["aktionen"])
_bad = SS.eintragen(_DS, {"aktionen": [{"nr": 1, "auftrag": "sg-u-r1", "name": "Testrunde", "km": 6.4, "pruefsumme": _A["sg-u-r1"]["pruefsumme"]}]}, [{"nr": 1, "ok": False, "fehler": "x"}], _jz("2030-01-06T00:00"))
check("V9.14 Strecken senden: Eintragen verändert einen schon gesendeten Auftrag nicht", _A["sg-u-r1"]["status"] == "gesendet" and not _bad[1])
# geänderte Strecke: gleiche ID, neue Fassung → neuer Auftrag mit Verweis auf die ältere Garmin-Strecke; gleiche Fassung nochmals → abgelehnt
_g2 = _gpx(n=50)
_a_neu = _auftrag(gpx=_g2, pruefsumme=hashlib.sha256(_g2.encode("utf-8")).hexdigest(), km=SS.gpx_pruefen(_g2)[1]["km"], punkte=50, erstellt="2030-01-07T10:00:00Z", ja_am="2030-01-07T10:00:00Z")
_a_gleich = _auftrag(erstellt="2030-01-08T10:00:00Z", ja_am="2030-01-08T10:00:00Z")
json.dump(_DS, open(os.path.join(_ts, "d.json"), "w"))                                # Stand nach dem Eintragen (gesendet, Garmin-ID 4711)
json.dump({"strecke_senden_add": [_a_neu, _a_gleich]}, open(os.path.join(_ts, "n2.json"), "w"))
merge_daily.main(os.path.join(_ts, "d.json"), os.path.join(_ts, "n2.json"))
_DS2 = json.load(open(os.path.join(_ts, "d.json")))
_r1 = next(a for a in _DS2["strecken_auftraege"] if a["id"] == "sg-u-r1")
check("V9.14 Strecken senden: geänderte Strecke = neue Fassung (offen, ersetzt_garmin_id der älteren, nichts gelöscht); gleiche Fassung = schon in Garmin Connect (abgelehnt)",
      _r1["status"] == "offen" and _r1["ersetzt_garmin_id"] == "4711" and _r1["punkte"] == 50 and any(x["id"] == "sg-u-r1" and "schon in Garmin" in x["grund"] for x in _DS2.get("strecken_abgelehnt", []))
      and any(x.get("was") == "Strecken-Auftrag ersetzt" for x in _DS2["audit"]), str(_r1)[:200])
# Befehlszeile (wie im Update): plan → eintragen
_tc = tempfile.mkdtemp()
json.dump(_DS2, open(os.path.join(_tc, "d.json"), "w"))
_c1 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "strecken_senden.py"), "plan", os.path.join(_tc, "d.json"), os.path.join(_tc, "gpx"), "--jetzt", "2030-01-07T23:05"],
                     capture_output=True, text=True)
_cp = json.loads(_c1.stdout) if _c1.returncode == 0 else {}
json.dump(_cp, open(os.path.join(_tc, "p.json"), "w"))
json.dump([{"nr": 1, "ok": True, "course_id": 4713, "name": "Testrunde", "distanz_m": SS.gpx_pruefen(_g2)[1]["km"] * 1000, "typ": "road_biking"}], open(os.path.join(_tc, "e.json"), "w"))
_c2 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "strecken_senden.py"), "eintragen", os.path.join(_tc, "d.json"), os.path.join(_tc, "p.json"), os.path.join(_tc, "e.json")],
                     capture_output=True, text=True)
_DC = json.load(open(os.path.join(_tc, "d.json")))
check("V9.14 Strecken senden: Befehlszeile plan → eintragen (Datei atomar zurückgeschrieben, ältere Garmin-Strecke im Vermerk)",
      _c1.returncode == 0 and _c2.returncode == 0 and "4713" in _c2.stdout and "4711" in _c2.stdout
      and next(a for a in _DC["strecken_auftraege"] if a["id"] == "sg-u-r1")["garmin_id"] == "4713" and not os.path.exists(os.path.join(_tc, "d.json.tmp")), _c1.stderr[-200:] + _c2.stdout[-200:] + _c2.stderr[-200:])

# ---------- V9.26.0 zwift-nacht-1.0: Rad-Einheiten gehen im Nacht-Update über Intervals.icu nach Zwift ----------
import zwift_senden as ZS  # noqa: E402
_zj = GS._jetzt("2026-03-05T23:00")
_ze = lambda uid, tag, t="Test": {"category": "WORKOUT", "start_date_local": tag + "T00:00:00", "type": "Ride", "indoor": True, "name": "IN · " + t, "external_id": "in-" + uid,
                                  "description": "Warmup\n- 5m ramp 23-67%"}
def _zo(tag, uid="zu1", fassung="f1", modus="auto", zwift=True):
    u = {"uid": uid, "quelle": "vorschlag", "titel": "Test", "sport": "rad", "fassung": "g1", "workout": _w0}
    if zwift:
        u["zwift"] = {"eintrag": _ze(uid, tag), "fassung": fassung}
    return {"id": "gs-" + tag, "date": tag, "modus": modus, "erstellt": "2026-03-05T12:00:00+01:00", "einheiten": [u] if modus != "aus" else [], "ohne": [], "status": "offen"}
_Dz = {"garmin_auftraege": [_zo("2026-03-06"), _zo("2026-03-09", "zu2")]}
_Pz = ZS.plan(_Dz, _zj)
check("V9.26 Zwift nachts: geplant wird nur heute und morgen (nicht in drei Tagen)", [x["date"] for x in _Pz["aktionen"]] == ["2026-03-06"] and _Pz["aktionen"][0]["external_id"] == "in-zu1", str(_Pz)[:200])
_Dz2 = {"garmin_auftraege": [_zo("2026-03-06", modus="aus"), _zo("2026-03-05", "zu3", zwift=False)]}
check("V9.26 Zwift nachts: Tag mit «aus» und Einheit ohne Zwift-Eintrag (Lauf, Schwimmen, Bibliothek) werden nie gesendet", ZS.plan(_Dz2, _zj)["aktionen"] == [])
_S = []
def _post_ok(url, key, body):
    _S.append((url, key, body)); return 200, "[]"
_Ez = ZS.senden(_Pz, "KEY", "0", post=_post_ok)
check("V9.26 Zwift nachts: eine Anfrage an Intervals.icu mit Upsert und dem Eintrag", _Ez["ok"] and len(_S) == 1 and _S[0][0].endswith("/athlete/0/events/bulk?upsert=true") and _S[0][2][0]["external_id"] == "in-zu1" and _S[0][2][0]["indoor"] is True)
_msg = ZS.eintragen(_Dz, _Pz, _Ez, _zj)
check("V9.26 Zwift nachts: Eintragen merkt Tag und Fassung; danach nichts mehr zu senden, bei neuer Fassung wieder, bei verschobenem Tag wieder",
      _msg == ["2026-03-06 Test"] and _Dz["plan_zwift"][0]["fassung"] == "f1" and ZS.plan(_Dz, _zj)["aktionen"] == []
      and len(ZS.plan({"garmin_auftraege": [_zo("2026-03-06", fassung="f2")], "plan_zwift": _Dz["plan_zwift"]}, _zj)["aktionen"]) == 1
      and len(ZS.plan({"garmin_auftraege": [_zo("2026-03-05")], "plan_zwift": _Dz["plan_zwift"]}, _zj)["aktionen"]) == 1, str(_Dz.get("plan_zwift")))
_S2 = []
def _post_400(url, key, body):
    _S2.append(body); return (400, "unknown field") if "indoor" in body[0] else (200, "[]")
_E400 = ZS.senden(_Pz, "KEY", "0", post=_post_400)
check("V9.26 Zwift nachts: lehnt Intervals.icu «indoor» ab (400), geht es nochmals ohne das Feld", _E400["ok"] and len(_S2) == 2 and "indoor" not in _S2[1][0])
_Dz3 = {"garmin_auftraege": [_zo("2026-03-06")]}
_E401 = ZS.senden(_Pz, "KEY", "0", post=lambda u, k, b: (401, "no"))
_Eneg = ZS.senden(_Pz, "KEY", "0", post=lambda u, k, b: (0, "Netz"))
_m401 = ZS.eintragen(_Dz3, _Pz, _E401, _zj)
check("V9.26 Zwift nachts: bei 401 und ohne Netz wird nichts eingetragen und der Grund gemeldet",
      not _E401["ok"] and "Schlüssel" in _E401["meldung"] and not _Eneg["ok"] and "nicht erreichbar" in _Eneg["meldung"] and "plan_zwift" not in _Dz3 and "Schlüssel" in _m401[0])
_tz = tempfile.mkdtemp()
json.dump({"garmin_auftraege": [_zo("2026-03-06")]}, open(os.path.join(_tz, "d.json"), "w"))
_env = {k: v for k, v in os.environ.items() if k != "INTERVALS_API_KEY"}
_r1 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "zwift_senden.py"), "lauf", os.path.join(_tz, "d.json"), "--jetzt", "2026-03-05T23:00"], capture_output=True, text=True, env=_env)
_r2 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "zwift_senden.py"), "plan", os.path.join(_tz, "d.json"), "--jetzt", "2026-03-05T23:00"], capture_output=True, text=True)
check("V9.26 Zwift nachts: Befehl «lauf» ohne Schlüssel meldet den Fehler und lässt die Daten unberührt; «plan» liefert die Aktion",
      _r1.returncode == 1 and "Schlüssel fehlt" in _r1.stdout and "plan_zwift" not in json.load(open(os.path.join(_tz, "d.json"))) and len(json.loads(_r2.stdout)["aktionen"]) == 1, _r1.stdout + _r1.stderr[-200:])
_ok_o = _zo("2026-03-06"); _ok_o["erstellt"] = "2026-03-05T12:00:00+01:00"
_bad = lambda f: (lambda o: (f(o["einheiten"][0]["zwift"]), o)[1])(copy.deepcopy(_ok_o))
check("V9.26 Zwift nachts: der Auftrag mit Zwift-Eintrag wird geprüft (gültig; falscher Tag, fremdes Feld, leerer Name, Lauf-Typ werden abgelehnt; Name mit und ohne «IN · » gilt)",
      GS.pruefen(_ok_o) is None and GS.pruefen(_bad(lambda z: z["eintrag"].update(start_date_local="2026-03-07T00:00:00")))
      and GS.pruefen(_bad(lambda z: z["eintrag"].update(foo=1))) and GS.pruefen(_bad(lambda z: z["eintrag"].update(name=" "))) and GS.pruefen(_bad(lambda z: z["eintrag"].update(name="VO2max 40/20"))) is None
      and GS.pruefen(_bad(lambda z: z["eintrag"].update(type="Run"))) and GS.pruefen(_bad(lambda z: z.update(extra=1))), str(GS.pruefen(_ok_o)))

# ---------- V9.33.0 (Etappe B5): freie Laktat-Messblöcke aus der Garmin-Notiz (notiz-messblock-1.0) und FIT im Tag-Update (tag-update-1.1) – erfundene Werte ----------
_FREI = """IN · Grundlage, erfundenes Ziel

Laktat 1 nach ca. 40 min (ca. 10:15, Stopp, Messergebnis nach ca. 2 min): 1,5 mmol/l
– 10 min vor der Messung (min 29–39): Ø 195 W, Ø Puls 141 bpm
– 20 min vor der Messung (min 19–39): Ø 196 W, Ø Puls 140 bpm

Laktat 2 bei ca. min 80, direkt vor dem Cool-down (ca. 11:01, Messergebnis nach 1:10 min): 1,6 mmol/l
– 10 min vor der Messung (min 70–80): Ø 197 W, Ø Puls 142 bpm

Gesamter Hauptblock (min 10–80): Ø 196 W, Ø Puls 141 bpm."""
check("Notiz frei: ohne Freigabe (frei=False) wird das freie Format nicht gelesen (wie bisher)", NZ.lesen(_FREI)["laktat"] == [])
_rf = NZ.lesen(_FREI, frei=True)["laktat"]
check("Notiz frei: zwei Messungen mit Minute, Wert, kürzestem Fenster, Ø Leistung und Ø Puls",
      [(e["t_min"], e["la"], e["w"], e["hr"], e["von_s"], e["bis_s"]) for e in _rf] == [(40, 1.5, 195, 141, 1740, 2340), (80, 1.6, 197, 142, 4200, 4800)], str(_rf))
check("Notiz frei: Klammertext der Messung und das längere Fenster stehen wörtlich als Hinweis; die Gesamtzeile unter dem Block zählt nicht",
      "Messung laut Notiz: (ca. 10:15, Stopp, Messergebnis nach ca. 2 min)" in _rf[0]["hinweise"] and any(h.startswith("Fenster laut Notiz: 20 min vor der Messung") for h in _rf[0]["hinweise"])
      and len(_rf) == 2 and "Messung laut Notiz: direkt vor dem Cool-down (ca. 11:01, Messergebnis nach 1:10 min)" in _rf[1]["hinweise"], str([e["hinweise"] for e in _rf]))
_t33 = tempfile.mkdtemp()
def _d33(ab):
    return {"activities": [{"id": "g610", "gid": "g610", "sport": "rad", "typ": "Zwift", "name": "Rolle", "date": "2026-12-02", "start": "18:00", "km": 40, "hm": 0, "dur": 5400, "mv": 5400}],
            "days": [], "config": ({"notiz_messblock_ab": ab} if ab else {}), "lactate": [], "fueling": [], "audit": [], "garmin_notizen": {"g610": {"text": _FREI}}}
_a33 = {k: NZ.ableiten(_d33(k)) for k in (None, "2026-12-02", "2026-12-03")}
_dd = _d33("2026-12-02"); NZ.ableiten(_dd)
check("Notizen frei → Laktat: erst mit config.notiz_messblock_ab (Datum der Aktivität oder früher) entstehen zwei Vorschauen, sonst keine",
      _a33[None][0] == 0 and _a33["2026-12-03"][0] == 0 and _a33["2026-12-02"][0] == 2 and {p["id"] for p in _dd["laktat_vorschau"]} == {"ln-g610-40", "ln-g610-80"}
      and _dd["laktat_vorschau"][0]["kandidaten"][0]["x"] == 195 and _dd["laktat_vorschau"][0]["kandidaten"][0]["t_s"] == 2340 and _dd["laktat_vorschau"][0]["status"] == "vorschau", str(_a33))
# FIT im Tag-Update: Protokoll unter «tag», nie als «nacht»
_p33 = os.path.join(_t33, "d.json"); _f33 = os.path.join(_t33, "fit.jsonl"); open(_f33, "w").write("")
json.dump({"activities": [], "days": [], "config": {}, "fit_log": [{"nacht": "2026-12-01", "neu": 1, "fit": 1, "fehlt": []}], "audit": []}, open(_p33, "w"))
json.dump({"lauf": "tag", "activities": [], "days": []}, open(os.path.join(_t33, "n.json"), "w"))
merge_daily.main(_p33, os.path.join(_t33, "n.json"), _f33)
_l33 = json.load(open(_p33))["fit_log"]
check("Tag-Update mit FIT: Protokoll mit Schlüssel «tag» (nie «nacht»), die Nächte bleiben", len(_l33) == 2 and "nacht" in _l33[0] and "tag" in _l33[1] and "nacht" not in _l33[1], str(_l33))
for _i in range(35):
    merge_daily.main(_p33, os.path.join(_t33, "n.json"), _f33)
_l33 = json.load(open(_p33))["fit_log"]
check("Tag-Update mit FIT: höchstens 30 Tag-Einträge, die Nacht-Einträge werden nicht verdrängt", sum("tag" in x for x in _l33) == 30 and sum("nacht" in x for x in _l33) == 1, str(len(_l33)))

# --- V9.37.0 Enduco aufräumen (enduco-aufraeumen-1.0), nur erfundene Daten -------------------------------------------------------------
import bibliothek as _BI  # noqa: E402


def _bw(wid, titel, erstellt, kern, termine=(), steps=True, text=True, sport="lauf"):
    v = {"ab": erstellt, "gesehen": "2026-12-01", "kern_h": kern}
    if steps:
        v["steps"] = [{"type": "interval"}]
    if text:
        v["text_h"] = "t" + wid
    return {"wid": wid, "titel": titel, "sport": sport, "erstellt": erstellt, "versionen": [v], "termine": list(termine)}


def _bd(ws, plan_garmin=None):
    B = {"v": "1", "workouts": {w["wid"]: w for w in ws}, "texte": {"t" + w["wid"]: "Text " + w["wid"] for w in ws}}
    return {"enduco_bib": B, "plan_garmin": plan_garmin or []}


def _liste(*eintraege):
    return {"workouts": [{"id": int(i), "name": n, "provider": p} for i, n, p in eintraege]}


_T = "2026-12-03"
_ws = [_bw("101", "Fatmax", "2026-06-01", "a"), _bw("102", "Fatmax", "2026-06-02", "a"), _bw("103", "Fatmax", "2026-06-03", "a"),
       _bw("104", "Sprint", "2026-06-04", "b", termine=["2026-11-20"]), _bw("105", "Kraft", "2026-06-05", "c"),
       _bw("106", "Lang", "2026-06-06", "d", steps=False), _bw("107", "Lang", "2026-06-07", "e", text=False),
       _bw("108", "Tempo", "2026-06-08", "f"), _bw("109", "Tempo", "2026-06-09", "g", termine=["2026-12-04"]),
       _bw("110", "Neu", "2026-06-10", "h")]
_L = _liste(*[(w["wid"], w["titel"], "Enduco") for w in _ws], ("111", "IN · Locker", "Enduco"), ("112", "Fatmax", "TrainingPeaks"))
_r = _BI.aufraeumen(_bd(_ws, [{"wid": 110}]), _L, {"scheduled_workouts": []}, _T)
_ids = [p["workout_id"] for p in _r["plan"]]
check("Aufräumen: Doppelte zuerst (102 und 103, die älteste 101 erst danach als gesichertes Workout)", _ids[:3] == [102, 103, 101], _ids)
check("Aufräumen: nie mit Termin heute oder früher (104), nie ohne Schritte oder Volltext (106, 107)",
      not ({104, 106, 107} & set(_ids)), _ids)
check("Aufräumen: Workout mit Kalendereintrag ab morgen bleibt als Plan (109); von der Seite verwendete ID bleibt (110)",
      109 not in _ids and 110 not in _ids and {"workout_id": 109, "titel": "Tempo", "tage": ["2026-12-04"]} in _r["geplant_bleibt"], _r)
check("Aufräumen: nie «IN · », nie ein anderer Anbieter (111, 112)", not ({111, 112} & set(_ids)), _ids)
check("Aufräumen: sonst gesicherte, nie ausgeführte Workouts (105, 108) kommen nach den Doppelten", _ids[3:] == [105, 108], _ids)
check("Aufräumen: höchstens n je Lauf", len(_BI.aufraeumen(_bd(_ws), _L, {}, _T, n=2)["plan"]) == 2)
_k = [_bw("201", "Fatmax", "2026-06-01", "a"), _bw("202", "Fatmax", "2026-06-02", "a")]
_rk = _BI.aufraeumen(_bd(_k), _liste(("201", "Fatmax", "Enduco"), ("202", "Fatmax", "Enduco")),
                     {"scheduled_workouts": [{"date": "2026-12-05", "scheduled_workout_id": 7, "workout_id": 202}]}, _T)
check("Aufräumen: Doppelkopie mit Eintrag, älteres Gegenstück nicht eingeplant → bleibt (sonst fehlt die Einheit)",
      202 not in [p["workout_id"] for p in _rk["plan"]] and [g["workout_id"] for g in _rk["geplant_bleibt"]] == [202], _rk)
_rk = _BI.aufraeumen(_bd(_k), _liste(("201", "Fatmax", "Enduco"), ("202", "Fatmax", "Enduco")),
                     {"scheduled_workouts": [{"date": "2026-12-05", "scheduled_workout_id": 6, "workout_id": 201},
                                             {"date": "2026-12-05", "scheduled_workout_id": 7, "workout_id": 202}]}, _T)
check("Aufräumen: Doppelkopie mit eingeplantem älterem Gegenstück am selben Tag → nur die Kopie wird ausgetragen und gelöscht (das ältere bleibt als Plan)",
      [p["workout_id"] for p in _rk["plan"]] == [202] and _rk["plan"][0]["austragen"] == [{"scheduled_workout_id": 7, "date": "2026-12-05"}]
      and [g["workout_id"] for g in _rk["geplant_bleibt"]] == [201], _rk)
_dd = _bd(_ws)
check("Aufräumen: «gelöscht» vermerken – Eintrag und Schritte bleiben als Vorlage, zweiter Aufruf zählt nicht doppelt",
      _BI.geloescht(_dd, [102, 103], _T) == 2 and _BI.geloescht(_dd, [102], _T) == 0 and _dd["enduco_bib"]["workouts"]["102"]["versionen"][-1].get("steps")
      and 102 not in [p["workout_id"] for p in _BI.aufraeumen(_dd, _L, {}, _T)["plan"]])

# --- V9.38.0 Namen alt → neu (garmin-senden-1.3): Name ohne «IN · » gilt mit Kennung in der Beschreibung ----------------------------------
import garmin_senden as _GS38  # noqa: E402
_w38 = {"workoutName": "Locker", "description": "Ironman Notebook · Mein Plan. [IN u-1 0123456789abcdef]", "sportType": {"sportTypeId": 2, "sportTypeKey": "cycling"},
        "workoutSegments": [{"segmentOrder": 1, "sportType": {"sportTypeId": 2, "sportTypeKey": "cycling"}, "workoutSteps": [
            {"type": "ExecutableStepDTO", "stepOrder": 1, "stepType": {"stepTypeId": 3, "stepTypeKey": "interval"}, "description": "Z2",
             "endCondition": {"conditionTypeId": 2, "conditionTypeKey": "time"}, "endConditionValue": 1800.0, "targetType": {"workoutTargetTypeId": 1, "workoutTargetTypeKey": "no.target"}}]}]}
_f38 = _GS38.workout_pruefen(_w38)
check("Garmin senden (1.3): Name ohne «IN · » ist gültig, wenn die Kennung «[IN uid Fassung]» am Ende der Beschreibung steht; ohne sie nicht; «IN · » bleibt gültig",
      (_f38 is None or "Kennung" not in _f38 and "Name" not in _f38)
      and "Kennung" in (_GS38.workout_pruefen(dict(_w38, description="nur Text")) or "")
      and "Kennung" in (_GS38.workout_pruefen(dict(_w38, description="[IN u-1 0123abcd] danach")) or "")
      and "Kennung" not in (_GS38.workout_pruefen(dict(_w38, workoutName="IN · Locker", description="nur Text")) or "")
      and "Name" in (_GS38.workout_pruefen(dict(_w38, workoutName="  ")) or ""), str(_f38))

# ---------- V9.39.0 enduco-vorlagen-1.0: Kopie eines Enduco-Workouts aus den gespeicherten Schritten (erfundene Werte) ----------
import garmin_senden as _GS39  # noqa: E402
_RAD39 = {"sportTypeId": 2, "sportTypeKey": "cycling"}
_SW39 = {"sportTypeId": 4, "sportTypeKey": "swimming"}


def _sd(typ, tid, cond, cid, wert, **extra):
    d = {"type": "ExecutableStepDTO", "stepOrder": 0, "stepType": {"stepTypeId": tid, "stepTypeKey": typ}, "description": "",
         "endCondition": {"conditionTypeId": cid, "conditionTypeKey": cond}, "endConditionValue": wert,
         "targetType": {"workoutTargetTypeId": 1, "workoutTargetTypeKey": "no.target"}}
    d.update(extra)
    return d


def _nummer(steps):
    n = [0]

    def lauf(L):
        for x in L:
            n[0] += 1
            x["stepOrder"] = n[0]
            if x.get("workoutSteps"):
                lauf(x["workoutSteps"])
    lauf(steps)
    return steps


def _rad39():
    kad = {"secondaryTargetType": {"workoutTargetTypeId": 3, "workoutTargetTypeKey": "cadence"}, "secondaryTargetValueOne": 90.0, "secondaryTargetValueTwo": 110.0}
    leist = {"targetType": {"workoutTargetTypeId": 6, "workoutTargetTypeKey": "power.between"}, "targetValueOne": 250, "targetValueTwo": 300}
    steps = _nummer([_sd("warmup", 1, "time", 2, 600, **dict(leist, targetValueOne=100, targetValueTwo=180)),
                     {"type": "RepeatGroupDTO", "stepOrder": 0, "stepType": {"stepTypeId": 6, "stepTypeKey": "repeat"}, "numberOfIterations": 3,
                      "endCondition": {"conditionTypeId": 7, "conditionTypeKey": "iterations"}, "endConditionValue": 3, "smartRepeat": False,
                      "workoutSteps": [_sd("interval", 3, "time", 2, 240, **dict(leist, **kad)), _sd("rest", 5, "time", 2, 120, **dict(leist, targetValueOne=100, targetValueTwo=180))]},
                     _sd("cooldown", 2, "time", 2, 300, **dict(leist, targetValueOne=100, targetValueTwo=180))])
    return {"workoutName": "Test-Intervalle", "description": "Ironman Notebook. [IN u-1 0123abcd]", "sportType": _RAD39,
            "workoutSegments": [{"segmentOrder": 1, "sportType": _RAD39, "workoutSteps": steps}]}


def _schw39():
    css = {"secondaryTargetType": {"workoutTargetTypeId": 17, "workoutTargetTypeKey": "swim.css.offset"}, "secondaryTargetValueOne": 0.2}
    dist = lambda t, tid, m, **k: _sd(t, tid, "distance", 3, m, preferredEndConditionUnit=METER39, strokeType={"strokeTypeId": 6, "strokeTypeKey": "free"}, **k)  # noqa: E731
    steps = _nummer([dist("warmup", 1, 100, **css),
                     {"type": "RepeatGroupDTO", "stepOrder": 0, "stepType": {"stepTypeId": 6, "stepTypeKey": "repeat"}, "numberOfIterations": 2,
                      "endCondition": {"conditionTypeId": 7, "conditionTypeKey": "iterations"}, "endConditionValue": 2, "smartRepeat": False, "skipLastRestStep": False,
                      "workoutSteps": [dict(dist("other", 7, 50, **css), equipmentType={"equipmentTypeId": 1, "equipmentTypeKey": "fins"}, description="Übung A | Endurance"),
                                       _sd("rest", 5, "fixed.rest", 8, 10)]},
                     dist("cooldown", 2, 50, **css)])
    return {"workoutName": "Test-Schwimmen", "description": "Ironman Notebook. [IN u-2 0123abcd]", "sportType": _SW39, "poolLength": 25, "poolLengthUnit": METER39,
            "workoutSegments": [{"segmentOrder": 1, "sportType": _SW39, "workoutSteps": steps}]}


METER39 = {"unitId": 1, "unitKey": "meter", "factor": 100.0}
_r39, _s39 = _rad39(), _schw39()
_p = lambda w: _GS39.bib_workout_pruefen(w)  # noqa: E731
check("Kopie aus der Bibliothek: Rad (Watt, Kadenz, Pause als Zeit mit Ziel) und Schwimmen (Strecke, Hilfsmittel, CSS-Abstand, Pause fixed.rest) sind gültig",
      _p(_r39) is None and _p(_s39) is None, f"{_p(_r39)} / {_p(_s39)}")
import copy as _cp39  # noqa: E402


def _aend(w, f):
    x = _cp39.deepcopy(w)
    f(x)
    return _p(x)


_rs = lambda x: x["workoutSegments"][0]["workoutSteps"]  # noqa: E731
_pz = {"workoutTargetTypeId": 2, "workoutTargetTypeKey": "power.zone"}
_f = {
    "kennung": _aend(_r39, lambda x: x.update(description="nur Text")),
    "feld": _aend(_r39, lambda x: x.update(foo=1)),
    "zone": _aend(_r39, lambda x: _rs(x)[0].update(targetType=_pz)),
    "kadenz": _aend(_r39, lambda x: _rs(x)[1]["workoutSteps"][0].update(secondaryTargetValueTwo=400.0)),
    "stil_rad": _aend(_r39, lambda x: _rs(x)[0].update(strokeType={"strokeTypeId": 6, "strokeTypeKey": "free"})),
    "strecke": _aend(_s39, lambda x: _rs(x)[0].update(endConditionValue=30)),
    "stil": _aend(_s39, lambda x: _rs(x)[0].update(strokeType={"strokeTypeId": 9, "strokeTypeKey": "x"})),
    "geraet": _aend(_s39, lambda x: _rs(x)[1]["workoutSteps"][0].update(equipmentType={"equipmentTypeId": 9, "equipmentTypeKey": "x"})),
    "pool": _aend(_s39, lambda x: x.update(poolLength=33)),
    "pool_rad": _aend(_r39, lambda x: x.update(poolLength=25)),
}
check("Kopie aus der Bibliothek: strenge Prüfung – Kennung fehlt, unbekanntes Feld, Ziel power.zone, Kadenz ausser Bereich, Stil beim Rad, Strecke nicht in 25 m, Stil/Hilfsmittel unbekannt, Bahnlänge falsch",
      all(v for v in _f.values()) and "Kennung" in _f["kennung"] and "unbekannten" in _f["feld"] and _f["zone"] == "Ziel ungültig" and "Kadenz" in _f["kadenz"]
      and "nur beim Schwimmen" in _f["stil_rad"] and "Abschluss" in _f["strecke"] and "Stil" in _f["stil"] and "Hilfsmittel" in _f["geraet"]
      and "Bahnlänge" in _f["pool"] and "Bahnlänge" in _f["pool_rad"], str(_f))
_bu = {"uid": "u-9", "quelle": "bibliothek", "titel": "Test", "sport": "rad", "wid": 4711, "fassung": "bib-4711", "ersatz": {"fassung": "0123abcd", "workout": _r39}}
_ba = {"id": "gs-2026-03-05", "date": "2026-03-05", "modus": "senden", "erstellt": "2026-03-04T10:00:00+01:00", "einheiten": [_bu], "ohne": []}
check("Auftrag: Bibliothek darf eine Kopie («ersatz») tragen; ungültige Kopie oder unbekannte Felder werden abgelehnt, ohne Kopie wie bisher",
      GS.pruefen(_ba) is None and GS.pruefen(dict(_ba, einheiten=[{k: v for k, v in _bu.items() if k != "ersatz"}])) is None
      and "Kopie" in (GS.pruefen(dict(_ba, einheiten=[dict(_bu, ersatz={"fassung": "x", "workout": dict(_r39, description="kein Tag")})])) or "")
      and "Ersatz" in (GS.pruefen(dict(_ba, einheiten=[dict(_bu, ersatz={"fassung": "x", "workout": _r39, "mehr": 1})])) or ""), str(GS.pruefen(_ba)))
_P39 = GS.plan({"garmin_auftraege": [dict(_ba, status="offen")], "plan_garmin": []}, _jz("2026-03-04T23:10"))
_a39 = _P39["aktionen"][0] if _P39["aktionen"] else {}
check("Plan: Aktion «einplanen» für die Bibliothek trägt die Kopie mit (Ersatz), ohne Kopie keine",
      _a39.get("art") == "einplanen" and _a39.get("wid") == 4711 and _a39.get("ersatz", {}).get("workout") == _r39
      and "ersatz" not in GS.plan({"garmin_auftraege": [dict(_ba, status="offen", einheiten=[{k: v for k, v in _bu.items() if k != "ersatz"}])], "plan_garmin": []}, _jz("2026-03-04T23:10"))["aktionen"][0], str(_a39)[:200])
_t39 = tempfile.mkdtemp()
json.dump({"garmin_auftraege": [dict(_ba, status="offen")], "plan_garmin": []}, open(os.path.join(_t39, "d.json"), "w"))
_x1 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "plan", os.path.join(_t39, "d.json"), "--jetzt", "2026-03-04T23:10"], capture_output=True, text=True)
open(os.path.join(_t39, "p.json"), "w").write(_x1.stdout)
_ist = _cp39.deepcopy(_r39)
json.dump(_ist, open(os.path.join(_t39, "r.json"), "w"))
_x2 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "rueck", os.path.join(_t39, "p.json"), "1", os.path.join(_t39, "r.json")], capture_output=True, text=True)
_ist["workoutSegments"][0]["workoutSteps"][0]["endConditionValue"] = 900
json.dump(_ist, open(os.path.join(_t39, "r2.json"), "w"))
_x2b = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "rueck", os.path.join(_t39, "p.json"), "1", os.path.join(_t39, "r2.json")], capture_output=True, text=True)
json.dump({"garmin_ergebnis": [{"nr": 1, "ok": True, "workout_id": 7001, "scheduled_id": 9001, "vorhanden": False, "ersatz": True}]}, open(os.path.join(_t39, "e.json"), "w"))
_x3 = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "garmin_senden.py"), "eintragen", os.path.join(_t39, "d.json"), os.path.join(_t39, "p.json"), os.path.join(_t39, "e.json")], capture_output=True, text=True)
_d39 = json.load(open(os.path.join(_t39, "d.json")))
_g39 = _d39["plan_garmin"][0] if _d39.get("plan_garmin") else {}
check("Kopie: Rücklese «gleich» bzw. «abweichend», Eintragen vermerkt die neue Workout-ID, den Namen und «ersatz» (nicht «vorhanden»); wid bleibt",
      _x1.returncode == 0 and _x2.returncode == 0 and "RÜCKLESEN: gleich" in _x2.stdout and _x2b.returncode == 1 and "abweichend" in _x2b.stdout
      and _x3.returncode == 0 and _g39.get("workout_id") == 7001 and _g39.get("wid") == 4711 and _g39.get("ersatz") is True and _g39.get("vorhanden") is False
      and _g39.get("name") == "Test-Intervalle" and _d39["garmin_auftraege"][0]["status"] == "erledigt", _x1.stderr + _x2.stdout + _x3.stdout + str(_g39))
_P39b = GS.plan({"garmin_auftraege": [dict(_ba, status="offen", einheiten=[])], "plan_garmin": [dict(_g39, entfernt=None)]}, _jz("2026-03-04T23:10"))
_P39c = GS.plan({"garmin_auftraege": [dict(_ba, status="offen", einheiten=[])], "plan_garmin": [dict(_g39, ersatz=None, workout_id=None, scheduled_id=9001)]}, _jz("2026-03-04T23:10"))
_aus = [a for a in _P39b["aktionen"] if a["art"] == "austragen"]
check("Austragen: eine eigene Kopie wird gelöscht (loeschen), ein eingeplantes Enduco-Workout nie",
      _aus and _aus[0]["loeschen"] is True and _aus[0]["workout_id"] == 7001 and not any(a.get("loeschen") for a in _P39c["aktionen"] if a["art"] == "austragen"), str(_P39b["aktionen"])[:300])
# Schwimm-Workouts mit Schritten, aber ohne Bahnlänge, werden höchstens dreimal nachgeholt
_ow = _bw("501", "Schwimmen A", "2026-06-01", "x", sport="schwimm")
_ow2 = _bw("502", "Schwimmen B", "2026-06-02", "y", sport="schwimm")
_ow2["versionen"][0]["pool_m"] = 25
_ow3 = _bw("503", "Schwimmen C", "2026-06-03", "z", sport="schwimm")
_ow3["pool_versuche"] = 3
_ow4 = _bw("504", "Lauf", "2026-06-04", "w")
check("Bibliothek: «offen» holt Schwimm-Workouts ohne Bahnlänge nach (nicht mit Bahnlänge, nicht nach drei Versuchen, nicht Lauf/Rad)",
      _BI.offen(_bd([_ow, _ow2, _ow3, _ow4]))["wids"] == [501], str(_BI.offen(_bd([_ow, _ow2, _ow3, _ow4]))))
_dn = _bd([_ow])
_BI.einspielen(_dn, {"enduco_schritte": [{"wid": 501, "titel": "Schwimmen A", "sport": "swimming", "steps": [{"type": "interval"}]}]}, "2026-12-04")
_BI.einspielen(_dn, {"enduco_schritte": [{"wid": 501, "titel": "Schwimmen A", "sport": "swimming", "steps": [{"type": "interval"}]}]}, "2026-12-05")
_wn = _dn["enduco_bib"]["workouts"]["501"]
check("Bibliothek: ohne Bahnlänge im Nachholen zählt «pool_versuche»; mit Bahnlänge wird sie ergänzt und das Workout ist nicht mehr offen",
      _wn.get("pool_versuche") == 2 and _BI.offen(_dn)["wids"] == [501], str(_wn))
_BI.einspielen(_dn, {"enduco_schritte": [{"wid": 501, "titel": "Schwimmen A", "sport": "swimming", "steps": [{"type": "interval"}], "pool_m": 25.0}]}, "2026-12-06")
check("Bibliothek: Bahnlänge nachgetragen → nicht mehr offen", _wn["versionen"][-1].get("pool_m") == 25.0 and _BI.offen(_dn)["wids"] == [], str(_wn))

# --- V9.64.0 Stufentests automatisch (tests-automatisch-1.0): Pause mit Taste im Lauf-Stufentest ------------------------------------------
_lauf = {"workoutName": "Stufentest", "description": "Ironman Notebook · Mein Plan. [IN t-1 0123456789abcdef]", "sportType": {"sportTypeId": 1, "sportTypeKey": "running"},
         "workoutSegments": [{"segmentOrder": 1, "sportType": {"sportTypeId": 1, "sportTypeKey": "running"}, "workoutSteps": [
             {"type": "ExecutableStepDTO", "stepOrder": 1, "stepType": {"stepTypeId": 3, "stepTypeKey": "interval"}, "description": "Stufe 1",
              "endCondition": {"conditionTypeId": 2, "conditionTypeKey": "time"}, "endConditionValue": 270.0,
              "targetType": {"workoutTargetTypeId": 6, "workoutTargetTypeKey": "pace.zone"}, "targetValueOne": 2.8, "targetValueTwo": 2.92},
             {"type": "ExecutableStepDTO", "stepOrder": 2, "stepType": {"stepTypeId": 4, "stepTypeKey": "recovery"}, "description": "Laktat messen",
              "endCondition": {"conditionTypeId": 1, "conditionTypeKey": "lap.button"}, "targetType": {"workoutTargetTypeId": 1, "workoutTargetTypeKey": "no.target"}}]}]}
_rad = copy.deepcopy(_lauf); _rad["sportType"] = _rad["workoutSegments"][0]["sportType"] = {"sportTypeId": 2, "sportTypeKey": "cycling"}
_mitwert = copy.deepcopy(_lauf); _mitwert["workoutSegments"][0]["workoutSteps"][1]["endConditionValue"] = 90.0
_stufe = copy.deepcopy(_lauf); _stufe["workoutSegments"][0]["workoutSteps"][0]["endCondition"] = {"conditionTypeId": 1, "conditionTypeKey": "lap.button"}; del _stufe["workoutSegments"][0]["workoutSteps"][0]["endConditionValue"]
_ist = copy.deepcopy(_lauf); _ist["workoutSegments"][0]["workoutSteps"][1]["endConditionValue"] = None
_zeit = copy.deepcopy(_lauf); _zeit["workoutSegments"][0]["workoutSteps"][1]["endCondition"] = {"conditionTypeId": 2, "conditionTypeKey": "time"}; _zeit["workoutSegments"][0]["workoutSteps"][1]["endConditionValue"] = 120.0
check("V9.64.0 Prüfung: Pause mit Lap-Taste nur beim Laufen, nur als «recovery», ohne Dauer und ohne Ziel",
      _GS38.workout_pruefen(_lauf) is None and _GS38.workout_pruefen(_rad) and _GS38.workout_pruefen(_mitwert) and _GS38.workout_pruefen(_stufe),
      str((_GS38.workout_pruefen(_lauf), _GS38.workout_pruefen(_rad))))
check("V9.64.0 Rücklese: Pause mit Taste gleich mit leerem Wert, andere Art oder anderes Ende fällt auf",
      _GS38.rueck(_lauf, _ist) == [] and _GS38.rueck(_lauf, _lauf) == [] and _GS38.rueck(_lauf, _zeit), str(_GS38.rueck(_lauf, _zeit)))

# V9.90.0 trainingslager-1.0: pe-lager wie V75.pruefen (von, bis als Datum, 3–28 Tage, Umfang 110–160 in 5er-Schritten; beide None = kein Lager) – erfundene Werte
_LG_FAELLE = [{"id": "pe-lager", "von": "2027-02-13", "bis": "2027-02-28", "umfang": 130}, {"id": "pe-lager", "von": "2027-02-13", "bis": "2027-02-28"},
              {"id": "pe-lager", "von": None, "bis": None}, {"id": "pe-lager", "von": "2027-02-13", "bis": None}, {"id": "pe-lager", "von": "2027-02-13", "bis": "2027-02-14"},
              {"id": "pe-lager", "von": "2027-02-13", "bis": "2027-02-15", "umfang": 110}, {"id": "pe-lager", "von": "2027-02-01", "bis": "2027-02-28", "umfang": 130},
              {"id": "pe-lager", "von": "2027-02-01", "bis": "2027-03-01", "umfang": 130}, {"id": "pe-lager", "von": "2027-02-13", "bis": "2027-02-20", "umfang": 105},
              {"id": "pe-lager", "von": "2027-02-13", "bis": "2027-02-20", "umfang": 165}, {"id": "pe-lager", "von": "2027-02-13", "bis": "2027-02-20", "umfang": 133},
              {"id": "pe-lager", "von": "2027-02-13", "bis": "2027-02-20", "umfang": "130"}, {"id": "pe-lager", "von": "2027-02-30", "bis": "2027-03-05", "umfang": 130},
              {"id": "pe-lager", "von": "2027-03-05", "bis": "2027-03-01", "umfang": 130}, {"id": "pe-lager", "von": "2027-02-13", "bis": "2027-02-20", "umfang": 160.0},
              {"id": "pe-lager", "von": "2027-02-13", "bis": "2027-02-20", "umfang": True},
              # V9.92.0 trainingslager-1.1: Liste
              {"id": "pe-lager", "liste": []}, {"id": "pe-lager", "liste": [{"von": "2027-02-13", "bis": "2027-02-20", "umfang": 130}, {"von": "2027-04-03", "bis": "2027-04-09"}]},
              {"id": "pe-lager", "liste": [{"von": "2027-02-13", "bis": "2027-02-20"}, {"von": "2027-02-20", "bis": "2027-02-25"}]},
              {"id": "pe-lager", "liste": [{"von": "2027-04-03", "bis": "2027-04-09"}, {"von": "2027-02-13", "bis": "2027-02-20"}]},
              {"id": "pe-lager", "liste": [{"von": "2027-02-13", "bis": None}]}, {"id": "pe-lager", "liste": [{"von": "2027-02-13", "bis": "2027-02-14"}]},
              {"id": "pe-lager", "liste": {}}, {"id": "pe-lager", "liste": [{"von": "2027-%02d-01" % m, "bis": "2027-%02d-05" % m} for m in range(1, 8)]},
              {"id": "pe-lager", "liste": [None]}, {"id": "pe-lager", "liste": [{"von": "2027-02-13", "bis": "2027-02-20", "umfang": 200}]}]
_rlg = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V75.pruefen(e))));",
                       json.dumps(_LG_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_lg_js = json.loads(_rlg.stdout or "[]")
_lg_py = [merge_daily.planeinstellung_pruefen(e) for e in _LG_FAELLE]
check("Trainingslager (pe-lager): Python prüft wie die Seite (V75.pruefen) – gleiche Entscheide in allen Fällen",
      len(_lg_js) == len(_LG_FAELLE) and [x is None for x in _lg_js] == [x is None for x in _lg_py], _rlg.stderr + str(list(zip(_lg_js, _lg_py))))
# V9.99.21 urlaub-1.0: pe-urlaub wie V75.pruefen (Liste von, bis, Notiz; höchstens 12 Einträge, 60 Tage je Urlaub, keine Überschneidung) – erfundene Werte
_UR_FAELLE = [{"id": "pe-urlaub", "liste": []}, {"id": "pe-urlaub", "liste": [{"von": "2027-02-13", "bis": "2027-02-20"}]},
              {"id": "pe-urlaub", "liste": [{"von": "2027-02-13", "bis": "2027-02-13", "notiz": "Testnotiz"}]},
              {"id": "pe-urlaub", "liste": [{"von": "2027-02-13", "bis": "2027-02-20", "notiz": None}, {"von": "2027-04-03", "bis": "2027-04-09"}]},
              {"id": "pe-urlaub", "liste": [{"von": "2027-04-03", "bis": "2027-04-09"}, {"von": "2027-02-13", "bis": "2027-02-20"}]},
              {"id": "pe-urlaub", "liste": [{"von": "2027-02-13", "bis": "2027-02-20"}, {"von": "2027-02-20", "bis": "2027-02-25"}]},
              {"id": "pe-urlaub", "liste": [{"von": "2027-02-13", "bis": "2027-02-12"}]}, {"id": "pe-urlaub", "liste": [{"von": "2027-02-13", "bis": None}]},
              {"id": "pe-urlaub", "liste": [{"von": "2027-02-30", "bis": "2027-03-02"}]}, {"id": "pe-urlaub", "liste": [{"von": 20270213, "bis": 20270220}]},
              {"id": "pe-urlaub", "liste": [{"von": "2027-01-01", "bis": "2027-03-02"}]}, {"id": "pe-urlaub", "liste": [{"von": "2027-01-01", "bis": "2027-03-01"}]},
              {"id": "pe-urlaub", "liste": [{"von": "2027-02-13", "bis": "2027-02-20", "notiz": "x" * 200}]}, {"id": "pe-urlaub", "liste": [{"von": "2027-02-13", "bis": "2027-02-20", "notiz": "x" * 201}]},
              {"id": "pe-urlaub", "liste": [{"von": "2027-02-13", "bis": "2027-02-20", "notiz": 5}]}, {"id": "pe-urlaub", "liste": [None]}, {"id": "pe-urlaub", "liste": {}},
              {"id": "pe-urlaub"}, {"id": "pe-urlaub", "liste": [{"von": "2027-%02d-01" % m, "bis": "2027-%02d-05" % m} for m in range(1, 13)]},
              {"id": "pe-urlaub", "liste": [{"von": "2027-%02d-01" % m, "bis": "2027-%02d-05" % m} for m in range(1, 13)] + [{"von": "2028-01-01", "bis": "2028-01-05"}]}]
_rur = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V75.pruefen(e))));",
                       json.dumps(_UR_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_ur_js = json.loads(_rur.stdout or "[]")
_ur_py = [merge_daily.planeinstellung_pruefen(e) for e in _UR_FAELLE]
check("Urlaub (pe-urlaub): Python prüft wie die Seite (V75.pruefen) – gleiche Entscheide in allen Fällen",
      len(_ur_js) == len(_UR_FAELLE) and [x is None for x in _ur_js] == [x is None for x in _ur_py], _rur.stderr + str(list(zip(_ur_js, _ur_py))))
check("Urlaub (pe-urlaub): gültig sind Liste mit Datum von/bis (bis nicht vor von, höchstens 60 Tage), Notiz bis 200 Zeichen, keine Überschneidung, höchstens 12 Einträge",
      [x is None for x in _ur_py] == [True, True, True, True, True, False, False, False, False, False, False, True, True, False, False, False, False, False, True, False], str(_ur_py))
# V9.99.1 status-1.0: pe-status wie V75.pruefen (Art aktiv/krank/verletzt/pause; Datum «ab» ausser bei aktiv) – erfundene Werte
_ST_FAELLE = [{"id": "pe-status", "art": "aktiv"}, {"id": "pe-status", "art": "krank", "ab": "2026-12-09"}, {"id": "pe-status", "art": "verletzt", "ab": "2026-12-09"},
              {"id": "pe-status", "art": "pause", "ab": "2026-12-09"}, {"id": "pe-status", "art": "krank"}, {"id": "pe-status", "art": "krank", "ab": None},
              {"id": "pe-status", "art": "krank", "ab": "2026-13-40"}, {"id": "pe-status", "art": "krank", "ab": "2026-02-30"}, {"id": "pe-status", "art": "gesund", "ab": "2026-12-09"},
              {"id": "pe-status"}, {"id": "pe-status", "art": None}, {"id": "pe-status", "art": "aktiv", "ab": "2026-12-09"}, {"id": "pe-status", "art": "krank", "ab": 20261209},
              # V9.99.25 krank-rueckkehr-1.0: letzte Krankheit (von … bis) nur bei «aktiv»
              {"id": "pe-status", "art": "aktiv", "krank": {"von": "2026-12-07", "bis": "2026-12-14"}}, {"id": "pe-status", "art": "aktiv", "krank": {"von": "2026-12-07", "bis": "2026-12-07"}},
              {"id": "pe-status", "art": "aktiv", "krank": {"von": "2026-12-14", "bis": "2026-12-07"}}, {"id": "pe-status", "art": "aktiv", "krank": {"von": "2026-12-07"}},
              {"id": "pe-status", "art": "aktiv", "krank": {"von": "2026-12-07", "bis": "2026-02-30"}}, {"id": "pe-status", "art": "aktiv", "krank": "ja"},
              {"id": "pe-status", "art": "aktiv", "krank": [1, 2]}, {"id": "pe-status", "art": "krank", "ab": "2026-12-09", "krank": {"von": "2026-12-07", "bis": "2026-12-08"}},
              {"id": "pe-status", "art": "aktiv", "krank": {"von": "2026-01-01", "bis": "2026-04-30"}}, {"id": "pe-status", "art": "aktiv", "krank": {"von": "2026-01-01", "bis": "2026-05-02"}},
              {"id": "pe-status", "art": "aktiv", "krank": None},
              # V9.99.77 pause-rueckkehr-1.0: Grund der Rückkehr (krank, verletzt, pause); anderes ist ungültig
              {"id": "pe-status", "art": "aktiv", "krank": {"von": "2026-12-01", "bis": "2026-12-10", "grund": "verletzt"}}, {"id": "pe-status", "art": "aktiv", "krank": {"von": "2026-12-01", "bis": "2026-12-10", "grund": "pause"}},
              {"id": "pe-status", "art": "aktiv", "krank": {"von": "2026-12-01", "bis": "2026-12-10", "grund": "krank"}}, {"id": "pe-status", "art": "aktiv", "krank": {"von": "2026-12-01", "bis": "2026-12-10", "grund": "urlaub"}}]
_rst = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V75.pruefen(e))));",
                       json.dumps(_ST_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_st_js = json.loads(_rst.stdout or "[]")
_st_py = [merge_daily.planeinstellung_pruefen(e) for e in _ST_FAELLE]
check("Status (pe-status): Python prüft wie die Seite (V75.pruefen) – gleiche Entscheide in allen Fällen",
      len(_st_js) == len(_ST_FAELLE) and [x is None for x in _st_js] == [x is None for x in _st_py], _rst.stderr + str(list(zip(_st_js, _st_py))))
check("Status (pe-status): gültig sind Aktiv (ohne Datum) und Krank, Verletzt, Pause mit Datum", [x is None for x in _st_py[:6]] == [True, True, True, True, False, False] and all(x is not None for x in _st_py[6:11]))
check("Status (pe-status): Krankheit (von … bis) gilt nur bei Aktiv, mit Datum, bis nicht vor von, höchstens 120 Tage",
      [x is None for x in _st_py[13:]] == [True, True, False, False, False, False, False, False, True, False, True, True, True, True, False], str(_st_py[13:]))
# V9.99.122 status-sport-1.0: bei «Verletzt» die Sportarten, die noch gehen – Seite und Python prüfen gleich (erfundene Fälle)
_SS = {"id": "pe-status", "art": "verletzt", "ab": "2026-12-21"}
_SS_FAELLE = [dict(_SS, sport=["schwimm"]), dict(_SS, sport=["schwimm", "rad", "lauf"]), dict(_SS), dict(_SS, sport=None), dict(_SS, sport=[]), dict(_SS, sport=["schwimm", "schwimm"]),
              dict(_SS, sport=["kraft"]), dict(_SS, sport="rad"), dict(_SS, sport=["rad", "lauf", "schwimm", "rad"]), dict(_SS, art="krank", sport=["rad"]), dict(_SS, art="pause", sport=["lauf"]),
              {"id": "pe-status", "art": "aktiv", "sport": ["rad"]}]
_rss = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V75.pruefen(e))));",
                       json.dumps(_SS_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_ss_js = json.loads(_rss.stdout or "[]")
_ss_py = [merge_daily.planeinstellung_pruefen(e) for e in _SS_FAELLE]
check("Status mit Sportarten (status-sport-1.0): Python prüft wie die Seite – gleiche Entscheide in allen Fällen",
      len(_ss_js) == len(_SS_FAELLE) and [x is None for x in _ss_js] == [x is None for x in _ss_py], _rss.stderr + str(list(zip(_ss_js, _ss_py))))
check("Status mit Sportarten: gültig nur bei «Verletzt» (Schwimmen, Rad, Laufen, nicht leer, ohne Doppelte); ohne Angabe wie bisher",
      [x is None for x in _ss_py] == [True, True, True, True, False, False, False, False, False, False, False, False], str(_ss_py))
check("Trainingslager (pe-lager): gültig nur mit Datum, 3–28 Tage, Umfang 110–160 in 5er-Schritten (oder ohne Umfang); beide leer = kein Lager",
      [x is None for x in _lg_py] == [True, True, True, False, False, True, True, False, False, False, False, False, False, False, True, False] + [True, True, False, True, False, False, False, False, False, False], str(_lg_py))

# V9.90.2 rennen-1.0: pe-rennen wie V75.pruefen (Rennliste je Sportart) – erfundene Rennen
_R0 = {"rid": "r1", "name": "Testlauf", "short": "Testlauf", "date": "2027-05-01", "prio": "B", "sport": "lauf", "km": 21.1}
_R_FAELLE = [{"id": "pe-rennen", "liste": []}, {"id": "pe-rennen", "liste": [_R0]},
             {"id": "pe-rennen", "liste": [dict(_R0, sport="trail", km=50, hm=3000, ziel_s=21600)]},
             {"id": "pe-rennen", "liste": [dict(_R0, sport="rad", km=120, hm=None)]},
             {"id": "pe-rennen", "liste": [dict(_R0, sport="mtb", km=60, hm=1800, ziel_s=14400.0)]},
             {"id": "pe-rennen", "liste": [dict(_R0, sport="ski", hm=1200, km=None)]}, {"id": "pe-rennen", "liste": [dict(_R0, sport="ski", hm=20)]},
             {"id": "pe-rennen", "liste": [dict(_R0, sport="schwimm", schwimm_m=3800)]}, {"id": "pe-rennen", "liste": [dict(_R0, sport="schwimm")]},
             {"id": "pe-rennen", "liste": [dict(_R0, sport="triathlon", klasse="halb", schwimm_m=1900, rad_km=90, rad_hm=900, lauf_km=21.1, lauf_hm=None, ziel_s=18317)]},
             {"id": "pe-rennen", "liste": [dict(_R0, sport="triathlon", klasse="mega", schwimm_m=1900, rad_km=90, lauf_km=21.1)]},
             {"id": "pe-rennen", "liste": [dict(_R0, sport="triathlon", schwimm_m=1900, rad_km=90)]},
             {"id": "pe-rennen", "liste": [dict(_R0, km=0.2)]}, {"id": "pe-rennen", "liste": [dict(_R0, km=True)]}, {"id": "pe-rennen", "liste": [dict(_R0, hm=-1)]},
             {"id": "pe-rennen", "liste": [dict(_R0, ziel_s=30)]}, {"id": "pe-rennen", "liste": [dict(_R0, ziel_s=3600.5)]}, {"id": "pe-rennen", "liste": [dict(_R0, ziel_s="3600")]},
             {"id": "pe-rennen", "liste": [dict(_R0, prio="D")]}, {"id": "pe-rennen", "liste": [dict(_R0, sport="golf")]}, {"id": "pe-rennen", "liste": [dict(_R0, date="2027-02-30")]},
             {"id": "pe-rennen", "liste": [dict(_R0, name="  ")]}, {"id": "pe-rennen", "liste": [dict(_R0, short="x" * 21)]}, {"id": "pe-rennen", "liste": [dict(_R0, rid="Gross")]},
             {"id": "pe-rennen", "liste": [_R0, dict(_R0, name="Zweiter")]}, {"id": "pe-rennen", "liste": [{"rid": "c-2027-04-24", "weg": True}]},
             {"id": "pe-rennen", "liste": [{"rid": "r1", "weg": True}]}, {"id": "pe-rennen", "liste": "keine"}, {"id": "pe-rennen"},
             {"id": "pe-rennen", "liste": [dict(_R0, rid="r%d" % i) for i in range(21)]}, {"id": "pe-rennen", "liste": [dict(_R0, rid="r%d" % i) for i in range(20)]}]
_rr = subprocess.run(["node", "-e", "const V75 = require('./js/v75.js'); const F = JSON.parse(process.argv[1]); console.log(JSON.stringify(F.map((e) => V75.pruefen(e))));",
                      json.dumps(_R_FAELLE)], cwd=ROOT, capture_output=True, text=True)
_rn_js = json.loads(_rr.stdout or "[]")
_rn_py = [merge_daily.planeinstellung_pruefen(e) for e in _R_FAELLE]
check("Rennen (pe-rennen): Python prüft wie die Seite (V75.pruefen) – gleiche Entscheide in allen Fällen",
      len(_rn_js) == len(_R_FAELLE) and [x is None for x in _rn_js] == [x is None for x in _rn_py], _rr.stderr + str(list(zip(_rn_js, _rn_py))))
check("Rennen (pe-rennen): gültig sind Liste, Lauf, Trail, Rad, MTB, Skitour, Schwimmen, Triathlon, ausblenden; Fehler bei falscher Strecke, Zielzeit, Priorität, Sportart, Datum, Name, Kennung",
      [x is None for x in _rn_py] == [True, True, True, True, True, True, False, True, False, True, False, False, False, False, False, False, False, False, False, False, False, False, False,
                                      False, False, True, False, False, False, False, True], str(_rn_py))

# ---------- last-2.2 (V9.99.97): Last nach Puls ab Ruhepuls – Python (tools/last.py) und Seite (V66.pulsAnteil) rechnen gleich ----------
_cfgR = {"lthr": {"default": 170, "lauf": 170}, "last_puls": {"modus": "reserve", "ruhe": 50}}
_cfgO = {"lthr": {"default": 170, "lauf": 170}}
_gitter = [(hr, lt, ru) for hr in (41, 53, 77, 97, 123, 147, 167, 183, 197, 219) for lt in (150, 170, 185) for ru in (None, 38, 50, 60)]
_pyw = [LAST.puls_anteil(hr, lt, {"lthr": {"default": lt}, **({"last_puls": {"modus": "reserve", "ruhe": ru}} if ru is not None else {})}) for hr, lt, ru in _gitter]
_jsr = subprocess.run(["node", "-e", "const V66 = require('./js/v66.js'); const G = JSON.parse(process.argv[1]); console.log(JSON.stringify(G.map(([hr, lt, ru]) => V66.pulsAnteil(hr, lt, ru))))", json.dumps(_gitter)], cwd=ROOT, capture_output=True, text=True)
_jsw = json.loads(_jsr.stdout or "[]")
check("Last nach Puls (last-2.2): Python (tools/last.py) und Seite (V66.pulsAnteil) geben auf 120 Punkten dieselben Pulsanteile",
      len(_jsw) == len(_pyw) and all(abs(x - y) < 1e-12 for x, y in zip(_pyw, _jsw)), _jsr.stderr + str(list(zip(_gitter, _pyw, _jsw))[:3]))
_a22 = {"id": "l1", "sport": "lauf", "date": "2026-11-05", "dur": 3600, "hr": 128, "tss": 57}
_a23 = {"id": "g1", "sport": "lauf", "date": "2026-11-05", "dur": 3600, "hr": 128, "tss": 80}      # von Garmin geliefert (nicht nach der Pulsformel)
_a24 = {"id": "k1", "sport": "kraft", "date": "2026-11-05", "dur": 3600, "hr": 100, "tss": 40}
_D22 = {"activities": [dict(_a22), dict(_a23), dict(_a24)], "config": dict(_cfgR, last_ref={"rad": [{"ab": "2026-01-01", "lt2_w": 250}]})}
LAST.alle(_D22)
check("Last nach Puls (last-2.2): mit Schalter 57 → 42, geliefertes tss und Kraft bleiben, tss wird nie überschrieben; ohne Schalter 57 bleibt 57",
      [a["tl2"] for a in _D22["activities"]] == [42, 80, 40] and [a["tss"] for a in _D22["activities"]] == [57, 80, 40]
      and LAST.tl2_und_art(_a22, _cfgO)[0] == 57 and LAST.puls_ruhe({"last_puls": {"modus": "reserve", "ruhe": 10}}) is None and LAST.puls_ruhe({"last_puls": {"modus": "aus", "ruhe": 50}}) is None, str(_D22["activities"]))

# ---------- last-folgt-zonen-1.0 (V9.99.151): nach einem neuen Stufentest rechnet die Last mit den bestätigten Schwellen, sobald der Schalter an ist ----------
def _zon(zid, ab, sp, test, lt2, bis=None, status="aktiv"):
    return {"id": zid, "status": status, "gueltig_ab": ab, "gueltig_bis": bis, "freigabe": {"datum": ab}, "methodik": {"je_sportart": {sp: {"test": test, "datum": ab, "lt2": lt2}}}}
def _d25(folgt=True):
    return {"zonen": [_zon("z3", "2027-02-20", "rad", "t-rad-2", {"x": 262.4, "hf": 163, "methoden": ["dickhuth"]}), _zon("z1", "2027-01-05", "rad", "t-rad-1", {"x": 251.0, "hf": 160}, "2027-02-01", "ersetzt"),
                      _zon("z2", "2027-02-01", "lauf", "t-lauf", {"x": 14.1, "hf": 173.6}, "2027-02-20", "ersetzt"), _zon("z4", "2027-02-25", "rad", "t-rad-3", {"x": 300, "hf": 170}, None, "vorschlag")],
            "lactate": [{"id": "t-rad-2", "activity": "r9"}],
            "config": {"lthr": {"default": 170, "rad": 170, "lauf": 180}, "last_ref": dict({"v": "last-2.1", "rad": [{"ab": "2026-04-20", "lt2_w": 251, "test": "t-rad-1", "system": "rolle"}]}, **({"folgt_zonen": True} if folgt else {}))},
            "activities": [{"id": "r1", "sport": "rad", "indoor": True, "date": "2027-02-10", "dur": 3600, "np": 200, "tss": 50}, {"id": "r2", "sport": "rad", "indoor": True, "date": "2027-02-21", "dur": 3600, "np": 200, "tss": 50},
                           {"id": "r3", "sport": "rad", "date": "2027-02-21", "dur": 3600, "np": 200, "hr": 140, "tss": 50}, {"id": "l1", "sport": "lauf", "date": "2027-01-31", "dur": 3600, "hr": 150, "tss": 69},
                           {"id": "l2", "sport": "lauf", "date": "2027-02-02", "dur": 3600, "hr": 150, "tss": 69}, {"id": "l3", "sport": "lauf", "date": "2027-02-03", "dur": 3600, "hr": 150, "tss": 88}, {"id": "r9", "sport": "rad", "indoor": True, "date": "2027-02-20", "dur": 3600, "np": 220, "tss": 60}]}
_D25, _D26 = _d25(), _d25(False)
LAST.alle(_D25); LAST.alle(_D26)
_w25, _w26 = [{a["id"]: a["tl2"] for a in d["activities"]} for d in (_D25, _D26)]
_rf = _D25["config"]["last_ref"]
check("Last folgt den Zonen: neue LT2 der Rolle ab dem Tag der Zonen, Fahrten davor bleiben; schon hinterlegter Test und nicht bestätigte Zonen kommen nicht dazu",
      [(r["ab"], r["lt2_w"], r["test"], r["system"]) for r in _rf["rad"]] == [("2026-04-20", 251, "t-rad-1", "rolle"), ("2027-02-20", 262, "t-rad-2", "rolle")]
      and _w25["r1"] == round((200 / 251) ** 2 * 100) and _w25["r2"] == round((200 / 262) ** 2 * 100) and _w25["r9"] == round((220 / 262) ** 2 * 100), str((_rf, _w25)))
check("Last folgt den Zonen: Laufen nach Puls mit dem neuen Schwellenpuls ab dem Tag der Zonen; geliefertes tss und Rad draussen bleiben, tss wird nie überschrieben",
      _rf.get("puls") == [{"ab": "2027-02-01", "sport": "lauf", "bpm": 174, "test": "t-lauf"}] and _w25["l1"] == 69 and _w25["l2"] == round((150 / 174) ** 2 * 100) and _w25["l3"] == 88
      and _w25["r3"] == round((140 / 170) ** 2 * 100) and [a["tss"] for a in _D25["activities"]] == [50, 50, 50, 69, 69, 88, 60], str((_rf.get("puls"), _w25)))
_vor = json.dumps(_D25, sort_keys=True); LAST.alle(_D25)
check("Last folgt den Zonen: nochmals rechnen ändert nichts; ohne Schalter bleibt alles wie bisher", json.dumps(_D25, sort_keys=True) == _vor and _w26["r2"] == round((200 / 251) ** 2 * 100) and _w26["l2"] == 69 and len(_D26["config"]["last_ref"]["rad"]) == 1 and "puls" not in _D26["config"]["last_ref"])
_jp = subprocess.run(["node", "-e", "const L = require('./js/v59-logik.js'), c = JSON.parse(process.argv[1]); console.log(JSON.stringify([L.schwellenpuls(c, 'lauf', '2027-01-31'), L.schwellenpuls(c, 'lauf', '2027-02-02'), L.schwellenpuls(c, 'rad', '2027-02-21'), L.schwellenpuls(c, 'ski', '2027-02-21'), L.schwellenpuls(null, 'lauf', '2027-02-21')]))", json.dumps(_D25["config"])], cwd=ROOT, capture_output=True, text=True)
check("Last folgt den Zonen: die Seite nimmt denselben Schwellenpuls je Datum wie das Werkzeug", json.loads(_jp.stdout or "[]") == [180, 174, 170, 170, None], _jp.stderr[:300] + _jp.stdout)

print(f"\n{'ALLE BESTANDEN' if not FAILS else str(len(FAILS)) + ' FEHLGESCHLAGEN'}")
sys.exit(1 if FAILS else 0)
