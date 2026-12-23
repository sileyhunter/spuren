"""garmin-senden-1.3 (V9.38.0: Name = nur Inhalt, Kennung statt «IN · »; 1.2 = V7.5.1; V6.6, Etappe 6.7, Entscheid E3 von Silas am 13.11.2026; 1.1 = V7.3 Etappe 2; 1.2 = V7.5.1; dazu heute-senden-1.0 = V9.24.4 «Heute senden»): Einheiten aus «Mein Plan» an Garmin senden.

Die Seite legt je Tag einen Auftrag an (Eingabe garmin_senden → merge_daily.py → garmin_auftraege), mit einer Momentaufnahme je Einheit:
fertiges Garmin-Workout (Format von upload_workout, Name «IN · …») bzw. bei der Bibliothek nur die Workout-ID (Enduco-Workout, wird nur
eingeplant), dazu die Fassung. modus «senden» = im nächsten Nacht-Update, «auto» = im Nacht-Update am Vortag frühestens um 23:00 Ortszeit,
«aus» = automatisches Senden für diesen Tag abgestellt. Dieses Werkzeug rechnet nur, was zu tun ist, prüft die Rücklese und trägt Ergebnisse
ein; die Aufrufe an Garmin macht das Nacht-Update (CLAUDE.md, «An Garmin senden»). Gelöscht oder ausgetragen wird nur, was einen eigenen
Vermerk in plan_garmin hat; Enduco-Workouts werden nie geändert oder gelöscht.

1.1: Schwimmen (swimming, 4) im Format der Enduco-Workouts (Bahnlänge, Strecken in ganzen Bahnen, Pausen fixed.rest, Schritt «other» für
Übungen, Stil Kraul, Hilfsmittel als equipmentType, Nebenziel swim.css.offset); Rad und Laufen zusätzlich mit Pulsbereich (heart.rate.zone, bpm).
Die Rücklese vergleicht auch Texte, Bahnlänge, Stil, Hilfsmittel und Nebenziele.
1.2: Stil je Schritt wie in der Schwimm-Einheit: Kraul (free), Rücken (backstroke) oder Brust (breaststroke, wie in Enduco-Workouts).

V7.4 ampel-plan-1.0 (Entscheid A7 vom 16.11.2026): Jede Einheit im Auftrag kann ihre lockere Fassung mittragen (`ampel`: Titel, Fassung, Workout).
«ampel» rechnet im Morgen-Update, was zu tun ist: Ist der Entscheid von heute (ampel_anpassung) «vorsichtig» oder «krank» und nicht «Trotzdem wie
geplant», wird jedes eigene Workout des Tages mit lockerer Fassung im Auftrag durch diese ersetzt (hochladen mit Rücklese und einplanen, danach das
harte austragen und löschen; Bibliothek nur austragen). Nur heute, nur eigene Vermerke, nie härter; Enduco bleibt unberührt.

  python3 -I tools/garmin_senden.py plan data.json [--jetzt 2026-11-14T23:05] > work/garmin_plan.json
  python3 -I tools/garmin_senden.py plan data.json --heute [--jetzt …] > work/garmin_plan.json        # Tag-Update: nur Aufträge «heute» (V9.24.4)
  python3 -I tools/garmin_senden.py heute_filtern work/eingang_a.json work/eingang_heute.json        # Tag-Update: nur Aufträge «heute» von heute aus dem Eingang
  python3 -I tools/garmin_senden.py ampel data.json [--jetzt 2026-11-17T07:05] > work/garmin_plan.json      # Morgen-Update (A7)
  python3 -I tools/garmin_senden.py rueck work/garmin_plan.json <nr> <antwort.json>      # nach upload_workout: Rücklese mit get_workout_by_id(raw); Antwort als Objekt, JSON-Text oder Textblöcke (V9.99.120); «unlesbar» (Ausgang 3) = nicht löschen, einmal wiederholen
  python3 -I tools/garmin_senden.py eintragen data.json work/garmin_plan.json work/garmin_ergebnis.json
"""
import datetime as dt
import json
import os
import re
import sys
import zoneinfo

V = "garmin-senden-1.3"
PREFIX = "IN · "                                    # Altlast und Zwift (Intervals.icu); Garmin-Namen sind seit V9.38.0 nur der Inhalt
KENNUNG = re.compile(r"\[IN \S+ [0-9a-f]+\]\s*$")      # garmin-senden-1.3: Kennung am Ende der Beschreibung «[IN uid Fassung]»
TZ = zoneinfo.ZoneInfo("Europe/Zurich")
AB_UHR = dt.time(23, 0)                   # automatisch frühestens um 23:00 am Vortag (Silas, E3); seit V9.6 Standard von «Senden ab»
GARMIN_MODI = ("aus", "haekchen", "alle")  # V9.6 garmin-auto-1.0: Planeinstellung pe-garmin
MAX_TAGE = 8                              # von Hand bis eine Woche voraus (+1 Tag Spielraum für Mitternacht)
MAX_SCHRITTE = 50
SPORTARTEN = {1: "running", 2: "cycling", 4: "swimming"}
DRAUSSEN = {3: "other"}                    # V9.99.140 draussen-uhr-1.0: Skitour, Langlauf, Wandern als Typ «Sonstiges», nur mit Pulszielen
SCHRITT_TYP = {1: "warmup", 2: "cooldown", 3: "interval", 4: "recovery"}
SCHRITT_TYP_SCHWIMM = {1: "warmup", 2: "cooldown", 3: "interval", 4: "recovery", 5: "rest", 7: "other"}
BECKEN = (25, 50)
METER = {"unitId": 1, "unitKey": "meter", "factor": 100.0}
KEIN_ZIEL = {"workoutTargetTypeId": 1, "workoutTargetTypeKey": "no.target"}
TASTE = {"conditionTypeId": 1, "conditionTypeKey": "lap.button"}   # V9.64.0: Ende per Lap-Taste, nur für die Pause im Lauf-Stufentest
PULS = {"workoutTargetTypeId": 4, "workoutTargetTypeKey": "heart.rate.zone"}
CSS_OFFSET = {"workoutTargetTypeId": 17, "workoutTargetTypeKey": "swim.css.offset"}
KRAUL = {"strokeTypeId": 6, "strokeTypeKey": "free"}
STILE = (KRAUL, {"strokeTypeId": 2, "strokeTypeKey": "backstroke"}, {"strokeTypeId": 3, "strokeTypeKey": "breaststroke"})   # 1.2
GERAET = {1: "fins", 2: "kickboard", 3: "paddles", 4: "pull_buoy"}
QUELLEN = ("vorschlag", "eigen", "bibliothek")


def _num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def _datum(s):
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(s)):
            raise ValueError
        return dt.date.fromisoformat(str(s))
    except ValueError:
        return None


def _zeit(s):
    try:
        t = dt.datetime.fromisoformat(str(s).replace("Z", "+00:00"))
        return t if t.tzinfo else t.replace(tzinfo=TZ)
    except ValueError:
        return None


