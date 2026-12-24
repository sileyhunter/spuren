"""Leck-Prüfung vor jedem Push (Audit V6.4 C, N7): sucht in allen getrackten Textdateien nach Werten aus den echten Daten.

Ausgabe nur Fundort (Datei:Zeile) und Art – nie den Wert selbst. Exit 1 bei Funden.
Aufruf (Passwort nur aus dem Auftrag, nie ausgeben):
  SPUREN_PW=… node tools/crypt.mjs decrypt data.enc.json work/data.json
  python3 -I tools/leck_pruefen.py work/data.json
  rm work/data.json

Geprüft (getrackte und neue, nicht ignorierte Dateien): Aktivitäts- und Workout-IDs, Zonentexte und Zonengrenzen (mehrere einer Skala in einer Zeile), Schwellen (LT1/LT2, FTP, LTHR)
neben ihrem Stichwort, Distanzen mit Datum, Testtermine und Abwesenheiten mit Datum, E-Mail-Adressen. Ausgenommen: verschlüsselte
Dateien (data.enc.json, serien/, eingang/), Bilder und die BRouter-Testdaten (tests/fixtures/, OSM-Testgebiet).

V9.99.78 leck-pruefer-2.0 – zusätzlich ein Teil OHNE Passwort und OHNE echte Daten (läuft in jeder Sitzung):
  python3 -I tools/leck_pruefen.py --ohne-daten      Muster: Zugangsschlüssel (GitHub, Cloud, JWT, private Schlüssel), Telefonnummern,
                                                     AHV-Nummern, IBAN, hausgenaue Koordinaten, E-Mail-Adressen; dazu Wörter aus
                                                     SPUREN_LECK_WOERTER (kommagetrennt, nur im Arbeitsspeicher; z. B. Namen, Strasse) und Teile von SPUREN_PW,
                                                     falls gesetzt (Teile ab 4 Zeichen; nie ausgegeben).
  python3 -I tools/leck_pruefen.py --selbsttest      prüft die Muster an erfundenen Beispielen
  Mit echten Daten (work/data.json) läuft dieser Teil zusätzlich, und `config.leck_woerter` (Liste, nur verschlüsselt in den Daten) wird wie
  SPUREN_LECK_WOERTER behandelt. Ausgabe immer nur Datei:Zeile und Art, nie der Wert.
"""
import json
import os
import re
import subprocess
import sys

AUSNAHMEN = re.compile(r"^(data\.enc\.json|serien/|eingang/|tests/fixtures/)|\.(png|jpg|jpeg|bin|ico|gz)$")
STICHWORT_SCHWELLE = re.compile(r"LT1|LT2|FTP|LTHR|Schwelle|schwelle|ftp|lt2|lt1", re.I)
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
EMAIL_OK = {"noreply@anthropic.com", "actions@users.noreply.github.com"}      # Absender von Claude-Commits und des GitHub-Bots im Roboter-Ablauf (keine Person)
EMAIL_DOMAIN_OK = (".invalid", "@example.com", "@example.org")


def _zahl(x, n=0):
    return f"{float(x):.{n}f}" if isinstance(x, (int, float)) and not isinstance(x, bool) else None


def _pace(s):
    s = int(round(float(s)))
    return f"{s // 60}:{s % 60:02d}"


def _datumsformen(iso):
    """2026-11-19 → {'2026-11-19', '19.11.2026', '19.11.'}"""
    y, m, d = iso[:10].split("-")
    return {iso[:10], f"{int(d)}.{int(m)}.{y}", f"{int(d)}.{int(m)}."}


