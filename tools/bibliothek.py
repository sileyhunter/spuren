"""Enduco-Bibliothek (bib-1.1, V6.5 Etappe 5; 1.1 V6.6): jedes Enduco-Workout, das über Garmin kommt, bleibt erhalten.

Quellen (alle nur lesend aus Garmin, nichts wird nach Garmin oder Enduco geschrieben):
  - Garmin-Workout-Liste (`get_workouts`): alle Workouts mit Volltext und Erstelldatum, auch die von 2024 an
  - Kalender (`planned` im Nacht- und Morgen-Update): Datum, Schritte, ab V6.5 auch Volltext und Änderungsdatum
  - neue Workouts ohne Kalenderdatum (`workouts_neu`)
  - rückwirkend die Schritte je Workout (`enduco_schritte`, je Nacht höchstens 10, siehe `offen`)

Regeln:
  - Nie etwas löschen oder überschreiben. Fehlende Felder einer Version werden ergänzt.
  - Neue Version: anderes Änderungsdatum von Garmin (`geaendert` = updated_date), oder – nur wenn kein Änderungsdatum bekannt ist –
    anderer Volltext bzw. andere Schritte (Kern: Art, Dauer, Ziele, Wiederholungen; gerundet, damit eine Abschrift nicht als Änderung zählt).
  - Volltexte stehen je Text einmal unter `texte` (Schlüssel = Prüfsumme). Die erste Zeile allein (`desc` im Kalender) gilt nicht als Volltext.
  - Termine nur aus dem Kalender; Garmin hebt vergangene Kalendereinträge nicht auf, darum zählen sie ab jetzt.
  - bib-1.1 (V6.6): Kalendereinträge, die Silas selbst über «An Garmin senden» eingeplant hat (Vermerk in `plan_garmin`, Bibliothek, nicht schon
    vorher im Kalender), sind kein Enduco-Termin und zählen nicht.

Aufrufe:
  python3 -I tools/bibliothek.py liste data.json <get_workouts-Antwort.json>   # Liste einspielen (Datei so, wie Garmin sie liefert)
  python3 -I tools/bibliothek.py offen data.json [n]                          # Workouts ohne Schritte (neueste zuerst, Standard 10)
  python3 -I tools/bibliothek.py aufraeumen data_repo.json <get_workouts.json> <get_scheduled_workouts.json> [n]
                                                                              # Plan «Enduco aufräumen» (V9.37.0, enduco-aufraeumen-1.0), nur berechnen
  python3 -I tools/bibliothek.py geloescht data.json <wid> [<wid> …]          # gelöschte Workouts in der Bibliothek vermerken (bleiben als Vorlage)
  python3 -I tools/bibliothek.py stand data.json                              # Übersicht ohne Inhalte
"""
import datetime as dt
import hashlib
import json
import os
import sys
import zoneinfo

V = "bib-1.1"
ZRH = zoneinfo.ZoneInfo("Europe/Zurich")
SPORT = {"cycling": "rad", "road_biking": "rad", "indoor_cycling": "rad", "virtual_ride": "rad", "mountain_biking": "rad", "gravel_cycling": "rad",
         "running": "lauf", "trail_running": "lauf", "treadmill_running": "lauf", "swimming": "schwimm", "lap_swimming": "schwimm",
         "open_water_swimming": "schwimm", "rad": "rad", "lauf": "lauf", "schwimm": "schwimm"}
KERN = ("type", "end_condition", "end_condition_value", "target_type", "target_value_low", "target_value_high",
        "secondary_target_type", "secondary_target_value_low", "secondary_target_value_high", "repeat_count")
VERSUCHE_MAX = 3


def heute():
    return dt.datetime.now(ZRH).strftime("%Y-%m-%d")


def _h(s):
    return hashlib.sha256(s.encode("utf-8")).hexdigest()[:12]


def _rund(v):
    if isinstance(v, float):
        return round(v, 3)
    return v


