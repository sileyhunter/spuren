"""Nächtliches Update: neue Garmin-Daten (work/new.json) in data.json einspielen.

Aufruf: python3 -I tools/merge_daily.py data.json work/new.json [work/fit.jsonl]
Format von new.json: siehe CLAUDE.md.
"""
import datetime as dt
import json
import math
import os
import re
import sys
import zoneinfo

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bibliothek  # noqa: E402          V6.5: Enduco-Bibliothek (bib-1.0), nichts wird gelöscht
import garmin_ernaehrung  # noqa: E402   V5.7.2: Garmin-Ernährungsprotokoll → Fueling
import garmin_export  # noqa: E402       V6.2.3: Garmin-Datenexport (Verlauf), füllt nur fehlende Tageswerte
import garmin_senden  # noqa: E402       V6.6: Aufträge «An Garmin senden» (garmin-senden-1.0) prüfen
import strecken_senden  # noqa: E402     V9.14.0: Aufträge «Strecke an Garmin senden» (strecken-senden-1.0, Routen 7.2) prüfen
import last  # noqa: E402                V5.9.1: Trainingslast mit LT2 (tl2, last-2.0)
import notizen  # noqa: E402             V6.1: Garmin-Notizen, Laktat und Verpflegung daraus als Vorschau (notizen-1.0)
import verpflegung  # noqa: E402         V8.1.1: Verpflegung je Einheit (verpflegung-1.0): eigene Lebensmittel aus Garmin, Anpassungen je Einheit
import tagescoach  # noqa: E402         V8.3: Entscheide zu Vorschlägen des Tagescoaches (tagescoach-1.0)
import wellness  # noqa: E402            V6.1: Readiness, Body Battery, Stress je Tag (wellness-1.0)

ZRH = zoneinfo.ZoneInfo("Europe/Zurich")
TYPES = {  # Garmin-Typ -> (Kategorie, Bezeichnung, indoor)
    "cycling": ("rad", "Rad", False), "road_biking": ("rad", "Rennrad", False), "mountain_biking": ("rad", "Mountainbike", False),
    "gravel_cycling": ("rad", "Gravel", False), "cyclocross": ("rad", "Cyclocross", False), "track_cycling": ("rad", "Bahnrad", False),
    "indoor_cycling": ("rad", "Indoor Rad", True), "virtual_ride": ("rad", "Zwift", True),
    "running": ("lauf", "Laufen", False), "street_running": ("lauf", "Laufen", False), "trail_running": ("lauf", "Trail Run", False),
    "treadmill_running": ("lauf", "Laufband", True), "indoor_running": ("lauf", "Indoor-Lauf", True), "track_running": ("lauf", "Bahn", False),
    "virtual_run": ("lauf", "Virtueller Lauf", True), "ultra_run": ("lauf", "Ultra", False),
    "lap_swimming": ("schwimm", "Schwimmbad", True), "open_water_swimming": ("schwimm", "Freiwasser", False), "swimming": ("schwimm", "Schwimmen", False),
    "hiking": ("wandern", "Wandern", False), "walking": ("wandern", "Gehen", False), "casual_walking": ("wandern", "Gehen", False),
    "speed_walking": ("wandern", "Gehen", False), "mountaineering": ("wandern", "Bergsteigen", False),
    "snow_shoe_ws": ("wandern", "Schneeschuh", False), "snow_shoe": ("wandern", "Schneeschuh", False),
    "backcountry_skiing": ("ski", "Skitouren", False), "backcountry_skiing_snowboarding_ws": ("ski", "Skitouren", False),
    "resort_skiing": ("ski", "Skifahren", False), "resort_skiing_snowboarding_ws": ("ski", "Skifahren", False),
    "resort_snowboarding": ("ski", "Snowboard", False), "cross_country_skiing_ws": ("ski", "Langlauf", False),
    "skate_skiing_ws": ("ski", "Langl. Freistil", False), "cross_country_skiing": ("ski", "Langlauf", False),
    "strength_training": ("andere", "Krafttraining", True), "indoor_cardio": ("andere", "Indoor Cardio", True),
    "yoga": ("andere", "Yoga", True), "indoor_rowing": ("andere", "Indoor Rudern", True),
}


EIGEN_SKITOUR = re.compile(r"\bskitour", re.I)
EIGEN_TYPEN = ("other", "hiking", "cross_country_skiing_ws", "skate_skiing_ws", "cross_country_skiing", "uncategorized")


def typ_von(t, name):
    """Garmin-Typ und Name -> (Kategorie, Bezeichnung, indoor). V9.99.140 draussen-uhr-1.0: Die eingebaute Skitour der Uhr kann keine Trainings abspielen; Silas legt dafür eine eigene Aktivität
    «Skitour» an (Typ «Sonstiges» oder eine Kopie). Garmin meldet dann diesen Typ – am Namen erkennt die Seite, dass es eine Skitour war. Andere Typen (Rad, Laufen …) bleiben, auch wenn «Skitour» im Namen steht."""
    if t in EIGEN_TYPEN and EIGEN_SKITOUR.search(str(name or "")):
        return TYPES["backcountry_skiing"]
    return TYPES.get(t, ("andere", t.replace("_", " ").title() or "Aktivität", False))


def tss_for(sport, dur, hr, np_, cfg):
    h = dur / 3600.0
    ftp = cfg.get("ftp")
    lthr = (cfg.get("lthr") or {}).get(sport) or (cfg.get("lthr") or {}).get("default")
    if sport == "rad" and np_ and ftp:
        return round(h * (np_ / ftp) ** 2 * 100)
    if hr and lthr:
        return round(h * min(1.15, hr / lthr) ** 2 * 100)
    return round(h * 36)


def minutes(hhmm):
    h, m = hhmm.split(":")[:2]
    return int(h) * 60 + int(m)


FIT_KEYS = ("el", "mv", "st", "nst", "un", "rc", "ac", "us", "hh", "pdc", "t0", "dr", "sp", "eb", "ser", "wk", "fr", "poly")


def load_fit(path):
    """work/fit.jsonl aus tools/fit_nacht.py: je Zeile eine Aktivität."""
    out = {}
    try:
        for line in open(path, encoding="utf-8"):
            line = line.strip()
            if line:
                r = json.loads(line)
                out[str(r.get("garmin_id"))] = r
    except FileNotFoundError:
        pass
    return out


def _upsert(D, key, items, idf=lambda e: e["id"], what=None):
    """Einträge nach ID ersetzen oder anhängen; die alte Fassung bleibt im Audit (V5: Korrekturen nachvollziehbar)."""
    lst = D.setdefault(key, [])
    pos = {idf(e): i for i, e in enumerate(lst)}
    n_new = n_rep = 0
    for e in items:
        k = idf(e)
        if k in pos:
            if lst[pos[k]] != e:
                D.setdefault("audit", []).append({"zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds"), "was": f"{what or key} ersetzt",
                                                  "id": str(k), "alt": lst[pos[k]]})
                lst[pos[k]] = e
                n_rep += 1
        else:
            pos[k] = len(lst)
            lst.append(e)
            n_new += 1
    return n_new, n_rep


def zonen_pruefen(D, z):
    """V6.2.2: Zonenprofil vor dem Einspielen prüfen. None = in Ordnung, sonst der Grund (das Profil wird dann nicht übernommen).
    Freigabe mit Datum, Skalen mit lückenlosen, streng geordneten Grenzen (Pace fallend); aus zonenvorschlag-* nur mit bestätigtem Test (B1)."""
    if not isinstance(z, dict) or not z.get("id") or str(z["id"]).startswith("demo"):
        return "ohne gültige ID"
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(z.get("gueltig_ab") or "")):
        return "ohne Gültigkeitsdatum"
    if not (z.get("freigabe") or {}).get("datum"):
        return "ohne Freigabe"
    sk = z.get("skalen")
    if not isinstance(sk, list) or not sk:
        return "ohne Skalen"
    zahl = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
    for s in sk:
        zs = s.get("zonen") if isinstance(s, dict) else None
        if not isinstance(zs, list) or len(zs) < 2 or s.get("metrik") not in ("leistung", "puls", "pace") or s.get("disziplin") not in ("rad", "lauf", "schwimm"):
            return f"Skala {s.get('key') if isinstance(s, dict) else '?'} unvollständig"
        if zs[0].get("von") is not None or zs[-1].get("bis") is not None or any(a.get("bis") != b.get("von") for a, b in zip(zs, zs[1:])):
            return f"Skala {s.get('key')}: Grenzen nicht lückenlos"
        g = [x.get("bis") for x in zs[:-1]]
        if not all(zahl(v) for v in g) or not all((a > b) if s["metrik"] == "pace" else (a < b) for a, b in zip(g, g[1:])):
            return f"Skala {s.get('key')}: Grenzen nicht geordnet"
    meth = z.get("methodik") or {}
    if str(meth.get("art", "")).startswith("zonenvorschlag-"):
        tests = {t.get("test"): t for t in (D.get("schwellen") or {}).get("tests", [])}
        for sp, x in (meth.get("je_sportart") or {}).items():
            t = tests.get((x or {}).get("test"))
            if not t or t.get("datenstatus") != "bestätigt":
                return f"{sp}: Stufentest {(x or {}).get('test')} nicht bestätigt (B1)"
    return None


def laktat_uebernehmen(D, pid):
    """Schritt B1: eine Vorschau nach Silas' Bestätigung als Laktatmessung übernehmen (Quelle bleibt je Wert)."""
    p = next((x for x in D.get("laktat_vorschau", []) if x["id"] == pid), None)
    if not p or p.get("status") != "vorschau":
        return False
    if p["art"] == "stufentest":
        stages = []
        for z in p["zeilen"]:
            if z.get("la") is None or z.get("x") is None:
                continue
            f = z.get("fit") or {}
            st = {"la": z["la"], "hr": f.get("hr_vor") if f.get("hr_vor") is not None else z.get("hf"), "hr_tab": z.get("hf"),
                  "quelle": z.get("quelle")}
            st["kmh" if p["sport"] == "lauf" else "w"] = z["x"]
            stages.append(st)
        e = {"id": pid, "kind": "stufentest", "date": p["datum"], "sport": p["sport"], "stages": stages, "activity": p.get("aktivitaet"),
             "ausbelastet": "Ausbelastet" in " ".join(p.get("hinweise") or []), "note": "; ".join(p.get("hinweise") or []),
             "quelle": p.get("datei"), "bestaetigt": dt.date.today().isoformat()}
    else:
        z = p["zeilen"][0]
        k = (p.get("kandidaten") or [None])[-1] or {}
        e = {"id": pid, "kind": "check", "date": p["datum"], "sport": p["sport"], "w": z.get("x"), "lactate": z.get("la"),
             "hr_avg": k.get("hr"), "hr_max": k.get("hr_max"), "np": k.get("np"), "drift": k.get("drift"),
             "block": p.get("block"), "activity": p.get("aktivitaet"), "zuordnung": p.get("zuordnung"),
             "note": "; ".join(p.get("hinweise") or []), "quelle": (z.get("quelle") or {}).get("stelle") or p.get("datei"),
             "bestaetigt": dt.date.today().isoformat()}
        # V5.9.6 laktat-drift-1.0: Zeitpunkt in der Einheit und Pause für die Messung mitnehmen (für «Einzelmessungen über die Zeit»)
        for f in ("t_s", "el_s", "pause_s", "pause_timer_s", "uhr", "kj_vor", "win_s", "hr30"):
            if k.get(f) is not None:
                e[f] = k[f]
        if z.get("pace_s") is not None:            # V6.1: Lauf-Messung aus der Garmin-Notiz mit Pace
            e["pace_s"] = z["pace_s"]
        if p.get("fenster"):
            e["fenster"] = p["fenster"]
    _upsert(D, "lactate", [e], idf=lambda x: x.get("id"), what="Laktat")
    p["status"] = "übernommen"
    return True