def workout_pruefen(w):
    """Garmin-Workout aus der Seite (V66.garminWorkout) → Fehlertext oder None. Nur bekannte Felder. Rad und Laufen: Zeit als Ende, Ziele Watt,
    m/s oder Puls (bpm). Schwimmen (1.1): Bahnlänge 25/50 m, Strecken in ganzen Bahnen, Pausen fixed.rest, Kraul, Hilfsmittel, Nebenziel CSS."""
    felder = {"workoutName", "description", "sportType", "workoutSegments"}
    if not isinstance(w, dict) or set(w) - felder - {"poolLength", "poolLengthUnit"}:
        return "Workout mit unbekannten Feldern"
    name = w.get("workoutName")
    if not isinstance(name, str) or not name.strip() or len(name) > 80:
        return "Name leer oder zu lang"
    if not isinstance(w.get("description", ""), str) or len(w.get("description", "")) > 600:
        return "Beschreibung zu lang"
    if not name.startswith(PREFIX) and not KENNUNG.search(w.get("description", "")):
        return "Kennung «[IN uid Fassung]» in der Beschreibung fehlt"      # ohne «IN · » erkennt die Seite ihre Workouts an dieser Kennung
    st = w.get("sportType") or {}
    if not isinstance(st, dict) or st.get("sportTypeKey") is None or (SPORTARTEN.get(st.get("sportTypeId")) or DRAUSSEN.get(st.get("sportTypeId"))) != st.get("sportTypeKey"):
        return "nur Rad, Laufen, Schwimmen und draussen («Sonstiges»)"
    schwimm, draussen = st.get("sportTypeKey") == "swimming", st.get("sportTypeKey") == "other"
    pool = w.get("poolLength")
    if schwimm:
        if pool not in BECKEN or isinstance(pool, bool) or w.get("poolLengthUnit") != METER:
            return "Schwimmen ohne Bahnlänge 25 oder 50 m"
    elif "poolLength" in w or "poolLengthUnit" in w:
        return "Bahnlänge nur beim Schwimmen"
    segs = w.get("workoutSegments")
    if not isinstance(segs, list) or len(segs) != 1 or not isinstance(segs[0], dict) or set(segs[0]) - {"segmentOrder", "sportType", "workoutSteps"}:
        return "genau ein Abschnitt erwartet"
    if segs[0].get("segmentOrder") != 1 or segs[0].get("sportType") != st:
        return "Abschnitt passt nicht zur Sportart"
    rad = st.get("sportTypeKey") == "cycling"
    zaehler = {"n": 0, "order": 0, "s": 0, "m": 0}

    def ziel_pruefen(x):
        tt = x.get("targetType") or {}
        lo, hi = x.get("targetValueOne"), x.get("targetValueTwo")
        if tt == KEIN_ZIEL:
            return None if lo is None and hi is None else "Ohne Ziel, aber mit Werten"
        if schwimm:
            return "beim Schwimmen nur ohne Hauptziel"
        if tt == PULS:
            return None if _num(lo) and _num(hi) and 40 <= lo <= hi <= 230 else "Puls ausserhalb 40–230"
        if draussen:
            return "draussen («Sonstiges») nur mit Pulszielen"
        if tt == {"workoutTargetTypeId": 6, "workoutTargetTypeKey": "power.between"} and rad:
            return None if _num(lo) and _num(hi) and 30 <= lo <= hi <= 1500 else "Leistung ausserhalb 30–1500 W"
        if tt == {"workoutTargetTypeId": 6, "workoutTargetTypeKey": "pace.zone"} and not rad:
            return None if _num(lo) and _num(hi) and 0.5 <= lo <= hi <= 10 else "Tempo ausserhalb 0,5–10 m/s"
        return "Ziel ungültig"

    def schwimm_schritt(x, faktor):
        t = x.get("stepType") or {}
        if SCHRITT_TYP_SCHWIMM.get(t.get("stepTypeId")) != t.get("stepTypeKey"):
            return "Schrittart ungültig"
        v = x.get("endConditionValue")
        if t.get("stepTypeKey") == "rest":
            if set(x) - {"type", "stepOrder", "stepType", "description", "endCondition", "endConditionValue", "targetType"}:
                return "Pause mit unbekannten Feldern"
            if x.get("endCondition") != {"conditionTypeId": 8, "conditionTypeKey": "fixed.rest"} or not _num(v) or not 5 <= v <= 600:
                return "Pause am Beckenrand 5 s bis 10 min"
            zaehler["s"] += v * faktor
            return ziel_pruefen(x)
        if set(x) - {"type", "stepOrder", "stepType", "description", "endCondition", "endConditionValue", "preferredEndConditionUnit", "targetType",
                     "secondaryTargetType", "secondaryTargetValueOne", "strokeType", "equipmentType"}:
            return "Schritt mit unbekannten Feldern"
        if x.get("endCondition") != {"conditionTypeId": 3, "conditionTypeKey": "distance"} or not _num(v) or not pool <= v <= 2000 \
                or abs(v / pool - round(v / pool)) > 1e-9 or x.get("preferredEndConditionUnit") != METER:
            return "Strecke nicht in ganzen Bahnen (höchstens 2000 m)"
        zaehler["m"] += v * faktor
        if x.get("strokeType") not in STILE:
            return "Stil ungültig"
        if "equipmentType" in x:
            g = x["equipmentType"] or {}
            if GERAET.get(g.get("equipmentTypeId")) != g.get("equipmentTypeKey") or g.get("equipmentTypeKey") is None:
                return "Hilfsmittel ungültig"
        if "secondaryTargetType" in x or "secondaryTargetValueOne" in x:
            o = x.get("secondaryTargetValueOne")
            if x.get("secondaryTargetType") != CSS_OFFSET or not _num(o) or not -0.3 <= o <= 0.6:
                return "Nebenziel CSS ungültig"
        return ziel_pruefen(x)

    def schritt(x, in_gruppe, faktor):
        if not isinstance(x, dict):
            return "Schritt ungültig"
        zaehler["n"] += 1
        zaehler["order"] += 1
        if x.get("stepOrder") != zaehler["order"]:
            return "Reihenfolge der Schritte stimmt nicht"
        if x.get("type") == "RepeatGroupDTO":
            if in_gruppe:
                return "Wiederholung in einer Wiederholung"
            if set(x) - {"type", "stepOrder", "stepType", "numberOfIterations", "endCondition", "endConditionValue", "smartRepeat", "workoutSteps"} \
                    - ({"skipLastRestStep"} if schwimm else set()):
                return "Wiederholung mit unbekannten Feldern"
            k = x.get("numberOfIterations")
            if x.get("stepType") != {"stepTypeId": 6, "stepTypeKey": "repeat"} or not isinstance(k, int) or isinstance(k, bool) or not 2 <= k <= 50 \
                    or x.get("endCondition") != {"conditionTypeId": 7, "conditionTypeKey": "iterations"} or x.get("endConditionValue") != k \
                    or x.get("smartRepeat") is not False or x.get("skipLastRestStep", False) is not False:
                return "Wiederholung ungültig"
            kinder = x.get("workoutSteps")
            if not isinstance(kinder, list) or not 1 <= len(kinder) <= 8:
                return "Wiederholung ohne Schritte"
            for y in kinder:
                f = schritt(y, True, faktor * k)
                if f:
                    return f
            return None
        if x.get("type") != "ExecutableStepDTO":
            return "unbekannter Schritt"
        if not isinstance(x.get("description", ""), str) or len(x.get("description", "")) > 100:
            return "Text eines Schritts zu lang"
        if schwimm:
            return schwimm_schritt(x, faktor)
        neben = {"secondaryTargetType", "secondaryTargetValueOne", "secondaryTargetValueTwo"}
        if set(x) - neben - {"type", "stepOrder", "stepType", "description", "endCondition", "endConditionValue", "targetType", "targetValueOne", "targetValueTwo"}:
            return "Schritt mit unbekannten Feldern"
        if set(x) & neben:                                             # V9.99.135 trittfrequenz-1.0: Trittfrequenz als Nebenziel, nur am Rad neben einem Watt-Ziel (wie in den enduco-Workouts)
            b, c = x.get("secondaryTargetValueOne"), x.get("secondaryTargetValueTwo")
            if not rad or x.get("secondaryTargetType") != KADENZ or not _num(b) or not _num(c) or not 40 <= b <= c <= 130 \
                    or (x.get("targetType") or {}).get("workoutTargetTypeKey") != "power.between":
                return "Nebenziel Trittfrequenz ungültig"
        t = x.get("stepType") or {}
        if SCHRITT_TYP.get(t.get("stepTypeId")) != t.get("stepTypeKey"):
            return "Schrittart ungültig"
        if x.get("endCondition") == TASTE and not rad and not in_gruppe and t.get("stepTypeKey") == "recovery":
            # V9.64.0 (tests-automatisch-1.0): Pause des Lauf-Stufentests, endet per Taste (Laktat messen); ohne Dauer, ohne Ziel
            if "endConditionValue" in x or x.get("targetType") != KEIN_ZIEL:
                return "Pause mit Taste: ohne Dauer und ohne Ziel"
            zaehler["s"] += 120 * faktor
            return None
        if x.get("endCondition") != {"conditionTypeId": 2, "conditionTypeKey": "time"} or not _num(x.get("endConditionValue")) or not 5 <= x["endConditionValue"] <= 36000:
            return "Schritt ohne Zeit (5 s bis 10 h)"
        zaehler["s"] += x["endConditionValue"] * faktor
        return ziel_pruefen(x)

    steps = segs[0].get("workoutSteps")
    if not isinstance(steps, list) or not steps:
        return "ohne Schritte"
    for x in steps:
        f = schritt(x, False, 1)
        if f:
            return f
    if zaehler["n"] > MAX_SCHRITTE:
        return f"zu viele Schritte ({zaehler['n']})"
    if zaehler["s"] > 12 * 3600:
        return "länger als 12 h"
    if zaehler["m"] > 10000:
        return "mehr als 10 km"
    return None