def kern(steps):
    """Schritte ohne Texte und Reihenfolge-Nummern, Zahlen gerundet – nur für den Vergleich, gespeichert wird unverändert."""
    out = []
    for s in steps or []:
        if not isinstance(s, dict):
            continue
        k = {f: _rund(s.get(f)) for f in KERN if s.get(f) is not None}
        if s.get("steps"):
            k["steps"] = kern(s["steps"])
        out.append(k)
    return out


def kern_h(steps):
    return _h(json.dumps(kern(steps), sort_keys=True)) if steps else None


def sport(s):
    return SPORT.get(str(s or "").lower(), "andere")


def bib(D):
    B = D.setdefault("enduco_bib", {})
    B.setdefault("v", V)
    B.setdefault("workouts", {})
    B.setdefault("texte", {})
    return B


def _text(B, t):
    t = (t or "").strip()
    if not t:
        return None
    h = _h(t)
    B["texte"].setdefault(h, t)
    return h


def _version_finden(W, beob):
    """Version, in die eine Beobachtung gehört – oder None (dann neue Version)."""
    V_ = W["versionen"]
    if not V_:
        return None
    if beob.get("geaendert"):
        for v in V_:
            if v.get("geaendert") == beob["geaendert"]:
                return v
        # Version ohne Änderungsdatum (z. B. aus der Liste) mit gleichem Inhalt: dieselbe
        for v in reversed(V_):
            if not v.get("geaendert") and _passt(v, beob):
                v["geaendert"] = beob["geaendert"]
                return v
        return None
    letzte = V_[-1]
    return letzte if _passt(letzte, beob) else None


def _passt(v, beob):
    """Gleicher Inhalt, soweit beide etwas wissen (fehlende Felder widersprechen nicht)."""
    if beob.get("text_h") and v.get("text_h") and beob["text_h"] != v["text_h"]:
        return False
    if beob.get("kern_h") and v.get("kern_h") and beob["kern_h"] != v["kern_h"]:
        return False
    return True


def beobachten(D, w, tag=None, termin=None, quelle="kalender"):
    """Eine Beobachtung eines Workouts einspielen. w: wid, titel, sport, erstellt, geaendert, text (Volltext), steps, dauer_s,
    distanz_m, pool_m, kurz (erster Satz). Gibt 'neu', 'version', 'ergaenzt' oder None zurück."""
    B = bib(D)
    tag = tag or heute()
    wid = str(w.get("wid") or "").strip()
    if not wid or not wid.isdigit():
        return None
    W = B["workouts"].get(wid)
    status = None
    if W is None:
        W = B["workouts"][wid] = {"wid": wid, "titel": (w.get("titel") or "").strip(), "sport": sport(w.get("sport")),
                                  "erstellt": w.get("erstellt"), "versionen": [], "termine": []}
        status = "neu"
    for f in ("titel", "erstellt"):
        if not W.get(f) and w.get(f):
            W[f] = w[f].strip() if isinstance(w[f], str) else w[f]
    if W.get("sport") in (None, "andere") and w.get("sport"):
        W["sport"] = sport(w.get("sport"))
    beob = {"geaendert": w.get("geaendert"), "text_h": _text(B, w.get("text")), "kern_h": kern_h(w.get("steps"))}
    v = _version_finden(W, beob)
    if v is None:
        v = {"ab": (w.get("geaendert") or w.get("erstellt") or tag)[:10], "gesehen": tag}
        if w.get("geaendert"):
            v["geaendert"] = w["geaendert"]
        vor = W["versionen"][-1] if W["versionen"] else None
        kurz = (w.get("kurz") or "").strip()
        if not beob["text_h"] and vor and vor.get("text_h") and (not kurz or B["texte"].get(vor["text_h"], "").startswith(kurz[:40])):
            v["text_h"], v["text_aus"] = vor["text_h"], "vorige Version"   # nur der erste Satz bekannt und er passt: Text gekennzeichnet übernommen
        W["versionen"].append(v)
        status = status or "version"
    vorher = json.dumps(v, sort_keys=True)
    if beob["text_h"] and not v.get("text_h"):
        v["text_h"] = beob["text_h"]
    if w.get("kurz") and not v.get("kurz") and not v.get("text_h"):
        v["kurz"] = w["kurz"].strip()[:200]
    if w.get("steps") and not v.get("steps"):
        v["steps"], v["kern_h"], v["steps_quelle"] = w["steps"], beob["kern_h"], quelle
    for f in ("dauer_s", "distanz_m", "pool_m"):
        if w.get(f) and not v.get(f):
            v[f] = w[f]
    if json.dumps(v, sort_keys=True) != vorher and status is None:
        status = "ergaenzt"
    if termin and termin not in W["termine"]:
        W["termine"] = sorted(W["termine"] + [termin])
        status = status or "ergaenzt"
    if v.get("steps"):
        W.pop("versuche", None)
    return status


