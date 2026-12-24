"""Trainingslast mit der LT2 statt der FTP (last-2.0 seit V5.9.1, last-2.1 seit V6.6.2).

  python3 -I tools/last.py data.json                      # tl2 für alle Aktivitäten (neu) rechnen, tss bleibt unverändert
  python3 -I tools/last.py data.json --vergleich [--wochen 12] [--bis JJJJ-MM-TT]   # zusätzlich: Wochenlast bisher gegen neu je Sportart

Regel last-2.0 (Auftrag V5.9, Entscheid E1):
- Neues Feld `tl2` je Aktivität neben `tss`; `tss` wird nie überschrieben.
- Rad mit NP: tl2 = Dauer (h) × (NP / LT2)² × 100, Dauer = `dur` (Timer, wie bisher bei tss).
  LT2 aus `config.last_ref.rad` (Datum, Quelle, Status): je Datum gilt der letzte Test davor; vor dem ersten Test der erste (gekennzeichnet).
  Nie FTP.
- Alle anderen Sportarten und Rad ohne NP: tl2 = tss (wie bisher).
- Die Seite rechnet erst mit tl2, wenn `config.load_model` gesetzt ist (nach Silas' Okay zum Vergleich).

last-2.1 (Prüfbericht vom 13.11.2026, Befunde 5–7): keine Umrechnung zwischen Leistungsmessern – eine LT2 gilt nur für das System, auf dem
sie gemessen wurde.
- Jede Referenz hat ein `system`: «rolle» (Zwift/Indoor-Rad) oder «draussen». Einträge ohne `system` gelten für die Rolle (alle Rad-Stufentests
  bis V6.6.1 liefen auf Zwift).
- Rad auf der Rolle (`indoor`) mit NP: gegen die LT2 der Rolle (wie last-2.0).
- Rad draussen mit NP: gegen eine LT2 für draussen, sobald es eine gibt (eigener Test mit dem Leistungsmesser draussen). Bis dahin nach Puls
  wie jede Einheit ohne Leistung: tl2 = Dauer (h) × min(1,15; Ø-Puls / Schwellenpuls Rad)² × 100 mit `config.lthr.rad` (sonst `default`).
- Fehlen dafür die Werte (kein Puls, kein Schwellenpuls), bleibt tl2 = tss (wie geliefert), gekennzeichnet.
- `tl2q` je Radeinheit sagt, wie gerechnet wurde: «lt2-rolle», «lt2-draussen», «puls», «wie geliefert».

last-folgt-zonen-1.0 (V9.99.151): Nach einem neuen Stufentest standen die neuen Schwellen in den Zonen, die Last rechnete aber mit dem alten Test weiter. Mit `config.last_ref.folgt_zonen = true` (nur mit Silas' Ja)
ergänzt jedes Rechnen fehlende Einträge aus den bestätigten Zonenprofilen, die auf einem Test beruhen: LT2 der Rolle (`last_ref.rad`) und Schwellenpuls Laufen (`last_ref.puls`), je ab dem ersten Tag der Zonen. Ältere
Einheiten bleiben. Rad draussen behält `config.lthr.rad`: Draussen liegt der Puls bei gleicher Leistung höher als auf der Rolle, der Puls an der LT2 der Rolle passt dort nicht.
"""
import datetime as dt
import json
import sys

VERSION = "last-2.1"   # last-2.2 (V9.99.97): wahlweise Last nach Puls ab Ruhepuls (config.last_puls); die Fassung der Daten bleibt «last-2.1», solange der Schalter fehlt
TEXT = ("Trainingslast: Rad mit Leistung NP gegen die LT2 aus einem Rad-Stufentest auf demselben System (Rolle bzw. draussen; je Datum der letzte "
        "Test davor, vorher der erste, gekennzeichnet; nie FTP, keine Umrechnung zwischen Leistungsmessern); Rad draussen ohne eigene LT2 nach Puls "
        "wie Einheiten ohne Leistung (Schwellenpuls Rad); alle anderen Sportarten wie bisher; tss bleibt unverändert")
SYSTEME = ("rolle", "draussen")