BIB_SCHRITT_FELDER = {"type", "stepOrder", "stepType", "description", "endCondition", "endConditionValue", "preferredEndConditionUnit", "targetType",
                      "targetValueOne", "targetValueTwo", "secondaryTargetType", "secondaryTargetValueOne", "secondaryTargetValueTwo", "strokeType", "equipmentType"}
KADENZ = {"workoutTargetTypeId": 3, "workoutTargetTypeKey": "cadence"}
LEISTUNG = {"workoutTargetTypeId": 6, "workoutTargetTypeKey": "power.between"}
TEMPO = {"workoutTargetTypeId": 6, "workoutTargetTypeKey": "pace.zone"}


def bib_workout_pruefen(w):
    """V9.39.0 enduco-vorlagen-1.0: Kopie eines Enduco-Workouts aus den gespeicherten Schritten (V66.garminAusBibliothek) → Fehlertext oder None.
    Wie workout_pruefen eine feste Liste bekannter Felder und Werte, aber mit den Formen, die Enduco-Workouts haben: Zeit- oder Strecken-Schritte,
    Pausen (Rad/Lauf: Zeit mit Ziel; Schwimmen: fixed.rest), Kadenz-Nebenziel beim Rad, Strecken zu 25 m, Wiederholungen mit bis zu 8 Schritten."""
    if not isinstance(w, dict) or set(w) - {"workoutName", "description", "sportType", "workoutSegments", "poolLength", "poolLengthUnit"}:
        return "Workout mit unbekannten Feldern"
    name = w.get("workoutName")
    if not isinstance(name, str) or not name.strip() or len(name) > 80:
        return "Name leer oder zu lang"
    d = w.get("description", "")
    if not isinstance(d, str) or len(d) > 600 or not KENNUNG.search(d):
        return "Beschreibung zu lang oder Kennung «[IN uid Fassung]» fehlt"
    st = w.get("sportType") or {}
    if not isinstance(st, dict) or SPORTARTEN.get(st.get("sportTypeId")) != st.get("sportTypeKey"):
        return "nur Rad, Laufen und Schwimmen"
    schwimm, rad = st["sportTypeKey"] == "swimming", st["sportTypeKey"] == "cycling"
    if schwimm:
        if w.get("poolLength") not in BECKEN or isinstance(w.get("poolLength"), bool) or w.get("poolLengthUnit") != METER:
            return "Schwimmen ohne Bahnlänge 25 oder 50 m"
    elif "poolLength" in w or "poolLengthUnit" in w:
        return "Bahnlänge nur beim Schwimmen"
    segs = w.get("workoutSegments")
    if not isinstance(segs, list) or len(segs) != 1 or not isinstance(segs[0], dict) or set(segs[0]) - {"segmentOrder", "sportType", "workoutSteps"} \
            or segs[0].get("segmentOrder") != 1 or segs[0].get("sportType") != st:
        return "genau ein Abschnitt erwartet"
    z = {"n": 0, "order": 0, "s": 0, "m": 0}

    def ziel(x):
        tt, lo, hi = x.get("targetType") or {}, x.get("targetValueOne"), x.get("targetValueTwo")
        if tt == KEIN_ZIEL:
            return None if lo is None and hi is None else "Ohne Ziel, aber mit Werten"
        if schwimm:
            return "beim Schwimmen nur ohne Hauptziel"
        if tt == PULS:
            return None if _num(lo) and _num(hi) and 40 <= lo <= hi <= 230 else "Puls ausserhalb 40–230"
        if tt == LEISTUNG and rad:
            return None if _num(lo) and _num(hi) and 30 <= lo <= hi <= 1500 else "Leistung ausserhalb 30–1500 W"
        if tt == TEMPO and not rad:
            return None if _num(lo) and _num(hi) and 0.5 <= lo <= hi <= 10 else "Tempo ausserhalb 0,5–10 m/s"
        return "Ziel ungültig"

    def schritt(x, in_gruppe, faktor):
        if not isinstance(x, dict):
            return "Schritt ungültig"
        z["n"] += 1
        z["order"] += 1
        if x.get("stepOrder") != z["order"]:
            return "Reihenfolge der Schritte stimmt nicht"
        if x.get("type") == "RepeatGroupDTO":
            if in_gruppe:
                return "Wiederholung in einer Wiederholung"
            if set(x) - {"type", "stepOrder", "stepType", "numberOfIterations", "endCondition", "endConditionValue", "smartRepeat", "workoutSteps"} \
                    - ({"skipLastRestStep"} if schwimm else set()):
                return "Wiederholung mit unbekannten Feldern"
            k = x.get("numberOfIterations")
            if x.get("stepType") != {"stepTypeId": 6, "stepTypeKey": "repeat"} or not isinstance(k, int) or isinstance(k, bool) or not 2 <= k <= 50 \
                    or x.get("endCondition") != {"conditionTypeId": 7, "conditionTypeKey": "iterations"} or x.get("endConditionValue") != k \
                    or x.get("smartRepeat") is not False or x.get("skipLastRestStep", False) is not False:
                return "Wiederholung ungültig"
            kinder = x.get("workoutSteps")
            if not isinstance(kinder, list) or not 1 <= len(kinder) <= 8:
                return "Wiederholung ohne Schritte"
            for y in kinder:
                f = schritt(y, True, faktor * k)
                if f:
                    return f
            return None
        if x.get("type") != "ExecutableStepDTO" or set(x) - BIB_SCHRITT_FELDER:
            return "Schritt mit unbekannten Feldern"
        if not isinstance(x.get("description", ""), str) or len(x.get("description", "")) > 100:
            return "Text eines Schritts zu lang"
        t, e, v = x.get("stepType") or {}, x.get("endCondition") or {}, x.get("endConditionValue")
        if SCHRITT_TYP_SCHWIMM.get(t.get("stepTypeId")) != t.get("stepTypeKey") or t.get("stepTypeKey") == "repeat":
            return "Schrittart ungültig"
        if not _num(v):
            return "Schritt ohne Wert"
        if e == {"conditionTypeId": 2, "conditionTypeKey": "time"} and not schwimm and 1 <= v <= 36000:
            z["s"] += v * faktor
        elif e == {"conditionTypeId": 3, "conditionTypeKey": "distance"} and schwimm and 25 <= v <= 2000 and abs(v / 25 - round(v / 25)) < 1e-9 \
                and x.get("preferredEndConditionUnit") == METER:
            z["m"] += v * faktor
        elif e == {"conditionTypeId": 8, "conditionTypeKey": "fixed.rest"} and schwimm and 5 <= v <= 600:
            z["s"] += v * faktor
        else:
            return "Abschluss des Schritts ungültig"
        pause = e.get("conditionTypeKey") == "fixed.rest"
        if "preferredEndConditionUnit" in x and e.get("conditionTypeKey") != "distance":
            return "Einheit ohne Strecke"
        if pause and set(x) & {"secondaryTargetType", "strokeType", "equipmentType"}:
            return "Pause mit Nebenziel, Stil oder Hilfsmittel"
        if schwimm and not pause:
            if x.get("strokeType") not in STILE:
                return "Stil ungültig"
            if "equipmentType" in x:
                g = x["equipmentType"] or {}
                if GERAET.get(g.get("equipmentTypeId")) != g.get("equipmentTypeKey") or g.get("equipmentTypeKey") is None:
                    return "Hilfsmittel ungültig"
        elif set(x) & {"strokeType", "equipmentType"}:
            return "Stil und Hilfsmittel nur beim Schwimmen"
        if "secondaryTargetType" in x or "secondaryTargetValueOne" in x or "secondaryTargetValueTwo" in x:
            a, b, c = x.get("secondaryTargetType"), x.get("secondaryTargetValueOne"), x.get("secondaryTargetValueTwo")
            if schwimm:
                if a != CSS_OFFSET or not _num(b) or not -0.5 <= b <= 1.5 or c is not None:
                    return "Nebenziel CSS ungültig"
            elif not (rad and a == KADENZ and _num(b) and _num(c) and 20 <= b <= c <= 200):
                return "Nebenziel Kadenz ungültig"
        return ziel(x)

    steps = segs[0].get("workoutSteps")
    if not isinstance(steps, list) or not steps:
        return "ohne Schritte"
    for x in steps:
        f = schritt(x, False, 1)
        if f:
            return f
    if z["n"] > MAX_SCHRITTE:
        return f"zu viele Schritte ({z['n']})"
    if z["s"] > 12 * 3600:
        return "länger als 12 h"
    if z["m"] > 10000:
        return "mehr als 10 km"
    return None


