/* Ironman Notebook – V9.58.0 eigene-spuren-1.0 (Karte O3): «Eigenen Spuren folgen».
 * Wo das Wegnetz keine Linie hergibt (Skitour ohne Skitourenroute, «Abschnitt von Hand»), sucht der Planer eine DEINER früheren Spuren,
 * die bei beiden Punkten höchstens 30 m daneben liegt, und folgt ihr vom einen Punkt zum andern. Der Abschnitt heisst «aus eigener Spur»
 * (Herkunft `spur`) und gilt wie «von Hand» als nicht geprüft: Zugang, Gelände und Verhältnisse sagt eine alte Spur nicht aus.
 * Reine Rechnung (läuft auch in Node, tests/test_v9560.cjs): kein Netz, kein DOM, nichts wird gesendet; die Spuren bleiben im Gerät.
 * Die gespeicherten Spuren sind vereinfacht (im Mittel rund 50 m zwischen zwei Punkten); die Linie folgt ihnen darum etwas glatter als
 * die echte Aufzeichnung. Die Höhe kommt wie bei «von Hand» aus dem Höhenmodell. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./route.js"));
  else root.RSP = factory(root.RT);
})(typeof self !== "undefined" ? self : this, function (RT) {
  "use strict";
  const RSP = { VERSION: "eigene-spuren-1.0", ABSTAND: 30, FAKTOR: 1.8, PLUS: 800, MAX_SPUREN: 600 };
  const isNum = (v) => typeof v === "number" && isFinite(v);

  /** Welche eigenen Aktivitäten zu welcher Planer-Sportart passen: Sportart der Karte (`sport`) und Art der Aktivität (`typ`, Text von Garmin).
   *  Bewusst eng: Pistenskifahren und Langlauf sind keine Skitour, Bergsteigen und Klettern kein Wanderweg, Mountainbike-Spuren
   *  kein Weg fürs Rennrad. Schwimmen und «andere» nie. */
  const NICHT_ALPIN = /bergsteig|climb|klettern|mountaineer|alpin/i;
  RSP.REGELN = {
    skitour: { sport: ["ski"], typ: /skitour|backcountry/i },
    wandern: { sport: ["wandern", "lauf"], nicht: NICHT_ALPIN },
    laufen: { sport: ["lauf", "wandern"], nicht: NICHT_ALPIN },
    trail: { sport: ["lauf", "wandern"], nicht: NICHT_ALPIN },
    rennrad: { sport: ["rad"], typ: /rennrad|radfahren|road/i },
    gravel: { sport: ["rad"], typ: /rennrad|radfahren|road|gravel/i },
    mtb: { sport: ["rad"], typ: /mountainbik|mtb/i },
  };
  /** Passt diese Aktivität zur Planer-Sportart? (ohne Spur zu prüfen) */
  RSP.passt = function (planerSport, a) {
    const r = RSP.REGELN[planerSport];
    if (!r || !a || !r.sport.includes(a.sport)) return false;
    const t = String(a.typ || "");
    if (/indoor|virtual|trainer/i.test(t)) return false;
    if (r.typ && !r.typ.test(t)) return false;
    if (r.nicht && r.nicht.test(t)) return false;
    return true;
  };
  RSP.sportenFuer = (planerSport) => (RSP.REGELN[planerSport] ? RSP.REGELN[planerSport].sport.slice() : []);

  const BB = new WeakMap();                      // Rechteck je Spur, einmal gerechnet (die Daten bleiben unverändert)
  const bbox = (pts) => {
    let b = BB.get(pts);
    if (!b) { b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of pts) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; } BB.set(pts, b); }
    return b;
  };
  /** d. h. «m Grad»: Näherung für kleine Ausschnitte (Breite in Metern pro Grad). */
  const grad = (lat) => ({ kx: Math.cos((lat * Math.PI) / 180) * 111320, ky: 110540 });

  /** Spuren, die für diese Punkte in Frage kommen: passende Sportart, GPS-Spur vorhanden, Rechteck der Spur berührt das Rechteck der
   *  Punkte (plus Abstand). Liefert [{id, name, date, sport, pts}]; höchstens MAX_SPUREN (die neuesten zuerst). */
  RSP.kandidaten = function (acts, planerSport, punkte, opt) {
    const P = (punkte || []).filter((p) => p && isNum(p[0]) && isNum(p[1]));
    if (!RSP.REGELN[planerSport] || !P.length) return [];
    const rand = (opt && isNum(opt.abstand) ? opt.abstand : RSP.ABSTAND) + 5, lat0 = P.reduce((s, p) => s + p[1], 0) / P.length, g = grad(lat0);
    const dx = rand / g.kx, dy = rand / g.ky;
    const r = [Math.min(...P.map((p) => p[0])) - dx, Math.min(...P.map((p) => p[1])) - dy, Math.max(...P.map((p) => p[0])) + dx, Math.max(...P.map((p) => p[1])) + dy];
    const out = [];
    for (const a of acts || []) {
      if (!a || !a.coords || a.coords.length < 2 || !RSP.passt(planerSport, a)) continue;
      const b = bbox(a.coords);
      if (b[2] < r[0] || b[0] > r[2] || b[3] < r[1] || b[1] > r[3]) continue;
      out.push({ id: a.id != null ? String(a.id) : "", name: a.name || "", date: a.date || "", sport: a.sport, pts: a.coords });
    }
    out.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));
    return out.slice(0, RSP.MAX_SPUREN);
  };

  /** teilen-2.0 (V9.68.0): Dein eigenes Wegnetz als Hinweis, wo ein zu langer Abschnitt sinnvoll geteilt werden kann. Sucht Stellen auf DEINEN
   *  Spuren der passenden Sportart in einem Streifen um die Luftlinie a–b (Breite höchstens 12 % der Länge, mindestens 5 km, nur das mittlere
   *  Drittel bis Dreifünftel: t 0,2–0,8) und fasst sie in Zellen von 2 km zusammen. Eine Stelle, über die du schon gefahren bist, liegt auf einem
   *  Weg, den der Server kennt und für diese Sportart zulässt (ein Punkt auf der Luftlinie kann dagegen im See oder Fels liegen). Je Zelle ein echter
   *  Punkt einer Spur (der, der der Luftlinie am nächsten liegt) und die Zahl der verschiedenen Spuren, die dort durchführen.
   *  Reine Rechnung im Gerät, nichts wird gesendet. Rückgabe [{lon, lat, t, quer, n, spur:{id,name,date}}], dichteste und beste zuerst, höchstens opt.max. */
  RSP.netzPunkte = function (acts, planerSport, a, b, opt) {
    const o = Object.assign({ zelle: 2000, tMin: 0.2, tMax: 0.8, max: 12, minLuft: 15000, maxSpuren: 1500 }, opt || {});
    if (!RSP.REGELN[planerSport] || !a || !b || !isNum(a[0]) || !isNum(b[0])) return [];
    const L = RT.hav(a[0], a[1], b[0], b[1]);
    if (!(L >= o.minLuft)) return [];
    const quer = isNum(o.quer) ? o.quer : Math.max(5000, 0.12 * L), g = grad((a[1] + b[1]) / 2);
    const ax = a[0] * g.kx, ay = a[1] * g.ky, vx = b[0] * g.kx - ax, vy = b[1] * g.ky - ay, len = Math.hypot(vx, vy);
    if (!(len > 0)) return [];
    const dx = quer / g.kx, dy = quer / g.ky;
    const r = [Math.min(a[0], b[0]) - dx, Math.min(a[1], b[1]) - dy, Math.max(a[0], b[0]) + dx, Math.max(a[1], b[1]) + dy];
    const zellen = new Map();
    let gesehen = 0;
    for (const act of acts || []) {
      if (!act || !act.coords || act.coords.length < 2 || !RSP.passt(planerSport, act)) continue;
      const bb = bbox(act.coords);
      if (bb[2] < r[0] || bb[0] > r[2] || bb[3] < r[1] || bb[1] > r[3]) continue;
      if (++gesehen > o.maxSpuren) break;
      const id = act.id != null ? String(act.id) : String(gesehen);
      for (const p of act.coords) {
        if (p[0] < r[0] || p[0] > r[2] || p[1] < r[1] || p[1] > r[3]) continue;
        const px = p[0] * g.kx - ax, py = p[1] * g.ky - ay, along = (px * vx + py * vy) / len, t = along / len;
        if (t < o.tMin || t > o.tMax) continue;
        const q = (px * vy - py * vx) / len, qa = Math.abs(q);
        if (qa > quer) continue;
        const key = Math.floor(along / o.zelle) + "," + Math.floor(q / o.zelle);
        let z = zellen.get(key);
        if (!z) { z = { best: null, qa: Infinity, ids: new Set() }; zellen.set(key, z); }
        z.ids.add(id);
        if (qa < z.qa) { z.qa = qa; z.best = { lon: p[0], lat: p[1], t, quer: qa, spur: { id, name: act.name || "", date: act.date || "" } }; }
      }
    }
    const out = [];
    for (const z of zellen.values()) if (z.best) out.push(Object.assign({}, z.best, { n: z.ids.size }));
    out.sort((x, y) => y.n - x.n || x.quer - y.quer);
    return out.slice(0, o.max);
  };

  /** Längs der Spur: Laufstrecke (m) bis zu jedem Punkt, in einem Zug gerechnet. */
  const laufstrecke = (pts) => { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + RT.hav(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1])); return c; };

  /** Stellen der Spur, die einem Punkt am nächsten liegen: je zusammenhängendem Stück (der Punkt liegt höchstens `maxD` m daneben)
   *  die nächste. Spuren, die mehrmals vorbeiführen (Runden), geben mehrere Stellen. [{i, t, d, pos, lon, lat}] */
  RSP.treffer = function (pts, p, maxD, cum) {
    const g = grad(p[1]), x = p[0] * g.kx, y = p[1] * g.ky, out = [];
    let lauf = null;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0] * g.kx, ay = pts[i][1] * g.ky, vx = pts[i + 1][0] * g.kx - ax, vy = pts[i + 1][1] * g.ky - ay, l2 = vx * vx + vy * vy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2)) : 0;
      const d = Math.hypot(ax + vx * t - x, ay + vy * t - y);
      if (d <= maxD) {
        if (!lauf || d < lauf.d) lauf = { i, t, d, lon: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, lat: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t,
          pos: cum[i] + t * (cum[i + 1] - cum[i]) };
      } else if (lauf) { out.push(lauf); lauf = null; }
    }
    if (lauf) out.push(lauf);
    return out;
  };

  const km1 = (m) => (m / 1000).toFixed(1);
  /** Von `a` nach `b` einer eigenen Spur folgen. `spuren` aus RSP.kandidaten. Rückgabe wie RT.skiPfad:
   *  {ok, pts, len, snapA, snapB, luft, spur:{id,name,date,sport}, v} oder {ok:false, grund}. Nie still: der Grund steht im Ergebnis. */
  RSP.folge = function (a, b, spuren, opt) {
    const o = Object.assign({ abstand: RSP.ABSTAND, faktor: RSP.FAKTOR, plus: RSP.PLUS }, opt || {});
    const luft = RT.hav(a[0], a[1], b[0], b[1]);
    if (!spuren || !spuren.length) return { ok: false, grund: "keine eigene Spur in der Nähe", luft };
    if (luft < 5) return { ok: false, grund: "die beiden Punkte liegen fast aufeinander", luft };
    let best = null, nahA = 0, nahB = 0;
    for (const sp of spuren) {
      const cum = laufstrecke(sp.pts), ha = RSP.treffer(sp.pts, a, o.abstand, cum), hb = RSP.treffer(sp.pts, b, o.abstand, cum);
      if (ha.length) nahA++; if (hb.length) nahB++;
      for (const x of ha) for (const y of hb) {
        const teil = Math.abs(x.pos - y.pos);
        if (teil < 1) continue;                                 // beide Punkte an derselben Stelle der Spur: nichts zu folgen
        const total = teil + x.d + y.d;
        if (!best || total < best.total - 1e-6 || (Math.abs(total - best.total) <= 1e-6 && sp.date > best.sp.date)) best = { sp, x, y, teil, total };
      }
    }
    if (!best) return { ok: false, luft, grund: !nahA ? `keine eigene Spur näher als ${o.abstand} m beim ersten Punkt` : !nahB ? `keine eigene Spur näher als ${o.abstand} m beim zweiten Punkt` : `keine eigene Spur führt von einem Punkt zum andern (höchstens ${o.abstand} m daneben)` };
    if (best.total > luft * o.faktor + o.plus) return { ok: false, luft, umweg: best.teil / Math.max(1, luft), grund: `die eigene Spur wäre ein grosser Umweg (${km1(best.teil)} km statt ${km1(luft)} km Luftlinie)` };
    const { sp, x, y } = best, vor = x.pos <= y.pos, p0 = vor ? x : y, p1 = vor ? y : x;
    const pts = [[p0.lon, p0.lat]];
    for (let k = p0.i + 1; k <= p1.i; k++) pts.push([sp.pts[k][0], sp.pts[k][1]]);
    pts.push([p1.lon, p1.lat]);
    if (!vor) pts.reverse();
    return { ok: true, pts, len: best.teil, snapA: x.d, snapB: y.d, luft, spur: { id: sp.id, name: sp.name, date: sp.date, sport: sp.sport }, v: RSP.VERSION };
  };

  /** Abschnitt aus einem Treffer: kurzer Anschluss vom Punkt zur Spur «von Hand» (wenn über 5 m), die Spur als Herkunft `spur`, Anschluss zum zweiten Punkt. */
  RSP.leg = function (a, b, pfad) {
    if (!pfad || !pfad.ok) return RT.handLeg([a, b]);
    const st = [], p0 = pfad.pts[0], p1 = pfad.pts[pfad.pts.length - 1];
    if (pfad.snapA > 5) st.push({ pts: [a, p0], quelle: "hand", info: { anschluss: true } });
    st.push({ pts: pfad.pts, quelle: "spur", info: { spur: pfad.spur } });
    if (pfad.snapB > 5) st.push({ pts: [p1, b], quelle: "hand", info: { anschluss: true } });
    const leg = RT.legAusStuecken(st);
    leg.props.spur = { id: pfad.spur.id, name: pfad.spur.name, date: pfad.spur.date, len: Math.round(pfad.len) };   // bleibt beim Speichern der Route erhalten
    return leg;
  };

  /** «12.3.2026» aus «2026-03-12». */
  RSP.datum = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? `${+m[3]}.${+m[2]}.${m[1]}` : ""; };
  /** «eigene Spur vom 12.3.2026» (Name nur, wenn vorhanden und kurz). */
  RSP.text = function (spur, mitName) {
    if (!spur) return "eigene Spur";
    const d = RSP.datum(spur.date), n = String(spur.name || "").trim();
    return "eigene Spur" + (d ? " vom " + d : "") + (mitName && n ? ` («${n.length > 40 ? n.slice(0, 39) + "…" : n}»)` : "");
  };

  return RSP;
});
