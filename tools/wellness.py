"""Garmin-Tageswerte für die Bereitschaft (V6.1, wellness-1.0): Readiness, Body Battery, Stress – je Tag in D["days"].

Felder (Zuordnung wie im Nacht- und Morgen-Update, CLAUDE.md):
- get_morning_training_readiness(Datum): readiness = score, readinessLevel = level (Garmin-Wort, z. B. «HIGH»). «No … data found» → nichts.
- get_user_summary(Datum): bodyBattery = bodyBatteryAtWakeTime (beim Aufwachen), bbSleep = bodyBatteryDuringSleep (Aufladung im Schlaf);
  nur für abgeschlossene Tage zusätzlich stress = averageStressLevel (Tagesmittel 0–100), stressHighMin = highStressDuration / 60,
  bbHigh = bodyBatteryHighestValue, bbLow = bodyBatteryLowestValue. Negative Werte (Garmin: «zu wenig Daten») gelten als fehlend.
- get_sleep_summary_range: sleepStress = avg_sleep_stress (Stress im Schlaf).
Werte werden nie geschätzt; fehlt einer, bleibt er leer. Es sind Garmins eigene Werte: angezeigt und gespeichert, aber (noch) nicht Teil der Ampel.

V8.4 (nacht-1.0, readiness-3.0): get_sleep_data(Datum) ist gross und kommt als Datei. python3 -I tools/wellness.py nacht <datei> gibt einen Tag aus:
atem = dailySleepDTO.averageRespirationValue (Atemzüge je Minute im Schlaf), haut = avgSkinTempDeviationC (Abweichung der Hauttemperatur von Garmins
Normalwert, nur wenn skinTempDataExists), spo2 = averageSpO2Value, spo2min = lowestSpO2Value, schlafBedarf = sleepNeed.actual (Minuten). Atemfrequenz und
Hauttemperatur zählen in der Ampel als mögliche Krankheitszeichen, sobald 14 Nächte mit Wert da sind; SpO2 und Schlafbedarf werden nur gezeigt.

V9.47.0 (alltag-1.0): get_stats_range liefert je Tag auch active_calories und steps (dieselbe Abfrage wie kcalOut) → kcalAktiv und schritte, nur abgeschlossene Tage;
python3 -I tools/wellness.py alltag <datei> macht aus einer gespeicherten Antwort die Tage für new.json. Nur eine Anzeige der Seite («Alltag» an Tagen ohne Einheit).

Rückwirkend (wie days_backfill): python3 -I tools/wellness.py offen data.json [--heute JJJJ-MM-TT]
→ die nächsten Tage für diese Nacht (höchstens 20, nie vor 2020-01-01; Readiness erst ab 2024-08-01, vorher liefert Garmin bei Silas keine).
Nachgeholt wird mit den kleinen Abfragen (V6.2.1): get_stress_summary → stress = avg_stress_level (Tagesmittel), dazu die Readiness.
Body Battery und Minuten mit hohem Stress gibt es nur ab jetzt (get_user_summary ist für Hunderte Tage zu gross), früher bleiben sie leer.
Danach in work/new.json "config": {"wellness_backfill": "<frühester abgefragter Tag>"}. Ist «fertig» true, nichts mehr nachholen.
"""
import argparse
import datetime as dt
import json
import sys

V = "wellness-1.0"
AB = "2020-01-01"
READINESS_AB = "2024-08-01"          # geprüft am 13.11.2026: 15.8.2024 ohne, 15.9.2024 mit Readiness
JE_NACHT = 20
FELDER = ("readiness", "readinessLevel", "bodyBattery", "bbSleep", "bbHigh", "bbLow", "stress", "stressHighMin", "sleepStress")
ALLTAG_V = "alltag-1.0"
ALLTAG_FELDER = ("kcalAktiv", "schritte")
NACHT_V = "nacht-1.0"
NACHT_FELDER = ("atem", "haut", "spo2", "spo2min", "schlafBedarf")


def _wert(x):
    return x if isinstance(x, (int, float)) and not isinstance(x, bool) and x >= 0 else None


def aus_readiness(r):
    """Antwort von get_morning_training_readiness → Tagesfelder (leer, wenn Garmin keine Readiness hat)."""
    if not isinstance(r, dict) or _wert(r.get("score")) is None:
        return {}
    out = {"readiness": int(r["score"])}
    if r.get("level"):
        out["readinessLevel"] = str(r["level"])
    return out


def aus_summary(s, abgeschlossen=True):
    """Antwort von get_user_summary → Tagesfelder; Stress und Höchst-/Tiefstwerte nur für abgeschlossene Tage."""
    if not isinstance(s, dict):
        return {}
    out = {"bodyBattery": _wert(s.get("bodyBatteryAtWakeTime")), "bbSleep": _wert(s.get("bodyBatteryDuringSleep"))}
    if abgeschlossen:
        hs = _wert(s.get("highStressDuration"))
        out.update({"stress": _wert(s.get("averageStressLevel")), "stressHighMin": round(hs / 60) if hs is not None else None,
                    "bbHigh": _wert(s.get("bodyBatteryHighestValue")), "bbLow": _wert(s.get("bodyBatteryLowestValue"))})
    return {k: int(v) if isinstance(v, float) and v.is_integer() else v for k, v in out.items() if v is not None}