def laktatpunkt_uebernehmen(D, pid):
    """V5.9.3 (3c): «Laktat hier» aus dem Explorer nach Silas' Bestätigung auf der Seite als Kurzcheck übernehmen."""
    p = next((x for x in D.get("laktat_punkte", []) if x.get("id") == pid), None)
    if not p or p.get("status") != "vorschau":
        return False
    ab = p.get("abschnitt") or {}
    mmss = lambda s: f"{int(s) // 60}:{int(s) % 60:02d}" if isinstance(s, (int, float)) else "?"  # noqa: E731
    e = {"id": pid, "kind": "check", "date": p.get("datum"), "sport": p.get("sport"), "block": f"Explorer {mmss(ab.get('von'))}–{mmss(ab.get('bis'))}",
         "w": ab.get("w") if p.get("sport") != "lauf" else None, "pace_s": ab.get("pace") if p.get("sport") == "lauf" else None,
         "np": ab.get("np"), "hr_avg": ab.get("hr"), "hr_max": ab.get("hr_max"), "drift": ab.get("hr_anstieg"), "lactate": p.get("la"),
         "note": "aus Explorer" + (f"; {p['notiz']}" if p.get("notiz") else ""), "activity": p.get("act"),
         "quelle": f"{p.get('quelle') or 'Explorer'}, Abschnitt {mmss(ab.get('von'))}–{mmss(ab.get('bis'))} ({ab.get('grund') or 'Zuordnung'})",
         "bestaetigt": dt.date.today().isoformat()}
    # V7.6.2 laktat-hf-1.0: Zeit der Messung (el_s seit Start, t_s ohne Timer-Stopps) und Puls-Fenster vor der Messung, wenn gewählt
    if isinstance(p.get("t"), (int, float)):
        e["el_s"] = p["t"]
    if isinstance(p.get("t_timer"), (int, float)):
        e["t_s"] = p["t_timer"]
    if isinstance(ab.get("fenster_s"), (int, float)):
        e["fenster_s"] = ab["fenster_s"]
    if p.get("vorschau"):
        e["note"] += f"; Messung aus der Garmin-Notiz ({p['vorschau']})"
    _upsert(D, "lactate", [e], idf=lambda x: x.get("id"), what="Laktat")
    p["status"] = "übernommen"
    return True


MODELLE = ("kombiniert", "automatisch", "polarisiert", "pyramidal", "schwelle", "rennspezifisch")   # wie V64.MODELLE in js/v64.js (V8.5: automatisch-1.0)


INTENSITAET_STUFEN = ("locker", "schwelle", "alles")


def modell_pruefen(m):
    """V6.4 modell-1.0: Eintrag «modell» von der Seite → Fehlertext oder None (bekanntes Modell, Wechsel als Datum).
    V6.4.2 intensitaet-1.0/1.1: optional «intensitaet» = {schwimm, rad, lauf} mit «locker», «schwelle» oder «alles»."""
    if not isinstance(m, dict) or m.get("id") != "modell":
        return "kein Eintrag «modell»"
    if m.get("modell") not in MODELLE:
        return f"unbekanntes Modell {m.get('modell')!r}"
    try:                                                 # Audit V6.4 B22: nur JJJJ-MM-TT, wie die Seite liest (fromisoformat nähme auch «20270315»)
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(m.get("wechsel"))):
            raise ValueError
        dt.date.fromisoformat(str(m.get("wechsel")))
    except ValueError:
        return "Wechsel ist kein Datum"
    it = m.get("intensitaet")
    if it is not None:
        if not isinstance(it, dict) or not it:
            return "Intensität je Sportart ist keine Liste"
        for sp, st in it.items():
            if sp not in ("schwimm", "rad", "lauf"):
                return f"unbekannte Sportart {sp!r} bei der Intensität"
            if st not in INTENSITAET_STUFEN:
                return f"unbekannte Intensität {st!r} ({sp})"
    return None


def rennen_pruefen(D, r):
    """V9.99.6 rennen-erfassen-1.0: ein Rennen aus der Seite prüfen (gleiche Regeln wie js/rennen.js RN.pruefen; die Aktivitäten müssen es geben). Fehlertext oder None."""
    if not isinstance(r, dict):
        return "kein Eintrag"
    if not isinstance(r.get("id"), str) or not re.fullmatch(r"[a-z0-9-]{1,60}", r["id"]):
        return "Kennung fehlt oder ungültig"
    if not isinstance(r.get("name"), str) or not (1 <= len(r["name"].strip()) <= 80):
        return "Name 1–80 Zeichen"
    try:
        dt.date.fromisoformat(r.get("datum") or "")
    except (TypeError, ValueError):
        return "Datum fehlt"
    if r.get("sport") not in ("lauf", "rad", "triathlon"):
        return "Sportart lauf, rad oder triathlon"
    if r.get("serie") is not None and not (isinstance(r["serie"], str) and re.fullmatch(r"[a-z0-9-]{1,40}", r["serie"])):
        return "Serie ungültig"
    ak = r.get("aktivitaeten")
    if not isinstance(ak, list) or not (1 <= len(ak) <= 5) or not all(isinstance(x, str) and x for x in ak):
        return "1–5 Aktivitäten"
    ids = {str(a.get("id")) for a in D.get("activities", [])}
    fehlt = [x for x in ak if x not in ids]
    if fehlt:
        return "Aktivität nicht in den Daten"
    if r.get("offiziell") is not None:
        f = _offiziell_pruefen(r["offiziell"])
        if f:
            return f
    return None


def _ganz(x, lo, hi):
    return isinstance(x, int) and not isinstance(x, bool) and lo <= x <= hi


def _offiziell_pruefen(o):
    """V9.99.15 rennen-offiziell-1.0: offizielle Zeit und Platz eines Rennens (gleiche Regeln wie js/rennen.js RN.offiziellPruefen). Fehlertext oder None."""
    if not isinstance(o, dict):
        return "offizielle Zeit: kein Eintrag"
    if not _ganz(o.get("zeit_s"), 60, 48 * 3600):
        return "offizielle Zeit: ganze Sekunden zwischen 1 Minute und 48 Stunden"
    if o.get("platz") is not None and not _ganz(o["platz"], 1, 99999):
        return "offizieller Platz: ganze Zahl ab 1"
    if o.get("von") is not None and (o.get("platz") is None or not _ganz(o["von"], o["platz"], 99999)):
        return "offiziell von: ganze Zahl, nicht kleiner als der Platz, und nur mit Platz"
    for k in ("liste", "quelle"):
        if o.get(k) is not None and not (isinstance(o[k], str) and 1 <= len(o[k]) <= 40):
            return f"offiziell: {k} 1–40 Zeichen"
    k = o.get("kat")
    if k is not None:
        if not isinstance(k, dict) or not (isinstance(k.get("name"), str) and 1 <= len(k["name"]) <= 20) or not _ganz(k.get("platz"), 1, 99999):
            return "offiziell: Kategorie mit Name und Platz"
        if k.get("von") is not None and not _ganz(k["von"], k["platz"], 99999):
            return "offiziell: Kategorie von nicht kleiner als der Platz"
    return None


