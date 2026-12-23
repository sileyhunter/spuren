/* V6.2 Etappe 2 · Tests im Plan (testplan-1.0): CSS-Test, Rad- und Lauf-Stufentest und Laktat-Kurzcheck planen sich nach festen Regeln selbst ein.
   Bis der eigene Plan läuft, sind es Vorschläge in Kalender und Testkalender; nach Garmin wird nichts geschrieben.
   Regeln (Abstände von Silas bestätigt am 13.11.2026):
   - CSS-Test alle 6–8 Wochen (zuerst 7, sonst 6 oder 8), am selben Wochentag wie der letzte (Kursabende bleiben frei), nicht in der Woche vor einem Rennen.
   - Rad-Stufentest alle 8 Wochen am Samstag einer Erholungswoche (saison-1.2); war der letzte nicht ausbelastet, als Nächstes ein ausbelasteter.
   - Lauf-Stufentest alle 8–12 Wochen, ebenfalls am Ende einer Erholungswoche, aber nie in derselben Woche wie der Rad-Test.
   - Kurzcheck alle 2 Wochen in einer Grundlagenfahrt (mind. 60 min); entfällt, wenn ein Stufentest (Rad oder Lauf) innerhalb von 4 Tagen liegt.
   - Kein Stufentest in den 14 Tagen vor einem Rennen, in der Woche danach und im Taper; kein Test in eingetragenen Abwesenheiten.
   - Eingetragene Termine (Testkalender) gehen vor: sie bleiben, Vorschläge richten sich nach ihnen; Regelverstösse werden gezeigt, nie still geändert.
   V6.2.2: Zonen-Vorschlag aus LT1/LT2 (zonenvorschlag-1.0, unten) – gilt erst nach Silas' Bestätigung auf der Seite.
   Ohne DOM (auch unter Node testbar). */
