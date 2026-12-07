"""BRouter-Sonde (netz-lauf-1.2): zeigt, wo das eigene Rennradprofil «rennrad-asphalt» «no track found» liefert und fastbike/gravel nicht.
Nur Standardbibliothek, braucht Internet (läuft im GitHub-Ablauf: Commit-Nachricht «roboter-nur: probe»). Öffentliche Orte, keine Daten von Silas.
Aufruf: python3 -I tools/brouter_probe.py"""
import json, pathlib, urllib.request, urllib.error, urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
EP = "https://brouter.de/brouter"
PAARE = [
    ("Zürich HB → Meilen", (8.5402, 47.3779), (8.6370, 47.2700)),
    ("Zürich HB → Zürich Enge", (8.5402, 47.3779), (8.5310, 47.3640)),
    ("Zürich Enge → Albis", (8.5310, 47.3640), (8.5218, 47.2943)),
    ("Zürich Enge → Meilen", (8.5310, 47.3640), (8.6370, 47.2700)),
    ("Zürich Oerlikon → Dübendorf", (8.5445, 47.4110), (8.6180, 47.3970)),
    ("Thusis → Lenzerheide", (9.4393, 46.6978), (9.5560, 46.7284)),
    ("Davos Platz → Klosters", (9.8370, 46.7957), (9.8786, 46.8697)),
    ("Luzern → Kriens", (8.3080, 47.0500), (8.2760, 47.0360)),
]


def hol(url, daten=None):
    rq = urllib.request.Request(url, data=daten, headers={"Content-Type": "text/plain"} if daten is not None else {})
    try:
        with urllib.request.urlopen(rq, timeout=60) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")
    except Exception as e:
        return 0, f"{type(e).__name__}: {e}"


def route(profil, a, b, extra=""):
    ll = f"{a[0]:.6f},{a[1]:.6f}|{b[0]:.6f},{b[1]:.6f}"
    s, t = hol(f"{EP}?lonlats={ll}&profile={urllib.parse.quote(profil)}&alternativeidx=0&format=geojson{extra}")
    if s == 200:
        try:
            km = float(json.loads(t)["features"][0]["properties"]["track-length"]) / 1000
            return f"200 {km:.1f} km"
        except Exception:
            return "200 (ohne Länge)"
    return f"{s} {' '.join(t.split())[:60]}"


def main():
    text = (ROOT / "brouter" / "rennrad-asphalt.brf").read_text(encoding="utf-8")
    s, t = hol(f"{EP}/profile", text.encode("utf-8"))
    pid = ""
    try:
        pid = json.loads(t)["profileid"]
    except Exception:
        pass
    print(f"Profil hochgeladen: HTTP {s}, id={'ja' if pid else 'NEIN: ' + t[:120]}")
    profile = [("fastbike", "fastbike"), ("trekking", "trekking"), ("gravel", "gravel")] + ([("rennrad-asphalt (custom)", pid)] if pid else [])
    zeile = f"{'Strecke':32}" + "".join(f"{n:34}" for n, _ in profile)
    print(zeile)
    for name, a, b in PAARE:
        print(f"{name:32}" + "".join(f"{route(p, a, b):34}" for _, p in profile))
    print("\nMit den Parametern der Variante «Velofreundlich» (consider_traffic=0.5, prefer_cycleways=1, avoid_mainroads=1) und dem eigenen Profil:")
    ex = "&profile:consider_traffic=0.5&profile:prefer_cycleways=1&profile:avoid_mainroads=1"
    for name, a, b in PAARE:
        print(f"{name:32}{route(pid, a, b, ex) if pid else '-'}")
    wiederholung(pid)


def wiederholung(pid, n=8):
    """rennrad-varianten-1.0: dieselbe Strecke mehrmals je Variante – zeigt, ob ein «400» zufällig kommt (Server) oder immer (Strecke/Profil)."""
    a, b = (8.5310, 47.3640), (8.6370, 47.2700)
    v = [("schnell", "&profile:consider_traffic=0.1&profile:prefer_cycleways=0&profile:avoid_mainroads=0"), ("velo", "&profile:consider_traffic=0.5&profile:prefer_cycleways=1&profile:avoid_mainroads=1"), ("ruhig", "&profile:consider_traffic=1&profile:prefer_cycleways=1&profile:avoid_mainroads=1")]
    print(f"\nZürich Enge → Meilen, je Variante {n}× hintereinander (eigenes Profil):")
    for name, ex in v:
        print(f"{name:8}" + " | ".join(route(pid, a, b, ex) if pid else "-" for _ in range(n)))


if __name__ == "__main__":
    main()