ZWIFT_FELDER = {"category", "start_date_local", "type", "indoor", "name", "external_id", "description"}


def zwift_pruefen(z, d):
    """V9.26.0 zwift-nacht-1.0: Zwift-Eintrag einer Rad-Einheit (Seite → Auftrag) → Fehlertext oder None. Nur bekannte Felder, Tag = Tag des Auftrags."""
    if not isinstance(z, dict) or set(z) - {"eintrag", "fassung"}:
        return "unbekannte Felder"
    if not isinstance(z.get("fassung"), str) or not 1 <= len(z["fassung"]) <= 40:
        return "Fassung ungültig"
    e = z.get("eintrag")
    if not isinstance(e, dict) or set(e) - ZWIFT_FELDER:
        return "Eintrag mit unbekannten Feldern"
    if e.get("category") != "WORKOUT" or e.get("type") != "Ride" or ("indoor" in e and e["indoor"] is not True):
        return "nur Rad-Workouts (indoor)"
    if e.get("start_date_local") != d.isoformat() + "T00:00:00":
        return "Tag passt nicht zum Auftrag"
    if not isinstance(e.get("name"), str) or not e["name"].strip() or len(e["name"]) > 80:          # V9.99.148 zwift-ersetzt-1.0: Name wie in Garmin; «IN · » (bis V9.99.147) gilt weiter
        return "Name fehlt"
    if not isinstance(e.get("external_id"), str) or not re.fullmatch(r"in-\S{1,60}", e["external_id"]):
        return "external_id ungültig"
    if not isinstance(e.get("description"), str) or not 1 <= len(e["description"]) <= 4000:
        return "Workout-Text ungültig"
    return None