(function (root, factory) {
  const V62 = factory();
  if (typeof module === "object" && module.exports) module.exports = V62;
  if (root) root.V62 = V62;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  const V62 = { VERSIONS: { testplan: "testplan-1.0", abgleich: "testabgleich-1.0", regelbruch: "testkalender-regelbruch-1.0", bleibt: "test-bleibt-1.0" } };
  const T = (iso) => Date.parse(iso + "T12:00:00Z");
  const add = (iso, n) => new Date(T(iso) + n * 864e5).toISOString().slice(0, 10);
  const tage = (a, b) => Math.round((T(b) - T(a)) / 864e5);
  const wt = (iso) => new Date(T(iso)).getUTCDay();                       // 0 = Sonntag … 6 = Samstag
  const ch = (iso) => { const [y, m, d] = iso.split("-"); return `${+d}.${+m}.${y}`; };
  V62.addDays = add;
  V62.REGEL = {
    css: { min_w: 6, max_w: 8, ziel_w: 7, vor_rennen_t: 7, nach_rennen_t: 3 },
    rad: { min_t: 49 },                     // 8 Wochen; Erholungswochen kommen alle 4 Wochen, darum 1 Woche Spielraum
    lauf: { min_t: 56, max_t: 84 },         // 8–12 Wochen
    check: { abstand_t: 14, fenster_t: 3, naechste_t: 10, vorlauf_t: 56, stufentest_t: 4, vor_rennen_t: 3, nach_rennen_t: 2 },
    stufen: { vor_rennen_t: 14, nach_rennen_t: 7, frueh_t: 2 },
  };
  const NAME = { css: "CSS-Test", rad: "Rad-Stufentest", lauf: "Lauf-Stufentest", check: "Laktat-Kurzcheck" };

  function sperre(d, sperren) { return (sperren || []).find((s) => s && s.von && s.bis && d >= s.von && d <= s.bis) || null; }
  function rennenNah(d, rennen, vor, nach) {
    return (rennen || []).find((r) => r && r.date && ((tage(d, r.date) >= 0 && tage(d, r.date) <= vor) || (tage(r.date, d) >= 0 && tage(r.date, d) <= nach))) || null;
  }
  /** Erster Tag ab start mit diesem Wochentag, an dem ok(tag) gilt (höchstens 8 Wochen weit). */
  function naechster(start, wochentag, ok) {
    let d = add(start, (wochentag - wt(start) + 7) % 7);
    for (let i = 0; i < 8; i++, d = add(d, 7)) if (ok(d)) return d;
    return null;
  }
  /** Termin im Fenster 6–8 Wochen nach prev am gegebenen Wochentag, der 7. Woche am nächsten (Audit V6.4 B21: nie über 8 Wochen, auch wenn
   *  der Wochentag wechselt); sonst der nächste erlaubte danach. */
  function imFenster(prev, wochentag, ok) {
    const R = V62.REGEL.css, kand = [];
    for (let d = naechster(add(prev, R.min_w * 7), wochentag, () => true); d && tage(prev, d) <= R.max_w * 7; d = add(d, 7)) kand.push(d);
    kand.sort((a, b) => Math.abs(tage(prev, a) - R.ziel_w * 7) - Math.abs(tage(prev, b) - R.ziel_w * 7) || a.localeCompare(b));
    for (const d of kand) if (ok(d)) return d;
    return naechster(add(prev, R.max_w * 7 + 1), wochentag, ok);
  }
  /** Sportarten eines Tests (Audit V6.4 B6/B20, für Testplan, Testkalender und Woche nach Modell): ausdrücklich gesetzt, sonst CSS = Schwimmen,
   *  Kurzcheck = Rad, Stufentest laut Notiz (Testkalender-Format ohne Feld sport): «Lauf» → Laufen, «Rad» und «Lauf» → beide, sonst Rad. */
  V62.testSporten = function (t) {
    if (!t) return [];
    if (["schwimm", "rad", "lauf"].includes(t.sport)) return [t.sport];
    if (t.kind === "css") return ["schwimm"];
    if (t.kind === "check") return ["rad"];
    if (t.kind !== "stufentest") return [];
    const n = String(t.note || ""), lauf = /lauf/i.test(n), rad = /\brad\b|velo|bike/i.test(n);
    return lauf && rad ? ["rad", "lauf"] : lauf ? ["lauf"] : ["rad"];
  };
  /** Eine Sportart («beide» bei einem gemeinsamen Rad- und Lauf-Stufentest) – für Anzeige und Status. */
  V62.testSport = (t) => { const S = V62.testSporten(t); return S.length > 1 ? "beide" : S[0] || null; };
  const montagVon = (iso) => add(iso, -((wt(iso) + 6) % 7));
  /** Grundlagenfahrt im Garmin-Kalender (Titel/Beschreibung, mind. 60 min, keine harte Einheit). */
  V62.grundlage = function (p) {
    if (!p || p.sport !== "rad" || (p.dur_s || 0) < 3600) return false;
    const t = `${p.title || ""} ${p.desc || ""}`;
    return /grundlage|ausdauer|fat ?max|basis|endurance|base|\bz2\b|locker|ga1/i.test(t) && !/intervall|vo2|schwelle|sweet|tempo|sprint|test|threshold/i.test(t);
  };

  /** V9.99.124 testrhythmus-1.0 (Plan-Prüfung 21.12.2026, 5.4: «Für den 9.1. vorgeschlagen, weil der Test vom 17.12. als nicht ausbelastet gilt»): ein Stufentest, aus dem LT1 und LT2 bestimmt sind
   *  und dessen Zonen bestätigt sind, ist ein vollständiger Test – «nicht ausbelastet» (der Dmax gilt dann nicht) löst keinen neuen Test nach wenigen Wochen aus, es bleibt der normale Rhythmus.
   *  t = Eintrag von D.schwellen.tests (schwellen-1.0). */
  V62.testFertig = function (t) {
    if (!t || t.datenstatus !== "bestätigt") return false;
    const ok = (l) => !!l && isNum(l.lo) && isNum(l.hi) && Array.isArray(l.methoden) && l.methoden.length > 0;
    return ok(t.lt1) && ok(t.lt2);
  };
  /** Testplan. ctx: heute, bis (Hauptrennen), wochen (saison-1.2: woche = Montag, phase, erholung), rennen [{date, short}],
   *  erledigt {css: [Datum], rad: [{date, ausbelastet, fertig}], lauf: [{date, ausbelastet, fertig}], check: [Datum]},
   *  fest (Testkalender: {date, kind, sport?}), planned (Garmin-Kalender), sperren [{von, bis, grund}].
   *  Ergebnis: {vorschlaege: [{date, kind, sport, note, status: "vorschlag", regel}], konflikte: [{date, kind, text, vorschlag}], regel}. */
  /** test-bleibt-1.0: gemachte Tests mit dem Stand vom Stichtag ab (der Montag): was diese Woche gemacht wurde, zählt für den Plan vom Montag noch nicht – sonst rückte nach dem Samstags-Test der nächste Test auf den Donnerstag davor. */
  V62.erledigtVor = (E, ab) => { if (!ab) return E; const o = {}; for (const k of Object.keys(E || {})) o[k] = (E[k] || []).filter((x) => (x && x.date ? x.date : x) < ab); return o; };
  /** test-bleibt-1.0 (V9.99.146): Tests für die Planung der laufenden Woche. Dazu gehören auch die, die am Montag für einen Tag bis heute vorgeschlagen waren – gemacht oder verpasst. Sonst änderte sich nach dem
   *  Testtag rückwirkend der Plan (am Mittwoch stand beim Dienstag der Schwimmkurs statt des CSS-Tests). o = { heute, tests (mit Status), montagsPlan() → Vorschläge mit dem Stand vom Montag, status(Liste) → mit Status }. */
  V62.testsDerWoche = function (o) {
    const h = o.heute, mo = montagVon(h), alle = o.tests || []; if (h === mo && !alle.some((t) => t.done)) return alle;
    const SP = (t) => `${t.kind}:${t.sport || ""}`, da = new Set(alle.filter((t) => t.date >= mo && t.date <= add(mo, 6)).map(SP));
    const alt = (o.montagsPlan() || []).filter((t) => t && t.date >= mo && t.date <= h && !da.has(SP(t)));
    return alt.length ? alle.concat(o.status(alt)).sort((a, b) => a.date.localeCompare(b.date)) : alle;
  };
  V62.testplan = function (ctx) {
    const R = V62.REGEL, heute = ctx.heute, bis = ctx.bis || add(heute, 7 * 30);
    const wochen = (ctx.wochen || []).slice().sort((a, b) => a.woche.localeCompare(b.woche));
    const phase = (d) => { let p = null; for (const w of wochen) if (w.woche <= d) p = w; else break; return p && tage(p.woche, d) < 7 ? p.phase : null; };
    const fest = (ctx.fest || []).filter((f) => f && f.date && f.kind);
    const festSport = (f) => V62.testSporten(f);
    const vorschlaege = [], konflikte = [];
    // V8.4.1 sportart-1.0: nur Tests der Sportarten des Plans (ctx.sportarten; Standard alle drei) – nur Rad ohne Lauf- und CSS-Test, nur Laufen ohne Rad-Tests
    const SP = Array.isArray(ctx.sportarten) && ctx.sportarten.length ? ctx.sportarten : ["schwimm", "rad", "lauf"];

    /* ----- Stufentests Rad und Lauf: Samstag einer Erholungswoche ----- */
    const erh = wochen.filter((w) => w.erholung).map((w) => add(w.woche, 5)).filter((d) => (d >= add(heute, R.stufen.frueh_t) || (d >= heute && d <= add(montagVon(heute), 6) && d >= add(montagVon(heute), R.stufen.frueh_t))) && d <= bis);      // test-bleibt-1.0 (V9.99.146): ein Test dieser Woche fällt am Tag davor nicht mehr aus dem Plan (vorher verschwand der Samstags-Test am Freitag, und die Woche wurde neu gebaut)
    const okStufe = (d) => !sperre(d, ctx.sperren) && !rennenNah(d, ctx.rennen, R.stufen.vor_rennen_t, R.stufen.nach_rennen_t) && phase(d) !== "Taper";
    const belegt = new Set();
    // Audit V6.4 B5: eingetragene Stufentests der anderen Sportart sperren ihre Woche (nie Rad und Laufen in derselben Woche)
    // test-bleibt-1.0 (V9.99.146): auch ein schon gemachter Test der anderen Sportart belegt seine Woche – sonst stand am Abend nach dem Rad-Stufentest noch in derselben Woche der Lauf-Stufentest
    const festWochen = (sp) => new Set(fest.filter((f) => f.kind === "stufentest" && festSport(f).includes(sp)).map((f) => f.date).concat(((ctx.erledigt || {})[sp] || []).filter((x) => x && x.date && x.date <= heute).map((x) => x.date)).map(montagVon));
    const andereWoche = { rad: festWochen("lauf"), lauf: festWochen("rad") };
    for (const sport of ["rad", "lauf"].filter((x) => SP.includes(x))) {
      const done = ((ctx.erledigt || {})[sport] || []).filter((x) => x && x.date && x.date <= heute).sort((a, b) => a.date.localeCompare(b.date));
      const fix = fest.filter((f) => f.kind === "stufentest" && festSport(f).includes(sport) && f.date >= heute).map((f) => f.date).sort();
      let ref = done.length ? done[done.length - 1] : null, nichtAus = !!(ref && ref.ausbelastet === false && sport === "rad" && !ref.fertig);      // testrhythmus-1.0: LT1, LT2 bestimmt und Zonen bestätigt → normaler Rhythmus
      const minT = sport === "rad" ? R.rad.min_t : R.lauf.min_t;
      for (const d of erh) {
        const f = fix.find((x) => Math.abs(tage(x, d)) <= 21);
        if (f) { ref = { date: f }; nichtAus = false; if (sport === "rad") belegt.add(d); continue; }
        if (ref && !nichtAus && tage(ref.date, d) < minT) continue;
        if (!okStufe(d) || (sport === "lauf" && belegt.has(d)) || andereWoche[sport].has(montagVon(d))) continue;
        let note;
        if (sport === "rad") note = nichtAus ? `Ausbelasteter Stufentest am Ende der Erholungswoche – der letzte (${ch(ref.date)}) war nicht ausbelastet`
          : ref ? `Am Ende der Erholungswoche, 8 Wochen nach dem letzten (${ch(ref.date)})` : "Erster Rad-Stufentest, am Ende der Erholungswoche";
        else note = ref ? `Bahn oder Laufband, am Ende der Erholungswoche, ${Math.round(tage(ref.date, d) / 7)} Wochen nach dem letzten (${ch(ref.date)})${tage(ref.date, d) > R.lauf.max_t ? " – früher passte keine Erholungswoche" : ""}`
          : "Erster Lauf-Stufentest (Bahn oder Laufband), am Ende der Erholungswoche, nicht in derselben Woche wie der Rad-Test";
        vorschlaege.push({ date: d, kind: "stufentest", sport, note, status: "vorschlag", regel: V62.VERSIONS.testplan });
        if (sport === "rad") belegt.add(d);
        ref = { date: d }; nichtAus = false;
      }
    }

    if (SP.includes("schwimm")) {
    /* ----- CSS-Test: alle 6–8 Wochen am selben Wochentag ----- */
    const okCss = (d) => d >= heute && !sperre(d, ctx.sperren) && !rennenNah(d, ctx.rennen, R.css.vor_rennen_t, R.css.nach_rennen_t);
    const cssDone = ((ctx.erledigt || {}).css || []).filter((d) => d && d <= heute).sort();
    const cssFix = fest.filter((f) => f.kind === "css" && f.date >= heute).map((f) => f.date).sort();
    const anker = [...new Set([...cssDone, ...cssFix])].sort();
    const tagCss = anker.length ? wt(anker[anker.length - 1]) : 4;
    for (let i = 0; i < anker.length; i++) {               // eingetragene Termine prüfen, nie still verschieben
      const a = anker[i];
      if (!cssFix.includes(a)) continue;
      const prev = anker[i - 1], s = sperre(a, ctx.sperren), r = rennenNah(a, ctx.rennen, R.css.vor_rennen_t, R.css.nach_rennen_t);
      const gruende = [];
      if (prev && tage(prev, a) < R.css.min_w * 7) gruende.push(`nur ${Math.round(tage(prev, a) / 7)} Wochen nach dem CSS-Test vom ${ch(prev)} (Regel 6–8)`);
      if (s) gruende.push(`fällt in «${s.grund || "Abwesenheit"}»`);
      if (r) gruende.push(`zu nahe an ${r.short || r.name || "einem Rennen"}`);
      if (!gruende.length) continue;
      const v = prev ? imFenster(prev, wt(a), okCss) : naechster(add(a, 7), wt(a), okCss);
      const next = anker.find((x) => x > a), eng = v && next && tage(v, next) < R.css.min_w * 7;
      konflikte.push({ date: a, kind: "css", text: `CSS-Test ${ch(a)}: ${gruende.join("; ")}`, vorschlag: v,
        folge: eng ? `dann nur ${Math.round(tage(v, next) / 7)} Wochen bis zum Termin vom ${ch(next)} – einen der beiden weglassen` : null });
    }
    let ref = anker.filter((d) => d <= heute).pop() || null;
    for (const a of [...anker.filter((d) => d > heute), null]) {
      // Lücke bis zum nächsten eingetragenen Termin (a) bzw. bis zum Hauptrennen mit Vorschlägen füllen, wenn sie grösser als 8 Wochen ist
      for (let n = 0; n < 12; n++) {
        if (a && tage(ref || heute, a) <= R.css.max_w * 7) break;
        const d = ref ? imFenster(ref, tagCss, okCss) : naechster(heute, tagCss, okCss);
        if (!d || (a ? tage(d, a) < R.css.min_w * 7 : d > bis)) break;
        vorschlaege.push({ date: d, kind: "css", sport: "schwimm", status: "vorschlag", regel: V62.VERSIONS.testplan,
          note: ref ? `400 m und 200 m, ${Math.round(tage(ref, d) / 7)} Wochen nach dem letzten (${ch(ref)})${tage(ref, d) > R.css.max_w * 7 ? " – in 6–8 Wochen war an diesem Wochentag kein Termin frei" : ""}`
            : "400 m und 200 m – erster CSS-Test" });
        ref = d;
      }
      if (a) ref = a;
    }

    }
    if (SP.includes("rad")) {
    /* ----- Kurzcheck: alle 2 Wochen in einer Grundlagenfahrt, rollend 8 Wochen ----- */
    const stufenTage = [...vorschlaege.filter((v) => v.kind === "stufentest").map((v) => v.date), ...fest.filter((f) => f.kind === "stufentest").map((f) => f.date)];
    const checkFix = fest.filter((f) => f.kind === "check" && f.date >= heute).map((f) => f.date);
    // Audit V6.4 B4: auch der gewählte Tag (nicht nur der Stichtag) liegt mehr als 4 Tage neben jedem Stufentest
    const okCheck = (d) => !sperre(d, ctx.sperren) && !rennenNah(d, ctx.rennen, R.check.vor_rennen_t, R.check.nach_rennen_t)
      && !stufenTage.some((s) => Math.abs(tage(s, d)) <= R.check.stufentest_t);
    const cd = ((ctx.erledigt || {}).check || []).filter((d) => d && d <= heute).sort();
    let due = cd.length ? add(cd[cd.length - 1], R.check.abstand_t) : heute;
    if (due < heute) due = heute;
    const ende = [bis, add(heute, R.check.vorlauf_t)].sort()[0];
    for (let n = 0; n < 12 && due <= ende; n++) {
      const st = stufenTage.find((s) => Math.abs(tage(s, due)) <= R.check.stufentest_t);
      if (st) { due = add(st, R.check.abstand_t); continue; }
      const f = checkFix.find((x) => Math.abs(tage(x, due)) <= 7);
      if (f) { due = add(f, R.check.abstand_t); continue; }
      const passend = (ctx.planned || []).filter((x) => V62.grundlage(x) && x.date >= heute && okCheck(x.date));
      // V9.35.0 (B7): nicht auf einen Tag ohne passende Fahrt, sondern an die nächste passende Grundlagenfahrt (bis naechste_t Tage nach dem Stichtag) hängen
      const p = passend.filter((x) => Math.abs(tage(x.date, due)) <= R.check.fenster_t).sort((a, b) => Math.abs(tage(a.date, due)) - Math.abs(tage(b.date, due)))[0]
        || passend.filter((x) => x.date > due && tage(due, x.date) <= R.check.naechste_t).sort((a, b) => a.date.localeCompare(b.date))[0];
      let d = p ? p.date : null;
      for (let k = 0; !d && k <= R.check.fenster_t; k++) if (okCheck(add(due, k))) d = add(due, k);
      if (!d) { due = add(due, R.check.abstand_t); continue; }
      vorschlaege.push({ date: d, kind: "check", sport: "rad", status: "vorschlag", regel: V62.VERSIONS.testplan,
        note: p ? `In «${p.title || "Grundlagenfahrt"}»: Laktat am Ende eines gleichmässigen Blocks` : "In einer Grundlagenfahrt (mind. 60 min) um diesen Tag: Laktat am Ende eines gleichmässigen Blocks" });
      due = add(d, R.check.abstand_t);
    }
    vorschlaege.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
    }
    /* ----- testkalender-regelbruch-1.0 (Plan-Prüfung 21.12.2026, Etappe 6): ein eingetragener Kurzcheck neben einem Stufentest bricht die Regel «Kurzcheck entfällt, wenn ein Stufentest innerhalb von 4 Tagen liegt».
       Nie still geändert: der Testkalender zeigt den Widerspruch an der Zeile und unter der Liste (auch am selben Tag, «doppelt»). ----- */
    const stufenAlle = [...vorschlaege.filter((v) => v.kind === "stufentest"), ...fest.filter((f) => f.kind === "stufentest")].map((x) => x.date);
    for (const f of fest.filter((x) => x.kind === "check" && x.date >= heute)) {
      const s0 = stufenAlle.filter((d) => Math.abs(tage(d, f.date)) <= R.check.stufentest_t).sort((a, b) => Math.abs(tage(a, f.date)) - Math.abs(tage(b, f.date)))[0];
      if (!s0) continue;
      const n = Math.abs(tage(s0, f.date));
      konflikte.push({ date: f.date, kind: "check", vorschlag: null, folge: null,
        text: `Laktat-Kurzcheck ${ch(f.date)}: ${n === 0 ? "am selben Tag wie der Stufentest" : `nur ${n} ${n === 1 ? "Tag" : "Tage"} neben dem Stufentest`} vom ${ch(s0)} (Regel: der Kurzcheck entfällt, wenn ein Stufentest innerhalb von ${R.check.stufentest_t} Tagen liegt) – einen der beiden weglassen` });
    }
    return { vorschlaege, konflikte, regel: V62.VERSIONS.testplan };
  };
  /* ======================= V9.30.0 testabgleich-1.0: Testkalender gegen Tageseinstellungen und Wochenplan (eine Quelle) =======================
     Die Tageseinstellungen sind eine harte Grenze (Silas 29.11.). Eingetragene Termine werden nie still verschoben: die Seite zeigt den Widerspruch,
     den Termin im Wochenplan und einen Ersatztermin-Vorschlag. Verpasste Tests (bis 28 Tage zurück) bekommen ebenfalls nur einen Vorschlag –
     eingeplant wird nichts ohne Silas' Ja. Rein, ohne DOM.
     ctx: { heute, verf(date) → {min, sport}|null, sperren (auch automatische: { von, bis, auto: true, text }), rennen, planTests(mo) → [{date, kind, sport}] (Tests im Wochenplan) }.
     Ergebnis je Test (gleiche Reihenfolge): { kollision: Text|null, plan: Datum|null (Wochenplan-Termin, wenn er vom Testkalender abweicht),
     verpasst: Bool, ersatz: Datum|null }. */
  const SPN = { schwimm: "Schwimmen", rad: "Rad", lauf: "Laufen" };
  const BRAUCHT = { rad: 75, lauf: 60, schwimm: 45 };
  /** Warum passt der Test an diesem Tag nicht zu den Tageseinstellungen? Text oder null. */
  V62.testGrund = function (t, d, verf) {
    const v = typeof verf === "function" ? verf(d) : null;
    if (!v) return null;
    const sp = V62.testSporten(t);
    if (v.min === 0 || (Array.isArray(v.sport) && !v.sport.length)) return Array.isArray(v.draussen) && v.draussen.length && v.min !== 0 ? "an diesem Tag ist nur Training draussen eingestellt" : "an diesem Tag ist kein Training eingestellt";
    if (Array.isArray(v.sport) && sp.some((x) => !v.sport.includes(x))) return `nur ${v.sport.map((x) => SPN[x] || x).join(" und ")} eingestellt`;
    const noetig = t.kind === "check" ? 0 : Math.max(0, ...sp.map((x) => BRAUCHT[x] || 0));
    if (v.min != null && isFinite(v.min) && v.min < noetig) return `nur ${v.min} min Zeit eingestellt (der Test braucht ${noetig} min)`;
    return null;
  };
  V62.abgleich = function (tests, ctx) {
    const heute = ctx.heute, R = V62.REGEL, verf = ctx.verf || null;
    const nah = (t, d) => {
      const [vor, nach] = t.kind === "css" ? [R.css.vor_rennen_t, R.css.nach_rennen_t] : t.kind === "check" ? [R.check.vor_rennen_t, R.check.nach_rennen_t] : [R.stufen.vor_rennen_t, R.stufen.nach_rennen_t];
      return !!rennenNah(d, ctx.rennen, vor, nach);
    };
    const planTests = (mo) => { try { return (ctx.planTests ? ctx.planTests(mo) : []) || []; } catch (e) { return []; } };
    const frei = (t, d) => !V62.testGrund(t, d, verf) && !sperre(d, ctx.sperren) && !nah(t, d) && !planTests(montagVon(d)).some((x) => x.date === d);
    const ersatzAb = (t, von) => { for (let k = 0; k <= 21; k++) { const d = add(von, k); if (d > heute && frei(t, d)) return d; } return null; };
    const ersatzNah = (t, wunsch) => {                    // freier Tag am nächsten beim Wunschtag (±6 Tage, frühestens morgen), sonst der nächste freie ab morgen
      const a = [];
      for (let k = -6; k <= 6; k++) { const d = add(wunsch, k); if (d > heute && frei(t, d)) a.push({ d, k: Math.abs(k) }); }
      a.sort((x, y) => x.k - y.k || x.d.localeCompare(y.d));
      return a.length ? a[0].d : ersatzAb(t, add(heute, 1));
    };
    return (tests || []).map((t) => {
      const aus = { kollision: null, plan: null, verpasst: false, ersatz: null };
      if (!t || !t.date || t.done) return aus;
      const sp = V62.testSporten(t);
      if (t.date < heute) {
        if (tage(t.date, heute) <= 28) { aus.verpasst = true; aus.ersatz = ersatzAb(t, add(heute, 1)); }
        return aus;
      }
      const im = planTests(montagVon(t.date)).find((x) => x.kind === t.kind && (!x.sport || sp.includes(x.sport)));
      if (im && im.date !== t.date) aus.plan = im.date;
      // V9.99.25 krank-rueckkehr-1.0: eine automatische Sperre (krank oder gerade zurück, mit «text») gilt wie ein Widerspruch zu den Tageseinstellungen; Abwesenheiten von Hand bleiben wie bisher
      const as = sperre(t.date, ctx.sperren);
      // V9.99.146 test-nach-gross-1.0: ein eingetragener Stufentest in den 7 Tagen nach einem riesigen Tag (Everesting) – nur der Hinweis und ein Ersatztermin, verschoben wird nichts ohne Ja
      const gr = t.kind === "stufentest" ? (ctx.rennen || []).find((r) => r && r.gross && r.date < t.date && tage(r.date, t.date) <= R.stufen.nach_rennen_t) : null;
      aus.kollision = V62.testGrund(t, t.date, verf) || (as && as.auto && as.text ? as.text : null) || (gr ? `nur ${tage(gr.date, t.date)} ${tage(gr.date, t.date) === 1 ? "Tag" : "Tage"} nach deinem sehr grossen Tag – müde Beine ergeben zu tiefe Werte` : null);
      if (aus.kollision) aus.ersatz = aus.plan && !V62.testGrund(t, aus.plan, verf) && !sperre(aus.plan, ctx.sperren) ? aus.plan : ersatzNah(t, t.date);
      return aus;
    });
  };
  V62.NAME = NAME;

  /* =====================================================================
     V6.2.2 Zonen-Vorschlag aus LT1/LT2 (zonenvorschlag-1.0). Gilt erst nach Silas' Bestätigung auf der Seite (zonen_add mit Freigabe).
     - Grenze Z2/Z3 = LT1, Grenze Z3/Z4 = LT2 aus dem neuesten Stufentest (Puls an der Schwelle aus der FIT-Datei, wie schwellen-1.0).
       So auch die physiologischen Zonen von Swiss Olympic (Vogt et al. 2005: Zone I bis zur aeroben, II bis zur anaeroben Schwelle, III darüber).
     - Z1/Z2 und Z4/Z5 sind nicht gemessen: gleiches Verhältnis zu LT1 bzw. LT2 wie in der Intensitätsskala nach Tønnessen et al. 2024
       (Zonen 1–2 unter LT1, Zone 3 dazwischen, Zonen 4–5 über LT2). Leistung und Tempo nach der Spalte % VO2max, Puls nach % HFmax.
     - Unterzonen (FatMax, Sweet Spot) übernimmt der Vorschlag nicht; nie eine Schwelle ausserhalb der Stufen (kommt aus schwellen-1.0).
     ===================================================================== */
  V62.VERSIONS.zonenvorschlag = "zonenvorschlag-1.0";
  /* V9.90.4 stufentest-plausibel-1.0 (Silas am 7.12.2026: «was passiert, wenn die Laktatwerte auf einmal schlecht sind, der Stufentest schlecht läuft – werden die Zonen richtig angepasst?»):
     Ein Stufentest ändert die Zonen nie von selbst; der Vorschlag braucht deine Bestätigung. Neu prüft er, wie weit die Schwellen von den aktiven Zonen abweichen. Fällt LT2 um mindestens 5 %
     oder LT1 um mindestens 8 % (bei Leistung und Tempo), warnt die Seite: ein müder Testtag sieht gleich aus wie ein echter Formverlust – Umfeld prüfen oder Test wiederholen. Ein Sprung
     nach oben um 8 % und mehr bekommt eine Prüfung des Protokolls. Der Puls zählt nicht (er sagt nichts über die Form). */
  V62.VERSIONS.plausibel = "stufentest-plausibel-1.0";
  V62.PLAUSIBEL = { lt1_runter: 0.08, lt2_runter: 0.05, hoch: 0.08 };
  V62.ZONEN_SKALA = {
    hf: [[60, 72], [73, 82], [83, 87], [88, 92], [93, 100]],      // % HFmax je Zone 1–5
    vo2: [[50, 65], [66, 80], [81, 87], [88, 93], [94, 100]],     // % VO2max je Zone 1–5
    quelle: "Tønnessen E, Sandbakk Ø, Sandbakk SB, Seiler S, Haugen T (2024): Training Session Models in Endurance Sports: A Norwegian Perspective on Best Practice Recommendations. Sports Medicine 54, 2935–2953",
    url: "https://doi.org/10.1007/s40279-024-02067-4",
    swiss: "Swiss Olympic, Fachgruppe Ausdauer (Vogt M et al., 2005): Physiologische Trainingsintensitätszonen. Fachdokumentation 2005/1",
    swiss_url: "https://www.mobilesport.ch/wp-content/uploads/2011/06/PhysiologischeTrainingsintensitaetszonen.pdf",
  };
  const isNum = (v) => typeof v === "number" && Number.isFinite(v);
  const mitte = (sp, i) => (sp[i][1] + sp[i + 1][0]) / 2;            // Grenze zwischen Zone i+1 und i+2 (z. B. 72 | 73 → 72,5 %)
  /** Faktoren: unten = Grenze Z1/Z2 ÷ Grenze Z2/Z3 (LT1), oben = Grenze Z4/Z5 ÷ Grenze Z3/Z4 (LT2). */
  V62.zonenFaktoren = function () {
    const S = V62.ZONEN_SKALA, f = (sp) => ({ unten: mitte(sp, 0) / mitte(sp, 1), oben: mitte(sp, 3) / mitte(sp, 2) });
    return { leistung: f(S.vo2), puls: f(S.hf) };                   // Tempo (km/h) wie Leistung: unterhalb VO2max etwa proportional zur Sauerstoffaufnahme
  };
  const komma = (v, d) => v.toFixed(d).replace(".", ",");
  V62.zonenRegelText = function () {
    const F = V62.zonenFaktoren();
    return `Grenze Z2/Z3 = LT1 und Z3/Z4 = LT2 aus dem Stufentest (Puls an der Schwelle aus der FIT-Datei). Z1/Z2 und Z4/Z5 sind nicht gemessen: `
      + `${komma(F.leistung.unten, 2)} × LT1 und ${komma(F.leistung.oben, 2)} × LT2 bei Leistung und Tempo, ${komma(F.puls.unten, 2)} × und ${komma(F.puls.oben, 2)} × beim Puls – `
      + `gleiche Verhältnisse wie in der Intensitätsskala nach Tønnessen et al. 2024 (Zonen 1–2 unter LT1, Zone 3 dazwischen, Zonen 4–5 über LT2).`;
  };
  /** Puls bei x, linear zwischen den Stufen des Tests; ausserhalb der Stufen null (keine Extrapolation). */
  function hfBei(stufen, x) {
    const P = (stufen || []).filter((s) => isNum(s.x) && isNum(s.hf)).sort((a, b) => a.x - b.x);
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i];
      if (a.x <= x && x <= b.x) return b.x === a.x ? (a.hf + b.hf) / 2 : a.hf + ((x - a.x) / (b.x - a.x)) * (b.hf - a.hf);
    }
    return null;
  }
  /** LT1 bzw. LT2 eines Tests: eine gewählte gültige Methode oder die Mitte aller gültigen Methoden (Standard). */
  function schwelle(t, which, wahl) {
    const lt = t[which] || {}, M = t.methoden || {};
    const ok = (lt.methoden || []).filter((k) => M[k] && isNum(M[k].x));
    if (!ok.length || !isNum(lt.lo) || !isNum(lt.hi)) return { fehler: `${which.toUpperCase()} nicht bestimmbar${lt.grund ? " (" + lt.grund + ")" : ""}` };
    const base = { lo: lt.lo, hi: lt.hi, status: lt.status || null, grund: lt.grund || null, alle: ok };
    if (wahl && wahl !== "mitte" && ok.includes(wahl)) {
      const m = M[wahl];
      return Object.assign(base, { x: m.x, hf: isNum(m.hf) ? m.hf : hfBei(t.stufen, m.x), wahl, methoden: [wahl] });
    }
    const x = ok.length === 1 ? M[ok[0]].x : (lt.lo + lt.hi) / 2;
    let hf = ok.length === 1 && isNum(M[ok[0]].hf) ? M[ok[0]].hf : hfBei(t.stufen, x);
    if (!isNum(hf)) { const h = ok.map((k) => M[k].hf).filter(isNum); hf = h.length ? h.reduce((s, v) => s + v, 0) / h.length : null; }
    return Object.assign(base, { x, hf, wahl: "mitte", methoden: ok });
  }
  const SKALA_KEY = { rad: { leistung: "rad_w", puls: "rad_hf" }, lauf: { pace: "lauf_pace", puls: "lauf_hf" } };
  function skala(t, metrik, g, txt) {
    const pace = metrik === "pace", puls = metrik === "puls";
    for (let i = 1; i < g.length; i++) if (pace ? !(g[i] < g[i - 1]) : !(g[i] > g[i - 1])) return null;     // Grenzen müssen streng geordnet sein
    const zonen = ["Z1", "Z2", "Z3", "Z4", "Z5"].map((z, i) => ({ z, von: i === 0 ? null : g[i - 1], bis: i === 4 ? null : g[i] }));
    const umfang = pace ? [Math.ceil((g[0] * 1.12) / 5) * 5, Math.floor((g[3] * 0.9) / 5) * 5]
      : puls ? [Math.floor((g[0] - 20) / 5) * 5, Math.ceil((g[3] + 12) / 5) * 5] : [Math.floor((g[0] * 0.75) / 10) * 10, Math.ceil((g[3] * 1.15) / 10) * 10];
    const grenzen = {};
    g.forEach((v, i) => (grenzen[String(v)] = txt[i]));
    return { key: SKALA_KEY[t.sport][metrik], disziplin: t.sport, metrik, unit: pace ? "s/km" : puls ? "bpm" : "W", protokoll: t.protokoll, umfang, zonen, grenzen,
      hinweis: `Vorschlag ${V62.VERSIONS.zonenvorschlag} aus dem Stufentest vom ${ch(t.datum)}${puls ? " (Puls an der Schwelle aus der FIT-Datei)" : ""}` };
  }
  /** Vorschlag aus einem Test von D.schwellen.tests (schwellen-1.0). wahl: {lt1, lt2} = "mitte" oder Methode; opt.namen: Methode → Name.
   *  Ergebnis: {ok, grund?, sport, test, datum, protokoll, bestaetigt, ausbelastet, lt1, lt2, skalen [rad_w|lauf_pace, rad_hf|lauf_hf], hinweise, regel}. */
  V62.zonenVorschlag = function (t, wahl, opt) {
    const R = { regel: V62.VERSIONS.zonenvorschlag, ok: false, sport: t ? t.sport : null, test: t ? t.test : null, datum: t ? t.datum : null,
      protokoll: t ? t.protokoll : null, bestaetigt: !!(t && t.datenstatus === "bestätigt"), ausbelastet: t ? t.ausbelastet : null, hinweise: [], skalen: [] };
    if (!t || !SKALA_KEY[t.sport]) return Object.assign(R, { grund: "kein Stufentest Rad oder Laufen" });
    const w = wahl || {}, l1 = schwelle(t, "lt1", w.lt1), l2 = schwelle(t, "lt2", w.lt2);
    if (l1.fehler || l2.fehler) return Object.assign(R, { grund: [l1.fehler, l2.fehler].filter(Boolean).join("; ") });
    if (!(l1.x < l2.x)) return Object.assign(R, { grund: "LT1 liegt nicht unter LT2" });
    R.lt1 = l1; R.lt2 = l2;
    const F = V62.zonenFaktoren(), lauf = t.sport === "lauf", nm = (opt && opt.namen) || {};
    const wer = (l) => l.methoden.map((k) => nm[k] || k).join(", ") + (l.methoden.length > 1 ? " (Mitte)" : "");
    const txt = (fu, fo, was) => [`Z1/Z2: ${komma(fu, 2)} × LT1${was} (nicht gemessen; Verhältnis aus der Skala nach Tønnessen et al. 2024)`,
      `LT1${was} · ${wer(l1)} · Stufentest ${ch(t.datum)}`, `LT2${was} · ${wer(l2)} · Stufentest ${ch(t.datum)}`,
      `Z4/Z5: ${komma(fo, 2)} × LT2${was} (nicht gemessen; Verhältnis aus der Skala nach Tønnessen et al. 2024)`];
    const xs = [l1.x * F.leistung.unten, l1.x, l2.x, l2.x * F.leistung.oben];
    const s1 = lauf ? skala(t, "pace", xs.map((v) => Math.round(3600 / v)), txt(F.leistung.unten, F.leistung.oben, "-Tempo"))
      : skala(t, "leistung", xs.map((v) => Math.round(v)), txt(F.leistung.unten, F.leistung.oben, ""));
    if (!s1) return Object.assign(R, { grund: "Grenzen fallen nach dem Runden zusammen" });
    R.skalen.push(s1);
    if (isNum(l1.hf) && isNum(l2.hf) && l1.hf < l2.hf) {
      const s2 = skala(t, "puls", [l1.hf * F.puls.unten, l1.hf, l2.hf, l2.hf * F.puls.oben].map((v) => Math.round(v)), txt(F.puls.unten, F.puls.oben, "-Puls"));
      if (s2) R.skalen.push(s2); else R.hinweise.push("Pulsgrenzen fallen nach dem Runden zusammen: Pulszonen bleiben unverändert.");
    } else R.hinweise.push("Puls an LT1 oder LT2 fehlt im Test: Pulszonen bleiben unverändert.");
    if (l1.methoden.length === 1 && l1.alle.length === 1) R.hinweise.push("LT1 nur aus einer gültigen Methode.");
    if (l2.methoden.length === 1 && l2.alle.length === 1) R.hinweise.push("LT2 nur aus einer gültigen Methode" + (t.ausbelastet === false ? " (Test nicht ausbelastet: Dmax ungültig)." : "."));
    R.warnungen = V62.plausibel(R.skalen, opt && opt.basis, t.sport);
    R.ok = true;
    return R;
  };
  /** Abweichung der neuen Schwellen von den aktiven Zonen (skalen: Skalen des Vorschlags, basis: aktives oder noch nicht eingespieltes Profil) → Liste von Warntexten. Nur Leistung (Rad) und Tempo (Lauf). */
  V62.plausibel = function (skalen, basis, sport) {
    const out = [], P = V62.PLAUSIBEL, alt = (basis && basis.skalen) || [], lauf = sport === "lauf";
    for (const s of skalen || []) {
      if (s.metrik === "puls") continue;
      const a = alt.find((x) => x.key === s.key); if (!a) continue;
      const ga = V62.grenzenListe(a), gn = V62.grenzenListe(s);
      for (const [i, name, grenze] of [[1, "LT1", P.lt1_runter], [2, "LT2", P.lt2_runter]]) {
        if (!isNum(ga[i]) || !isNum(gn[i]) || ga[i] <= 0 || gn[i] <= 0) continue;
        const d = s.metrik === "pace" ? ga[i] / gn[i] - 1 : gn[i] / ga[i] - 1;       // positiv = schneller bzw. mehr Watt
        const pct = Math.round(Math.abs(d) * 1000) / 10, wo = lauf ? "Tempo" : "Leistung";
        if (d <= -grenze) out.push(`${name}-${wo} liegt ${komma(pct, 1)} % unter deinen aktiven Zonen. Das kann echter Formverlust sein, aber auch ein müder Testtag (Schlaf, Erholung und Last der Tage davor, Krankheit?). Prüf das Umfeld oder wiederhol den Test, bevor du die Zonen übernimmst – die aktiven Zonen bleiben bis zu deiner Bestätigung unverändert.`);
        else if (d >= P.hoch) out.push(`${name}-${wo} liegt ${komma(pct, 1)} % über deinen aktiven Zonen. Ein so grosser Sprung kommt selten von der Form allein: gleiches Protokoll, gleiche Stufenlänge und Messung, ausgeruht und ausbelastet? Erst dann übernehmen.`);
      }
    }
    return out;
  };
  const pickLt = (l) => ({ x: Math.round(l.x * 100) / 100, hf: isNum(l.hf) ? Math.round(l.hf * 10) / 10 : null, wahl: l.wahl, methoden: l.methoden, lo: l.lo, hi: l.hi });
  /** Neues Zonenprofil: Basis (aktives oder noch nicht eingespieltes Profil) mit den Skalen der bestätigten Vorschläge ersetzt.
   *  ctx: {heute, id, zeit?}. Die übrigen Skalen bleiben unverändert (methodik.unveraendert). Gilt erst nach zonen_add im Update. */
  V62.zonenProfil = function (basis, vorschlaege, ctx) {
    const V = (vorschlaege || []).filter((v) => v && v.ok), neu = V.flatMap((v) => v.skalen), heute = ctx.heute;
    const keys = new Set(neu.map((s) => s.key));
    const alt = ((basis && basis.skalen) || []).map((s) => JSON.parse(JSON.stringify(s)));
    const skalen = alt.map((s) => (keys.has(s.key) ? neu.find((n) => n.key === s.key) : s));
    for (const n of neu) if (!skalen.some((s) => s.key === n.key)) skalen.push(n);
    const gleich = basis && basis.id === ctx.id;                    // am selben Tag noch eine Sportart bestätigt: gleiche Fassung erweitern
    const je = Object.assign({}, gleich && basis.methodik && basis.methodik.je_sportart ? basis.methodik.je_sportart : {});
    for (const v of V) je[v.sport] = { test: v.test, datum: v.datum, protokoll: v.protokoll, ausbelastet: v.ausbelastet, lt1: pickLt(v.lt1), lt2: pickLt(v.lt2), skalen: v.skalen.map((s) => s.key) };
    const sp = Object.keys(je).map((k) => (k === "lauf" ? "Laufen" : "Rad")).join(" und ");
    const ersetzt = new Set(Object.values(je).flatMap((x) => x.skalen));
    return {
      id: ctx.id, v: "zonen-1.0", name: `Zonen vom ${ch(heute)}`, status: "aktiv", gueltig_ab: heute, gueltig_bis: null, provenienz: "berechnet",
      vorgaenger: basis ? (gleich ? basis.vorgaenger || null : basis.id) : null,
      freigabe: Object.assign({ art: "seite", datum: heute, durch: "Silas", text: `Auf der Seite bestätigt am ${ch(heute)}: ${sp} aus LT1/LT2 (${V62.VERSIONS.zonenvorschlag}).` },
        ctx.zeit ? { zeit: ctx.zeit } : {}),
      methodik: { art: V62.VERSIONS.zonenvorschlag, bestaetigt: true, text: V62.zonenRegelText(), quelle: V62.ZONEN_SKALA.quelle, url: V62.ZONEN_SKALA.url,
        je_sportart: je, unveraendert: skalen.map((s) => s.key).filter((k) => !ersetzt.has(k)) },
      skalen,
    };
  };
  /* V9.92.0 zonen-zurueck-1.0: das vorherige Profil zurückholen – als neues Profil ab heute, mit denselben Grenzen; nichts wird gelöscht. */
  V62.VERSIONS.zonenzurueck = "zonen-zurueck-1.0";
  /** Das Profil, das vor dem aktiven galt (sein Vorgänger, sonst das an seinem Beginn ersetzte), mit anderen Grenzen – oder null. */
  V62.vorherigesProfil = function (zonen, aktiv) {
    if (!aktiv) return null;
    const grenzen = (p) => JSON.stringify((p.skalen || []).map((s) => [s.key, V62.grenzenListe(s)]).sort());
    const L = (zonen || []).filter((p) => p && p.id !== aktiv.id && Array.isArray(p.skalen) && p.skalen.length);
    const v = L.find((p) => p.id === aktiv.vorgaenger) || L.filter((p) => p.status === "ersetzt" && p.gueltig_bis === aktiv.gueltig_ab).sort((a, b) => String(b.gueltig_ab).localeCompare(String(a.gueltig_ab)))[0];
    return v && grenzen(v) !== grenzen(aktiv) ? v : null;
  };
  /** Neues Profil mit den Grenzen von vorher. ctx: {heute, id, zeit?}. Gilt wie jede Zonenfassung erst nach zonen_add im Update. */
  V62.zonenZurueck = function (aktiv, vorher, ctx) {
    const kopie = (x) => JSON.parse(JSON.stringify(x)), m = kopie(vorher.methodik || {});
    return {
      id: ctx.id, v: "zonen-1.0", name: `Zonen vom ${ch(ctx.heute)}`, status: "aktiv", gueltig_ab: ctx.heute, gueltig_bis: null, provenienz: vorher.provenienz || "manuell",
      vorgaenger: aktiv.id,
      freigabe: Object.assign({ art: "seite", datum: ctx.heute, durch: "Silas", text: `Auf der Seite am ${ch(ctx.heute)} wiederhergestellt: «${vorher.name}».` }, ctx.zeit ? { zeit: ctx.zeit } : {}),
      methodik: Object.assign({ text: "" }, m, { art: V62.VERSIONS.zonenzurueck, herkunft: m.herkunft || m.art || "manuell", von: vorher.id, bestaetigt: m.bestaetigt !== false }),
      skalen: kopie(vorher.skalen),
    };
  };
  /** Grenzen einer Skala (Z1/Z2 … Z4/Z5) als Liste, für den Vergleich aktiv ↔ Vorschlag. */
  V62.grenzenListe = (s) => (s && Array.isArray(s.zonen) ? s.zonen.slice(0, -1).map((z) => (isNum(z.bis) ? z.bis : null)) : []);
  return V62;
});
