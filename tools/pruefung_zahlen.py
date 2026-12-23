"""Zahlen-Audit (V9.99.67, zahlen-audit-1.0): rechnet die Kennzahlen der Seite mit erfundenen Reihen UNABHÄNGIG nach und vergleicht sie mit der Seitenlogik.

Aufruf im Repository:  python3 -I tools/pruefung_zahlen.py [--viel]
- Referenz: hier neu geschrieben (andere Formulierung als im Seitencode: Fitness als Faltungssumme statt Rekursion, Wochen über Kalenderdaten, Histogramm über Intervallüberlappung …).
- Seitenlogik: `tools/pruefung_zahlen_seite.cjs` (Node, die reinen Module js/*.js) – mit TZ=Europe/Zurich, damit Zeitzonenfehler auffallen.
- Ausserdem die Python-Werkzeuge: Trainingslast (tools/merge_daily.tss_for, tools/last), Bestzeit über Distanz (tools/bestleistungen.best_for), Leistungskurve.
Alle Werte sind erfunden (keine echten Daten, kein Passwort). Abweichung grösser als die Rundung = Befund; Exit-Code 1 bei Abweichungen. «Hinweis»-Zeilen sind Befunde zur Konvention, keine Fehler."""
import datetime as dt
import json
import math
import os
import random
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

ERG = []          # (Name, Status, Detail)


def rnd_js(x):
    """Math.round wie JavaScript (halbe nach oben, auch bei negativen Zahlen)."""
    return math.floor(x + 0.5)


def melde(name, ok, detail="", hinweis=False):
    ERG.append((name, "Hinweis" if hinweis else ("ok" if ok else "ABWEICHUNG"), detail))


def nahe(a, b, tol=1e-9):
    return a is not None and b is not None and abs(a - b) <= tol * max(1.0, abs(a), abs(b))


# ------------------------------------------------------------------ Szenarien
def tage(von, bis):
    d = dt.date.fromisoformat(von)
    e = dt.date.fromisoformat(bis)
    while d <= e:
        yield d
        d += dt.timedelta(days=1)


def in_wochenstunden(a):
    """Referenz zu touren-zaehlen-1.0 (V9.99.145), eigenständig zur Seite: Wochenstunden = Schwimmen, Rad, Laufen und Touren – Skitour, Langlauf, Wandern; Piste, «Gehen», Kraft und alles andere nicht."""
    if a["sport"] in ("schwimm", "rad", "lauf"):
        return True
    typ = (a.get("typ") or "").lower()
    if a["sport"] == "ski":
        langlauf = any(w in typ for w in ("langl", "cross", "skat"))
        return langlauf or not any(w in typ for w in ("skifahren", "snowboard", "resort", "alpin"))
    return a["sport"] == "wandern" and typ != "gehen"


def baue_aktivitaeten():
    """Ein Jahr erfundenes Training mit Randfällen: Ruhetage, zwei und drei Einheiten an einem Tag, 3 Wochen Pause, Einheit ohne Last, Umstellungstage, Monats- und Jahresgrenze."""
    r = random.Random(20261213)
    acts, n = [], 0
    pause = (dt.date(2026, 7, 1), dt.date(2026, 7, 21))
    vorlage = {1: [("schwimm", 2700, 40)], 2: [("lauf", 3000, 55)], 3: [("rad", 5400, 80)], 4: [], 5: [("lauf", 2400, 45), ("schwimm", 1800, 28)], 6: [("rad", 12600, 190)], 0: [("lauf", 5400, 85)]}
    for d in tage("2026-01-05", "2027-03-31"):
        if pause[0] <= d <= pause[1]:
            continue
        for sport, dur, tss in vorlage.get((d.weekday() + 1) % 7, []):
            n += 1
            f = r.uniform(0.8, 1.2)
            mv = int(dur * f * 0.97)
            acts.append({"id": f"s{n}", "date": d.isoformat(), "start": "07:00", "sport": sport, "dur": int(dur * f), "mv": mv, "tss": round(tss * f),
                         "km": round(dur * f / 360, 2), "hm": 0})
    # Randfälle
    def extra(datum, sport, dur, tss, mv=None, start="12:00", typ=None):
        nonlocal n
        n += 1
        acts.append({**({"typ": typ} if typ else {}), "id": f"x{n}", "date": datum, "start": start, "sport": sport, "dur": dur, "mv": dur if mv is None else mv, "tss": tss, "km": 10.0, "hm": 100})
    extra("2026-10-25", "rad", 7200, 90)                 # Umstellungstag Herbst (25 Stunden lang)
    extra("2026-10-25", "lauf", 3000, 50, start="17:30")
    extra("2026-10-26", "schwimm", 2400, 30)
    extra("2027-03-28", "rad", 9000, 120)                # Umstellungstag Frühling (23 Stunden)
    extra("2027-03-28", "lauf", 2400, 40, start="18:00")
    extra("2027-03-28", "schwimm", 1800, 25, start="20:00")   # drei Einheiten an einem Tag
    extra("2027-03-29", "lauf", 2700, 45)
    extra("2026-12-31", "lauf", 3600, 60)                # Jahresgrenze
    extra("2027-01-01", "rad", 3600, 55)
    extra("2026-11-30", "rad", 3600, 50)                 # Monatsgrenze
    extra("2026-12-01", "lauf", 3000, 48)
    extra("2026-08-09", "andere", 3000, 0, mv=2500)      # Einheit ohne Last
    for datum, sport, typ, dur, tss in (("2026-12-08", "ski", "Skitouren", 14400, 190), ("2026-12-10", "ski", "Langl. Freistil", 5400, 85), ("2026-12-12", "ski", "Skifahren", 9000, 60),
                                        ("2026-10-24", "wandern", "Wandern", 10800, 90), ("2026-10-26", "wandern", "Gehen", 3600, 15), ("2027-01-02", "ski", "Skitouren", 7200, 95)):
        extra(datum, sport, dur, tss, mv=dur - 600, start="09:00", typ=typ)      # Touren zählen in die Wochenstunden, Piste und Gehen nicht
    extra("2026-09-14", "andere", 3600, 50, mv=3000)     # Krafttraining (zählt als Last)
    return sorted(acts, key=lambda a: (a["date"], a["start"]))


def tageslast(acts, sport=None):
    m = {}
    for a in acts:
        if sport and a["sport"] != sport:
            continue
        m[a["date"]] = m.get(a["date"], 0) + a["tss"]
    return m