def v5_merge(D, N):
    """V5-Einträge aus der Seite (Export «Eingaben») oder dem Chat: Fueling, Befinden, Koppelläufe, Pläne, Tests, B1."""
    msg = []
    for key, src, idf in (("fueling", "fueling_add", lambda e: e["id"]), ("befinden", "befinden_add", lambda e: e["date"]),
                          ("langfahrt_plaene", "langfahrt_add", lambda e: e["id"]), ("test_entwuerfe", "test_entwurf_add", lambda e: e["id"]),
                          ("koppel", "koppel_set", lambda e: (e["bike"], e["run"])), ("schwimm_analysen", "coach_add", lambda e: e["id"]),
                          ("pb_offiziell", "pb_add", lambda e: e["id"]), ("css_tests", "css_add", lambda e: e["id"]), ("fehlerboard", "fehler_add", lambda e: e["id"]),
                          ("rpe", "rpe_add", lambda e: e["id"]), ("intervall_korr", "intervall_add", lambda e: e["id"]),
                          ("laktat_punkte", "laktat_punkte_add", lambda e: e["id"]), ("saison_plan", "saison_add", lambda e: e["id"]),
                          ("trainingsrouten", "trainingsrouten_add", lambda e: e["id"])):
        if N.get(src):
            items = N[src]
            if key == "laktat_punkte":                   # V5.9.3: schon übernommene Punkte bleiben übernommen (nie zurück auf «vorschau»)
                done = {x.get("id") for x in D.get("laktat_punkte", []) if x.get("status") == "übernommen"}
                items = [dict(e, status="übernommen") if e.get("id") in done else e for e in items]
            a, b = _upsert(D, key, items, idf)
            msg.append(f"{key}: {a} neu, {b} ersetzt")
    if "fueling_produkte" in N:
        D["fueling_produkte"] = N["fueling_produkte"]
    if isinstance(N.get("startorte"), list):              # V5.7: Startorte als ganze Liste (alte Fassung ins Audit)
        if D.get("startorte") != N["startorte"]:
            if D.get("startorte"):
                D.setdefault("audit", []).append({"zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds"), "was": "Startorte ersetzt", "alt": D["startorte"]})
            D["startorte"] = N["startorte"]
            msg.append(f"startorte: {len(N['startorte'])}")
    if N.get("fueling_quellen"):                         # A15: geprüfte Datenquellen für Einnahmen (ersetzt den alten Stand)
        D["fueling_quellen"] = N["fueling_quellen"]
    if N.get("test_archiv"):
        D["test_archiv"] = sorted(set(D.get("test_archiv", [])) | set(N["test_archiv"]))
    if N.get("notizen_set"):
        D.setdefault("notizen", {}).update(N["notizen_set"])
    if N.get("quelle_eingaben"):
        D.setdefault("audit", []).append({"zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds"), "was": "Eingaben eingespielt", **N["quelle_eingaben"]})
    for gid, w in (N.get("wx") or {}).items():          # Wetter je Aktivität (Garmin), nie überschreiben
        for a in D.get("activities", []):
            if (a.get("gid") == gid or a["id"] == gid) and not a.get("wx"):
                a["wx"] = w
    for z in N.get("zonen_add") or []:                  # neue Zonenversion nur mit Freigabe von Silas (V6.2.2: auch von der Seite, geprüft)
        fehler = zonen_pruefen(D, z)
        if fehler:
            msg.append(f"Zonen {z.get('id') if isinstance(z, dict) else '?'} nicht übernommen: {fehler}")
            if isinstance(z, dict) and z.get("id"):          # die Seite zeigt den Grund beim noch offenen Profil (V6.2.2)
                abg = [x for x in D.get("zonen_abgelehnt", []) if x.get("id") != z["id"]]
                abg.append({"id": z["id"], "grund": fehler, "zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds")})
                D["zonen_abgelehnt"] = abg[-20:]
            continue
        for old in D.setdefault("zonen", []):
            if old.get("status") == "aktiv" and old.get("id") != z["id"]:
                old["status"], old["gueltig_bis"] = "ersetzt", z["gueltig_ab"]
        _upsert(D, "zonen", [z], what="Zonenprofil")
        msg.append(f"Zonen {z['id']} übernommen (gültig ab {z['gueltig_ab']})")
        if str((z.get("methodik") or {}).get("art", "")).startswith("zonenvorschlag-"):
            D.setdefault("versions", {})["zonenvorschlag"] = {"v": z["methodik"]["art"], "text": "Zonen-Vorschlag aus LT1/LT2 (js/v62.js), gilt nur nach Bestätigung auf der Seite"}
    for pid in N.get("laktat_bestaetigt") or []:
        msg.append(f"B1 {pid}: {'übernommen' if laktat_uebernehmen(D, pid) else 'nicht gefunden oder schon übernommen'}")
    for pid in N.get("laktat_punkte_bestaetigt") or []:   # V5.9.3: Laktat aus dem Explorer, auf der Seite bestätigt
        msg.append(f"Laktat {pid}: {'als Kurzcheck übernommen' if laktatpunkt_uebernehmen(D, pid) else 'nicht gefunden oder schon übernommen'}")
    if N.get("routen_add"):                              # V5.9.3: gespeicherte Routen aller Geräte (nur verschlüsselt in data.enc.json)
        a, b = _upsert(D, "routes", N["routen_add"], what="Route")
        msg.append(f"routes: {a} neu, {b} ersetzt")
    for rid in N.get("routen_entfernt") or []:
        alt = next((r for r in D.get("routes", []) if r.get("id") == rid), None)
        if alt is not None:
            D["routes"] = [r for r in D["routes"] if r.get("id") != rid]
            D.setdefault("audit", []).append({"zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds"), "was": "Route entfernt", "id": rid, "alt": alt})
            msg.append(f"Route {rid} entfernt")
    if N.get("rennen_add") or N.get("rennen_entfernt"):   # V9.99.6 rennen-erfassen-1.0: Rennen von der Seite (D["rennen_ergebnisse"], nicht die Rennliste des Plans)
        ok_r = []
        for r in N.get("rennen_add") or []:
            fehler = rennen_pruefen(D, r)
            if fehler:
                msg.append(f"Rennen {r.get('id') if isinstance(r, dict) else '?'} nicht übernommen: {fehler}")
                continue
            ok_r.append(r)
        if ok_r:
            a, b = _upsert(D, "rennen_ergebnisse", ok_r, what="Rennen")
            msg.append(f"rennen_ergebnisse: {a} neu, {b} ersetzt")
        for rid in N.get("rennen_entfernt") or []:
            alt = next((r for r in D.get("rennen_ergebnisse", []) if r.get("id") == rid), None)
            if alt is not None:
                D["rennen_ergebnisse"] = [r for r in D["rennen_ergebnisse"] if r.get("id") != rid]
                D.setdefault("audit", []).append({"zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds"), "was": "Rennen entfernt", "id": rid, "alt": alt})
                msg.append(f"Rennen {rid} entfernt")
    gv = N.get("garmin_verlauf")                         # V6.2.3: Garmin-Datenexport über die Seite; füllt nur fehlende Tageswerte
    for G in (gv if isinstance(gv, list) else [gv] if gv else []):   # Audit V6.4 B9: mehrere Verläufe aus dem Eingang, jeder einzeln
        msg.append(garmin_export.einspielen(D, G))
    for m in N.get("modell_add") or []:                  # V6.4 modell-1.0: gewähltes Trainingsmodell (nur Vorschlag; Enduco/Garmin bleiben unverändert)
        fehler = modell_pruefen(m)
        if fehler:
            msg.append(f"Trainingsmodell nicht übernommen: {fehler}")
            continue
        a, b = _upsert(D, "plan_modell", [m], what="Trainingsmodell")
        msg.append(f"Trainingsmodell {m['modell']}" + (f" (Wechsel {m['wechsel']})" if m["modell"] == "kombiniert" else "") + (" übernommen" if a or b else " unverändert"))
    for w in N.get("planwahl_add") or []:                # V6.5 planwahl-1.0: welchem Plan Silas an einem Tag folgt (nur zum Vergleich)
        fehler = planwahl_pruefen(w)
        if fehler:
            msg.append(f"Wahl nicht übernommen: {fehler}")
            continue
        a, b = _upsert(D, "plan_wahl", [w], what="Wahl des Plans")
        if a or b:
            msg.append(f"Wahl {w['date']}: {w['wahl']}")
    for w in N.get("planwoche_add") or []:              # V6.6 eigenplan-1.0: Mein Plan einer Woche (ganze Woche; gleiche ID ersetzt mit Audit)
        vorher = next((x for x in D.get("plan_woche") or [] if isinstance(w, dict) and x.get("id") == w.get("id")), None)
        fehler = planwoche_pruefen(w, vorher)
        if fehler:
            msg.append(f"Mein Plan nicht übernommen: {fehler}")
            continue
        a, b = _upsert(D, "plan_woche", [w], what="Mein Plan")
        if a or b:
            msg.append(f"Mein Plan Woche {w['montag']}")
    for v in N.get("verfuegbarkeit_add") or []:         # V7.2 verfuegbarkeit-1.0: Zeit und Sportarten je Tag oder Wochentag (gleiche ID ersetzt mit Audit)
        fehler = verfuegbarkeit_pruefen(v)
        if fehler:
            msg.append(f"Verfügbarkeit nicht übernommen: {fehler}")
            continue
        a, b = _upsert(D, "plan_verfuegbarkeit", [v], what="Verfügbarkeit")
        if a or b:
            msg.append(f"Verfügbarkeit {v.get('date') or 'Wochentag ' + str(v.get('wt'))}" + (" zurückgesetzt" if v.get("entfernt") else ""))
    for a in N.get("aktivitaet_add") or []:             # V7.7 aktivitaet-plan-1.0: Aktivität draussen je Tag (gleiche ID ersetzt mit Audit, ältere Fassung nie)
        fehler = aktivitaet_pruefen(a)
        if fehler:
            msg.append(f"Aktivität draussen nicht übernommen: {fehler}")
            continue
        alt = next((x for x in D.get("plan_aktivitaeten") or [] if x.get("id") == a["id"]), None)
        if alt and str(alt.get("geaendert") or "") > str(a["geaendert"]):
            continue
        x, y = _upsert(D, "plan_aktivitaeten", [a], what="Aktivität draussen")
        if x or y:
            msg.append(f"Aktivität draussen {a['date']}" + (" entfernt" if a.get("entfernt") else f" ({a['art']}, {a['min']} min, {a['zone'].upper()})"))
    for a in N.get("datei_aktivitaet_add") or []:       # V9.99.94 datei-import-1.0: Aktivität aus .fit/.tcx – nie doppelt zu einer Einheit, die schon da ist (auch von Garmin)
        fehler = datei_aktivitaet_pruefen(a)
        if fehler:
            msg.append(f"Datei-Aktivität nicht übernommen: {fehler}")
            continue
        acts = D.setdefault("activities", [])
        dup = next((x for x in acts if x.get("id") == a["id"] or (x.get("date") == a["date"] and x.get("sport") == a["sport"]
                                                                  and abs(minutes(x.get("start", "00:00")) - minutes(a["start"])) <= 3)), None)
        if dup is not None:
            msg.append(f"Datei-Aktivität {a['date']} {a['start']} schon vorhanden ({dup.get('name') or dup.get('typ') or 'Aktivität'}): nichts doppelt gezählt")
            continue
        rec = {"id": a["id"], "sport": a["sport"], "typ": a["typ"], "name": a["name"], "date": a["date"], "start": a["start"],
               "km": round(float(a["km"]), 2), "hm": a["hm"], "dur": a["dur"],
               "tss": tss_for(a["sport"], a["dur"], a.get("hr"), a.get("np"), D.setdefault("config", {})), "src": "datei"}
        if a.get("indoor"):
            rec["indoor"] = True
        for k in ("hr", "watt", "np"):
            if a.get(k):
                rec[k] = a[k]
        acts.append(rec)
        acts.sort(key=lambda x: (x["date"], x.get("start", "")))
        msg.append(f"Datei-Aktivität {a['date']} {a['start']} ({a['typ']}, {a['dur'] // 60} min, TSS {rec['tss']}) übernommen")
    for v in N.get("verpflegung_add") or []:            # V8.1.1 verpflegung-1.0: Anpassung je Einheit (gleiche ID ersetzt mit Audit, ältere Fassung nie)
        fehler = verpflegung.pruefen(v)
        if fehler:
            msg.append(f"Verpflegung nicht übernommen: {fehler}")
            continue
        alt = next((x for x in D.get("plan_verpflegung") or [] if x.get("id") == v["id"]), None)
        if alt and str(alt.get("geaendert") or "") > str(v["geaendert"]):
            continue
        x, y = _upsert(D, "plan_verpflegung", [v], what="Verpflegung je Einheit")
        if x or y:
            msg.append(f"Verpflegung {v['datum']}" + (" zurück auf die Empfehlung" if v.get("entfernt") else " angepasst"))
    for c in N.get("tagescoach_add") or []:             # V8.3 tagescoach-1.0: Entscheid zu einem Vorschlag (gleiche ID: der spätere Zeitpunkt gilt, alte Fassung ins Audit)
        fehler = tagescoach.pruefen(c)
        if fehler:
            msg.append(f"Coach-Entscheid nicht übernommen: {fehler}")
            continue
        alt = next((x for x in D.get("coach_entscheide") or [] if x.get("id") == c["id"]), None)
        if alt and str(alt.get("am") or "") > str(c["am"]):
            continue
        x, y = _upsert(D, "coach_entscheide", [c], what="Coach-Entscheid")
        if x or y:
            msg.append(f"Coach {c['date']}: {c['status']}")
    for g in N.get("garmin_senden_add") or []:          # V6.6 garmin-senden-1.0: Auftrag je Tag; gesendet wird im Nacht-Update (tools/garmin_senden.py)
        fehler = garmin_senden.pruefen(g)
        if fehler:
            msg.append(f"Garmin-Auftrag nicht übernommen: {fehler}")
            if isinstance(g, dict) and g.get("id"):       # die Seite zeigt den Grund (und räumt den Auftrag auf dem Gerät weg)
                ab = [x for x in D.get("garmin_abgelehnt") or [] if not (x.get("id") == g.get("id") and x.get("erstellt") == g.get("erstellt"))]
                D["garmin_abgelehnt"] = (ab + [{"id": str(g.get("id")), "erstellt": g.get("erstellt"), "grund": fehler,
                                                "zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds")}])[-20:]
            continue
        L = D.setdefault("garmin_auftraege", [])
        i = next((k for k, x in enumerate(L) if isinstance(x, dict) and x.get("id") == g["id"]), None)
        if i is not None and str(L[i].get("erstellt") or "") >= str(g.get("erstellt") or ""):
            continue                                     # schon bekannt (gleiche oder neuere Fassung) – nie zweimal senden
        if i is not None:                                # Audit ohne die Workouts (die stehen in plan_garmin bzw. im neuen Auftrag)
            x = L[i]
            D.setdefault("audit", []).append({"zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds"), "was": "Garmin-Auftrag ersetzt", "id": g["id"],
                                              "alt": {"modus": x.get("modus"), "erstellt": x.get("erstellt"), "status": x.get("status"),
                                                      "fassungen": {u.get("uid"): u.get("fassung") for u in x.get("einheiten") or [] if isinstance(u, dict)}}})
            L[i] = dict(g, status="offen")
        else:
            L.append(dict(g, status="offen"))
        msg.append(f"Garmin-Auftrag {g['date']} ({g['modus']})")
    for g in N.get("strecke_senden_add") or []:         # V9.14.0 strecken-senden-1.0 (Routen 7.2): Auftrag je Strecke, nur mit Ja; hochgeladen wird im Update (tools/strecken_senden.py)
        fehler = strecken_senden.pruefen(g)
        if fehler:
            msg.append(f"Strecken-Auftrag nicht übernommen: {fehler}")
            if isinstance(g, dict) and g.get("id"):       # die Seite zeigt den Grund (und räumt den Auftrag auf dem Gerät weg)
                ab = [x for x in D.get("strecken_abgelehnt") or [] if not (x.get("id") == g.get("id") and x.get("erstellt") == g.get("erstellt"))]
                D["strecken_abgelehnt"] = (ab + [{"id": str(g.get("id")), "erstellt": g.get("erstellt"), "grund": fehler,
                                                  "zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds")}])[-20:]
            continue
        L = D.setdefault("strecken_auftraege", [])
        i = next((k for k, x in enumerate(L) if isinstance(x, dict) and x.get("id") == g["id"]), None)
        if i is not None and str(L[i].get("erstellt") or "") >= str(g.get("erstellt") or ""):
            continue                                     # schon bekannt (gleiche oder neuere Fassung) – nie zweimal hochladen
        bekannt = dict(L[i].get("fassungen") or {}) if i is not None else {}        # Prüfsumme → Garmin-ID aller schon hochgeladenen Fassungen dieser Strecke
        if i is not None and L[i].get("status") == "gesendet" and L[i].get("garmin_id"):
            bekannt[L[i].get("pruefsumme")] = L[i]["garmin_id"]
        if g["pruefsumme"] in bekannt:                   # nie zweimal hochladen: eine schon hochgeladene Fassung ist in Garmin Connect
            ab = [x for x in D.get("strecken_abgelehnt") or [] if not (x.get("id") == g["id"] and x.get("erstellt") == g.get("erstellt"))]
            D["strecken_abgelehnt"] = (ab + [{"id": g["id"], "erstellt": g.get("erstellt"), "grund": "diese Fassung ist schon in Garmin Connect",
                                              "zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds")}])[-20:]
            msg.append(f"Strecke {g['id']}: gleiche Fassung ist schon in Garmin Connect")
            continue
        neu = dict(g, status="offen")
        if bekannt:
            neu["fassungen"] = bekannt
        if i is not None:                                # Audit ohne die GPX-Datei; eine ältere Fassung in Garmin bleibt dort (nie von selbst gelöscht)
            x = L[i]
            D.setdefault("audit", []).append({"zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds"), "was": "Strecken-Auftrag ersetzt", "id": g["id"],
                                              "alt": {"erstellt": x.get("erstellt"), "status": x.get("status"), "pruefsumme": x.get("pruefsumme"), "garmin_id": x.get("garmin_id")}})
            if x.get("status") == "gesendet" and x.get("garmin_id"):
                neu["ersetzt_garmin_id"] = x["garmin_id"]
            elif x.get("ersetzt_garmin_id"):
                neu["ersetzt_garmin_id"] = x["ersetzt_garmin_id"]
            L[i] = neu
        else:
            L.append(neu)
        msg.append(f"Strecken-Auftrag {g['id']} ({g['km']:.1f} km, {g['typ']})")
    for x in N.get("ampel_add") or []:                   # V7.4 ampel-plan-1.0: Entscheid der Ampel je Tag (Seite oder Morgen-Update), «Trotzdem wie geplant»
        fehler = ampel_pruefen(x)
        if fehler:
            msg.append(f"Ampel nicht übernommen: {fehler}")
            continue
        L = D.setdefault("ampel_anpassung", [])
        i = next((k for k, y in enumerate(L) if isinstance(y, dict) and y.get("id") == x["id"]), None)
        neu = ampel_zusammen(L[i] if i is not None and not ampel_pruefen(L[i]) else None, x)
        if i is None:
            L.append(neu)
        elif L[i] != neu:
            D.setdefault("audit", []).append({"zeit": dt.datetime.now(ZRH).isoformat(timespec="seconds"), "was": "Ampel-Entscheid ersetzt", "id": x["id"], "alt": L[i]})
            L[i] = neu
        else:
            continue
        msg.append(f"Ampel {x['date']}: {neu['status']}" + (" (trotzdem wie geplant)" if (neu.get("trotzdem") or {}).get("an") else ""))
    for x in N.get("planeinstellung_add") or []:         # V7.5 planeinstellungen-1.0: Einstellungen je Gruppe (gleiche ID ersetzt mit Audit, ältere Fassung nie)
        fehler = planeinstellung_pruefen(x)
        if fehler:
            msg.append(f"Planeinstellung nicht übernommen: {fehler}")
            continue
        alt = next((y for y in D.get("plan_einstellungen") or [] if isinstance(y, dict) and y.get("id") == x["id"]), None)
        if alt and str(alt.get("geaendert") or "") > str(x.get("geaendert") or ""):
            continue                                     # die Daten haben schon eine neuere Fassung (anderes Gerät)
        a, b = _upsert(D, "plan_einstellungen", [x], what="Planeinstellung")
        if a or b:
            msg.append(f"Planeinstellung {x['id']}")
    if msg:
        print("V5:", "; ".join(msg))