def pruefen(a):
    """Eingabe «garmin_senden» von der Seite → Fehlertext oder None. ID «gs-<Datum>», modus senden/auto/aus, Tag heute bis eine Woche nach dem
    Erstellen (nie zurück), Einheiten mit eindeutiger Kennung, bekannter Quelle und gültigem Workout bzw. Workout-ID der Bibliothek."""
    if not isinstance(a, dict):
        return "kein Auftrag"
    d = _datum(a.get("date"))
    if not d:
        return "kein Datum"
    if a.get("id") != "gs-" + d.isoformat():
        return "ID passt nicht zum Datum"
    if a.get("modus") not in ("senden", "auto", "aus", "heute"):
        return f"unbekannter Modus {a.get('modus')!r}"
    t = _zeit(a.get("erstellt"))
    if not t:
        return "ohne Zeitpunkt"
    e0 = t.astimezone(TZ).date()
    if a["modus"] != "aus" and not e0 <= d <= e0 + dt.timedelta(days=MAX_TAGE):
        return "Tag liegt zurück oder mehr als eine Woche voraus"
    if a["modus"] == "heute" and d != e0:                        # V9.24.4 heute-senden-1.0: «Heute senden» gilt nur für den Tag des Erstellens
        return "«heute» nur für den Tag, an dem der Auftrag erstellt wurde"
    E = a.get("einheiten")
    if not isinstance(E, list) or len(E) > 12:
        return "Einheiten ungültig"
    if a["modus"] == "aus" and E:
        return "«aus» ohne Einheiten"
    uids = set()
    for u in E:
        if not isinstance(u, dict) or not isinstance(u.get("uid"), str) or not u["uid"] or len(u["uid"]) > 60 or u["uid"] in uids:
            return "Einheit ohne eindeutige Kennung"
        uids.add(u["uid"])
        if u.get("quelle") not in QUELLEN:
            return "unbekannte Quelle"
        if not isinstance(u.get("titel", ""), str) or len(u.get("titel", "")) > 120 or not isinstance(u.get("fassung"), str) or not 1 <= len(u["fassung"]) <= 40:
            return "Titel oder Fassung ungültig"
        alt = u.get("ampel")                                        # V7.4 ampel-plan-1.0: lockere Fassung für das Morgen-Update (A7)
        if alt is not None:
            if not isinstance(alt, dict) or not isinstance(alt.get("titel"), str) or len(alt["titel"]) > 120 \
                    or not isinstance(alt.get("fassung"), str) or not 1 <= len(alt["fassung"]) <= 40:
                return f"{u.get('titel') or u['uid']}: lockere Fassung ungültig"
            f = workout_pruefen(alt.get("workout"))
            if f:
                return f"{u.get('titel') or u['uid']} (locker): {f}"
        if "zwift" in u:                                            # V9.26.0 zwift-nacht-1.0: fertiger Eintrag für Intervals.icu (tools/zwift_senden.py)
            f = zwift_pruefen(u["zwift"], d)
            if f:
                return f"{u.get('titel') or u['uid']} (Zwift): {f}"
        if u["quelle"] == "bibliothek":
            if not isinstance(u.get("wid"), int) or isinstance(u.get("wid"), bool) or u["wid"] <= 0 or "workout" in u:
                return "Bibliothek ohne Workout-ID"
            ers = u.get("ersatz")                                    # V9.39.0 enduco-vorlagen-1.0: Kopie, falls das Enduco-Workout in Garmin nicht mehr da ist
            if ers is not None:
                if not isinstance(ers, dict) or set(ers) - {"fassung", "workout"} or not isinstance(ers.get("fassung"), str) or not 1 <= len(ers["fassung"]) <= 40:
                    return f"{u.get('titel') or u['uid']}: Ersatz ungültig"
                f = bib_workout_pruefen(ers.get("workout"))
                if f:
                    return f"{u.get('titel') or u['uid']} (Kopie): {f}"
            continue
        f = workout_pruefen(u.get("workout"))
        if f:
            return f"{u.get('titel') or u['uid']}: {f}"
    if not isinstance(a.get("ohne", []), list):
        return "Liste «ohne» ungültig"
    if "teil" in a and not isinstance(a["teil"], bool):          # V7.3: Auftrag nur für ausgewählte Einheiten («Export» einer Einheit)
        return "«teil» ja oder nein"
    return None


def _jetzt(arg=None):
    if arg:
        t = dt.datetime.fromisoformat(arg)
        return t if t.tzinfo else t.replace(tzinfo=TZ)
    return dt.datetime.now(TZ)


def einstellung(D):
    """V9.6 garmin-auto-1.0 (Auftrag W5): neueste gültige Planeinstellung «pe-garmin» → (modus, ab als dt.time).
    Ohne Eintrag wie bis V9.5: «haekchen» (nur Tage mit Häkchen) und 23:00. «Senden ab» 20:00–23:30 in 15-min-Schritten."""
    best = None
    for x in D.get("plan_einstellungen") or []:
        if not isinstance(x, dict) or x.get("id") != "pe-garmin" or x.get("modus") not in GARMIN_MODI:
            continue
        ab = x.get("ab")
        if ab is not None and not (isinstance(ab, str) and re.fullmatch(r"2[0-3]:(00|15|30|45)", ab) and "20:00" <= ab <= "23:30"):
            continue
        if best is None or str(x.get("geaendert") or "") >= str(best.get("geaendert") or ""):
            best = x
    if not best:
        return "haekchen", AB_UHR
    ab = best.get("ab") or "23:00"
    return best["modus"], dt.time(int(ab[:2]), int(ab[3:]))


def plan(D, jetzt, nur_heute=False):
    """Was zu tun ist. → {v, jetzt, aktionen [{nr, art, auftrag, date, uid, …}], abschluesse [{auftrag, status, grund}], warten_bis}
    V9.6 garmin-auto-1.0: «Senden ab» aus der Planeinstellung (statt fest 23:00); «Aus» schliesst offene automatische Aufträge ab (von Hand «senden» bleibt).
    V9.24.4 heute-senden-1.0: Modus «heute» (Knopf «Heute senden») gilt für den Tag des Erstellens und wird im nächsten Update gesendet (Tag-, Nacht-Update);
    später ist er «verpasst». nur_heute (Tag-Update): nur offene Aufträge «heute» von heute, sonst nichts."""
    jetzt = jetzt.astimezone(TZ)
    modus_auto, ab_uhr = einstellung(D)
    heute, morgen = jetzt.date(), jetzt.date() + dt.timedelta(days=1)
    G = [g for g in D.get("plan_garmin") or [] if isinstance(g, dict) and not g.get("entfernt")]
    aktionen, abschluesse, warten = [], [], None
    nr = 0

    def neu(**k):
        nonlocal nr
        nr += 1
        aktionen.append(dict(nr=nr, **k))
        return nr

    def austragen(g, auftrag, grund, nach=None):
        # nach = Nummer der Aktion, die vorher klappen muss (neue Fassung zuerst senden, dann die alte austragen: scheitert das Senden, bleibt die alte)
        neu(art="austragen", auftrag=auftrag, date=g["date"], uid=g["uid"], titel=g.get("titel"), scheduled_id=g.get("scheduled_id"),
            workout_id=g.get("workout_id"), loeschen=(g.get("quelle") != "bibliothek" or bool(g.get("ersatz"))) and bool(g.get("workout_id")),
            vorhanden=bool(g.get("vorhanden")), grund=grund, **({"nach": nach} if nach else {}))

    erledigt = set()
    offen = [x for x in D.get("garmin_auftraege") or [] if isinstance(x, dict) and x.get("status") == "offen"]
    if nur_heute:
        offen = [x for x in offen if x.get("modus") == "heute" and _datum(x.get("date")) == heute]
    neuester = {}                                         # Einheit → Tag laut dem neuesten Auftrag (verschoben: der neue Tag gilt)
    for a in sorted(offen, key=lambda x: str(x.get("erstellt") or "")):
        for u in a.get("einheiten") or []:
            if isinstance(u, dict) and u.get("uid"):
                neuester[u["uid"]] = a.get("date")
    def faellig(a):
        d = _datum(a.get("date"))
        return bool(d) and ((d > heute and (a.get("modus") == "senden" or (a.get("modus") == "auto" and modus_auto != "aus" and d == morgen and jetzt.time() >= ab_uhr)))
                            or (d == heute and a.get("modus") == "heute"))
    jetzt_dran = {a.get("date") for a in offen if faellig(a)}   # Tage, die in diesem Lauf gesendet werden
    for a in sorted(offen, key=lambda x: x.get("date") or ""):
        d = _datum(a.get("date"))
        if not d:
            continue
        if a.get("modus") == "aus" or (a.get("modus") == "auto" and modus_auto == "aus"):
            abschluesse.append({"auftrag": a["id"], "status": "aus", "grund": "automatisch senden abgestellt"})
            continue
        if d < heute or (d == heute and a.get("modus") != "heute"):
            abschluesse.append({"auftrag": a["id"], "status": "verpasst", "grund": "Tag schon da – im Chat senden"})
            continue
        if a.get("modus") == "auto":
            if d > morgen:
                continue
            if jetzt.time() < ab_uhr:
                warten = dt.datetime.combine(heute, ab_uhr, TZ).isoformat()
                continue
        ds = d.isoformat()
        U = [u for u in a.get("einheiten") or [] if neuester.get(u["uid"]) == ds]
        R = [g for g in G if g.get("date") == ds]
        for u in U:
            r = next((g for g in R if g.get("uid") == u["uid"]), None)
            k = None
            if not (r and r.get("fassung") == u.get("fassung")):
                if u.get("quelle") == "bibliothek":
                    k = neu(art="einplanen", auftrag=a["id"], date=ds, uid=u["uid"], titel=u.get("titel"), quelle="bibliothek", sport=u.get("sport"),
                            wid=u["wid"], fassung=u.get("fassung"), **({"ersatz": u["ersatz"]} if u.get("ersatz") else {}))
                else:
                    k = neu(art="hochladen", auftrag=a["id"], date=ds, uid=u["uid"], titel=u.get("titel"), quelle=u.get("quelle"), sport=u.get("sport"),
                            fassung=u.get("fassung"), workout=u.get("workout"))
                if r:
                    erledigt.add(id(r))
                    austragen(r, a["id"], "geändert", nach=k)
            for g in G:                                       # dieselbe Einheit an einem anderen Tag gesendet (verschoben): dort austragen,
                if g.get("uid") == u["uid"] and g.get("date") != ds and g.get("date", "") >= heute.isoformat() and id(g) not in erledigt:
                    erledigt.add(id(g))                       # erst wenn sie am neuen Tag angekommen ist
                    austragen(g, a["id"], f"verschoben auf {ds}", nach=k)
        uids = {u["uid"] for u in U}
        for g in R:
            weiter = neuester.get(g.get("uid"))                # verschoben auf einen Tag, der jetzt auch gesendet wird: dort austragen (mit «nach»)
            if weiter and weiter != ds and weiter in jetzt_dran:
                continue
            if g.get("uid") not in uids and id(g) not in erledigt:
                erledigt.add(id(g))
                austragen(g, a["id"], "nicht mehr im Plan")
        if not any(x["auftrag"] == a["id"] for x in aktionen):
            abschluesse.append({"auftrag": a["id"], "status": "erledigt", "grund": "schon so in Garmin"})
    return {"v": V, "jetzt": jetzt.isoformat(timespec="seconds"), "aktionen": aktionen, "abschluesse": abschluesse, "warten_bis": warten}