def aus_stress_summary(s):
    """Antwort von get_stress_summary (klein, für das Nachholen) → nur das Tagesmittel; nichts daraus abgeleitet."""
    v = _wert((s or {}).get("avg_stress_level")) if isinstance(s, dict) else None
    return {"stress": int(v) if isinstance(v, float) and v.is_integer() else v} if v is not None else {}


def _zahl(x):
    return x if isinstance(x, (int, float)) and not isinstance(x, bool) else None


def aus_schlafdaten(d):
    """Antwort von get_sleep_data → ein Tag mit den Nachtwerten (V8.4, nacht-1.0). Nichts geschätzt: fehlt ein Wert, fehlt das Feld."""
    if not isinstance(d, dict):
        return {}
    dto = d.get("dailySleepDTO") or {}
    datum = dto.get("calendarDate")
    if not isinstance(datum, str) or len(datum) != 10:
        return {}
    out = {"date": datum}
    atem = _zahl(dto.get("averageRespirationValue"))
    if atem is not None and 4 <= atem <= 40:
        out["atem"] = round(float(atem), 1)
    haut = _zahl(d.get("avgSkinTempDeviationC"))
    if d.get("skinTempDataExists") is True and haut is not None and -5 <= haut <= 5:
        out["haut"] = round(float(haut), 1)
    sp = _zahl(dto.get("averageSpO2Value"))
    if sp is not None and 50 <= sp <= 100:
        out["spo2"] = int(round(sp))
    spm = _zahl(dto.get("lowestSpO2Value"))
    if spm is not None and 50 <= spm <= 100:
        out["spo2min"] = int(round(spm))
    bed = _zahl((dto.get("sleepNeed") or {}).get("actual"))
    if bed is not None and 180 <= bed <= 900:
        out["schlafBedarf"] = int(round(bed))
    return out if len(out) > 1 else {}


def aus_stats(t):
    """Ein Tag aus get_stats_range (V9.47.0, alltag-1.0) → kcalAktiv = active_calories (aktive Kilokalorien), schritte = steps. Nur abgeschlossene Tage mit Daten
    (has_data, nicht is_partial); negative oder unmögliche Werte gelten als fehlend. Nur eine Anzeige der Seite: in keine Last, Fitness, Form oder Ampel eingerechnet."""
    if not isinstance(t, dict) or not isinstance(t.get("date"), str) or len(t["date"]) != 10:
        return {}
    if t.get("has_data") is False or t.get("is_partial") is True:
        return {}
    out = {"date": t["date"]}
    k = _zahl(t.get("active_calories"))
    if k is not None and 0 <= k <= 15000:
        out["kcalAktiv"] = int(round(k))
    st = _zahl(t.get("steps"))
    if st is not None and 0 <= st <= 200000:
        out["schritte"] = int(round(st))
    return out if len(out) > 1 else {}


def aus_stats_antwort(antwort):
    """Ganze Antwort von get_stats_range ({"days": [...]}) → Liste der Tage für new.json ("days"); Tage ohne verwertbaren Wert fehlen."""
    tage = (antwort or {}).get("days") if isinstance(antwort, dict) else None
    return [x for x in (aus_stats(t) for t in tage or []) if x]


def _lesen(pfad):
    """Gespeicherte Antwort lesen (das Werkzeug speichert JSON, manchmal mit Text davor)."""
    t = open(pfad, encoding="utf-8").read()
    i = t.find("{")
    return json.loads(t[i:]) if i >= 0 else None


def offen(D, heute, n=JE_NACHT):
    """Tage für das Nachholen in dieser Nacht: vor dem Zeiger config.wellness_backfill (fehlt er: vor gestern), nie vor 2020-01-01."""
    zeiger = (D.get("config") or {}).get("wellness_backfill") or (dt.date.fromisoformat(heute) - dt.timedelta(days=1)).isoformat()
    if zeiger <= AB:
        return {"tage": [], "readiness": [], "fertig": True}
    z = dt.date.fromisoformat(zeiger)
    tage = [(z - dt.timedelta(days=i)).isoformat() for i in range(1, n + 1)]
    tage = [t for t in tage if t >= AB]
    return {"tage": tage, "readiness": [t for t in tage if t >= READINESS_AB], "fertig": False, "neuer_zeiger": min(tage)}


def main():
    ap = argparse.ArgumentParser(description="Garmin-Tageswerte rückwirkend: welche Tage diese Nacht")
    ap.add_argument("befehl", choices=["offen", "nacht", "alltag"])
    ap.add_argument("data", help="offen: data.json · nacht: gespeicherte Antwort von get_sleep_data · alltag: gespeicherte Antwort von get_stats_range")
    ap.add_argument("--heute", default=dt.date.today().isoformat())
    ap.add_argument("--max", type=int, default=JE_NACHT)
    a = ap.parse_args()
    if a.befehl == "nacht":
        try:
            tag = aus_schlafdaten(_lesen(a.data))
        except (OSError, ValueError):
            tag = {}
        print(json.dumps(tag, ensure_ascii=False))
        return 0
    if a.befehl == "alltag":
        try:
            tage = aus_stats_antwort(_lesen(a.data))
        except (OSError, ValueError):
            tage = []
        print(json.dumps({"days": tage}, ensure_ascii=False))
        return 0
    print(json.dumps(offen(json.load(open(a.data, encoding="utf-8")), a.heute, a.max)))


if __name__ == "__main__":
    sys.exit(main())