PE_HILFSMITTEL = ("brett", "pullbuoy", "flossen", "paddles")
PE_STILE = ("ruecken", "brust")                        # Kraul immer dabei, Delfin plant die Seite nicht
PE_START_IDS = ("pe-start", "pe-basis-schwimm", "pe-basis-rad", "pe-basis-lauf", "pe-kraft", "pe-lang", "pe-sportart")   # V7.6: gelten ab der Woche nach dem Speichern (vorher); V7.6.1 pe-lang; V8.4.1 pe-sportart
PE_SPORTARTEN = ("triathlon", "rad", "lauf")            # V8.4.1 sportart-1.0 (wie V75.SPORTARTEN)


def _rennen_pruefen(r):
    """V9.90.2 rennen-1.0: ein Eintrag der Rennliste von pe-rennen (gleiche Regeln wie V75.rennenPruefen) → Fehlertext oder None."""
    def zahl_in(x, g):
        return isinstance(x, (int, float)) and not isinstance(x, bool) and g[0] <= x <= g[1]

    def opt_in(x, g):
        return x is None or zahl_in(x, g)

    if not isinstance(r, dict):
        return "Rennen: kein Eintrag"
    rid = r.get("rid")
    if not isinstance(rid, str) or not re.fullmatch(r"[a-z0-9-]{1,40}", rid):
        return "Rennen: Kennung fehlt"
    if r.get("weg") is True:
        return None if re.fullmatch(r"c-\d{4}-\d{2}-\d{2}", rid) else "Rennen: ausblenden nur für Rennen aus den Daten"
    name, short = r.get("name"), r.get("short")
    if not isinstance(name, str) or len(name.strip()) < 1 or len(name) > 60:
        return "Rennen: Name 1–60 Zeichen"
    if not isinstance(short, str) or len(short.strip()) < 1 or len(short) > 20:
        return "Rennen: Kurzname 1–20 Zeichen"
    if not _pe_datum(r.get("date")):
        return "Rennen: Datum fehlt"
    if r.get("prio") not in ("A", "B", "C"):
        return "Rennen: Priorität A, B oder C"
    sport = r.get("sport")
    if sport not in ("triathlon", "lauf", "trail", "rad", "mtb", "ski", "schwimm"):
        return "Rennen: Sportart wählen"
    z = r.get("ziel_s")
    if z is not None and not (zahl_in(z, (60, 604800)) and float(z).is_integer()):
        return "Rennen: Zielzeit zwischen 1 min und 7 Tagen"
    if sport == "triathlon":
        k = r.get("klasse")
        if k is not None and k not in ("eigen", "sprint", "olympisch", "halb", "lang"):
            return "Rennen: Klasse unbekannt"
        if not zahl_in(r.get("schwimm_m"), (50, 100000)):
            return "Rennen: Schwimmstrecke in m (50–100000)"
        if not zahl_in(r.get("rad_km"), (1, 1000)):
            return "Rennen: Radstrecke in km (1–1000)"
        if not zahl_in(r.get("lauf_km"), (0.5, 300)):
            return "Rennen: Laufstrecke in km (0,5–300)"
        if not opt_in(r.get("rad_hm"), (0, 20000)) or not opt_in(r.get("lauf_hm"), (0, 20000)):
            return "Rennen: Höhenmeter 0–20000"
        return None
    if sport == "schwimm":
        return None if zahl_in(r.get("schwimm_m"), (50, 100000)) else "Rennen: Schwimmstrecke in m (50–100000)"
    if sport == "ski":
        if not zahl_in(r.get("hm"), (50, 20000)):
            return "Rennen: Aufstieg in Hm (50–20000)"
        return None if opt_in(r.get("km"), (0.5, 200)) else "Rennen: Strecke in km (0,5–200)"
    if not zahl_in(r.get("km"), (0.5, 1000)):
        return "Rennen: Strecke in km (0,5–1000)"
    return None if opt_in(r.get("hm"), (0, 20000)) else "Rennen: Höhenmeter 0–20000"