def merkmale(D):
    M = {"ids": set(), "ztexte": set(), "skalen": [], "schwellen": set(), "km_datum": [], "termine": []}
    for a in D.get("activities") or []:
        for k in ("id", "gid"):
            M["ids"].update(re.findall(r"\d{9,19}", str(a.get(k) or "")))
        km = a.get("km")
        if isinstance(km, float) and km >= 3 and a.get("date") and len(repr(km).split(".")[1]) >= 2:
            M["km_datum"].append(({f"{km:.2f}", f"{km:.2f}".replace(".", ",")}, _datumsformen(a["date"])))
    for p in (D.get("planned") or []) + (D.get("workouts_neu") or []):
        if str(p.get("wid") or "").isdigit() and len(str(p["wid"])) >= 6:
            M["ids"].add(str(p["wid"]))
    for z in D.get("zonen") or []:
        for s in z.get("skalen") or []:
            werte = set()
            for zz in s.get("zonen") or []:
                for k in ("von", "bis"):
                    v = zz.get(k)
                    if isinstance(v, (int, float)):
                        werte.add(_pace(v) if s.get("unit") == "s/km" or s.get("metrik") == "pace" else str(int(round(v))))
                t = zz.get("text")
                if t and len(t) >= 6:
                    M["ztexte"].update({t, t.replace("–", "-")})
            if werte:
                M["skalen"].append((s.get("key") or "?", werte))
    def schwelle(v):
        # nur Werte, die etwas verraten: ganze Zahlen nicht auf 5 gerundet, oder mit Nachkommastelle (runde Werte kommen in Tests ständig vor)
        if not isinstance(v, (int, float)) or isinstance(v, bool) or v < 50:
            return
        x0, x1 = _zahl(v, 0), _zahl(v, 1)
        if int(x0) % 5:
            M["schwellen"].add(x0)
        if not x1.endswith(".0"):
            M["schwellen"].update({x1, x1.replace(".", ",")})
    for t in (D.get("schwellen") or {}).get("tests") or []:
        for k in ("lt1", "lt2"):
            o = t.get(k) or {}
            for kk in ("x", "lo", "hi", "w", "wert", "mitte"):
                schwelle(o.get(kk))
    cfg = D.get("config") or {}
    schwelle(cfg.get("ftp"))
    for r in (cfg.get("last_ref") or {}).get("rad") or []:
        schwelle(r.get("lt2_w")); schwelle(r.get("lt2_genau_w"))
    for r in (cfg.get("last_ref") or {}).get("puls") or []:                    # last-folgt-zonen-1.0
        schwelle(r.get("bpm"))
    for v in (cfg.get("lthr") or {}).values():
        schwelle(v)
    for t in D.get("tests") or []:
        if t.get("date") and t.get("note") and len(t["note"]) >= 5:
            M["termine"].append((t["note"], _datumsformen(t["date"])))
    try:
        sp = json.loads(((D.get("notizen") or {}).get("tp-sperren")) or "[]")
    except (TypeError, ValueError):
        sp = []
    for s in sp if isinstance(sp, list) else []:
        if isinstance(s, dict) and s.get("von"):
            M["termine"].append((s.get("grund") or "", _datumsformen(s["von"]) | (_datumsformen(s["bis"]) if s.get("bis") else set())))
    M["km_alle"] = set().union(*[k for k, _ in M["km_datum"]]) if M["km_datum"] else set()
    # nur volle Daten (JJJJ-MM-TT oder T.M.JJJJ) lösen die Termin-Prüfung aus; «T.M.» allein wäre zu häufig
    M["termin_daten"] = {d for _, ds in M["termine"] for d in ds if len(d) >= 8}
    return M


ZIFFERN = re.compile(r"(?<![\w.:,])\d+(?:[.,]\d+)?(?![\w:]|[.,]\d)|(?<![\w:])\d{1,2}:\d{2}(?![\w:])")


def tokens(zeile):
    """Zahlen und Zeiten einer Zeile als Menge (mit Punkt und Komma) – schnelle Mengen-Abfrage statt eines Musters je Wert."""
    out = set()
    for t in ZIFFERN.findall(zeile):
        out.add(t)
        out.add(t.replace(",", "."))
        out.add(t.replace(".", ","))
    return out


def pruefen(datei, text, M):
    funde = []
    zeilen = text.splitlines()
    for i, z in enumerate(zeilen, 1):
        T = tokens(z)
        if (T | set(re.findall(r"\d{9,19}", z))) & M["ids"]:                # IDs auch mit Vorsatz («g…»)
            funde.append((datei, i, "Aktivitäts- oder Workout-ID"))
        if M["ztexte"] and any(t in z for t in M["ztexte"]):
            funde.append((datei, i, "Zonentext aus dem Profil"))
        for key, werte in M["skalen"]:
            n = len(T & werte)
            if n >= 3:
                funde.append((datei, i, f"Zonengrenzen ({key}, {n} in einer Zeile)"))
        if T & M["schwellen"] and STICHWORT_SCHWELLE.search(z):
            funde.append((datei, i, "Schwelle/FTP neben dem Stichwort"))
        if T & M["km_alle"]:
            umfeld = " ".join(zeilen[max(0, i - 3):i + 2])
            for kms, daten in M["km_datum"]:
                if T & kms and any(d in umfeld for d in daten):
                    funde.append((datei, i, "Distanz mit Datum"))
                    break
        if M["termin_daten"] and any(d in z for d in M["termin_daten"]):
            umfeld = " ".join(zeilen[max(0, i - 3):i + 2])
            for note, daten in M["termine"]:
                if any(d in z for d in daten) and (not note or note in umfeld):
                    funde.append((datei, i, "Testtermin oder Abwesenheit mit Datum"))
                    break
        if "@" in z:
            for e in EMAIL.findall(z):
                if e.lower() not in EMAIL_OK and not e.lower().endswith(EMAIL_DOMAIN_OK):
                    funde.append((datei, i, "E-Mail-Adresse"))
    return funde