# ------------------------------------------------------------------ Referenzen
def pmc_ref(last_je_tag, von, bis, tau_f=42.0, tau_e=7.0, exakt=False):
    """Faltungssumme statt Rekursion: x_n = Σ_k α (1−α)^k L_{n−k} (Start 0). exakt=True: α = 1 − exp(−1/τ) (Konvention TrainingPeaks)."""
    tage_ = [d.isoformat() for d in tage(von, bis)]
    L = [last_je_tag.get(d, 0) for d in tage_]
    af = (1 - math.exp(-1 / tau_f)) if exakt else 1 / tau_f
    ae = (1 - math.exp(-1 / tau_e)) if exakt else 1 / tau_e
    out = []
    for n, d in enumerate(tage_):
        ctl = sum(af * (1 - af) ** k * L[n - k] for k in range(n + 1))
        atl = sum(ae * (1 - ae) ** k * L[n - k] for k in range(n + 1))
        out.append({"date": d, "last": L[n], "ctl": ctl, "atl": atl})
    return out


def stufe_status(w):
    return None if w is None else "wenig" if w < 0.8 else "ueblich" if w < 1.3 else "hoch" if w < 1.5 else "sehr"


def stufe_form(f):
    return "verlust" if f > 25 else "erholt" if f > 5 else "erhaltung" if f > -10 else "produktiv" if f >= -30 else "ueberlastung"


def montag_von(iso):
    d = dt.date.fromisoformat(iso)
    return (d - dt.timedelta(days=d.weekday())).isoformat()


def ueberlappung(a0, a1, b0, b1):
    return max(0.0, min(a1, b1) - max(a0, b0))


def hist_ref(hh, lt1, lt2):
    z = [0.0, 0.0, 0.0]
    for i, sec in enumerate(hh):
        lo, hi = 60 + 5 * i, 65 + 5 * i
        z[0] += sec * ueberlappung(lo, hi, -1e9, lt1) / 5
        z[1] += sec * ueberlappung(lo, hi, lt1, lt2) / 5
        z[2] += sec * ueberlappung(lo, hi, lt2, 1e9) / 5
    return z


def zeit_ref(s):
    r = rnd_js(abs(s))
    vz = "−" if s < 0 and r else ""
    if r < 600:
        m, x = divmod(r, 60)
        return vz + (f"{m}m {x}s" if m and x else f"{m}m" if m else f"{x}s" if x else "0m")
    mm = rnd_js(r / 60)
    h, mi = divmod(mm, 60)
    return vz + (f"{h}h {mi}m" if h and mi else f"{h}h" if h else f"{mi}m")