def _pe_datum(s):
    if not isinstance(s, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
        return None
    try:
        return dt.date.fromisoformat(s)
    except ValueError:
        return None


PE_GARMIN_MODI = ("aus", "haekchen", "alle")             # V9.6 garmin-auto-1.0


def garmin_ab_ok(s):
    """«Senden ab» am Vortag: hh:mm in 15-min-Schritten von 20:00 bis 23:30."""
    return isinstance(s, str) and re.fullmatch(r"2[0-3]:(00|15|30|45)", s) is not None and "20:00" <= s <= "23:30"


def planeinstellung_pruefen(e):
    """V7.5 planeinstellungen-1.0 (gleiche Regeln wie V75.pruefen): Eintrag je Gruppe → Fehlertext oder None.
    pe-start {art fitness/aufteilung} und pe-basis-schwimm/-rad/-lauf {wert None oder ganze Zahl 0–200} (basis-1.1, Variante A, Silas' Wahl 17.11.2026);
    pe-steigerung {wert 50–150 in 5er-Schritten}; pe-indoor-rad/-lauf {von, bis als Datum, bis nicht vor von, höchstens 366 Tage; beide None = keine
    Phase}; pe-schwimm {hilfsmittel ⊆ brett/pullbuoy/flossen/paddles, pool None/25/50, stile ⊆ ruecken/brust, je ohne Doppel, anfaenger optional ja/nein};
    V7.6 kraft-plan-1.0: pe-kraft {aktiv ja/nein, wt 1–7 (nötig, wenn aktiv), uhrzeit hh:mm in 5-min-Schritten, dauer 15–180 in 5er-Schritten, notiz ≤ 500
    Zeichen} und pe-kraft-<Montag> {aus ja/nein und/oder tag in dieser Woche, uhrzeit; entfernt = zurück zur Regel}. geaendert optional als Zeitpunkt.
    V7.6: Start, Basis-Fitness und Krafttraining gelten ab der Woche nach dem Speichern und tragen optional vorher = die Fassung, die in der Woche des
    Speicherns noch gilt (mit geaendert, ohne eigenes vorher, gleiche Regeln) – sonst fiele die laufende Woche nach dem Ersetzen auf den Standard."""
    if not isinstance(e, dict):
        return "kein Eintrag"
    def zeit_ok(g):
        try:
            dt.datetime.fromisoformat(str(g).replace("Z", "+00:00"))
            return True
        except ValueError:
            return False
    g = e.get("geaendert")
    if g is not None and not (isinstance(g, str) and zeit_ok(g)):
        return "Zeitpunkt der Änderung ungültig"
    v = e.get("vorher")
    if v is not None:
        if e.get("id") not in PE_START_IDS:
            return "vorherige Fassung nur bei Start, Basis-Fitness, Krafttraining, langen Einheiten und Sportart"
        if not isinstance(v, dict) or v.get("vorher") is not None or not isinstance(v.get("geaendert"), str) or not zeit_ok(v.get("geaendert")):
            return "vorherige Fassung ungültig"
        f = planeinstellung_pruefen({**v, "id": e.get("id")})
        if f:
            return "vorherige Fassung: " + f
    zahl = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
    teil = lambda x, erlaubt: isinstance(x, list) and all(k in erlaubt for k in x) and len(set(x)) == len(x)
    i = e.get("id")
    uhr = lambda u: isinstance(u, str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5][05]", u) is not None
    ganz = lambda v: zahl(v) and float(v).is_integer()
    kw = re.fullmatch(r"pe-kraft-(\d{4}-\d{2}-\d{2})", i) if isinstance(i, str) else None
    if kw:
        mo = _pe_datum(kw.group(1))
        if not mo or mo.weekday() != 0:
            return "Woche: Montag als Datum"
        if e.get("entfernt") is True:
            return None
        if e.get("aus") is not None and not isinstance(e.get("aus"), bool):
            return "Auslassen ja oder nein"
        if e.get("tag") is not None:
            t = _pe_datum(e.get("tag"))
            if not t or not (mo <= t <= mo + dt.timedelta(days=6)):
                return "Tag in dieser Woche"
        if e.get("uhrzeit") is not None and not uhr(e.get("uhrzeit")):
            return "Uhrzeit hh:mm in 5-min-Schritten"
        return None if e.get("aus") is True or e.get("tag") is not None else "auslassen oder einen Tag wählen"
    def tage_ok(L):
        return isinstance(L, list) and all(ganz(x) and 1 <= x <= 7 for x in L) and len(set(L)) == len(L)
    if i == "pe-kraft":                                  # kraft-plan-1.1: modus auto (mögliche Tage) oder fest (Wochentag); ohne modus = fest
        if not isinstance(e.get("aktiv"), bool):
            return "Krafttraining an oder aus"
        if e.get("modus") is not None and e.get("modus") not in ("auto", "fest"):
            return "Tag automatisch oder fest"
        w = e.get("wt")
        if w is not None and not (ganz(w) and 1 <= w <= 7):
            return "Wochentag 1–7"
        if e.get("tage") is not None and not tage_ok(e.get("tage")):
            return "mögliche Tage 1–7, jeder einmal"
        if e.get("aktiv") and e.get("modus") == "auto" and not (isinstance(e.get("tage"), list) and e.get("tage")):
            return "mögliche Tage fehlen"
        if e.get("aktiv") and e.get("modus") != "auto" and w is None:
            return "Wochentag fehlt"
        if e.get("uhrzeit") is not None and not uhr(e.get("uhrzeit")):
            return "Uhrzeit hh:mm in 5-min-Schritten"
        d = e.get("dauer")
        if d is not None and not (ganz(d) and 15 <= d <= 180 and int(d) % 5 == 0):
            return "Dauer 15–180 min in 5-min-Schritten"
        n = e.get("notiz")
        if n is not None and not (isinstance(n, str) and len(n) <= 500):
            return "Notiz höchstens 500 Zeichen"
        return None
    if i == "pe-garmin":                                 # V9.6 garmin-auto-1.0 (gleiche Regeln wie V75.pruefen)
        if e.get("modus") not in PE_GARMIN_MODI:
            return "Automatisch senden: aus, nur Tage mit Häkchen oder alle Tage"
        if e.get("ab") is not None and not garmin_ab_ok(e.get("ab")):
            return "Senden ab: 20:00–23:30 in 15-min-Schritten"
        return None
    if i == "pe-sportart":                               # V8.4.1 sportart-1.0
        return None if e.get("art") in PE_SPORTARTEN else "Sportart: Triathlon, Rad oder Laufen"
    if i == "pe-start":
        return None if e.get("art") in ("fitness", "aufteilung") else "Start: Basis-Fitness oder Aufteilung"
    if i == "pe-lang":                                   # verfuegbarkeit-1.1: bevorzugte Tage für lange Einheiten
        for k in ("rad", "lauf"):
            if e.get(k) is not None and not tage_ok(e.get(k)):
                return "Tage für lange Einheiten 1–7, jeder einmal"
        return None
    if i in ("pe-basis-schwimm", "pe-basis-rad", "pe-basis-lauf"):
        w = e.get("wert")
        return None if w is None or (zahl(w) and float(w).is_integer() and 0 <= w <= 200) else "Basis-Fitness 0–200 als ganze Zahl"
    if i == "pe-steigerung":
        w = e.get("wert")
        return None if zahl(w) and float(w).is_integer() and 50 <= w <= 150 and int(w) % 5 == 0 else "Steigerung 50–150 % in 5er-Schritten"   # 100.0 aus JSON wie in JS gültig
    if i in ("pe-indoor-rad", "pe-indoor-lauf"):
        if e.get("von") is None and e.get("bis") is None:
            return None
        von, bis = _pe_datum(e.get("von")), _pe_datum(e.get("bis"))
        if not von or not bis:
            return "Indoor-Phase: von und bis als Datum"
        if bis < von:
            return "Indoor-Phase: «bis» liegt vor «von»"
        if (bis - von).days + 1 > 366:
            return "Indoor-Phase höchstens ein Jahr"
        return None
    if i == "pe-rennen":                                 # V9.90.2 rennen-1.0 (gleiche Regeln wie js/v75.js: V75.rennenPruefen)
        liste = e.get("liste")
        if not isinstance(liste, list) or len(liste) > 20:
            return "Rennen: Liste mit höchstens 20 Einträgen"
        ids = set()
        for r in liste:
            f = _rennen_pruefen(r)
            if f:
                return f
            if r["rid"] in ids:
                return "Rennen: jede Kennung nur einmal"
            ids.add(r["rid"])
        return None
    if i == "pe-lager":                                  # V9.90.0 trainingslager-1.0 (gleiche Regeln wie js/v75.js)
        if "liste" in e:                                 # V9.92.0 trainingslager-1.1: mehrere Lager
            L = e.get("liste")
            if not isinstance(L, list) or len(L) > 6:
                return "Trainingslager: Liste mit höchstens 6 Einträgen"
            for l in L:
                if not isinstance(l, dict) or "liste" in l or l.get("von") is None or l.get("bis") is None:
                    return "Trainingslager: von und bis als Datum"
                f = planeinstellung_pruefen({"id": "pe-lager", "von": l.get("von"), "bis": l.get("bis"), "umfang": l.get("umfang")})
                if f:
                    return f
            S = sorted(L, key=lambda l: l["von"])
            if any(b["von"] <= a["bis"] for a, b in zip(S, S[1:])):
                return "Trainingslager dürfen sich nicht überschneiden"
            return None
        if e.get("von") is None and e.get("bis") is None:
            return None
        von, bis = _pe_datum(e.get("von")), _pe_datum(e.get("bis"))
        if not von or not bis:
            return "Trainingslager: von und bis als Datum"
        if bis < von:
            return "Trainingslager: «bis» liegt vor «von»"
        n = (bis - von).days + 1
        if n < 3:
            return "Trainingslager mindestens 3 Tage"
        if n > 28:
            return "Trainingslager höchstens 28 Tage"
        u = e.get("umfang")
        if u is not None and not (zahl(u) and float(u).is_integer() and 110 <= u <= 160 and int(u) % 5 == 0):
            return "Umfang 110–160 % in 5er-Schritten"
        return None
    if i == "pe-urlaub":                                 # V9.99.21 urlaub-1.0 (gleiche Regeln wie js/v75.js)
        L = e.get("liste")
        if not isinstance(L, list) or len(L) > 12:
            return "Urlaub: Liste mit höchstens 12 Einträgen"
        for u in L:
            if not isinstance(u, dict):
                return "Urlaub: von und bis als Datum"
            von, bis = _pe_datum(u.get("von")), _pe_datum(u.get("bis"))
            if not von or not bis:
                return "Urlaub: von und bis als Datum"
            if bis < von:
                return "Urlaub: «bis» liegt vor «von»"
            if (bis - von).days + 1 > 60:
                return "Urlaub höchstens 60 Tage"
            n = u.get("notiz")
            if n is not None and not (isinstance(n, str) and len(n) <= 200):
                return "Notiz höchstens 200 Zeichen"
        S = sorted(L, key=lambda u: u["von"])
        if any(b["von"] <= a["bis"] for a, b in zip(S, S[1:])):
            return "Urlaub darf sich nicht überschneiden"
        return None
    if i == "pe-schwimm":
        if not teil(e.get("hilfsmittel"), PE_HILFSMITTEL):
            return "unbekanntes Hilfsmittel"
        p = e.get("pool")
        if p is not None and not (zahl(p) and p in (25, 50)):
            return "Bahnlänge 25 oder 50 m"
        if not teil(e.get("stile"), PE_STILE):
            return "unbekannter Stil"
        if e.get("anfaenger") is not None and not isinstance(e.get("anfaenger"), bool):
            return "Anfänger-Modus ja oder nein"
        if e.get("kurs_bis") is not None and _pe_datum(e.get("kurs_bis")) is None:      # V7.6.2 kurs-1.0
            return "Schwimmkurs: letzter Kurstag als Datum"
        if e.get("kurs_nur") is not None and not isinstance(e.get("kurs_nur"), bool):
            return "Schwimmkurs: nur Schwimmen ja oder nein"
        if e.get("kurs_von") is not None and _pe_datum(e.get("kurs_von")) is None:      # V9.99.124 kurs-bloecke-1.0 (gleiche Regeln wie js/v75.js)
            return "Schwimmkurs: erster Kurstag als Datum"
        ka = e.get("kurs_aus")                            # V9.99.153 kurs-ausfall-1.0 (gleiche Regeln wie js/v75.js)
        if ka is not None and not (isinstance(ka, list) and len(ka) <= 30 and all(isinstance(d, str) and _pe_datum(d) is not None for d in ka) and len(set(ka)) == len(ka)):
            return "Schwimmkurs: Tage ohne Kurs als Liste von Daten (höchstens 30)"
        if e.get("kurs_gefragt") is not None and _pe_datum(e.get("kurs_gefragt")) is None:
            return "Schwimmkurs: Datum der Rückfrage"
        if e.get("kurs_von") is not None and e.get("kurs_bis") is not None and e.get("kurs_von") > e.get("kurs_bis"):
            return "Schwimmkurs: der erste Kurstag liegt nach dem letzten"
        n = e.get("neo_s")                                # V9.99.124 neopren-tempo-1.0 (gleiche Regeln wie js/v75.js)
        if n is not None and not (zahl(n) and 50 <= n <= 300):
            return "Tempo im Neopren: Sekunden pro 100 m zwischen 50 (0:50) und 300 (5:00)"
        return None
    if i == "pe-status":                                 # V9.99.1 status-1.0 (gleiche Regeln wie js/v75.js)
        if e.get("art") not in ("aktiv", "krank", "verletzt", "pause"):
            return "Status: Aktiv, Krank, Verletzt oder Trainingspause"
        if e.get("art") != "aktiv" and _pe_datum(e.get("ab")) is None:
            return "Status: «ab» als Datum"
        sp = e.get("sport")
        if sp is not None:                               # V9.99.122 status-sport-1.0: bei «Verletzt» die Sportarten, die noch gehen (gleiche Regeln wie js/v75.js)
            if e.get("art") != "verletzt":
                return "Status: Sportarten nur bei «Verletzt»"
            if not isinstance(sp, list) or not sp or len(sp) > 3 or len(set(sp)) != len(sp) or any(x not in ("schwimm", "rad", "lauf") for x in sp):
                return "Status: Sportarten Schwimmen, Rad oder Laufen"
        k = e.get("krank")
        if k is not None:                                # V9.99.25 krank-rueckkehr-1.0: letzte Krankheit (von … bis), nur bei «Aktiv» (gleiche Regeln wie js/v75.js)
            if e.get("art") != "aktiv" or not isinstance(k, dict):
                return "Status: Krankheit nur bei «Aktiv» mit von und bis"
            von, bis = _pe_datum(k.get("von")), _pe_datum(k.get("bis"))
            if von is None or bis is None:
                return "Status: Krankheit von und bis als Datum"
            if bis < von or (bis - von).days > 120:
                return "Status: Krankheit bis nicht vor von, höchstens 120 Tage"
            if k.get("grund") is not None and k.get("grund") not in ("krank", "verletzt", "pause"):   # V9.99.77 pause-rueckkehr-1.0 (gleiche Regel wie js/v75.js)
                return "Status: Grund Krank, Verletzt oder Pause"
        return None
    if i == "pe-verpflegung":                            # V8.1.1 verpflegung-1.0: Produkte unterwegs/davor/danach, Glukose + Fruktose, höchstens g/h
        return verpflegung.einstellung_pruefen(e)
    return "unbekannte Einstellung"


AMPEL_STATUS = ("wie_geplant", "vorsichtig", "krank")
AMPEL_STAND = ("bereit", "normal", "vorsichtig", "nicht beurteilbar")


def _zeit_iso(s):
    try:
        t = dt.datetime.fromisoformat(str(s).replace("Z", "+00:00"))
        return t if t.tzinfo else t.replace(tzinfo=ZRH)
    except ValueError:
        return None


def ampel_pruefen(x):
    """V7.4 ampel-plan-1.0 (gleiche Regeln wie V74.pruefen in js/v74.js): Entscheid der Ampel für einen Tag → Fehlertext oder None.
    ID «aa-JJJJ-MM-TT», Entscheid wie_geplant/vorsichtig/krank, Ampel-Stand, höchstens 6 Gründe, Quelle seite/morgen-update, Zeitpunkt am selben Tag
    (±1,5 Tage um Mittag), «Trotzdem» als {an: ja/nein, am: Zeitpunkt}."""
    if not isinstance(x, dict):
        return "kein Eintrag"
    ds = str(x.get("date") or "")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", ds):
        return "kein Datum"
    try:
        d = dt.date.fromisoformat(ds)
    except ValueError:
        return "kein Datum"
    if x.get("id") != "aa-" + ds:
        return "ID passt nicht zum Datum"
    if x.get("status") not in AMPEL_STATUS:
        return "unbekannter Entscheid"
    if x.get("ampel") not in AMPEL_STAND:
        return "unbekannter Ampel-Stand"
    g = x.get("gruende")
    if not isinstance(g, list) or len(g) > 6 or any(not isinstance(t, str) or len(t) > 300 for t in g):
        return "Gründe ungültig"
    if not isinstance(x.get("morgenwerte"), bool):
        return "Morgenwerte ja oder nein"
    if x.get("quelle") not in ("seite", "morgen-update"):
        return "unbekannte Quelle"
    t = _zeit_iso(x.get("geaendert"))
    if not t:
        return "ohne Zeitpunkt"
    if abs((t - dt.datetime.combine(d, dt.time(12, 0), dt.timezone.utc)).total_seconds()) > 1.5 * 86400:
        return "Entscheid nicht am selben Tag"
    tz = x.get("trotzdem")
    if tz is not None and not (isinstance(tz, dict) and isinstance(tz.get("an"), bool) and _zeit_iso(tz.get("am"))):
        return "«Trotzdem» ungültig"
    an = x.get("angenommen")                                         # V9.8 ampel-plan-1.3: «Akzeptieren» des Vorschlags
    if an is not None and not (isinstance(an, dict) and isinstance(an.get("an"), bool) and _zeit_iso(an.get("am"))):
        return "«Akzeptieren» ungültig"
    return None


def ampel_zusammen(alt, neu):
    """Zwei Fassungen desselben Tages (gleiche Regel wie V74.zusammen): Entscheid aus der neueren (geaendert), «Trotzdem» aus der zuletzt
    gedrückten (am) – eine spät eingespielte Eingabe vom Handy hebt so den Entscheid des Morgen-Updates nicht auf und umgekehrt."""
    L = sorted([x for x in (alt, neu) if isinstance(x, dict)], key=lambda x: _zeit_iso(x["geaendert"]))
    out = dict(L[-1])
    for k in ("trotzdem", "angenommen"):                             # V9.8: «Akzeptieren» wie «Trotzdem» – die zuletzt gedrückte Antwort zählt
        T = sorted([x[k] for x in L if isinstance(x.get(k), dict)], key=lambda t: _zeit_iso(t["am"]))
        if T:
            out[k] = T[-1]
        else:
            out.pop(k, None)
    return out


PLANWAHL = ("enduco", "vorschlag", "frei")


def planwahl_pruefen(w):
    """V6.5 planwahl-1.0: Eintrag «planwahl» von der Seite → Fehlertext oder None (ID «pw-JJJJ-MM-TT», Datum, Wahl)."""
    if not isinstance(w, dict):
        return "kein Eintrag"
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(w.get("date"))):
            raise ValueError
        dt.date.fromisoformat(str(w.get("date")))
    except ValueError:
        return "kein Datum"
    if w.get("id") != "pw-" + w["date"]:
        return "ID passt nicht zum Datum"
    if w.get("wahl") not in PLANWAHL:
        return f"unbekannte Wahl {w.get('wahl')!r}"
    return None


