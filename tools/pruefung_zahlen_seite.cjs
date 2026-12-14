/* Zahlen-Audit (V9.99.67, zahlen-audit-1.0): lässt die Rechenmodule der Seite (js/*.js, rein, ohne DOM) die Prüf-Szenarien rechnen, die tools/pruefung_zahlen.py erzeugt.
   Aufruf nur über tools/pruefung_zahlen.py:  node tools/pruefung_zahlen_seite.cjs < szenarien.json > ausgabe.json
   Alle Werte sind erfunden. Läuft mit der Zeitzone des Aufrufers (das Python-Skript setzt TZ=Europe/Zurich): so fallen Fehler auf, die nur in Zürich auftreten. */
"use strict";
const path = require("path");
const J = (f) => require(path.join(__dirname, "..", "js", f));
const FK = J("formkurve.js"), V78 = J("v78.js"), V6 = J("v6.js"), UM = J("umfang.js"), SV = J("status-verlauf.js"), V66 = J("v66.js"), V75 = J("v75.js"), V81 = J("v81.js");
const ZEIT = J("zeit.js"), BL = J("bestleistungen.js");

const S = JSON.parse(require("fs").readFileSync(0, "utf8"));
const out = {};

/* ---- Fitness, Ermüdung, Form (FK.pmc) und Anzeige ---- */
{
  const acts = S.pmc.acts;
  const loads = FK.dailyLoad(acts);
  const erste = acts.reduce((m, a) => (a.date < m ? a.date : m), acts[0].date);
  const P = FK.pmc(loads, erste, S.pmc.bis);
  out.pmc = P.map((p) => ({ date: p.date, last: p.last, ctl: p.ctl, atl: p.atl, tsb: p.tsb, tsbStart: p.tsbStart }));
  out.anzeige = P.map((p) => FK.pmcAnzeige(p)).map((a) => ({ date: a.datum, fitness: a.fitness, ermuedung: a.ermuedung, form: a.form, form_tagesbeginn: a.form_tagesbeginn }));
  out.morgen = S.pmc.heute.map((h) => { const m = FK.pmcMorgen(P, h); return m ? { heute: h, bis: m.bis, fitness: m.fitness, ermuedung: m.ermuedung, form: m.form } : null; });
  out.status = P.map((p) => { const A = FK.pmcAnzeige(p); const w = V78.status(A.fitness, A.ermuedung); const st = V78.stufe(w); return { date: p.date, wert: w, stufe: st ? st.k : null, v6: (V6.status(A.form) || {}).key || null }; });
  /* Prognosen aus denselben Reihen (müssen dieselben Zahlen geben wie FK.pmc) */
  const h = S.pmc.heute[0], vor = P.filter((p) => p.date < h).pop();
  const lastAm = (d) => (loads.get(d) || 0);
  const bis = S.pmc.bis;
  const f66 = V66.formPrognose({ ctl: vor.ctl, atl: vor.atl }, h, bis, lastAm);   // Stand zu Beginn von «bis»
  const nach = FK.addDays(bis, 1);
  const ref = FK.pmc(loads, erste, FK.addDays(bis, -1)).pop();
  out.v66 = { ctl: f66.ctl, atl: f66.atl, form: f66.form, ref_ctl: ref.ctl, ref_atl: ref.atl };
  const v78p = V78.prognose(vor.ctl, h, bis, lastAm);
  out.v78 = { f: v78p[v78p.length - 1].f, ref: ref.ctl };
  const v81 = V81.projektion({ fitness: vor.ctl, ermuedung: vor.atl }, FK.dayNum(bis) - FK.dayNum(h) >= 0 ? Array.from({ length: FK.dayNum(bis) - FK.dayNum(h) }, (_, i) => lastAm(FK.addDays(h, i))) : []);
  const l81 = v81[v81.length - 1];
  out.v81 = { fitness: l81.fitness, ermuedung: l81.ermuedung, ref_ctl: ref.ctl, ref_atl: ref.atl };
  /* Statusreihe der Seite (Blatt «Training Status»): gleiche Zahl wie die Kalender-Rechnung */
  out.sv = ["", "rad", "lauf", "schwimm"].map((sp) => ({ sport: sp, reihe: SV.reihe(acts, h, 40, sp || undefined).map((r) => ({ date: r.date, fitness: r.fitness, ermuedung: r.ermuedung, wert: r.wert, stufe: r.stufe })) }));
  out.v75 = V75.fitness(acts, h);
}

/* ---- Wochen-, Monats- und Jahressummen ---- */
{
  const A = S.summen.acts;
  out.wochenlast = S.summen.heute.map((h) => { const r = UM.wochenlast(A, h, 12, ""); return { heute: h, wochen: r.wochen.map((w) => ({ von: w.von, bis: w.bis, summe: w.summe, n: w.n })), summe: r.summe }; });
  out.montag = S.summen.daten.map((d) => ({ d, um: UM.montag(d), v6: V6.montag(d), v78: V78.montag(d) }));
  out.jahre = S.summen.heute.map((h) => ({ heute: h, ziele: UM.ziele(A, (a) => (a.mv ?? a.dur) / 3600, h, "", null).zeilen.map((z) => ({ key: z.key, wert: z.wert, vorher: z.vorher })) }));
  out.woche6 = S.summen.heute.map((h) => { const w = V6.woche(A, [], h, null, { zaehlt: V6.zaehltStunden, sek: V6.stundenSek }); return { heute: h, s_ist: w.s_ist, n_ist: w.n_ist, tage: w.tage.map((t) => t.iso) }; });
}

/* ---- Pulsverteilung (Histogramm an LT1/LT2 teilen) ---- */
out.histsplit = S.hist.map((c) => FK.histSplit(c.hh, c.lt1, c.lt2));

/* ---- Krafttraining: Last aus RPE ---- */
out.kraft = S.kraft.map((c) => FK.kraftLast({ dur: c.dur }, c.rpe));

/* ---- Belastung (Ringe): 100 · (1 − 2^(−Tageslast ÷ Fitness)) ---- */
{
  const R = S.ringe, acts = R.acts;
  const T = FK.ringeVerlauf([], acts, R.heute, 7, {});
  out.ringe = T.map((x) => ({ date: x.date, tss: x.tss, ctl: x.ctl, belastung: x.belastung, strain: x.strain }));
}

/* ---- Erholung der Nacht (z-Score aus HRV und Ruhepuls gegen die 60 Tage davor) ---- */
out.erholung = S.erholung.map((c) => { const by = new Map(c.days.map((d) => [d.date, d])); const e = FK.erholungNacht(by, c.date); return { date: c.date, erholung: e.erholung, zH: e.zH, zR: e.zR, n_ref: e.n_ref, quelle: e.quelle }; });

/* ---- Zeit- und Pace-Formate ---- */
out.zeit = S.zeit.map((s) => ZEIT.hms(s));
out.pace = S.pace.map((s) => FK.pace(s));
out.bl_zeit = S.bl_zeit.map((s) => BL.zeit(s));
out.bl_parse = S.bl_parse.map((t) => BL.parseZeit(t));

process.stdout.write(JSON.stringify(out));