def heute_filtern(N, jetzt):
    """V9.24.4 heute-senden-1.0 (Tag-Update): aus den Eingaben vom Handy (work/eingang_a.json, Feld garmin_senden_add) nur die Aufträge
    «heute» mit dem Datum von heute – nie andere Aufträge, nie andere Eingaben. → Liste (neueste Fassung je ID)."""
    heute = jetzt.astimezone(TZ).date().isoformat()
    neu = {}
    for g in (N.get("garmin_senden_add") if isinstance(N, dict) else None) or []:
        if isinstance(g, dict) and g.get("modus") == "heute" and g.get("date") == heute and g.get("id") == "gs-" + heute:
            if g["id"] not in neu or str(g.get("erstellt") or "") >= str(neu[g["id"]].get("erstellt") or ""):
                neu[g["id"]] = g
    return list(neu.values())


def _ampel_neu(E):
    """ampel-plan-1.3 (V9.8, checkin-anpassung-1.0): ab dieser Fassung ist «vorsichtig» ein Vorschlag – er wirkt erst nach «Akzeptieren».
    Ältere Einträge (bis 1.2) wirken wie bisher (gleiche Regel wie V74.wirkung in js/v74.js)."""
    m = re.search(r"ampel-plan-(\d+)\.(\d+)", str(E.get("v") or ""))
    return not (m and (int(m.group(1)), int(m.group(2))) < (1, 3))


def ampel(D, jetzt):
    """ampel-plan-1.0 (Entscheid A7; 1.3: «vorsichtig» nur nach «Akzeptieren»): heute bei «vorsichtig» oder Krankheitszeichen (und nicht «Trotzdem wie geplant») die eigenen Workouts des
    Tages, deren Auftrag eine lockere Fassung trägt, durch diese ersetzen. Gleiche Aktionen wie plan() (hochladen mit Rücklese, einplanen, dann
    das bisherige austragen; «nach» sorgt dafür, dass das harte bleibt, wenn das lockere nicht ankommt). → {v, jetzt, aktionen, abschluesse, hinweise}"""
    jetzt = jetzt.astimezone(TZ)
    heute = jetzt.date().isoformat()
    out = {"v": V, "jetzt": jetzt.isoformat(timespec="seconds"), "aktionen": [], "abschluesse": [], "warten_bis": None, "hinweise": [], "art": "ampel"}
    E = next((x for x in D.get("ampel_anpassung") or [] if isinstance(x, dict) and x.get("date") == heute), None)
    if not E or E.get("status") not in ("vorsichtig", "krank"):
        out["hinweise"].append("Ampel heute: wie geplant – nichts zu ersetzen")
        return out
    if (E.get("trotzdem") or {}).get("an"):
        out["hinweise"].append("Trotzdem wie geplant – nichts ersetzt")
        return out
    if E.get("status") == "vorsichtig" and _ampel_neu(E) and not (E.get("angenommen") or {}).get("an"):
        out["hinweise"].append("Ampel heute: Vorschlag noch nicht akzeptiert – nichts ersetzt")   # V9.8 ampel-plan-1.3
        return out
    A = sorted([a for a in D.get("garmin_auftraege") or [] if isinstance(a, dict) and a.get("date") == heute], key=lambda a: str(a.get("erstellt") or ""), reverse=True)
    G = [g for g in D.get("plan_garmin") or [] if isinstance(g, dict) and g.get("date") == heute and not g.get("entfernt")]
    nr = 0
    for g in G:
        if g.get("ampel"):
            continue                                              # schon die lockere Fassung
        u = next((u for a in A for u in a.get("einheiten") or [] if isinstance(u, dict) and u.get("uid") == g.get("uid") and u.get("fassung") == g.get("fassung")), None)
        if not u:
            out["hinweise"].append(f"{g.get('titel') or g.get('uid')}: Auftrag mit dieser Fassung nicht gefunden – bleibt")
            continue
        alt = u.get("ampel")
        if not isinstance(alt, dict) or not alt.get("workout"):
            continue                                              # schon locker: nichts zu tun
        nr += 1
        k = nr
        out["aktionen"].append({"nr": k, "art": "hochladen", "auftrag": "aa-" + heute, "date": heute, "uid": g["uid"], "titel": alt.get("titel"),
                                "quelle": "eigen" if g.get("quelle") == "bibliothek" else g.get("quelle"), "sport": g.get("sport"), "fassung": alt.get("fassung"),
                                "workout": alt["workout"], "ampel": True})
        nr += 1
        out["aktionen"].append({"nr": nr, "art": "austragen", "auftrag": "aa-" + heute, "date": heute, "uid": g["uid"], "titel": g.get("titel"),
                                "scheduled_id": g.get("scheduled_id"), "workout_id": g.get("workout_id"),
                                "loeschen": g.get("quelle") != "bibliothek" and bool(g.get("workout_id")), "vorhanden": bool(g.get("vorhanden")),
                                "grund": "Ampel: lockere Fassung", "nach": k})
    if not out["aktionen"] and not out["hinweise"]:
        out["hinweise"].append("keine harte eigene Einheit von heute in Garmin")
    return out