def pace_ref(s):
    m = int(s // 60)
    x = rnd_js(s - m * 60)
    if x == 60:
        m, x = m + 1, 0
    return f"{m}:{x:02d}"


def bl_zeit_ref(s):
    s = rnd_js(s)
    h, rest = divmod(s, 3600)
    m, x = divmod(rest, 60)
    return f"{h}:{m:02d}:{x:02d}" if h else f"{m}:{x:02d}"


def bl_parse_ref(t):
    p = str(t).strip().split(":")
    if len(p) < 2 or len(p) > 3 or any(not q.strip().isdigit() for q in p):
        return None
    n = [int(q) for q in p]
    if any(x >= 60 for x in n[1:]):
        return None
    s = 0
    for x in n:
        s = s * 60 + x
    return s if s > 0 else None


# ------------------------------------------------------------------ Lauf
def lauf_seite(S):
    env = dict(os.environ, TZ="Europe/Zurich")
    p = subprocess.run(["node", os.path.join(ROOT, "tools", "pruefung_zahlen_seite.cjs")], input=json.dumps(S), capture_output=True, text=True, env=env, cwd=ROOT)
    if p.returncode:
        print(p.stderr[-2000:])
        raise SystemExit("Seitenlogik (Node) fehlgeschlagen")
    return json.loads(p.stdout)


def main():
    acts = baue_aktivitaeten()
    heute_pmc = ["2026-10-26", "2026-12-13", "2027-03-29"]
    bis = "2027-03-30"
    S = {"pmc": {"acts": acts, "bis": bis, "heute": heute_pmc}}
    heutes = ["2026-10-25", "2026-10-26", "2026-11-30", "2026-12-13", "2026-12-31", "2027-01-01", "2027-03-28", "2027-03-29"]
    S["summen"] = {"acts": acts, "heute": heutes, "daten": ["2026-10-24", "2026-10-25", "2026-10-26", "2027-03-27", "2027-03-28", "2027-03-29", "2027-01-01", "2026-12-31"]}
    # Summen pro «heute» nur mit Einheiten bis heute (so liefert es das Nacht-Update)
    S["summen"]["acts"] = acts
    r = random.Random(7)
    S["hist"] = [{"hh": [r.randint(0, 300) for _ in range(14)], "lt1": lt1, "lt2": lt2} for lt1, lt2 in ((135, 160), (137.5, 161.5), (140, 140.5), (50, 200), (131, 166))]
    S["kraft"] = [{"dur": d, "rpe": q} for d, q in ((3600, 5), (2700, 7), (1800, 3), (3000, 6.5), (0, 5), (5400, 10))]
    S["ringe"] = {"acts": acts, "heute": "2026-12-13"}
    # Erholung der Nacht: 80 Tage mit erfundenem HRV und Ruhepuls (einzelne Lücken), Fälle mit beiden Werten, nur HRV, nur Ruhepuls, zu wenig Vergleichstage, gleichförmige Werte (Streuung unter dem Mindestwert)
    rr = random.Random(11)
    tg = [x.isoformat() for x in tage("2026-09-01", "2026-11-19")]
    dd = []
    for i, dtg in enumerate(tg):
        z = {"date": dtg}
        if rr.random() > 0.08:
            z["hrv"] = round(70 + 12 * math.sin(i / 9.0) + rr.uniform(-9, 9))
        if rr.random() > 0.1:
            z["rhr"] = round(46 + 3 * math.cos(i / 11.0) + rr.uniform(-2.5, 2.5))
        dd.append(z)
    dd[-1].update({"hrv": 52, "rhr": 54})                                                      # schlechte Nacht: beide Werte
    fall = [{"date": tg[-1], "days": dd}]
    f2 = [dict(x) for x in dd]; f2[-1].pop("rhr", None); fall.append({"date": tg[-1], "days": f2})   # nur HRV
    f3 = [dict(x) for x in dd]; f3[-1].pop("hrv", None); fall.append({"date": tg[-1], "days": f3})   # nur Ruhepuls
    fall.append({"date": tg[10], "days": dd})                                                  # zu wenig Vergleichstage (10 davor)
    f5 = [{"date": x, "hrv": 70, "rhr": 46} for x in tg]; f5[-1].update({"hrv": 74, "rhr": 44}); fall.append({"date": tg[-1], "days": f5})   # Streuung 0 → Mindestwerte
    S["erholung"] = fall
    S["zeit"] = [0, 0.4, 0.5, 44.5, 59.5, 599.4, 599.5, 600, 3569, 3570, 3599.6, 3600, 3660, 5400, 7199.6, 86399, -90, -0.3]
    S["pace"] = [180, 239.5, 239.4, 359.6, 299.99, 59.5, 600]
    S["bl_zeit"] = [0, 59.5, 59.6, 3599.5, 3600, 7261, 12345.4]
    S["bl_parse"] = ["1:02:03", "5:30", "60:00", "1:75", "5", "0:00", "", "x:10", "1:2:3:4", " 4 : 05 "]
    O = lauf_seite(S)

    # ---------------------------------------------------------------- 1/2 Fitness, Ermüdung, Form
    L = tageslast(acts)
    erste = acts[0]["date"]
    ref = pmc_ref(L, erste, bis)
    P = O["pmc"]
    ok_n = len(P) == len(ref) and all(p["date"] == q["date"] for p, q in zip(P, ref))
    melde("Fitness/Ermüdung: gleiche Tage, lückenlos (auch Ruhetage und 3 Wochen Pause)", ok_n, f"{len(P)} Tage")
    dmax = max(max(abs(p["ctl"] - q["ctl"]), abs(p["atl"] - q["atl"])) for p, q in zip(P, ref))
    melde("Fitness (42 Tage) und Ermüdung (7 Tage) = Faltungssumme mit α = 1/τ", dmax < 1e-9, f"grösste Abweichung {dmax:.2e}")
    melde("Form = Fitness − Ermüdung (derselbe Tag)", all(nahe(p["tsb"], p["ctl"] - p["atl"]) for p in P))
    melde("Form zu Tagesbeginn = Vortageswert", all(nahe(P[i]["tsbStart"], P[i - 1]["tsb"]) for i in range(1, len(P))) and P[0]["tsbStart"] == 0)
    melde("Last je Tag = Summe aller Einheiten des Tages (2 und 3 Einheiten, Einheit ohne Last)", all(p["last"] == L.get(p["date"], 0) for p in P))
    # Anzeige
    ok_a = True
    for p, q in zip(O["anzeige"], ref):
        f, e = rnd_js(q["ctl"]), rnd_js(q["atl"])
        if (p["fitness"], p["ermuedung"], p["form"]) != (f, e, f - e):
            ok_a = False
    melde("Anzeige: gerundete Fitness und Ermüdung, Form = Differenz der gerundeten Werte", ok_a)
    ok_m = True
    for m in O["morgen"]:
        q = [x for x in ref if x["date"] < m["heute"]][-1]
        if (m["bis"], m["fitness"], m["ermuedung"]) != (q["date"], rnd_js(q["ctl"]), rnd_js(q["atl"])):
            ok_m = False
    melde("Stand zu Tagesbeginn («Heute»): Fitness/Ermüdung am Ende des Vortags, Einheiten von heute zählen nicht", ok_m, str(O["morgen"][0]))
    # Konvention: 1/τ gegen 1 − exp(−1/τ)
    ex = pmc_ref(L, erste, bis, exakt=True)
    i = len(ref) - 1
    d_f, d_e = ref[i]["ctl"] - ex[i]["ctl"], ref[i]["atl"] - ex[i]["atl"]
    jj = max(range(len(ref)), key=lambda k: abs((ref[k]["ctl"] - ref[k]["atl"]) - (ex[k]["ctl"] - ex[k]["atl"])))
    melde("Hinweis Konvention: Seite rechnet x += (L − x)/τ; TrainingPeaks u. a. mit α = 1 − e^(−1/τ)",
          False, f"am {ref[i]['date']}: Fitness {ref[i]['ctl']:.2f} statt {ex[i]['ctl']:.2f} ({d_f:+.2f}), Ermüdung {ref[i]['atl']:.2f} statt {ex[i]['atl']:.2f} ({d_e:+.2f}); "
                f"Form {ref[i]['ctl'] - ref[i]['atl']:+.1f} statt {ex[i]['ctl'] - ex[i]['atl']:+.1f}; grösster Formunterschied {abs((ref[jj]['ctl'] - ref[jj]['atl']) - (ex[jj]['ctl'] - ex[jj]['atl'])):.1f} am {ref[jj]['date']}; "
                f"Training-Status-Stufe (Ermüdung ÷ Fitness) wechselt an {sum(1 for a_, b_ in zip(ref, ex) if round(a_['ctl']) >= 1 and round(b_['ctl']) >= 1 and stufe_status(rnd_js(a_['atl']) / rnd_js(a_['ctl'])) != stufe_status(rnd_js(b_['atl']) / rnd_js(b_['ctl'])))} von {len(ref)} Tagen", hinweis=True)

    # ---------------------------------------------------------------- Training Status
    ok_s = True
    det = ""
    for st, q in zip(O["status"], ref):
        f, e = rnd_js(q["ctl"]), rnd_js(q["atl"])
        w = rnd_js(e / f * 100) / 100 if f >= 1 else None
        if st["wert"] != w or st["stufe"] != stufe_status(w) or st["v6"] != stufe_form(f - e):
            ok_s = False
            det = f"{q['date']}: Seite {st} Referenz w={w} {stufe_status(w)} {stufe_form(f - e)}"
            break
    melde("Training Status (Ermüdung ÷ Fitness, Stufen 0,8 / 1,3 / 1,5) und Form-Stufen (+25 / +5 / −10 / −30)", ok_s, det)
    # Grenzwerte der Stufen
    # (Grenzen laut Seite: 0,8 «üblich» ab, 1,3 «hoch» ab, 1,5 «sehr hoch» ab; Form: > 5 erholt, ≥ −30 produktiv)
    melde("Stufen an den Grenzen: 0,79 wenig · 0,80 üblich · 1,29 üblich · 1,30 hoch · 1,50 sehr hoch", [stufe_status(x) for x in (0.79, 0.8, 1.29, 1.3, 1.5)] == ["wenig", "ueblich", "ueblich", "hoch", "sehr"])
    # Status-Reihe des Blatts «Training Status» gegen Kalender-Rechnung (alle Sportarten)
    sv_alle = [x for x in O["sv"] if x["sport"] == ""][0]["reihe"]
    ok_sv = all(r["fitness"] == rnd_js([q for q in ref if q["date"] == r["date"]][0]["ctl"]) and r["ermuedung"] == rnd_js([q for q in ref if q["date"] == r["date"]][0]["atl"]) for r in sv_alle)
    melde("Blatt «Training Status» (alle Sportarten): Fitness/Ermüdung = Kalender-Rechnung", ok_sv, f"{len(sv_alle)} Tage")
    for sp in ("rad", "lauf", "schwimm"):
        Ls = tageslast(acts, sp)
        refs = pmc_ref(Ls, erste, bis)
        sv = [x for x in O["sv"] if x["sport"] == sp][0]["reihe"]
        ok_sp = all(r["fitness"] == rnd_js(next(q for q in refs if q["date"] == r["date"])["ctl"]) and r["ermuedung"] == rnd_js(next(q for q in refs if q["date"] == r["date"])["atl"]) for r in sv)
        melde(f"Blatt «Training Status» ({sp}): Fitness/Ermüdung aus der Last dieser Sportart allein", ok_sp)
    # Fitness je Sportart (Plan: Basis) = dieselbe Rechnung bis gestern
    ok75 = True
    h = heute_pmc[0]
    for sp in ("rad", "lauf", "schwimm"):
        # touren-zaehlen-1.0: Skitour, Langlauf und Wandern zählen beim Rad mit
        vor_h = [{**a, "sport": "rad"} if sp == "rad" and a["sport"] in ("ski", "wandern") and in_wochenstunden(a) else a for a in acts if a["date"] < h]
        refs = pmc_ref(tageslast(vor_h, sp), erste, (dt.date.fromisoformat(h) - dt.timedelta(days=1)).isoformat())
        if not nahe(O["v75"][sp], round(refs[-1]["ctl"], 1), 1e-9) and abs(O["v75"][sp] - refs[-1]["ctl"]) > 0.051:
            ok75 = False
    melde("Plan: Fitness je Sportart (V75.fitness, Touren beim Rad) = pmc-Rechnung bis gestern (auf 0,1 gerundet)", ok75, str(O["v75"]))
    melde("Plan-Prognosen (V66.formPrognose, V78.prognose, V81.projektion) = FK.pmc bei gleicher Last",
          nahe(O["v66"]["ctl"], O["v66"]["ref_ctl"], 1e-9) and nahe(O["v66"]["atl"], O["v66"]["ref_atl"], 1e-9) and nahe(O["v78"]["f"], O["v78"]["ref"], 1e-9)
          and nahe(O["v81"]["fitness"], O["v81"]["ref_ctl"], 1e-9) and nahe(O["v81"]["ermuedung"], O["v81"]["ref_atl"], 1e-9), str({k: O[k] for k in ("v66", "v78", "v81")}))

    # ---------------------------------------------------------------- Belastung (Ringe)
    ok_r = True
    det = ""
    refm = {q["date"]: q for q in pmc_ref(L, erste, "2026-12-13")}
    for x in O["ringe"]:
        ctl = refm[(dt.date.fromisoformat(x["date"]) - dt.timedelta(days=1)).isoformat()]["ctl"]
        tss = L.get(x["date"], 0)
        roh = 100 * (1 - 2 ** (-tss / ctl)) if ctl >= 5 else None
        soll_b = None if roh is None else rnd_js(roh)
        soll_s = None if roh is None else rnd_js(roh * 0.21 * 10) / 10
        if x["belastung"] != soll_b or x["strain"] != soll_s or not nahe(x["tss"], tss):
            ok_r = False
            det = f"{x['date']}: Seite {x} Referenz belastung={soll_b} strain={soll_s} tss={tss}"
    melde("Belastung 0–21: 100·(1 − 2^(−Tageslast ÷ Fitness von gestern)), Skala 0,21 (ohne Alltag)", ok_r, det)

    # ---------------------------------------------------------------- Erholung der Nacht (z-Score)
    def phi_ref(z):
        return 0.5 * (1 + math.erf(z / math.sqrt(2)))

    def erholung_ref(days, datum):
        by = {d["date"]: d for d in days}
        d0 = dt.date.fromisoformat(datum)
        ref = [by[(d0 - dt.timedelta(days=k)).isoformat()] for k in range(1, 61) if (d0 - dt.timedelta(days=k)).isoformat() in by]
        lh = [math.log(r["hrv"]) for r in ref if r.get("hrv", 0) > 0]
        rh = [r["rhr"] for r in ref if r.get("rhr", 0) > 0]
        heute = by.get(datum, {})
        sd = lambda v: math.sqrt(sum((x - sum(v) / len(v)) ** 2 for x in v) / (len(v) - 1))
        zh = zr = None
        if heute.get("hrv", 0) > 0 and len(lh) >= 14:
            zh = (math.log(heute["hrv"]) - sum(lh) / len(lh)) / max(0.03, sd(lh))
        if heute.get("rhr", 0) > 0 and len(rh) >= 14:
            zr = (heute["rhr"] - sum(rh) / len(rh)) / max(1.0, sd(rh))
        z = (zh - zr) / 2 if zh is not None and zr is not None else zh if zh is not None else (-zr if zr is not None else None)
        return (None if z is None else 100 * phi_ref(z)), zh, zr

    ok_e, det = True, ""
    for c, x in zip(S["erholung"], O["erholung"]):
        soll, zh, zr = erholung_ref(c["days"], c["date"])
        gleich = (x["erholung"] is None) == (soll is None) and (soll is None or abs(x["erholung"] - soll) <= 0.5 + 1e-4)     # Seite rundet; ihr Φ ist die Näherung von Abramowitz/Stegun (Fehler < 1,5e-7)
        gleich = gleich and (x["zH"] is None) == (zh is None) and (zh is None or nahe(x["zH"], zh, 1e-9)) and (x["zR"] is None) == (zr is None) and (zr is None or nahe(x["zR"], zr, 1e-9))
        if not gleich:
            ok_e = False
            det += f"{c['date']}: Seite {x} Referenz {soll} zH={zh} zR={zr}; "
    melde("Erholung der Nacht: z-Score aus ln(HRV) und Ruhepuls gegen die 60 Tage davor (mind. 14, Streuung mind. 0,03 bzw. 1), (zH − zR) ÷ 2, Φ(z) in %", ok_e, det)

    # ---------------------------------------------------------------- Summen und Zeiträume
    ok_w, det = True, ""
    for w in O["wochenlast"]:
        h = w["heute"]
        m0 = (dt.date.fromisoformat(montag_von(h)) - dt.timedelta(weeks=11))
        for i, wk in enumerate(w["wochen"]):
            von = m0 + dt.timedelta(weeks=i)
            bis_ = von + dt.timedelta(days=6)
            soll = sum(a["tss"] for a in acts if von.isoformat() <= a["date"] <= bis_.isoformat() and a["date"] <= h)
            if wk["von"] != von.isoformat() or wk["bis"] != bis_.isoformat() or wk["summe"] != soll or dt.date.fromisoformat(wk["von"]).weekday() != 0:
                ok_w = False
                det = f"heute {h}, Woche {i}: Seite {wk} Referenz {von} {bis_} {soll}"
                break
        if not ok_w:
            break
    melde("Wochenlast (Trainingsumfang): Montag–Sonntag, 12 Wochen, über Umstellungstage, Monats- und Jahresgrenzen", ok_w, det)
    ok_m = all(m["um"] == m["v6"] == m["v78"] == montag_von(m["d"]) for m in O["montag"])
    melde("Wochenstart Montag: UM.montag, V6.montag, V78.montag stimmen überein (Umstellungstage, Jahreswechsel)", ok_m, str(O["montag"][:2]))
    ok_j, det = True, ""
    for j in O["jahre"]:
        h = j["heute"]
        Y = int(h[:4])
        vor = f"{Y - 1}-{h[5:]}" if h[5:] != "02-29" else f"{Y - 1}-02-28"
        sel = lambda a, v, b: v <= a["date"] <= b
        soll_h = sum(((a["mv"] if a["mv"] is not None else a["dur"]) / 3600) for a in acts if sel(a, f"{Y}-01-01", h) and a["date"] <= h)
        soll_v = sum(((a["mv"] if a["mv"] is not None else a["dur"]) / 3600) for a in acts if sel(a, f"{Y - 1}-01-01", vor))
        z = [x for x in j["ziele"] if x["key"] == "h"][0]
        if not (nahe(z["wert"], soll_h) and nahe(z["vorher"], soll_v)):
            ok_j = False
            det = f"{h}: Seite {z} Referenz {soll_h} / {soll_v}"
    melde("Jahresziele: Stand seit 1. Januar und gleiches Datum im Vorjahr (Stunden)", ok_j, det)
    ok_6, det = True, ""
    for w in O["woche6"]:
        h = w["heute"]
        m = dt.date.fromisoformat(montag_von(h))
        tage_w = [(m + dt.timedelta(days=i)).isoformat() for i in range(7)]
        soll = sum((a["mv"] if a["mv"] is not None else a["dur"]) for a in acts if a["date"] in tage_w and in_wochenstunden(a))
        if w["tage"] != tage_w or w["s_ist"] != soll:
            ok_6 = False
            det = f"{h}: Seite {w['s_ist']} {w['tage'][:2]} Referenz {soll} {tage_w[:2]}"
    melde("Wochenstunden (Heute/Plan: Schwimmen + Rad + Laufen + Touren, Bewegungszeit), Woche Montag–Sonntag", ok_6, det)

    # ---------------------------------------------------------------- Pulsverteilung, Kraft, Formate
    ok_h = all(all(abs(a - b) < 1e-9 for a, b in zip(O["histsplit"][i], hist_ref(c["hh"], c["lt1"], c["lt2"]))) for i, c in enumerate(S["hist"]))
    melde("Pulsverteilung: Histogramm (5-bpm-Klassen) an LT1/LT2 geteilt = Intervallüberlappung", ok_h, str(O["histsplit"][0]))
    melde("Krafttraining: Last = Dauer (h) × 10 × RPE (gerundet)", all(O["kraft"][i] == rnd_js(c["dur"] / 3600 * 10 * c["rpe"]) for i, c in enumerate(S["kraft"])), str(O["kraft"]))
    melde("Dauer-Format «1h 18m» (Rundung, Übertrag 59,5 min → 1 h, 599,5 s → 10 min, negativ)", all(O["zeit"][i] == zeit_ref(s) for i, s in enumerate(S["zeit"])),
          "; ".join(f"{s}→{o}" for s, o in zip(S["zeit"], O["zeit"]) if o != zeit_ref(s)))
    melde("Pace-Format m:ss (59,5 s → Übertrag)", all(O["pace"][i] == pace_ref(s) for i, s in enumerate(S["pace"])), str(list(zip(S["pace"], O["pace"]))))
    melde("Bestleistungen: Zeit h:mm:ss / m:ss und Eingabe h:mm:ss", all(O["bl_zeit"][i] == bl_zeit_ref(s) for i, s in enumerate(S["bl_zeit"])) and all(O["bl_parse"][i] == bl_parse_ref(t) for i, t in enumerate(S["bl_parse"])),
          str(list(zip(S["bl_zeit"], O["bl_zeit"]))))

    # ---------------------------------------------------------------- Trainingslast je Einheit (Python-Werkzeuge)
    import merge_daily as M
    import last as LA
    tl_ok, det = True, ""
    cfg = {"ftp": 250, "lthr": {"default": 168, "rad": 165, "lauf": 172}}
    faelle = [
        ("rad", 3600, 140, 200, 3600 * (200 / 250) ** 2 * 100 / 3600, "Rad mit NP und FTP"),
        ("rad", 5400, 130, None, 1.5 * min(1.15, 130 / 165) ** 2 * 100, "Rad ohne Leistung, mit Puls (Schwellenpuls Rad)"),
        ("lauf", 3000, 160, None, (3000 / 3600) * min(1.15, 160 / 172) ** 2 * 100, "Lauf mit Puls"),
        ("lauf", 3000, 200, None, (3000 / 3600) * 1.15 ** 2 * 100, "Lauf: Puls über Schwellenpuls (Deckel 1,15)"),
        ("schwimm", 2700, None, None, 0.75 * 36, "Schwimmen ohne Puls: 36 pro Stunde"),
        ("schwimm", 2700, 120, None, 0.75 * min(1.15, 120 / 168) ** 2 * 100, "Schwimmen mit Puls (Schwellenpuls default)"),
        ("rad", 3600, None, 210, 36.0, "Rad mit NP aber ohne Puls und ohne FTP-Eintrag → 36 pro Stunde"),
    ]
    for sport, dur, hr, np_, soll, name in faelle:
        c = dict(cfg)
        if name.startswith("Rad mit NP aber"):
            c = {"lthr": {}}
        v = M.tss_for(sport, dur, hr, np_, c)
        if abs(v - soll) > 0.51:
            tl_ok = False
            det += f"{name}: Seite {v} Referenz {soll:.1f}; "
    melde("Trainingslast je Einheit (tss_for): Rad NP/FTP, Puls/Schwellenpuls mit Deckel 1,15, ohne Werte 36 TL/h", tl_ok, det)
    # last-2.1: Rad gegen LT2 je System
    cfg2 = {"ftp": 250, "lthr": {"rad": 165, "default": 168}, "last_ref": {"rad": [{"ab": "2026-04-29", "lt2_w": 240, "system": "rolle"}, {"ab": "2026-12-01", "lt2_w": 260, "system": "draussen"}]}}
    a1 = {"sport": "rad", "indoor": True, "np": 200, "dur": 3600, "date": "2026-11-01", "tss": 64, "hr": 140}
    a2 = {"sport": "rad", "np": 200, "dur": 3600, "date": "2026-12-05", "tss": 64, "hr": 140}
    a3 = {"sport": "rad", "np": 200, "dur": 3600, "date": "2026-11-05", "tss": 64, "hr": 140}     # draussen, vor dem ersten Test draussen (01.12.)
    a4 = {"sport": "rad", "np": None, "dur": 3600, "date": "2026-11-05", "tss": 64, "hr": 140}
    cfg3 = {"lthr": {"rad": 165, "default": 168}, "last_ref": {"rad": [{"ab": "2026-04-29", "lt2_w": 240, "system": "rolle"}]}}   # keine LT2 draussen
    soll1, soll2 = round(3600 / 3600 * (200 / 240) ** 2 * 100), round(3600 / 3600 * (200 / 260) ** 2 * 100)
    soll3 = round(min(1.15, 140 / 165) ** 2 * 100)
    r = [LA.tl2_und_art(x, cfg2) for x in (a1, a2, a3, a4)]
    melde("Trainingslast last-2.1: Rolle gegen LT2 der Rolle, draussen gegen LT2 draussen (je Datum der letzte Test davor, vor dem ersten der erste), ohne NP wie geliefert",
          r == [(soll1, "lt2-rolle"), (soll2, "lt2-draussen"), (soll2, "lt2-draussen"), (64, "wie geliefert")], str(r))
    r3 = LA.tl2_und_art(a3, cfg3)
    melde("Trainingslast last-2.1: draussen mit NP, aber noch keine LT2 draussen → nach Puls (Schwellenpuls Rad), keine Umrechnung von der Rolle", r3 == (soll3, "puls"), str(r3))
    r4 = LA.tl2_und_art({"sport": "rad", "np": 200, "dur": 3600, "date": "2026-11-05", "tss": 64}, cfg3)
    melde("Trainingslast last-2.1: draussen mit NP, keine LT2 draussen, kein Puls → wie geliefert (gekennzeichnet)", r4 == (64, "wie geliefert"), str(r4))
    # last-2.2: Last nach Puls ab Ruhepuls (config.last_puls, aus dem Befund H2 vom 13.12.2026) – Referenz unabhängig hingeschrieben
    ruhe, lt = 50, 170
    cfgR = {"lthr": {"default": lt, "rad": lt, "lauf": lt}, "last_puls": {"modus": "reserve", "ruhe": ruhe}}
    alt = lambda h, hr: round(h * min(1.15, hr / lt) ** 2 * 100)
    neu = lambda h, hr: round(h * min(1.15, max(0.0, (hr - ruhe) / (lt - ruhe))) ** 2 * 100)
    fall = []
    for sport, h, hr in (("lauf", 1.0, 128), ("lauf", 1.0, 170), ("lauf", 0.5, 200), ("schwimm", 0.75, 120), ("lauf", 1.0, 45)):
        e = {"sport": sport, "dur": int(h * 3600), "hr": hr, "date": "2026-11-05", "tss": alt(h, hr)}
        fall.append((LA.tl2_und_art(e, cfgR)[0], neu(h, hr), LA.tl2_und_art(e, {"lthr": cfgR["lthr"]})[0], alt(h, hr)))
    ok = all(a1_ == a2_ and a3_ == a4_ for a1_, a2_, a3_, a4_ in fall)
    melde("Trainingslast last-2.2: Puls ab Ruhepuls (Puls − Ruhe) ÷ (Schwelle − Ruhe), Deckel 1,15, nie unter 0; ohne Schalter bleibt alles wie last-2.1", ok and fall[0][:2] == (42, 42) and fall[0][2:] == (57, 57), str(fall))
    # nur Einheiten, deren tss nach der alten Pulsformel entstand, stellt der Schalter um; von Garmin oder aus Leistung gelieferte Werte bleiben, Rad mit Leistung bleibt nach LT2
    garmin = {"sport": "lauf", "dur": 3600, "hr": 128, "date": "2026-11-05", "tss": 80}
    radnp = {"sport": "rad", "indoor": True, "np": 200, "dur": 3600, "date": "2026-11-01", "tss": 64, "hr": 140}
    rr = [LA.tl2_und_art(garmin, cfgR), LA.tl2_und_art(radnp, dict(cfg2, last_puls=cfgR["last_puls"]))]
    melde("Trainingslast last-2.2: geliefertes tss (nicht nach Pulsformel) und Rad mit Leistung nach LT2 bleiben unverändert", rr == [(80, None), (soll1, "lt2-rolle")], str(rr))
    # draussen mit Leistung ist bis zum Test «nach Puls»; Rolle ohne Referenz vor dem ersten Test: erste Referenz gilt (gekennzeichnet)
    a5 = {"sport": "rad", "indoor": True, "np": 200, "dur": 3600, "date": "2026-02-01", "tss": 64}
    melde("Trainingslast: Rolle vor dem ersten Test nimmt die erste LT2 (gekennzeichnet)", LA.tl2_und_art(a5, cfg2) == (soll1, "lt2-rolle"))
    # Bandbreite Puls- gegen Leistungs-Last bei gleicher Anstrengung (Hinweis auf die Skala)
    ruhe, lthr = 50, 165
    zeilen = []
    for IF in (0.55, 0.65, 0.75, 0.85, 1.0):
        hr = ruhe + (lthr - ruhe) * IF                  # Puls linear zur Leistung zwischen Ruhepuls und Schwellenpuls (Annahme, erfunden)
        zeilen.append((IF, 100 * IF ** 2, 100 * min(1.15, hr / lthr) ** 2))
    melde("Hinweis Skala: Last nach Puls (Ø-Puls ÷ Schwellenpuls)² liegt bei lockerer Fahrt über der Last nach Leistung (IF²)",
          False, "bei Ruhepuls 50 und Schwellenpuls 165 (Annahme, linear): " + "; ".join(f"IF {x[0]:.2f} → TL/h {x[1]:.0f} (Leistung) gegen {x[2]:.0f} (Puls)" for x in zeilen), hinweis=True)
    # Jensen: Intervallfahrt, Ø-Puls statt Zeit in Zonen
    pulse = [110] * 40 + [170] * 20          # 60 min, 20 min hart (Minute je Wert)
    mittel = sum(pulse) / len(pulse)
    ganz = 100 * min(1.15, mittel / lthr) ** 2
    echt = sum(100 * min(1.15, p / lthr) ** 2 for p in pulse) / len(pulse)
    melde("Hinweis Ø-Puls: Einheit mit Intervallen (40 min locker, 20 min hart) nach Ganz-Einheits-Puls gerechnet", False,
          f"TL/h nach Ø-Puls {ganz:.0f}, nach Puls je Minute {echt:.0f} ({(ganz / echt - 1) * 100:+.0f} %)", hinweis=True)

    # ---------------------------------------------------------------- Tempo-Modelle der Kalibrierung (tools/kalibrierung.py) = Modelle der Seite (js/route.js) = Formeln der Quellen
    import kalibrierung as KAL
    gitter = [i / 100.0 for i in range(-60, 61, 5)]
    js = subprocess.run(["node", "-e", "const RT = require('./js/route.js'); const G = JSON.parse(process.argv[1]); console.log(JSON.stringify({ m: G.map((i) => RT.minetti(i)), t: G.map((g) => RT.tobler(g)) }))", json.dumps(gitter)],
                        cwd=ROOT, capture_output=True, text=True)
    try:
        O2 = json.loads(js.stdout)
    except Exception:
        O2 = {"m": [], "t": []}
    mi_ref = lambda i: (lambda j: 155.4 * j ** 5 - 30.4 * j ** 4 - 43.3 * j ** 3 + 46.3 * j ** 2 + 19.5 * j + 3.6)(max(-0.45, min(0.45, i)))      # Minetti et al. 2002, Polynom 5. Grades, i auf ±0,45 begrenzt
    to_ref = lambda g: 6 * math.exp(-3.5 * abs(g + 0.05))                                                                                        # Tobler 1993
    ok_m = len(O2["m"]) == len(gitter) and all(nahe(KAL.minetti(i), mi_ref(i), 1e-12) and nahe(O2["m"][k], mi_ref(i), 1e-12) for k, i in enumerate(gitter))
    ok_t = len(O2["t"]) == len(gitter) and all(nahe(KAL.tobler(i), to_ref(i), 1e-12) and nahe(O2["t"][k], to_ref(i), 1e-12) for k, i in enumerate(gitter))
    melde("Tempo-Modelle: Minetti (Laufen, Kosten je Steigung) und Tobler (Gehen) – Kalibrierung = Seite = Formel, 25 Steigungen von −60 % bis +60 % (Minetti auf ±45 % begrenzt)", ok_m and ok_t, js.stderr[-200:])
    # Rad: Leistung für eine Geschwindigkeit = (m·g·(sin θ + Crr·cos θ)·v + ½·ρ·CdA·v³) ÷ η; Luftdichte aus Höhe und Temperatur (Barometrische Höhenformel, ideales Gas)
    ok_p = True
    for v, gr, m_, cda, crr, r in ((8.0, 0.0, 80.0, 0.30, 0.004, 1.2), (4.0, 0.08, 82.5, 0.32, 0.005, 1.15), (12.0, -0.04, 78.0, 0.28, 0.004, 1.25)):
        th = math.atan(gr)
        soll = (m_ * 9.80665 * (math.sin(th) + crr * math.cos(th)) * v + 0.5 * r * cda * v ** 3) / 0.976
        ist = KAL.power_at(v, gr, m_, cda, crr, r)
        if abs(ist - soll) > 0.02:            # G in kalibrierung.py darf 9,81 sein (±0,02 W bei 300 W)
            ok_p = False
    rho_ref = lambda t, h: 101325 * (1 - 2.25577e-5 * h) ** 5.25588 / (287.05 * (t + 273.15))
    ok_p = ok_p and all(nahe(KAL.rho(t, h), rho_ref(t, h), 1e-12) for t, h in ((15, 0), (5, 1500), (25, 400), (-5, 2300)))
    melde("Rad-Leistungsmodell: P = (m·g·(sin θ + Crr·cos θ)·v + ½·ρ·CdA·v³) ÷ η (η 0,976), Luftdichte nach Höhe und Temperatur", ok_p, "")
    # Wanderzeit nach DIN 33466: Zeit = grössere von (Strecke ÷ 4 km/h) und (Aufstieg ÷ 300 + Abstieg ÷ 500 m/h) + halbe kleinere
    ok_d = True
    for km, up, dn in ((12.0, 800, 800), (5.0, 1200, 100), (20.0, 0, 0), (0.0, 0, 0), (9.5, 450, 1300)):
        a_, b_ = km / 4.0, up / 300.0 + dn / 500.0
        if not nahe(KAL.din_hours(km, up, dn), max(a_, b_) + min(a_, b_) / 2, 1e-12):
            ok_d = False
    melde("Wanderzeit nach DIN 33466 (4 km/h, 300 m/h hoch, 500 m/h runter; grössere Zeit + Hälfte der kleineren)", ok_d, "")
    # Regression: Achsenabschnitt, Steigung, Korrelation gegen die Normalgleichungen
    xs = [1.0, 2.0, 3.5, 4.0, 6.0, 7.5, 9.0]
    ys = [2.1, 3.9, 6.8, 8.3, 11.6, 14.9, 18.2]
    a_k, b_k, r_k = KAL.ols(xs, ys)
    n_ = len(xs); sx, sy = sum(xs), sum(ys); sxx = sum(x * x for x in xs); sxy = sum(x * y for x, y in zip(xs, ys)); syy = sum(y * y for y in ys)
    b_r = (n_ * sxy - sx * sy) / (n_ * sxx - sx * sx); a_r = (sy - b_r * sx) / n_
    r_r = (n_ * sxy - sx * sy) / math.sqrt((n_ * sxx - sx * sx) * (n_ * syy - sy * sy))
    melde("Regression der Kalibrierung (Achsenabschnitt, Steigung, r) = Normalgleichungen", nahe(a_k, a_r, 1e-9) and nahe(b_k, b_r, 1e-9) and nahe(r_k, r_r, 1e-9), f"{(a_k, b_k, r_k)} vs {(a_r, b_r, r_r)}")

    # ---------------------------------------------------------------- Rad-Leistungskurve und NP (tools/kennzahlen.power_curve, wie parse_activities.py)
    import types
    import kennzahlen as KZ
    rp = random.Random(5)
    ts, pws, t = [], [], 0
    while t < 640:
        if 200 <= t < 203 or 400 <= t < 410:           # kurze Lücke (3 s: wird mit dem letzten Wert gefüllt) und lange Lücke (10 s: zählt als 0 W)
            t += 1
            continue
        ts.append(t)
        pws.append(180 + (160 if 300 <= t < 330 else 0) + rp.randint(-25, 25))
        t += 1
    S_ = types.SimpleNamespace(sport=2, pw=pws, ts=ts, start=0, elapsed=639, session_fields={})
    np_, pdc = KZ.power_curve(S_)
    L_ = 639 + 1 + 1
    arr = [0] * L_
    hat = {tt: p for tt, p in zip(ts, pws)}
    zuletzt, wann = 0, -100
    for k in range(L_):
        if k in hat:
            arr[k], zuletzt, wann = hat[k], hat[k], k
        elif k - wann <= 3:
            arr[k] = zuletzt
    ref_pdc = {d: round(max(sum(arr[i:i + d]) for i in range(L_ - d + 1)) / d) for d in (5, 15, 30, 60, 300, 600)}
    ref_np = round((sum((sum(arr[i - 30:i]) / 30.0) ** 4 for i in range(30, L_ + 1)) / (L_ - 29)) ** 0.25)
    melde("Rad-Leistungskurve: beste Ø-Watt über 5 s … 10 min (Lücke bis 3 s gefüllt, längere zählt 0 W) und NP (30-s-Mittel hoch 4) gegen Brute-Force-Referenz",
          pdc is not None and all(pdc.get(d) == v for d, v in ref_pdc.items()) and np_ == ref_np and all(d not in pdc for d in (1200, 3600, 7200)), f"Werkzeug {pdc} NP {np_}; Referenz {ref_pdc} NP {ref_np}")

    # ---------------------------------------------------------------- Bestleistungen Laufen (best_for) und Leistungskurve
    import numpy as np
    import bestleistungen as B
    t = np.arange(0, 2400.0)                                   # 40 min, 4:00/km = 250 s/km → 4 m/s, 9,6 km
    d = t * 4.0
    b1 = B.best_for(t, d, 5000)
    melde("Bestzeit über Distanz: gleichmässig 4:00/km → 5 km in 1250 s", b1 is not None and abs(b1 - 1250) < 1e-6, str(b1))
    tt = np.concatenate([np.arange(0, 600.0), np.arange(720.0, 2520.0)])       # 2 min Pause bei km 2,4 (Timer läuft, Strecke nicht)
    dd = np.concatenate([np.arange(0, 600.0) * 4.0, 2400.0 + (np.arange(720.0, 2520.0) - 720.0) * 4.0])
    b2 = B.best_for(tt, dd, 5000)
    melde("Bestzeit: Pause im Track (Timer läuft, Strecke steht) verlängert nur Abschnitte, die sie enthalten – bester Abschnitt bleibt 1250 s", b2 is not None and abs(b2 - 1250) < 1e-6, f"{b2}")
    # Pause mitten im einzigen 5-km-Fenster: Spur nur 5,2 km lang, Pause bei km 2,6 → jedes 5-km-Fenster enthält sie
    t5 = np.concatenate([np.arange(0, 650.0), np.arange(770.0, 1420.0)])
    d5 = np.concatenate([np.arange(0, 650.0) * 4.0, 2600.0 + (np.arange(770.0, 1420.0) - 770.0) * 4.0])
    b5 = B.best_for(t5, d5, 5000)
    melde("Bestzeit: Pause im einzigen möglichen Abschnitt → Zeit inkl. Pause (1250 s + 120 s)", b5 is not None and abs(b5 - 1370) < 1e-6, f"{b5}")
    # GPS-Sprung: 600 m in 1 s bei Sekunde 600 (Spur 9,6 km + 0,6 km). Abschnitte über den Sprung zählen nicht; 5 km vor dem Sprung gibt es nicht (2400 m), danach 7,2 km.
    dsprung = d.copy()
    dsprung[600:] += 600
    b3 = B.best_for(t, dsprung, 5000)
    melde("Bestzeit: GPS-Sprung (600 m in 1 s) wird nie Teil eines Bestwerts – 5 km nach dem Sprung in 1250 s (ohne Filter wäre es kürzer)", b3 is not None and abs(b3 - 1250) < 1e-6, f"{b3}")
    # Ohne den Sprungfilter käme eine unmögliche Zeit heraus
    g0 = np.zeros(len(t), int)
    ohne = B.best_for(t, dsprung, 5000, g0)
    melde("Der Sprungfilter wirkt: ohne ihn (g = 0) käme eine unmöglich kürzere Zeit heraus", ohne is not None and ohne < 1250, f"{ohne} s statt 1250 s")
    # Sprung am Ende: Strecke 5,0 km davor ist nicht erreicht → None
    d_kurz = t[:1300] * 4.0
    d_kurz = d_kurz.copy()
    d_kurz[1250:] += 800
    b6 = B.best_for(t[:1300], d_kurz, 5000)
    melde("Bestzeit: nur mit Sprung erreichbare Distanz → keine Zeit (kein Phantom-Bestwert)", b6 is None, f"{b6}")
    dkurz = np.arange(0, 100.0) * 4
    melde("Bestzeit: zu kurze Aufzeichnung → keine Zeit", B.best_for(np.arange(0, 100.0), dkurz, 5000) is None)
    # ---------------------------------------------------------------- Ausgabe
    breite = max(len(n) for n, _, _ in ERG)
    abw = 0
    print(f"{'Prüfung':<{min(breite, 118)}}  Ergebnis")
    for n, s, dtl in ERG:
        print(f"{n[:118]:<{min(breite, 118)}}  {s}" + (f"  – {dtl}" if dtl and s != 'ok' else ""))
        abw += s == "ABWEICHUNG"
    print(f"\n{len(ERG)} Prüfungen, {sum(1 for _, s, _ in ERG if s == 'ok')} ok, {sum(1 for _, s, _ in ERG if s == 'Hinweis')} Hinweise, {abw} Abweichungen")
    print("ZAHLEN-PRÜFUNG: " + ("bestanden" if not abw else "NICHT bestanden"))
    return 1 if abw else 0


if __name__ == "__main__":
    sys.exit(main())