def system_der(r):
    """System einer Referenz: «rolle» (Standard, alle bisherigen Tests auf Zwift) oder «draussen»."""
    s = (r or {}).get("system") or "rolle"
    return s if s in SYSTEME else None


def system_von(a):
    """System einer Radeinheit: Indoor (Zwift, Rolle) → «rolle», sonst «draussen»."""
    return "rolle" if a.get("indoor") else "draussen"


def ref_fuer(cfg, datum, system="rolle"):
    """LT2-Referenz für ein Datum und System → (Eintrag, vor_erstem_test) oder (None, False)."""
    lst = sorted((r for r in (((cfg or {}).get("last_ref") or {}).get("rad") or []) if system_der(r) == system), key=lambda r: r["ab"])
    if not lst:
        return None, False
    davor = [r for r in lst if r["ab"] <= datum]
    return (davor[-1], False) if davor else (lst[0], True)


def _zahl(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0


def refs_nachfuehren(D):
    """last-folgt-zonen-1.0: fehlende Bezugswerte aus den bestätigten Zonen ergänzen (nur mit Schalter); → Liste der neuen Einträge. Idempotent, ältere Einträge bleiben."""
    lr = (D.get("config") or {}).get("last_ref") or {}
    if lr.get("folgt_zonen") is not True:
        return []
    neu = []
    tests, akt = {x.get("id"): x for x in D.get("lactate") or []}, {}
    for a in D.get("activities") or []:
        for k in (a.get("id"), a.get("gid")):
            if k:
                akt[k] = a
    for z in sorted((z for z in D.get("zonen") or [] if z.get("status") in ("aktiv", "ersetzt") and z.get("gueltig_ab") and z.get("freigabe")), key=lambda z: z["gueltig_ab"]):
        for sp, x in ((z.get("methodik") or {}).get("je_sportart") or {}).items():
            test, lt2 = (x or {}).get("test"), (x or {}).get("lt2") or {}
            if not test:
                continue
            if sp == "rad" and _zahl(lt2.get("x")) and not any(r.get("test") == test for r in lr.setdefault("rad", [])):
                a = akt.get((tests.get(test) or {}).get("activity"))
                e = {"v": "last-folgt-zonen-1.0", "ab": z["gueltig_ab"], "lt2_w": int(round(lt2["x"])), "lt2_genau_w": lt2["x"], "methode": ", ".join(lt2.get("methoden") or []) or None, "test": test,
                     "quelle": f"Zonen {z['id']}", "status": "bestätigt", "festgelegt": z["freigabe"].get("datum"), "system": "draussen" if a and not a.get("indoor") else "rolle"}
                lr["rad"].append(e)
                neu.append(e)
            if sp == "lauf" and _zahl(lt2.get("hf")) and not any(r.get("test") == test for r in lr.setdefault("puls", [])):
                e = {"ab": z["gueltig_ab"], "sport": "lauf", "bpm": int(round(lt2["hf"])), "test": test}
                lr["puls"].append(e)
                neu.append(e)
    return neu


def puls_am(a, cfg):
    """Schwellenpuls für die Last einer Einheit an ihrem Datum: der letzte Eintrag in `last_ref.puls` für ihre Sportart (last-folgt-zonen-1.0), sonst wie bisher `config.lthr`."""
    L = [r for r in ((cfg or {}).get("last_ref") or {}).get("puls") or [] if r.get("sport") == a.get("sport") and _zahl(r.get("bpm")) and r.get("ab", "9") <= (a.get("date") or "")]
    return max(L, key=lambda r: r["ab"])["bpm"] if L else puls_schwelle(a, cfg)


def schwellenpuls(cfg):
    lt = (cfg or {}).get("lthr") or {}
    v = lt.get("rad") or lt.get("default")
    return v if isinstance(v, (int, float)) and v > 0 else None


def puls_ruhe(cfg):
    """last-2.2 (Last nach Puls ab Ruhepuls, V9.99.97): der Ruhepuls aus `config.last_puls = {modus: "reserve", ruhe: bpm}`; sonst None (= Puls ÷ Schwellenpuls wie bisher)."""
    p = (cfg or {}).get("last_puls") or {}
    r = p.get("ruhe")
    return r if p.get("modus") == "reserve" and isinstance(r, (int, float)) and not isinstance(r, bool) and 30 <= r <= 80 else None


def puls_anteil(hr, lthr, cfg):
    """Pulsanteil für die Last: (Puls − Ruhepuls) ÷ (Schwellenpuls − Ruhepuls) im Modus «reserve», sonst Puls ÷ Schwellenpuls; höchstens 1,15, nie unter 0."""
    r = puls_ruhe(cfg)
    x = (hr - r) / (lthr - r) if r is not None and lthr > r + 20 else hr / lthr
    return min(1.15, max(0.0, x))


def puls_last(dur, hr, lthr, cfg):
    """Last einer Einheit nach Puls (ganze Zahl wie tss): Dauer (h) × Pulsanteil² × 100."""
    return int(round(dur / 3600.0 * puls_anteil(hr, lthr, cfg) ** 2 * 100))


def puls_schwelle(a, cfg):
    """Schwellenpuls, mit dem tss einer Einheit nach Puls gerechnet wurde (wie tools/merge_daily.tss_for): je Sportart, sonst default."""
    lt = (cfg or {}).get("lthr") or {}
    v = lt.get(a.get("sport")) or lt.get("default")
    return v if isinstance(v, (int, float)) and v > 0 else None


def war_puls_last(a, cfg):
    """True, wenn tss dieser Einheit nach der alten Pulsformel (Puls ÷ Schwellenpuls)² entstand (±1): nur diese Einheiten stellt «reserve» um; Werte, die von Garmin oder aus Leistung kommen, bleiben wie geliefert."""
    hr, dur, tss, l = a.get("hr"), a.get("dur"), a.get("tss"), puls_schwelle(a, cfg)
    if not (hr and dur and l) or not isinstance(tss, (int, float)) or a.get("sport") in ("kraft",) or (a.get("sport") == "rad" and a.get("np")):
        return False
    return abs(tss - round(dur / 3600.0 * min(1.15, hr / l) ** 2 * 100)) <= 1


def tl2_und_art(a, cfg):
    """(tl2, Art) einer Aktivität; tl2 None, wenn auch tss fehlt. Art nur für Rad, sonst None."""
    tss = a.get("tss")
    wie = tss if isinstance(tss, (int, float)) else None
    reserve = puls_ruhe(cfg) is not None
    if a.get("sport") != "rad":
        neu = puls_am(a, cfg)                            # last-folgt-zonen-1.0: neuer Schwellenpuls ab dem Tag der Zonen
        if (reserve or neu != puls_schwelle(a, cfg)) and war_puls_last(a, cfg):            # last-2.2: dieselbe Einheit nach Puls ab Ruhepuls
            return puls_last(a["dur"], a["hr"], neu, cfg), None
        return wie, None
    sysm = system_von(a)
    if a.get("np") and a.get("dur"):
        r, _ = ref_fuer(cfg, a["date"], sysm)
        if r and r.get("lt2_w"):
            return int(round(a["dur"] / 3600.0 * (a["np"] / r["lt2_w"]) ** 2 * 100)), "lt2-" + sysm
    if sysm == "draussen" and a.get("np"):
        hr, lthr = a.get("hr"), schwellenpuls(cfg)
        if hr and lthr and a.get("dur"):
            return puls_last(a["dur"], hr, lthr, cfg), "puls"
    if reserve and war_puls_last(a, cfg):                # last-2.2: Rad ohne Leistung nach Puls ab Ruhepuls
        return puls_last(a["dur"], a["hr"], puls_schwelle(a, cfg), cfg), "puls"
    return wie, ("wie geliefert" if wie is not None else None)


def tl2_fuer(a, cfg):
    """tl2 einer Aktivität (ganze Zahl wie tss) oder None, wenn auch tss fehlt."""
    return tl2_und_art(a, cfg)[0]


def alle(D):
    """tl2 (und für Rad tl2q) für alle Aktivitäten neu rechnen (idempotent); Anzahl Rad-Aktivitäten mit eigener Rad-Last zurück."""
    cfg = D.get("config") or {}
    for e in refs_nachfuehren(D):                        # last-folgt-zonen-1.0
        D.setdefault("audit", []).append({"zeit": dt.datetime.now().astimezone().isoformat(timespec="seconds"), "was": "Trainingslast folgt den Zonen", "id": e["test"], "neu": e})
    n_rad = 0
    for a in D.get("activities", []):
        v, art = tl2_und_art(a, cfg)
        if v is None:
            a.pop("tl2", None)
        else:
            a["tl2"] = v
        if art:
            a["tl2q"] = art
        else:
            a.pop("tl2q", None)
        if art in ("lt2-rolle", "lt2-draussen", "puls"):
            n_rad += 1
    if (cfg.get("last_ref") or {}).get("rad"):
        D.setdefault("versions", {})["last"] = {"v": VERSION, "text": TEXT}
    return n_rad


def montag(d):
    x = dt.date.fromisoformat(d)
    return (x - dt.timedelta(days=x.weekday())).isoformat()


def vergleich(D, wochen=12, bis=None):
    """Je Woche (Montag) und Sportart: Last bisher (tss) und neu (tl2) der letzten n Wochen."""
    bis = bis or dt.date.today().isoformat()
    w0 = (dt.date.fromisoformat(montag(bis)) - dt.timedelta(weeks=wochen - 1)).isoformat()
    out = {(dt.date.fromisoformat(w0) + dt.timedelta(weeks=i)).isoformat(): {} for i in range(wochen)}   # auch leere Wochen
    for a in D.get("activities", []):
        if a["date"] < w0 or a["date"] > bis:
            continue
        w = out.setdefault(montag(a["date"]), {})
        s = w.setdefault(a.get("sport", "andere"), [0, 0])
        s[0] += a.get("tss") or 0
        s[1] += a.get("tl2", a.get("tss")) or 0
    return dict(sorted(out.items()))


def main(argv):
    path = argv[1]
    D = json.load(open(path, encoding="utf-8"))
    n = alle(D)
    json.dump(D, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    heute = dt.date.today().isoformat()
    r, _ = ref_fuer(D.get("config"), heute, "rolle")
    rd, _ = ref_fuer(D.get("config"), heute, "draussen")
    arten = {}
    for a in D.get("activities", []):
        if a.get("tl2q"):
            arten[a["tl2q"]] = arten.get(a["tl2q"], 0) + 1
    print(f"tl2 ({VERSION}) für {len(D.get('activities', []))} Aktivitäten; Rad mit eigener Last: {n} "
          f"({', '.join(f'{k} {v}' for k, v in sorted(arten.items()))}); Referenz heute Rolle: {r['lt2_w'] if r else '–'} W "
          f"({r.get('status') if r else 'keine'}), draussen: {rd['lt2_w'] if rd else '– (nach Puls)'}")
    if "--vergleich" in argv:
        wochen = int(argv[argv.index("--wochen") + 1]) if "--wochen" in argv else 12
        V = vergleich(D, wochen, argv[argv.index("--bis") + 1] if "--bis" in argv else None)
        sports = ["rad", "lauf", "schwimm", "wandern", "ski", "andere"]
        print("Woche ab    " + " ".join(f"{s:>13}" for s in sports) + "    Summe bisher → neu")
        for w, row in V.items():
            cells = []
            for s in sports:
                a, b = row.get(s, [0, 0])
                cells.append(f"{a:>5}→{b:<5}  " if s == "rad" else f"{a:>11}  ")
            print(f"{w}  " + " ".join(cells) + f"  {sum(v[0] for v in row.values()):>6} → {sum(v[1] for v in row.values())}")
        tot = [sum(r.get(s, [0, 0])[i] for r in V.values() for s in sports) for i in (0, 1)]
        rad = [sum(r.get("rad", [0, 0])[i] for r in V.values()) for i in (0, 1)]
        print(f"{wochen} Wochen: Rad {rad[0]} → {rad[1]} ({(rad[1] / rad[0] - 1) * 100:+.0f} %), alle {tot[0]} → {tot[1]} ({(tot[1] / tot[0] - 1) * 100:+.0f} %)"
              if rad[0] and tot[0] else f"{wochen} Wochen: keine Last")


if __name__ == "__main__":
    main(sys.argv)