# ---------------------------------------------------------------------------------------------------------------------------------------------------------------
# V9.99.78 leck-pruefer-2.0: Muster ohne Daten und ohne Passwort
# ---------------------------------------------------------------------------------------------------------------------------------------------------------------
MUSTER = [
    ("GitHub-Zugangsschlüssel", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}")),
    ("Zugangsschlüssel (API/Cloud/Chat)", re.compile(r"\bsk-[A-Za-z0-9_-]{24,}|\bxox[abprs]-[A-Za-z0-9-]{10,}|\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_-]{35}\b")),
    ("JWT/Bearer-Token", re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}")),
    ("privater Schlüssel", re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY")),
    ("Telefonnummer", re.compile(r"(?<![\w.])(?:\+41|0041)[ ]?\(?0?\)?[ ]?\d{2}[ ]?\d{3}[ ]?\d{2}[ ]?\d{2}(?!\d)|(?<![\w.,:/-])0[1-9]\d[ ]\d{3}[ ]\d{2}[ ]\d{2}(?!\d)")),
    ("AHV-Nummer", re.compile(r"\b756\.\d{4}\.\d{4}\.\d{2}\b")),
    ("IBAN", re.compile(r"\b[A-Z]{2}\d{2}(?: ?[0-9A-Z]{4}){3,6}(?: ?[0-9A-Z]{1,4})?\b(?<=\d)")),
    # hausgenau = mindestens 5 Dezimalstellen, nicht nur Nullen nach der zweiten (runde Testwerte wie 47.010000 sind harmlos)
    ("hausgenaue Koordinaten", re.compile(r"(?<![\w.])4[5-8]\.\d{2}(?!0+(?!\d))\d{3,}\s*[,;/ ]\s*-?[5-9]\.\d{2}(?!0+(?!\d))\d{3,}|(?<![\w.])[5-9]\.\d{2}(?!0+(?!\d))\d{3,}\s*[,;/ ]\s*4[5-8]\.\d{2}(?!0+(?!\d))\d{3,}")),
]
IBAN_FORM = re.compile(r"\b(?:CH|DE|AT|FR|IT|LI)\d{2}(?: ?\d{4}){3,5}(?: ?\d{1,4})?\b")   # nur gängige Länder, verhindert Zufallstreffer in Hex- und Base64-Text


def _woerter_aus_umgebung(D=None):
    ws = [w.strip() for w in (os.environ.get("SPUREN_LECK_WOERTER") or "").split(",")]
    cfg = ((D or {}).get("config") or {}).get("leck_woerter")
    if isinstance(cfg, list):
        ws += [str(w).strip() for w in cfg]
    return sorted({w for w in ws if len(w) >= 3}, key=str.lower)


def _pw_teile():
    pw = os.environ.get("SPUREN_PW") or ""
    return [t for t in re.split(r"[\s\-_.,;:/]+", pw) if len(t) >= 4] + ([pw] if len(pw) >= 8 else [])


def muster_pruefen(datei, text, woerter=(), pw_teile=()):
    """Teil ohne Daten: Muster, Wörter aus der Umgebung, Teile des Seitenpassworts. Gibt (Datei, Zeile, Art) zurück, nie den Wert."""
    funde = []
    wr = re.compile("|".join(re.escape(w) for w in woerter), re.I) if woerter else None
    for i, z in enumerate(text.splitlines(), 1):
        for art, m in MUSTER:
            if art == "hausgenaue Koordinaten" and "leck-ok: erfundene Koordinaten" in z:      # Test mit erfundenen Werten (nicht Chur)
                continue
            if art == "IBAN":
                if IBAN_FORM.search(z):
                    funde.append((datei, i, art))
            elif m.search(z):
                funde.append((datei, i, art))
        if wr and wr.search(z):
            funde.append((datei, i, "Wort aus der Liste verbotener Wörter (SPUREN_LECK_WOERTER / config.leck_woerter)"))
        if pw_teile and any(t in z for t in pw_teile):
            funde.append((datei, i, "Teil des Seitenpassworts"))
        if "@" in z:
            for e in EMAIL.findall(z):
                if e.lower() not in EMAIL_OK and not e.lower().endswith(EMAIL_DOMAIN_OK):
                    funde.append((datei, i, "E-Mail-Adresse"))
    return funde


SELBST = {"tools/leck_pruefen.py"}      # enthält die erfundenen Beispiele des Selbsttests (sonst Fund bei sich selbst)


def getrackte_dateien():
    return [f for f in subprocess.run(["git", "ls-files", "--cached", "--others", "--exclude-standard"], capture_output=True, text=True, check=True).stdout.splitlines() if not AUSNAHMEN.search(f) and f not in SELBST]


def ohne_daten(D=None):
    woerter, teile, funde = _woerter_aus_umgebung(D), _pw_teile(), []
    dateien = getrackte_dateien()
    for f in dateien:
        try:
            text = open(f, encoding="utf-8").read()
        except (UnicodeDecodeError, FileNotFoundError, IsADirectoryError):
            continue
        funde += muster_pruefen(f, text, woerter, teile)
    for f, i, art in funde:
        print(f"{f}:{i}: {art}")
    print(f"LECK-PRÜFUNG OHNE DATEN: {'bestanden' if not funde else f'{len(funde)} Fund(e)'} ({len(dateien)} Dateien; {len(woerter)} Wörter, {len(teile)} Passwortteile geprüft; Werte nie ausgegeben)")
    return funde


def selbsttest():
    """Erfundene Beispiele: die Muster müssen treffen, und harmloser Text darf nicht treffen. Die Beispiele werden erst hier zusammengesetzt (kein Fund im Code)."""
    pos = {
        "GitHub-Zugangsschlüssel": ["token = " + "gh" + "p_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8", "github" + "_pat_" + "11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz"],
        "Zugangsschlüssel (API/Cloud/Chat)": ["key: " + "sk" + "-" + "abcdefghijklmnopqrstuvwxyz0123", "AK" + "IA" + "ABCDEFGHIJKLMNOP"],
        "JWT/Bearer-Token": ["Bearer " + "ey" + "JhbGciOiJIUzI1NiJ9" + "." + "ey" + "JzdWIiOiIxMjM0NTY3ODkwIn0" + "." + "abcdef12345"],
        "privater Schlüssel": ["-----" + "BEGIN OPENSSH PRIV" + "ATE KEY-----"],
        "Telefonnummer": ["Tel. +41 79 123 45 67", "Tel 081 123 45 67", "00" + "41 79 123 45 67"],
        "AHV-Nummer": ["AHV 756." + "1234.5678.97"],
        "IBAN": ["IBAN CH93 " + "0076 2011 6238 5295 7"],
        "hausgenaue Koordinaten": ["46.84930, 9.53130", "9.531301 46.849302"],
    }
    neg = ["Chur, Rennrad 46.85, 9.53 (gerundet)", "Zonen 240 W, 4:30/km, 148 bpm", "Telefon: 1 2 3", "Version 9.99.55 vom 2026-12-13", "tests/fixtures/brouter.json",
           "ct: " + "A" * 60, "0 12 345 67 89 Bytes", "https://example.org/a?b=1&c=2", "sha256 " + "0123456789abcdef" * 4]
    fehler = []
    for art, beispiele in pos.items():
        for b in beispiele:
            if art not in {a for _, _, a in muster_pruefen("x", b)}:
                fehler.append(f"nicht erkannt: {art}")
    for b in neg:
        g = muster_pruefen("x", b)
        if g:
            fehler.append(f"falscher Alarm: {g[0][2]}")
    if "Wort" not in " ".join(a for _, _, a in muster_pruefen("x", "Der Hundeführer Mustermann wohnt hier", ["mustermann"])):
        fehler.append("Wortliste wirkt nicht")
    if "Teil des Seitenpassworts" not in {a for _, _, a in muster_pruefen("x", "abc Zq9x-Test abc", [], ["Zq9x"])}:
        fehler.append("Passwortteil wird nicht erkannt")
    if "E-Mail-Adresse" not in {a for _, _, a in muster_pruefen("x", "mail: erfunden.person@beispiel-mail.ch")}:
        fehler.append("E-Mail wird nicht erkannt")
    for f in fehler:
        print("SELBSTTEST:", f)
    print(f"LECK-PRÜFER SELBSTTEST: {'bestanden' if not fehler else str(len(fehler)) + ' Fehler'}")
    return 1 if fehler else 0


def main(pfad):
    D = json.load(open(pfad, encoding="utf-8"))
    M = merkmale(D)
    dateien = getrackte_dateien()
    funde = []
    for f in dateien:
        try:
            text = open(f, encoding="utf-8").read()
        except (UnicodeDecodeError, FileNotFoundError, IsADirectoryError):
            continue
        funde += pruefen(f, text, M)
    for f, i, art in funde:
        print(f"{f}:{i}: {art}")
    print(f"LECK-PRÜFUNG: {'bestanden' if not funde else f'{len(funde)} Fund(e)'} ({len(dateien)} Dateien, Werte nie ausgegeben)")
    mus = ohne_daten(D)                                                      # V9.99.78: Muster, Wörter und Passwortteile laufen immer mit
    return 1 if (funde or mus) else 0


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--selbsttest":
        sys.exit(selbsttest())
    if len(sys.argv) > 1 and sys.argv[1] == "--ohne-daten":
        sys.exit(1 if ohne_daten() else 0)
    if len(sys.argv) < 2:
        print("Aufruf: python3 -I tools/leck_pruefen.py work/data.json | --ohne-daten | --selbsttest")
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