def _zaehlen(z, s):
    if s:
        z[s] = z.get(s, 0) + 1


def einspielen(D, N, tag=None):
    """Aus new.json: Kalender (planned), neue Workouts (workouts_neu) und rückwirkende Schritte (enduco_schritte)."""
    z = {}
    eigen = {(g.get("date"), str(g.get("wid"))) for g in D.get("plan_garmin") or []      # bib-1.1: selbst eingeplant (garmin-senden-1.0)
             if isinstance(g, dict) and g.get("quelle") == "bibliothek" and not g.get("vorhanden") and not g.get("entfernt")}
    for p in N.get("planned") or []:
        if not p.get("wid") or "enduco" not in str(p.get("quelle") or "").lower() or (p.get("date"), str(p.get("wid"))) in eigen:
            continue
        _zaehlen(z, beobachten(D, {"wid": p["wid"], "titel": p.get("title"), "sport": p.get("sport"), "erstellt": p.get("erstellt"),
                                   "geaendert": p.get("geaendert"), "text": p.get("desc_voll"), "kurz": p.get("desc"), "steps": p.get("steps"),
                                   "dauer_s": p.get("dur_s")}, tag, termin=p.get("date"), quelle="kalender"))
    for w in N.get("workouts_neu") or []:
        _zaehlen(z, beobachten(D, {"wid": w.get("wid"), "titel": w.get("title"), "sport": w.get("sport"), "erstellt": w.get("erstellt"),
                                   "geaendert": w.get("geaendert"), "text": w.get("desc_voll"), "kurz": w.get("desc"), "steps": w.get("steps"),
                                   "dauer_s": w.get("dur_s")}, tag, quelle="workout"))
    for w in N.get("enduco_schritte") or []:
        if w.get("fehlt"):
            W = bib(D)["workouts"].get(str(w.get("wid")))
            if W is not None:
                W["versuche"] = W.get("versuche", 0) + 1
                _zaehlen(z, "nicht abrufbar")
            continue
        _zaehlen(z, beobachten(D, {"wid": w.get("wid"), "titel": w.get("titel"), "sport": w.get("sport"), "erstellt": w.get("erstellt"),
                                   "geaendert": w.get("geaendert"), "text": w.get("desc_voll"), "steps": w.get("steps"), "dauer_s": w.get("dauer_s"),
                                   "distanz_m": w.get("distanz_m"), "pool_m": w.get("pool_m")}, tag, quelle="workout"))
        W = bib(D)["workouts"].get(str(w.get("wid")))
        if W and W.get("sport") == "schwimm" and W["versionen"] and W["versionen"][-1].get("steps") and not W["versionen"][-1].get("pool_m"):
            W["pool_versuche"] = W.get("pool_versuche", 0) + 1       # nach drei Versuchen ohne Bahnlänge nicht weiter nachholen
    if z:
        bib(D)["stand"] = tag or heute()
        version_eintragen(D)
    return z