VF_SPORT = ("schwimm", "rad", "lauf")
VF_DRAUSSEN = ("skitour", "langlauf", "trail", "wandern")      # V9.99.132 verfuegbarkeit-draussen-1.0 (wie V66.VF_DRAUSSEN)


AKTIVITAET_ARTEN = ("skitour", "wandern", "langlauf", "trail")


def aktivitaet_pruefen(a):
    """V7.7 aktivitaet-plan-1.0: Aktivität draussen «ak-JJJJ-MM-TT» – gleiche Regeln wie V77.pruefen (js/v77.js). → None oder Grund."""
    if not isinstance(a, dict):
        return "kein Eintrag"
    d = a.get("date")
    try:
        ok = isinstance(d, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", d) is not None and dt.date.fromisoformat(d).isoformat() == d
    except ValueError:
        ok = False
    if not ok:
        return "Datum fehlt"
    if a.get("id") != "ak-" + d:
        return "Kennung passt nicht zum Datum"
    g = a.get("geaendert")
    try:
        g_ok = isinstance(g, str) and dt.datetime.fromisoformat(g.replace("Z", "+00:00")) is not None
    except ValueError:
        g_ok = False
    if not g_ok:
        return "ohne Zeitpunkt der Änderung"
    if "entfernt" in a and a["entfernt"] is not True:
        return "entfernt nur ja"
    if a.get("entfernt") is True:
        return None
    if a.get("art") not in AKTIVITAET_ARTEN:
        return "unbekannte Aktivität"
    m = a.get("min")
    if isinstance(m, bool) or not isinstance(m, int) or not 60 <= m <= 600 or m % 15:
        return "Dauer 1–10 h in 15-min-Schritten"
    if a.get("zone") not in (("z1", "z2", "z3") if a["art"] == "wandern" else ("z1", "z2", "z3", "z4", "z5")):   # V9.99.129 aktivitaet-intensitaet-1.0 (wie V77.pruefen)
        return "Intensität passt nicht zur Aktivität"
    u = a.get("uhrzeit")
    if u is not None and (not isinstance(u, str) or not re.fullmatch(r"([01]\d|2[0-3]):[0-5][05]", u)):
        return "Uhrzeit hh:mm in 5-min-Schritten"
    n = a.get("notiz")
    if n is not None and (not isinstance(n, str) or len(n) > 300):
        return "Notiz höchstens 300 Zeichen"
    return None


DATEI_SPORT = ("rad", "lauf", "schwimm", "wandern", "ski", "andere")
DATEI_FELDER = ("id", "date", "start", "sport", "typ", "name", "dur", "km", "hm", "quelle", "format", "geaendert", "indoor", "hr", "watt", "np")


def datei_aktivitaet_pruefen(a, heute=None):
    """V9.99.94 datei-import-1.0: Aktivität aus .fit/.tcx («f» + 8 Hex) – gleiche Regeln wie AIMP.pruefen (js/datei-import.js). → None oder Grund."""
    def ganz(v, lo, hi):
        return isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi
    if not isinstance(a, dict):
        return "kein Eintrag"
    if any(k not in DATEI_FELDER for k in a):
        return "unbekannte Felder"
    if not isinstance(a.get("id"), str) or re.fullmatch(r"f[0-9a-f]{8}", a["id"]) is None:
        return "Kennung ungültig"
    d = a.get("date")
    try:
        ok = isinstance(d, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", d) is not None and dt.date.fromisoformat(d).isoformat() == d
    except ValueError:
        ok = False
    if not ok:
        return "Datum fehlt"
    h = heute or dt.datetime.now(ZRH).date()
    if d < "2000-01-01" or d > (h + dt.timedelta(days=1)).isoformat():
        return "Datum nicht plausibel"
    if not isinstance(a.get("start"), str) or re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", a["start"]) is None:
        return "Start hh:mm"
    if a.get("sport") not in DATEI_SPORT:
        return "Sportart unbekannt"
    if not isinstance(a.get("typ"), str) or not a["typ"] or len(a["typ"]) > 40:
        return "Bezeichnung fehlt"
    if not isinstance(a.get("name"), str) or not a["name"] or len(a["name"]) > 80:
        return "Name fehlt"
    if not ganz(a.get("dur"), 60, 172800):
        return "Dauer 1 min bis 48 h"
    km = a.get("km")
    if isinstance(km, bool) or not isinstance(km, (int, float)) or not 0 <= km <= 2000 or km != km:
        return "Distanz 0–2000 km"
    if not ganz(a.get("hm"), 0, 10000):
        return "Höhenmeter 0–10000"
    if a.get("quelle") != "datei":
        return "Quelle muss «datei» sein"
    if a.get("format") not in ("fit", "tcx"):
        return "Format fit oder tcx"
    g = a.get("geaendert")
    try:
        g_ok = isinstance(g, str) and dt.datetime.fromisoformat(g.replace("Z", "+00:00")) is not None
    except ValueError:
        g_ok = False
    if not g_ok:
        return "ohne Zeitpunkt der Änderung"
    if "indoor" in a and a["indoor"] is not True:
        return "indoor nur ja"
    if "hr" in a and not ganz(a["hr"], 30, 230):
        return "Puls 30–230"
    if "watt" in a and not ganz(a["watt"], 0, 2500):
        return "Leistung 0–2500 W"
    if "np" in a and not ganz(a["np"], 0, 2500):
        return "NP 0–2500 W"
    return None


def verfuegbarkeit_pruefen(v):
    """V7.2 verfuegbarkeit-1.0 (wie V66.vfPruefen): je Tag {id «vf-JJJJ-MM-TT», art «tag», date} oder je Wochentag {id «vf-wt-1…7», art
    «wochentag», wt}; min None oder 0–720 in 5-min-Schritten, sport None oder Liste aus schwimm/rad/lauf ohne Doppel; draussen (V9.99.132) Liste aus skitour/langlauf/trail/wandern
    mit sport []; oder entfernt: true."""
    if not isinstance(v, dict):
        return "kein Eintrag"
    if v.get("art") == "wochentag":
        wt = v.get("wt")
        if isinstance(wt, bool) or not isinstance(wt, int) or not 1 <= wt <= 7:
            return "Wochentag 1–7"
        if v.get("id") != f"vf-wt-{wt}":
            return "ID passt nicht zum Wochentag"
    elif v.get("art") == "tag":
        try:
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(v.get("date"))):
                raise ValueError
            dt.date.fromisoformat(str(v.get("date")))
        except ValueError:
            return "kein Datum"
        if v.get("id") != "vf-" + v["date"]:
            return "ID passt nicht zum Datum"
    else:
        return "unbekannte Art"
    if v.get("entfernt") is True:
        return None
    m = v.get("min")
    if m is not None and (isinstance(m, bool) or not isinstance(m, int) or not 0 <= m <= 720 or m % 5):
        return "Zeit 0–12 h in 5-min-Schritten"
    sp = v.get("sport")
    if sp is not None and (not isinstance(sp, list) or any(x not in VF_SPORT for x in sp) or len(set(sp)) != len(sp)):
        return "unbekannte Sportart"
    if "draussen" in v:                                  # V9.99.132 verfuegbarkeit-draussen-1.0: nur Aktivitäten draussen an diesem Tag (sport leer), mindestens 1 h
        dr = v.get("draussen")
        if not isinstance(dr, list) or not dr or any(x not in VF_DRAUSSEN for x in dr) or len(set(dr)) != len(dr):
            return "unbekannte Aktivität draussen"
        if sp != []:
            return "entweder Sportarten oder Aktivitäten draussen"
        if m is not None and m < 60:
            return "Draussen braucht mindestens 1 h"
    return None


PLANWOCHE_QUELLEN = ("vorschlag", "eigen", "bibliothek")
EIGEN_SPORT = ("rad", "lauf", "schwimm", "andere")                          # V7.10 eigene-aktivitaet-1.0 (wie V66.EIGEN_SPORT; V8.4.1 ohne Mobility)
EINHEIT_FELDER = ("uhrzeit", "gesperrt", "metrik", "drinnen", "ein_min", "pausen", "pool")   # V7.5 einheit-felder-1.1: pool
EINHEIT_METRIKEN = ("leistung", "pace", "puls", "rpe")


def einheit_feld_pruefen(k, v):
    """V7.3 einheit-felder-1.0, V7.5 1.1 (gleiche Regeln wie V66.feldPruefen): Feld einer Einheit in Mein Plan → Fehlertext oder None. None = nicht gesetzt.
    1.1: pool (Bahnlänge 25 oder 50 m je Schwimm-Einheit); drinnen false = ausdrücklich draussen (Indoor-Phase)."""
    if v is None:
        return None
    if k == "uhrzeit":
        return None if isinstance(v, str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5][05]", v) else "Uhrzeit hh:mm in 5-min-Schritten"
    if k in ("gesperrt", "drinnen"):
        return None if isinstance(v, bool) else "ja oder nein"
    if k == "metrik":
        return None if v in EINHEIT_METRIKEN else "unbekannte Metrik"
    if k == "ein_min":
        return None if isinstance(v, int) and not isinstance(v, bool) and 5 <= v <= 40 and v % 5 == 0 else "Einfahren 5–40 min"
    if k == "pausen":
        return None if isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= 100 and v % 10 == 0 else "Intervall-Intensität 0–100 % in 10er-Schritten"
    if k == "pool":
        return None if isinstance(v, (int, float)) and not isinstance(v, bool) and v in (25, 50) else "Bahnlänge 25 oder 50 m"
    return "unbekanntes Feld"


def planwoche_pruefen(w, vorher=None):
    """V6.6 eigenplan-1.0: Eintrag «planwoche» (Mein Plan einer Woche) → Fehlertext oder None. ID «wo-<Montag>», Tage nur in dieser Woche,
    Einheiten mit eindeutiger Kennung, bekannter Quelle und Dauer 5–600 min. Unveränderlich gegenüber dem bisherigen Stand: Tage vor dem Tag
    der Änderung (`geaendert`) und Tage, die gesperrt waren und gesperrt bleiben."""
    if not isinstance(w, dict):
        return "kein Eintrag"
    try:
        mo = dt.date.fromisoformat(str(w.get("montag")))
    except ValueError:
        return "kein Montag"
    if mo.weekday() != 0:
        return "die Woche beginnt nicht an einem Montag"
    if w.get("id") != "wo-" + mo.isoformat():
        return "ID passt nicht zur Woche"
    tage = w.get("tage")
    if not isinstance(tage, dict):
        return "ohne Tage"
    try:
        ge = dt.date.fromisoformat(str(w.get("geaendert") or "")[:10])
    except ValueError:
        return "ohne Zeitpunkt der Änderung"
    # V9.2 umplanen-1.0 (eigenplan-1.3): Streichungen = bewusst gelöschte Einheiten des Vorschlags (Vorlage und Tag), höchstens 40
    g = w.get("gestrichen")
    if g is not None:
        if not isinstance(g, list) or len(g) > 40:
            return "Streichungen ungültig"
        for x in g:
            if not isinstance(x, dict) or not re.fullmatch(r"[a-z0-9_]{1,40}", str(x.get("vorlage") or "")):
                return "Streichung ohne Vorlage"
            if x.get("zusatz") is not None and x.get("zusatz") is not True:   # V9.26.3 loeschen-endgueltig-1.0: gelöschte zusätzliche Einheit (Zeit als Ziel)
                return "Streichung: zusätzliche Einheit ungültig"
            try:
                gd = dt.date.fromisoformat(str(x.get("date")))
            except ValueError:
                return "Streichung ohne Datum"
            if not mo <= gd <= mo + dt.timedelta(days=6):
                return "Streichung nicht in dieser Woche"
    # V9.5 zeit-intensitaet-1.0: «Neu berechnen» ohne Zeit als Ziel und Verdichten – Fingerabdruck der Eingaben (gilt, bis er sich ändert)
    za = w.get("zielAus")
    if za is not None and (not isinstance(za, dict) or not re.fullmatch(r"zf-[0-9a-z]{1,13}", str(za.get("fp") or ""))):
        return "«Neu berechnen» (zielAus) ungültig"
    for d, t in tage.items():
        try:
            dd = dt.date.fromisoformat(str(d))
        except ValueError:
            return f"kein Datum {d!r}"
        if not mo <= dd <= mo + dt.timedelta(days=6):
            return f"{d} liegt nicht in dieser Woche"
        if not isinstance(t, dict) or not isinstance(t.get("gesperrt", False), bool) or not isinstance(t.get("eingefroren", False), bool):
            return f"{d}: ungültig"
        E = t.get("einheiten")
        if E is None:
            continue
        if not isinstance(E, list) or len(E) > 12:
            return f"{d}: Einheiten ungültig"
        uids = set()
        for e in E:
            if not isinstance(e, dict) or not isinstance(e.get("uid"), str) or not e["uid"] or e["uid"] in uids:
                return f"{d}: Einheit ohne eindeutige Kennung"
            uids.add(e["uid"])
            if e.get("quelle") not in PLANWOCHE_QUELLEN:
                return f"{d}: unbekannte Quelle"
            if isinstance(e.get("dauer"), bool) or not isinstance(e.get("dauer"), (int, float)) or not 5 <= e["dauer"] <= 600:
                return f"{d}: Dauer ausserhalb 5–600 min"
            for k in EINHEIT_FELDER:                                    # V7.3 einheit-felder-1.0
                f = einheit_feld_pruefen(k, e.get(k))
                if f:
                    return f"{d}: {f}"
            if e.get("anker") is not None and e.get("anker") is not True:   # V9.2 umplanen-1.0: von Hand verschoben
                return f"{d}: Anker ja oder nichts"
            if e.get("statt") is not None and not re.fullmatch(r"[a-z0-9_]{1,40}", str(e.get("statt"))):
                return f"{d}: ersetzte Vorlage ungültig"
            # V9.5 zeit-intensitaet-1.0: von der Seite verdichtet (Tempo in 10-min-Blöcken, 10–40 min) bzw. zusätzlich (Zeit als Ziel); bleibt, wenn Silas
            # die Einheit danach selbst ändert (dann ist sie seine – die Seite rechnet sie nicht mehr neu)
            dz = e.get("dicht")
            if dz is not None:
                z3 = dz.get("z3") if isinstance(dz, dict) else None
                if isinstance(z3, bool) or not isinstance(z3, int) or not 10 <= z3 <= 40 or z3 % 10:
                    return f"{d}: verdichtete Einheit ungültig"
            if e.get("zusatz") is not None and e.get("zusatz") is not True:
                return f"{d}: zusätzliche Einheit ungültig"
            if e["quelle"] == "bibliothek":
                if isinstance(e.get("wid"), bool) or not isinstance(e.get("wid"), int) or e.get("sport") not in ("rad", "lauf", "schwimm"):
                    return f"{d}: Bibliothek ohne Workout oder Sportart"
            elif not re.fullmatch(r"[a-z0-9_]{1,40}", str(e.get("vorlage") or "")):
                return f"{d}: unbekannte Vorlage"
            if e.get("vorlage") == "eigen":                                  # V7.10 eigene-aktivitaet-1.0 (wie V66.einheitPruefen)
                t = e.get("titel")
                if not isinstance(t, str) or not t.strip() or len(t) > 60:
                    return f"{d}: Titel mit 1–60 Zeichen"
                if e.get("sport") not in EIGEN_SPORT:
                    return f"{d}: unbekannte Sportart"
                r = e.get("rpe")
                if isinstance(r, bool) or not isinstance(r, int) or not 1 <= r <= 10:
                    return f"{d}: RPE 1–10"
    alt = (vorher or {}).get("tage") or {}
    for d in set(tage) | set(alt):
        try:
            dd = dt.date.fromisoformat(str(d))
        except ValueError:
            continue
        neu, vor = tage.get(d) or {}, alt.get(d) or {}
        gleich = neu.get("einheiten") == vor.get("einheiten") and bool(neu.get("gesperrt")) == bool(vor.get("gesperrt"))
        # eigenplan-1.1: ein vergangener Tag darf einmal «eingefroren» werden (so festgehalten, wie er gezeigt wurde), nie geändert
        eingefroren = vor.get("einheiten") is None and neu.get("eingefroren") is True and isinstance(neu.get("einheiten"), list) \
            and bool(neu.get("gesperrt")) == bool(vor.get("gesperrt"))
        if dd < ge and not (gleich or eingefroren):
            return f"{d} lag beim Ändern schon zurück"
        if vor.get("gesperrt") and neu.get("gesperrt") and neu.get("einheiten") != vor.get("einheiten"):
            return f"{d} ist gesperrt"
    return None


GARMIN_KEYS = ("activities", "days", "weights", "planned", "planned_range", "workouts_neu", "food_logs", "wx", "notizen_garmin", "enduco_schritte", "selbst_garmin", "te_garmin")


def main(data_path, new_path, fit_path=None):
    D = json.load(open(data_path, encoding="utf-8"))
    N = json.load(open(new_path, encoding="utf-8"))
    FIT = load_fit(fit_path) if fit_path else {}
    fit_used, fit_missing = 0, []
    cfg = D.setdefault("config", {})
    cfg.update(N.get("config") or {})
    acts = D.setdefault("activities", [])
    added = updated = 0
    notes_in = {}                              # V6.1: Notiz je Aktivität (description aus get_activity), auch für schon vorhandene
    selbst_in = {}                             # V8.1 nachher-1.0: Garmins Selbsteinschätzung (workout_rpe, workout_feel aus get_activity)
    te_in = {}                                 # V9.45.0 trainingseffekt-1.0: Garmins Trainingseffekt (training_effect, anaerobic_training_effect, training_effect_label aus get_activity)
    for n in N.get("activities", []):
        if "training_effect" in n or "anaerobic_training_effect" in n or "training_effect_label" in n:
            te_in["g" + str(n["garmin_id"])] = {k: n.get(k) for k in ("training_effect", "anaerobic_training_effect", "training_effect_label")}
        if "notiz" in n:
            notes_in["g" + str(n["garmin_id"])] = n["notiz"]
        if "workout_rpe" in n or "workout_feel" in n:
            selbst_in["g" + str(n["garmin_id"])] = {"workout_rpe": n.get("workout_rpe"), "workout_feel": n.get("workout_feel")}
        t = n.get("type") or ""
        sport, label, indoor = typ_von(t, n.get("name"))
        start = dt.datetime.fromisoformat(n["start_local"].replace(" ", "T")[:19])
        date, hhmm = start.strftime("%Y-%m-%d"), start.strftime("%H:%M")
        gid = "g" + str(n["garmin_id"])
        match = None
        for a in acts:
            if a.get("gid") == gid or a.get("id") == gid:
                match = a
                break
            if a["date"] == date and a["sport"] == sport and abs(minutes(a.get("start", "00:00")) - minutes(hhmm)) <= 3:
                match = a
                break
        fr = FIT.get(str(n["garmin_id"]))
        if match is not None:  # schon da (z. B. aus dem FIT-Export): nur Name und Garmin-ID ergänzen
            match["name"] = n.get("name") or match.get("name")
            match["gid"] = gid
            if n.get("poly") and not match.get("poly"):
                match["poly"] = n["poly"]
            if fr and fr.get("ok") and ("mv" not in match or "t0" not in match):   # nachtragen, Exportwerte nie überschreiben
                for k in FIT_KEYS:
                    if fr["fit"].get(k) is not None and match.get(k) is None:
                        match[k] = fr["fit"][k]
                match["src"] = match.get("src") or "garmin-fit"
                fit_used += 1
            elif fit_path and "mv" not in match:
                fit_missing.append({"gid": gid, "date": date, "grund": (fr or {}).get("grund", "keine FIT-Antwort")})
            updated += 1
            continue
        dur = int(round(n.get("duration_s") or 0))
        hr, np_ = n.get("avg_hr"), n.get("np")
        a = {"id": gid, "gid": gid, "sport": sport, "typ": label, "name": n.get("name") or label, "date": date, "start": hhmm,
             "km": round((n.get("distance_m") or 0) / 1000, 2), "hm": int(round(n.get("elev_gain_m") or 0)), "dur": dur,
             "tss": tss_for(sport, dur, hr, np_, cfg)}
        if indoor:
            a["indoor"] = True
        for k_src, k_dst in (("avg_hr", "hr"), ("avg_power", "watt"), ("np", "np")):
            if n.get(k_src):
                a[k_dst] = round(n[k_src])
        z = n.get("hr_zones_s")
        if z and len(z) >= 5:
            a["zones"] = [int(round(v or 0)) for v in z[:5]]
        if n.get("poly"):
            a["poly"] = n["poly"]
        if fr and fr.get("ok"):                 # A2: Sekundenwerte aus der Garmin-Verbindung, wie im Monatsexport
            for k in FIT_KEYS:
                if fr["fit"].get(k) is not None:
                    a[k] = fr["fit"][k]
            if not a.get("np") and fr["fit"].get("np"):
                a["np"] = fr["fit"]["np"]
            a["src"] = "garmin-fit"
            fit_used += 1
            if fr["fit"].get("stufen"):
                st = fr["fit"]["stufen"]
                e = {"id": gid, "date": date, "sport": sport, "name": a["name"], "quelle": "Garmin-Verbindung, Sekundenwerte",
                     **{k: v for k, v in st.items() if k != "stufen"}, "stufen": st["stufen"]}
                D["stufen"] = sorted([x for x in D.get("stufen", []) if x["id"] != gid] + [e], key=lambda x: x["date"])
        elif fit_path:
            fit_missing.append({"gid": gid, "date": date, "grund": (fr or {}).get("grund", "keine FIT-Antwort")})
        acts.append(a)
        added += 1
    acts.sort(key=lambda a: (a["date"], a.get("start", "")))

    days = {d["date"]: d for d in D.setdefault("days", [])}
    for d in N.get("days", []):
        if not any(v is not None for k, v in d.items() if k != "date"):
            continue                           # Tag ohne einen einzigen Wert: kein leerer Eintrag
        cur = days.setdefault(d["date"], {"date": d["date"]})
        cur.update({k: v for k, v in d.items() if v is not None})
    D["days"] = [days[k] for k in sorted(days)]
    if any(k in d for d in N.get("days", []) for k in wellness.FELDER):   # V6.1: Garmins eigene Werte, nicht Teil der Ampel
        D.setdefault("versions", {})["wellness"] = {"v": wellness.V, "text": "Readiness, Body Battery und Stress wie von Garmin geliefert (je Tag); "
                                                    "fehlende Werte bleiben leer; angezeigt, nicht in die Ampel eingerechnet"}

    if any(k in d for d in N.get("days", []) for k in wellness.ALLTAG_FELDER):   # V9.47.0 alltag-1.0: nur Anzeige
        D.setdefault("versions", {})["alltag"] = {"v": wellness.ALLTAG_V, "text": "Aktive Kilokalorien und Schritte je Tag wie von Garmin geliefert; Anzeige an Tagen "
                                                  "ohne Einheit, nicht in Last, Fitness, Form oder Ampel eingerechnet"}

    if N.get("weights"):
        per = {}
        for w in D.get("weights", []):
            per[w["date"]] = w["kg"]
        by_day = {}
        for m in N["weights"]:
            t = dt.datetime.fromtimestamp(m["ts_gmt"] / 1000, ZRH)
            by_day.setdefault(m["date"], []).append((t, m["kg"]))
        for d, lst in by_day.items():
            lst.sort()
            morning = [x for x in lst if x[0].hour < 12]
            per[d] = (morning[-1] if morning else lst[0])[1]
        D["weights"] = [{"date": k, "kg": v} for k, v in sorted(per.items())]

    if "planned" in N:
        lo, hi = N.get("planned_range") or [None, None]
        keep = [p for p in D.get("planned", []) if lo and hi and not (lo <= p["date"] <= hi)]
        # enduco-gesichert-1.0 (V9.99.128, Silas 22.12.2026): von Hand importierte Enduco-Einheiten sind in Garmin gelöscht und fehlen darum im Kalender – für den Planvergleich bleiben sie stehen;
        # steht dieselbe Einheit doch wieder im Kalender (gleiche Workout-ID am gleichen Tag), gilt die neue Fassung
        neu = {(p.get("date"), str(p.get("wid"))) for p in N["planned"]}
        keep += [p for p in D.get("planned", []) if p.get("gesichert") and p not in keep and (p.get("date"), str(p.get("wid"))) not in neu]
        D["planned"] = sorted(keep + N["planned"], key=lambda p: p["date"])
    if isinstance(N.get("workouts_neu"), list):             # V5.7: neue Enduco-Workouts ohne Kalenderdatum (ersetzt die Liste)
        D["workouts_neu"] = N["workouts_neu"][:8]
    if N.get("planned") or N.get("workouts_neu") or N.get("enduco_schritte"):   # V6.5 bib-1.0: jedes Enduco-Workout bleibt erhalten
        try:                                   # die Bibliothek darf das Update nie aufhalten
            zb = bibliothek.einspielen(D, N)
            if zb:
                print(f"Enduco-Bibliothek: {json.dumps(zb, ensure_ascii=False)}")
        except Exception as e:  # noqa: BLE001
            print(f"Enduco-Bibliothek nicht ergänzt ({type(e).__name__}) – Update geht weiter")

    for l in N.get("lactate_add", []):
        lac = D.setdefault("lactate", [])
        key = (l.get("date"), l.get("kind"), l.get("block") or l.get("sport"))
        lac[:] = [x for x in lac if (x.get("date"), x.get("kind"), x.get("block") or x.get("sport")) != key]
        lac.append(l)
        lac.sort(key=lambda x: x["date"])
    if "tests" in N:
        D["tests"] = N["tests"]
    if "protokolle" in N:                       # Protokoll-Vorlagen (ersetzt die ganze Liste)
        D["protokolle"] = N["protokolle"]
    v5_merge(D, N)
    # V5.7.2: Garmin-Ernährungsprotokoll je Tag (geprüft gegen die Tageswerte), dann Einnahmen während Aktivitäten → Fueling «fg-…»
    if N.get("food_logs"):
        print(f"Garmin-Ernährung: {garmin_ernaehrung.einlesen(D, N['food_logs'])} Tag(e) neu oder geändert")
    nf, hw = garmin_ernaehrung.fueling_ableiten(D)
    if nf or hw:
        print(f"Fueling aus Garmin: {nf} neu" + "".join(f"\n  {h['date']}: {h['text']}" for h in hw))
    # V6.1 notizen-1.0: Notizen aus Garmin speichern (neu abgerufene und rückwirkende), dann Laktat und Verpflegung daraus als Vorschau
    notes_in.update(N.get("notizen_garmin") or {})
    if notes_in:
        print(f"Garmin-Notizen: {len(notes_in)} abgerufen, {notizen.einlesen(D, notes_in)} neu oder geändert")
    selbst_in.update(N.get("selbst_garmin") or {})
    if selbst_in:
        print(f"Garmin-Selbsteinschätzung: {len(selbst_in)} abgerufen, {notizen.selbst_einlesen(D, selbst_in)} neu oder geändert")
    te_in.update(N.get("te_garmin") or {})     # V9.45.0: neu abgerufene, 7-Tage-Nachholen und einmaliges Nachholen (tools/notizen.py te)
    if te_in:
        print(f"Garmin-Trainingseffekt: {len(te_in)} abgerufen, {notizen.te_einlesen(D, te_in)} neu oder geändert")
    if N.get("garmin_lebensmittel"):           # V8.1.1 verpflegung-1.0: eigene Lebensmittel aus Garmin (alle Seiten von get_custom_foods), ganze Liste
        lm = verpflegung.lebensmittel(N["garmin_lebensmittel"])
        if lm:
            neu_lm = json.dumps(lm, sort_keys=True) != json.dumps(D.get("garmin_lebensmittel") or [], sort_keys=True)
            D["garmin_lebensmittel"] = lm
            D["garmin_lebensmittel_stand"] = dt.datetime.now(ZRH).strftime("%Y-%m-%d")
            print(f"Eigene Lebensmittel aus Garmin: {len(lm)}" + (" (geändert)" if neu_lm else " (unverändert)"))
    n_la, n_fu, hw_n = notizen.ableiten(D)
    if n_la or n_fu:
        print(f"Aus Notizen: {n_la} Laktat-Vorschau(en), {n_fu} Verpflegungs-Vorschau(en) neu")

    if fit_path:                               # Protokoll für die Abnahme A2 (14 Nächte ohne fehlende Datei)
        log = D.setdefault("fit_log", [])
        if N.get("lauf") == "tag":             # V9.33.0 tag-update-1.1: Sekundenwerte von heute im Tag-Update – nie als «Nacht» zählen (js/v75.js datenBis, Abnahme A2)
            log.append({"tag": dt.datetime.now(ZRH).strftime("%Y-%m-%d %H:%M"), "neu": added, "fit": fit_used, "fehlt": fit_missing})
            tage = [x for x in log if "tag" in x]
            for x in tage[:-30]:
                log.remove(x)
        else:
            log.append({"nacht": dt.datetime.now(ZRH).strftime("%Y-%m-%d"), "neu": added, "fit": fit_used, "fehlt": fit_missing})
            nachte = [x for x in log if "nacht" in x]
            for x in nachte[:-60]:
                log.remove(x)
        print(f"FIT-Sekundenwerte: {fit_used} ausgewertet, {len(fit_missing)} fehlen")
    last.alle(D)                               # V5.9.1: tl2 je Aktivität (Rad NP gegen LT2), tss bleibt unverändert
    # «Daten vom …» = letzter Abruf aus Garmin: Einspielen ohne Garmin-Daten (nur config, Laktat, Eingaben) lässt den Stand stehen
    if fit_path or any(N.get(k) for k in GARMIN_KEYS) or not D.get("updated"):
        D["updated"] = dt.datetime.now(ZRH).strftime("%d.%m.%Y %H:%M")
    if N.get("lauf") in ("morgen", "nacht", "tag"):       # V5.9.2 morgen-1.0, V9.7 tag-update-1.0: welcher Lauf zuletzt (Stand auf «Heute»)
        D["updated_lauf"] = {"morgen": "Morgen-Update", "nacht": "Nacht-Update", "tag": "Tag-Update"}[N["lauf"]]
    if N.get("lauf") in ("nacht", "tag"):                 # V9.57.0 akt-stand-1.0: Tag- und Nacht-Update bringen die Einheiten; das Morgen-Update nicht und lässt den Stand der Einheiten darum stehen
        if isinstance(N.get("activities"), list):         # V9.99.103 akt-stand-2.0 (H4b): nur wenn der Abruf der Einheiten wirklich eine Antwort brachte (auch eine leere Liste)
            D["akt_stand"] = dt.datetime.now(ZRH).strftime("%Y-%m-%d %H:%M")
        else:                                             # Abruf fehlgeschlagen (Feld weggelassen): der Stand der Einheiten bleibt, die Seite zeigt weiter den letzten echten Stand
            print("AKT-STAND: Abruf der Aktivitäten fehlt (kein Feld «activities») – Stand der Einheiten bleibt unverändert" + (f" ({D['akt_stand']})" if D.get("akt_stand") else ""))
    json.dump(D, open(data_path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"Aktivitäten neu: {added}, ergänzt: {updated}, gesamt: {len(acts)} | Tage: {len(D['days'])} | Gewichte: {len(D.get('weights', []))}"
          f" | geplant: {len(D.get('planned', []))} | Laktat: {len(D.get('lactate', []))}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