def _text(x):
    return " ".join(str(x or "").split())


def _ziel_key(t):
    k = (t or {}).get("workoutTargetTypeKey")
    if k in ("power.between", "pace.zone"):
        return "bereich"                                            # V9.25.1: Garmin legt Watt-Bereiche unter Typ 6 «pace.zone» ab – gleiche Ziel-Art, die Werte werden weiter einzeln verglichen
    return None if k in (None, "no.target") else k                 # ohne Ziel: null oder «no.target» (Garmin speichert beides)


def _flach(steps, k=1):
    out = []
    for s in steps or []:
        if s.get("type") == "RepeatGroupDTO" or (s.get("stepType") or {}).get("stepTypeKey") == "repeat":
            n = s.get("numberOfIterations") or s.get("endConditionValue")
            out.append(("wdh", int(n) if _num(n) else None))
            out += _flach(s.get("workoutSteps"), k)
            out.append(("ende",))
        else:
            out.append(("schritt", (s.get("stepType") or {}).get("stepTypeKey"), (s.get("endCondition") or {}).get("conditionTypeKey"),
                        s.get("endConditionValue"), _ziel_key(s.get("targetType")), s.get("targetValueOne"), s.get("targetValueTwo"),
                        _text(s.get("description")), (s.get("strokeType") or {}).get("strokeTypeKey"), (s.get("equipmentType") or {}).get("equipmentTypeKey"),
                        _ziel_key(s.get("secondaryTargetType")), s.get("secondaryTargetValueOne"),
                        s.get("secondaryTargetValueTwo") if _ziel_key(s.get("secondaryTargetType")) == "cadence" else None))      # trittfrequenz-1.0: auch die Obergrenze vergleichen
    return out


def rueck_laden(pfad):
    """V9.99.120 ruecklese-lesbar-1.0 (Prüfung 21.12.2026: «Antwort kam nicht als Datei» liess ein Workout löschen): liest die gespeicherte Antwort von get_workout_by_id in jeder Form,
    in der sie ankommt – das Workout als Objekt, als JSON-Text (auch doppelt verpackt), in Textblöcken [{type: text, text: …}], unter «content», «result» oder «workout», oder mit Text davor
    und danach. → das Workout (dict) oder None (nichts Lesbares). Eine Antwort, die kein Workout enthält, ist «unlesbar», nie «abweichend»."""
    try:
        roh = open(pfad, encoding="utf-8").read()
    except OSError:
        return None

    def pruefen(x, tiefe=0):
        if tiefe > 6:
            return None
        if isinstance(x, str):
            t = x.strip()
            if not t:
                return None
            try:
                return pruefen(json.loads(t), tiefe + 1)
            except ValueError:
                a, b = t.find("{"), t.rfind("}")
                if 0 <= a < b:
                    try:
                        return pruefen(json.loads(t[a:b + 1]), tiefe + 1)
                    except ValueError:
                        return None
                return None
        if isinstance(x, list):
            for y in x:
                r = pruefen(y.get("text") if isinstance(y, dict) and "text" in y else y, tiefe + 1)
                if r:
                    return r
            return None
        if isinstance(x, dict):
            if "workoutSegments" in x or ("workout" in x and isinstance(x["workout"], dict) and "workoutSegments" in x["workout"]):
                return x
            for k in ("content", "result", "workout", "data", "text"):
                if k in x:
                    r = pruefen(x[k], tiefe + 1)
                    if r:
                        return r
        return None

    return pruefen(roh)


def rueck(soll, ist):
    """Rücklese: das gespeicherte Workout (get_workout_by_id raw) gegen das gesendete. → Liste der Abweichungen (leer = gleich).
    1.1: auch Texte der Schritte (nicht gekürzt), Bahnlänge, Stil, Hilfsmittel und Nebenziel (CSS)."""
    if isinstance(ist, dict) and "workout" in ist and "workoutSegments" not in ist:
        ist = ist["workout"]
    A = _flach(soll["workoutSegments"][0]["workoutSteps"])
    segs = (ist or {}).get("workoutSegments") or []
    B = _flach(segs[0].get("workoutSteps") if segs else [])
    ab = []
    if (ist or {}).get("workoutName") != soll.get("workoutName"):
        ab.append("Name")
    if "poolLength" in soll:
        p = (ist or {}).get("poolLength")
        if not _num(p) or abs(p - soll["poolLength"]) > 0.01 or ((ist or {}).get("poolLengthUnit") or {}).get("unitKey") != "meter":
            ab.append(f"Bahnlänge {p} statt {soll['poolLength']} m")
    if len(A) != len(B):
        return ab + [f"{len(B)} statt {len(A)} Schritte"]
    for i, (a, b) in enumerate(zip(A, B), 1):
        if a[0] != b[0]:
            ab.append(f"Schritt {i}: Aufbau")
            continue
        if a[0] == "wdh" and a[1] != b[1]:
            ab.append(f"Schritt {i}: {b[1]} statt {a[1]} Wiederholungen")
        if a[0] != "schritt":
            continue
        if a[2] == "lap.button":                                    # V9.64.0: Pause mit Taste – Art und Ende müssen stimmen, einen Wert gibt es nicht
            if a[1:3] != b[1:3]:
                ab.append(f"Schritt {i}: Art oder Ende")
        elif a[1:3] != b[1:3] or not _num(b[3]) or abs(b[3] - a[3]) > 1:
            ab.append(f"Schritt {i}: Art, Dauer oder Strecke")
        if a[4] != b[4]:
            ab.append(f"Schritt {i}: Ziel {b[4]} statt {a[4]}")
        for x, y in ((a[5], b[5]), (a[6], b[6])):
            if x is None and y in (None, 0, 0.0):
                continue
            if not _num(y) or abs(y - x) > max(0.01, abs(x) * 0.005):
                ab.append(f"Schritt {i}: Zielwert {y} statt {x}")
                break
        if a[7] != b[7]:
            ab.append(f"Schritt {i}: Text {'gekürzt' if a[7].startswith(b[7]) else 'anders'}")
        if a[8] is not None and a[8] != b[8]:
            ab.append(f"Schritt {i}: Stil {b[8]} statt {a[8]}")
        if a[9] != b[9]:
            ab.append(f"Schritt {i}: Hilfsmittel {b[9]} statt {a[9]}")
        if a[10] != b[10]:
            ab.append(f"Schritt {i}: Nebenziel {b[10]} statt {a[10]}")
        elif a[10] == "cadence":                                    # trittfrequenz-1.0: beide Grenzen, die Reihenfolge ist gleichgültig
            x, y = sorted((a[11], a[12])), [v for v in (b[11], b[12]) if _num(v)]
            if len(y) != 2 or any(abs(p - q) > 1 for p, q in zip(x, sorted(y))):
                ab.append(f"Schritt {i}: Trittfrequenz {y} statt {x}")
        elif a[10] and (not _num(b[11]) or abs(b[11] - a[11]) > max(0.001, abs(a[11]) * 0.005)):
            ab.append(f"Schritt {i}: CSS-Abstand {b[11]} statt {a[11]}")
    return ab