def version_eintragen(D):
    D.setdefault("versions", {})["enduco_bib"] = {"v": V, "text": "Enduco-Workouts aus Garmin (Liste, Kalender, Schritte): nie gelöscht, "
                                                  "Änderungen als neue Version, Volltexte je einmal"}


def einspielen_liste(D, L, tag=None):
    """Garmin-Workout-Liste (get_workouts: {count, workouts: [{id, name, sport, provider, created_date, description, estimated_…}]}).
    Nur Enduco. Die Liste kennt kein Änderungsdatum: ein anderer Volltext wird eine neue Version."""
    z = {}
    W = L.get("workouts") if isinstance(L, dict) else L
    if not isinstance(W, list):
        raise ValueError("keine Workout-Liste")
    for w in W:
        if str(w.get("provider") or "").lower() != "enduco":
            continue
        _zaehlen(z, beobachten(D, {"wid": w.get("id"), "titel": w.get("name"), "sport": w.get("sport"), "erstellt": w.get("created_date"),
                                   "text": w.get("description"), "dauer_s": w.get("estimated_duration_seconds"),
                                   "distanz_m": w.get("estimated_distance_meters")}, tag, quelle="liste"))
    B = bib(D)
    B["liste_stand"] = tag or heute()
    B["stand"] = tag or heute()
    version_eintragen(D)
    return z


def offen(D, n=10):
    """Workouts, deren neueste Version noch keine Schritte hat (neueste zuerst), ohne die nach 3 Versuchen nicht abrufbaren.
    V9.39.0: auch Schwimm-Workouts mit Schritten, aber ohne Bahnlänge (nötig, um sie aus den Schritten wieder hochzuladen), höchstens dreimal."""
    W = [w for w in bib(D)["workouts"].values()
         if w["versionen"] and ((not w["versionen"][-1].get("steps") and w.get("versuche", 0) < VERSUCHE_MAX)
                                or (w.get("sport") == "schwimm" and w["versionen"][-1].get("steps") and not w["versionen"][-1].get("pool_m")
                                    and w.get("pool_versuche", 0) < VERSUCHE_MAX))]
    W.sort(key=lambda w: w.get("erstellt") or "", reverse=True)
    return {"wids": [int(w["wid"]) for w in W[:n]], "offen": len(W), "fertig": not W}


AUFRAEUMEN_MAX = 10


def uebernommen(B, w):
    """Ein Enduco-Workout gilt als übernommen, wenn die neueste Version Volltext und Schritte in der Bibliothek hat (enduco-aufraeumen-1.0)."""
    if not w or not w.get("versionen"):
        return False
    v = w["versionen"][-1]
    return bool(v.get("steps")) and bool(v.get("text_h")) and v["text_h"] in B.get("texte", {})


def _verwendet(D):
    """Alle Zahlen und Texte der Daten ausserhalb der Bibliothek (Plan, Garmin-Vermerke …): eine Workout-ID, die dort vorkommt, wird von der Seite gebraucht."""
    gefunden = set()
    def lauf(o):
        if isinstance(o, dict):
            for v in o.values():
                lauf(v)
        elif isinstance(o, list):
            for v in o:
                lauf(v)
        elif isinstance(o, (int, str)) and not isinstance(o, bool):
            gefunden.add(str(o))
    for k, v in D.items():
        if k != "enduco_bib":
            lauf(v)
    return gefunden


def aufraeumen(D, liste, kalender, tag=None, n=AUFRAEUMEN_MAX):
    """Plan «Enduco aufräumen» (V9.37.0, enduco-aufraeumen-1.0; Silas 3.12.2026: «du kannst enduco aufräumen»). Nur rechnen, nichts schreiben.
    D: Daten des **Repository-Stands** (nach dem Push des Updates, damit nichts gelöscht wird, was nur im Arbeitsordner steht).
    liste: Antwort von get_workouts; kalender: Antwort von get_scheduled_workouts ab morgen.
    Regeln: nur Anbieter «Enduco», nie «IN · »; nur übernommene Workouts; nie eines mit Termin heute oder früher; ein Workout mit Kalendereintrag
    ab morgen ist ein aktueller Plan und bleibt, ausser es ist eine Doppelkopie, deren älteres Gegenstück am selben Tag ebenfalls eingeplant ist
    (dann wird nur die Kopie ausgetragen und gelöscht); Doppelte (gleicher Titel und gleiche Schritte): das ältere bleibt; höchstens n je Lauf,
    zuerst die Doppelten, dann die übrigen gesicherten Workouts ohne Termin. Eine Workout-ID, die ausserhalb der Bibliothek in den Daten steht
    (Plan der Seite, Vermerke «An Garmin senden»), bleibt immer."""
    B = bib(D)
    tag = tag or heute()
    L = liste.get("workouts") if isinstance(liste, dict) else liste
    if not isinstance(L, list):
        raise ValueError("keine Workout-Liste")
    sch = (kalender.get("scheduled_workouts") if isinstance(kalender, dict) else kalender) or []
    enduco = {str(w.get("id")): w for w in L
              if str(w.get("provider") or "").lower() == "enduco" and not str(w.get("name") or "").lstrip().startswith("IN ·")}
    kandidat, verwendet = {}, _verwendet(D)
    for wid, w in enduco.items():
        e = B["workouts"].get(wid)
        if not uebernommen(B, e) or e.get("geloescht") or wid in verwendet:
            continue                                   # nicht gesichert, schon gelöscht oder von der Seite eingeplant/vermerkt
        if any(t <= tag for t in e.get("termine", [])):
            continue                                   # war ausgeführt oder eingeplant, bleibt
        kandidat[wid] = e
    # Tage ab morgen je Workout: Kalender und Termine der Bibliothek zusammen; Einträge der Kalenderantwort bleiben für das Austragen erhalten
    tage, eintraege, bleibt = {}, {}, set()
    for x in sch:
        wid, d = str(x.get("workout_id")), str(x.get("date") or "")
        if wid not in enduco:
            continue
        if d <= tag:
            bleibt.add(wid)
        else:
            tage.setdefault(wid, set()).add(d)
            eintraege.setdefault(wid, []).append(x)
    for wid, e in B["workouts"].items():
        tage.setdefault(wid, set()).update(t for t in e.get("termine", []) if t > tag)
    # Doppelte: gleicher Titel und gleiche Schritte, das ältere bleibt (auch wenn es nicht Kandidat ist)
    gruppen = {}
    for wid, e in B["workouts"].items():
        if wid not in enduco or not e.get("versionen") or not e["versionen"][-1].get("kern_h"):
            continue
        gruppen.setdefault((e.get("titel"), e["versionen"][-1]["kern_h"]), []).append((e.get("erstellt") or "", wid))
    doppelt, aelter = set(), {}
    for g in gruppen.values():
        g.sort()
        for i, (_, wid) in enumerate(g):
            if i:
                doppelt.add(wid)
                aelter[wid] = [o for _, o in g[:i]]
    # Eingeplante Workouts bleiben als Plan; nur eine Doppelkopie, deren älteres Gegenstück an jedem dieser Tage ebenfalls eingeplant ist, darf gehen
    geplant_bleibt = []
    for wid in list(kandidat):
        if not tage.get(wid):
            continue
        if not (wid in doppelt and all(any(d in tage.get(o, set()) for o in aelter[wid]) for d in tage[wid])):
            geplant_bleibt.append({"workout_id": int(wid), "titel": kandidat[wid].get("titel"), "tage": sorted(tage[wid])})
            kandidat.pop(wid)
    ab_morgen = {wid: eintraege.get(wid, []) for wid in kandidat if tage.get(wid)}
    plan, gesehen = [], set()
    def aufnehmen(wid, grund):
        if wid in gesehen or wid in bleibt or wid not in kandidat or len(plan) >= n:
            return
        gesehen.add(wid)
        e = kandidat[wid]
        plan.append({"workout_id": int(wid), "titel": e.get("titel"), "sport": e.get("sport"), "grund": grund,
                     "austragen": [{"scheduled_workout_id": x.get("scheduled_workout_id"), "date": x.get("date")} for x in sorted(ab_morgen.get(wid, []), key=lambda z: z.get("date") or "")]})
    for wid in sorted(doppelt & set(kandidat), key=lambda w: kandidat[w].get("erstellt") or ""):
        aufnehmen(wid, "doppelt (gleicher Titel und gleiche Schritte), das ältere bleibt")
    for wid in sorted(kandidat, key=lambda w: kandidat[w].get("erstellt") or ""):
        aufnehmen(wid, "in der Bibliothek gesichert, nie ausgeführt")
    return {"plan": plan, "kandidaten": len(kandidat), "nicht_uebernommen": len([w for w in enduco if not uebernommen(B, B["workouts"].get(w))]),
            "geplant_bleibt": geplant_bleibt, "max": n, "stand": tag}