def eintragen(D, P, ergebnis, jetzt=None):
    """Ergebnisse der Garmin-Aufrufe eintragen: plan_garmin (Vermerk je gesendeter Einheit), Status der Aufträge, Audit. → Meldungen."""
    jetzt = (jetzt or dt.datetime.now(TZ)).astimezone(TZ).isoformat(timespec="seconds")
    R = {int(r["nr"]): r for r in ergebnis if isinstance(r, dict) and _num(r.get("nr"))}
    G = D.setdefault("plan_garmin", [])
    A = {a.get("id"): a for a in D.get("garmin_auftraege") or [] if isinstance(a, dict)}
    audit = D.setdefault("audit", [])
    fehler, msg = {}, []
    for x in P.get("aktionen") or []:
        r = R.get(int(x["nr"]))
        if not r or not r.get("ok"):
            fehler.setdefault(x["auftrag"], []).append(f"{x.get('titel') or x['uid']}: {(r or {}).get('fehler') or 'nicht ausgeführt'}")
            continue
        if x["art"] == "austragen":
            for g in G:
                if g.get("uid") == x["uid"] and g.get("date") == x["date"] and not g.get("entfernt") \
                        and g.get("scheduled_id") == x.get("scheduled_id") and g.get("workout_id") == x.get("workout_id"):
                    g["entfernt"] = jetzt
                    g["grund_entfernt"] = x.get("grund")
            audit.append({"zeit": jetzt, "was": "Garmin: ausgetragen", "id": x["uid"], "date": x["date"], "grund": x.get("grund")})
            msg.append(f"ausgetragen {x['date']} {x.get('titel') or x['uid']}")
        else:
            # ohne Kalender-ID (Garmin-Liste noch nicht nachgeführt): eingeplant ist es trotzdem; beim Austragen wird die ID gesucht
            g = {"uid": x["uid"], "date": x["date"], "quelle": x.get("quelle"), "titel": x.get("titel"), "sport": x.get("sport"),
                 "fassung": x.get("fassung"), "workout_id": r.get("workout_id") if (x["art"] == "hochladen" or r.get("ersatz")) else x.get("wid"),
                 "scheduled_id": r.get("scheduled_id"), "gesendet": jetzt, "auftrag": x["auftrag"], "v": V}
            if x["art"] == "hochladen" and isinstance(x.get("workout"), dict) and x["workout"].get("workoutName"):
                g["name"] = x["workout"]["workoutName"]        # V9.38.0: Garmin-Name (nur Inhalt), damit ausgeführte Einheiten als eigene erkannt werden
            if x.get("ampel"):                                  # V7.4: lockere Fassung vom Morgen-Update (A7) – nie zurück auf die harte
                g["ampel"] = True
            if x["art"] == "einplanen":
                g["wid"] = x.get("wid")
                g["vorhanden"] = bool(r.get("vorhanden"))
                if r.get("ersatz") and isinstance(x.get("ersatz"), dict):      # V9.39.0: das Enduco-Workout war weg, die Kopie aus den Schritten wurde hochgeladen
                    g["ersatz"] = True
                    g["vorhanden"] = False
                    if isinstance(x["ersatz"].get("workout"), dict) and x["ersatz"]["workout"].get("workoutName"):
                        g["name"] = x["ersatz"]["workout"]["workoutName"]
            G.append(g)
            audit.append({"zeit": jetzt, "was": ("Garmin: lockere Fassung (Ampel)" if x.get("ampel") else "Garmin: gesendet") if x["art"] == "hochladen" else "Garmin: eingeplant",
                          "id": x["uid"], "date": x["date"]})
            msg.append(f"{'gesendet' if x['art'] == 'hochladen' else 'eingeplant'} {x['date']} {x.get('titel') or x['uid']}")
    betroffen = {x["auftrag"] for x in P.get("aktionen") or []}
    for aid in betroffen:
        a = A.get(aid)
        if not a:
            continue
        if aid in fehler:
            a.update(status="fehler", fehler=fehler[aid], geprueft=jetzt)
        else:
            a.update(status="erledigt", erledigt=jetzt)
            a.pop("fehler", None)
    for s in P.get("abschluesse") or []:
        a = A.get(s["auftrag"])
        if a and a.get("status") == "offen":
            a.update(status=s["status"], grund=s.get("grund"), geprueft=jetzt)
    return msg, fehler


def main(argv):
    if len(argv) >= 3 and argv[1] in ("plan", "ampel"):
        jetzt = _jetzt(argv[argv.index("--jetzt") + 1] if "--jetzt" in argv else None)
        D = json.load(open(argv[2], encoding="utf-8"))
        if argv[1] == "plan":
            print(json.dumps(plan(D, jetzt, nur_heute="--heute" in argv), ensure_ascii=False, indent=1))
        else:
            print(json.dumps(ampel(D, jetzt), ensure_ascii=False, indent=1))
        return 0
    if len(argv) >= 4 and argv[1] == "heute_filtern":     # V9.24.4: aus work/eingang_a.json nur die Aufträge «heute» von heute (Tag-Update)
        jetzt = _jetzt(argv[argv.index("--jetzt") + 1] if "--jetzt" in argv else None)
        N = json.load(open(argv[2], encoding="utf-8"))
        L = heute_filtern(N, jetzt)
        if L:
            with open(argv[3], "w", encoding="utf-8") as f:
                json.dump({"garmin_senden_add": L}, f, ensure_ascii=False, indent=1)
        print(f"HEUTE-AUFTRÄGE: {len(L)}")
        return 0
    if len(argv) == 5 and argv[1] == "rueck":
        P = json.load(open(argv[2], encoding="utf-8"))
        x = next((a for a in P.get("aktionen") or [] if a["nr"] == int(argv[3])), None)
        soll = x.get("workout") if x and x["art"] == "hochladen" else (x.get("ersatz") or {}).get("workout") if x and x["art"] == "einplanen" else None
        if not soll:
            print("RÜCKLESEN: keine Aktion «hochladen» (oder «einplanen» mit Ersatz) mit dieser Nummer")
            return 2
        ist = rueck_laden(argv[4])
        if ist is None:                                 # nichts Lesbares: kein Urteil über das Workout – nicht löschen, get_workout_by_id einmal wiederholen
            print("RÜCKLESEN: unlesbar – Antwort enthält kein Workout; das Workout NICHT löschen, get_workout_by_id einmal wiederholen")
            return 3
        ab = rueck(soll, ist)
        print("RÜCKLESEN: gleich" if not ab else "RÜCKLESEN: abweichend – " + "; ".join(ab[:8]))
        return 0 if not ab else 1
    if len(argv) == 5 and argv[1] == "eintragen":
        D = json.load(open(argv[2], encoding="utf-8"))
        P = json.load(open(argv[3], encoding="utf-8"))
        E = json.load(open(argv[4], encoding="utf-8"))
        msg, fehler = eintragen(D, P, E.get("garmin_ergebnis") if isinstance(E, dict) else E)
        tmp = argv[2] + ".tmp"                          # atomar schreiben: bricht etwas ab, bleibt data.json wie vorher
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(D, f, ensure_ascii=False, separators=(",", ":"))
        os.replace(tmp, argv[2])
        print("GARMIN:", "; ".join(msg) or "nichts gesendet")
        for aid, f in fehler.items():
            print(f"GARMIN FEHLER {aid}: {'; '.join(f)}")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