def geloescht(D, wids, tag=None):
    """Gelöschte Garmin-Workouts in der Bibliothek vermerken; der Eintrag bleibt als Vorlage erhalten (nie löschen)."""
    B = bib(D)
    tag = tag or heute()
    z = 0
    for wid in wids:
        e = B["workouts"].get(str(wid))
        if e and not e.get("geloescht"):
            e["geloescht"] = tag
            z += 1
    return z


def stand(D):
    B = bib(D)
    W = list(B["workouts"].values())
    je = {}
    for w in W:
        je[w["sport"]] = je.get(w["sport"], 0) + 1
    e = sorted(w.get("erstellt") or "" for w in W if w.get("erstellt"))
    return {"v": B.get("v"), "workouts": len(W), "je_sportart": je, "versionen": sum(len(w["versionen"]) for w in W),
            "mit_schritten": sum(1 for w in W if w["versionen"] and w["versionen"][-1].get("steps")),
            "mit_termin": sum(1 for w in W if w["termine"]), "texte": len(B["texte"]),
            "erstellt_von": e[0][:10] if e else None, "erstellt_bis": e[-1][:10] if e else None, "stand": B.get("stand")}


if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] not in ("liste", "offen", "stand", "aufraeumen", "geloescht"):
        print(__doc__)
        sys.exit(2)
    pfad = sys.argv[2]
    D = json.load(open(pfad, encoding="utf-8"))
    if sys.argv[1] == "liste":
        z = einspielen_liste(D, json.load(open(sys.argv[3], encoding="utf-8")))
        tmp = pfad + ".tmp"                    # atomar: data.json ist nie halb geschrieben
        json.dump(D, open(tmp, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        os.replace(tmp, pfad)
        print(f"Bibliothek: {json.dumps(z, ensure_ascii=False)} | {json.dumps(stand(D), ensure_ascii=False)}")
    elif sys.argv[1] == "aufraeumen":
        print(json.dumps(aufraeumen(D, json.load(open(sys.argv[3], encoding="utf-8")), json.load(open(sys.argv[4], encoding="utf-8")),
                                    n=int(sys.argv[5]) if len(sys.argv) > 5 else AUFRAEUMEN_MAX), ensure_ascii=False))
    elif sys.argv[1] == "geloescht":
        z = geloescht(D, sys.argv[3:])
        tmp = pfad + ".tmp"
        json.dump(D, open(tmp, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        os.replace(tmp, pfad)
        print(f"Bibliothek: {z} Workouts als gelöscht vermerkt")
    elif sys.argv[1] == "offen":
        print(json.dumps(offen(D, int(sys.argv[3]) if len(sys.argv) > 3 else 10)))
    else:
        print(json.dumps(stand(D), ensure_ascii=False))
