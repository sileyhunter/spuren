/* Ironman Notebook – V9.99.94 Aktivität aus Datei importieren (datei-import-1.0).
 * Liest .fit und .tcx auf dem Gerät (nichts verlässt das Gerät, bevor du «Importieren» tippst), zeigt eine Vorschau und legt die Einheit
 * als Eingabe «datei_aktivitaet» in den Eingang. Das Morgen-/Nacht-Update spielt sie ein (tools/merge_daily.py datei_aktivitaet_pruefen);
 * gleiche Einheit von Garmin (Tag, Sportart, Start ±3 min) wird nie doppelt gezählt. Die Regeln in pruefen() gelten gleich in Python.
 * Der reine Teil (lesen, rechnen, prüfen) läuft auch in Node (tests/test_datei_import.cjs). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AIMP = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const AIMP = { VERSION: "datei-import-1.0" };
  AIMP.SPORTEN = ["rad", "lauf", "schwimm", "wandern", "ski", "andere"];
  AIMP.LABEL = { rad: "Rad", lauf: "Laufen", schwimm: "Schwimmen", wandern: "Wandern", ski: "Ski", andere: "Andere" };
  const isNum = (v) => typeof v === "number" && Number.isFinite(v);
  const p2 = (n) => String(n).padStart(2, "0");

  /** FIT-Sportart (Profil-Enum) → Kategorie der Seite. */
  AIMP.sportAusFit = function (sport, sub) {
    if (sport === 1) return "lauf";
    if (sport === 2 || sport === 21) return "rad";
    if (sport === 5) return "schwimm";
    if (sport === 11 || sport === 17) return "wandern";
    if (sport === 12 || sport === 13 || sport === 14) return "ski";
    return "andere";
  };
  /** Zeitpunkt (Unix-Sekunden) → Datum und Uhrzeit auf dem Gerät (Ortszeit). */
  AIMP.ortszeit = function (unix) {
    const d = new Date(unix * 1000);
    return { date: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, start: `${p2(d.getHours())}:${p2(d.getMinutes())}` };
  };
  /** Höhenmeter aufwärts: eine Stufe zählt erst ab 2 m Unterschied zur letzten Marke (Rauschen des Höhenmessers zählt nicht). */
  AIMP.hoehenmeter = function (alts) {
    let ref = null, up = 0;
    for (const a of alts) {
      if (!isNum(a)) continue;
      if (ref == null) { ref = a; continue; }
      if (a - ref >= 2) { up += a - ref; ref = a; } else if (ref - a >= 2) ref = a;
    }
    return Math.round(up);
  };
  const mittel = (L) => (L.length ? L.reduce((s, v) => s + v, 0) / L.length : null);
  /** Normalized Power (30-s-Mittel, 4. Potenz) aus Leistung je Zeitpunkt; nur bei fast lückenlosen Sekundenwerten. */
  AIMP.np = function (zeit, leistung) {
    const n = zeit.length;
    if (n < 1200 || zeit[n - 1] - zeit[0] > n * 1.6) return null;
    let j = 0, sum = 0, cnt = 0, acc = 0, m = 0;
    const win = [];
    for (let i = 0; i < n; i++) {
      win.push(leistung[i] || 0); sum += leistung[i] || 0;
      while (zeit[i] - zeit[j] >= 30) { sum -= win[j] || 0; j++; }
      const k = i - j + 1;
      if (zeit[i] - zeit[0] >= 29) { acc += Math.pow(sum / k, 4); m++; }
    }
    return m ? Math.round(Math.pow(acc / m, 0.25)) : null;
  };

  /** Ergebnis von FK.parseFit → Zusammenfassung. */
  AIMP.ausFit = function (fit) {
    const R = (fit.records || []).filter((r) => r && r.t != null);
    const S = (fit.sessions || []).slice().sort((a, b) => (b.timer || b.elapsed || 0) - (a.timer || a.elapsed || 0))[0] || null;
    const t0 = (S && S.start) || (R[0] && R[0].t) || null;
    if (t0 == null) throw new Error("Die Datei enthält keinen Startzeitpunkt.");
    const dur = Math.round((S && (S.timer || S.elapsed)) || (R.length > 1 ? R[R.length - 1].t - R[0].t : 0));
    const dists = R.map((r) => r.dist).filter(isNum);
    const hr = R.map((r) => r.hr).filter((v) => isNum(v) && v > 0);
    const pw = R.filter((r) => isNum(r.power));
    const sport = AIMP.sportAusFit(S && S.sport, S && S.sub);
    const gps = R.some((r) => isNum(r.lat) && isNum(r.lon));
    const sub = S && S.sub;
    const indoor = [1, 5, 6].includes(sub) || ((sport === "rad" || sport === "lauf") && R.length > 0 && !gps);
    const o = AIMP.ortszeit(t0);
    return { format: "fit", sport, indoor, date: o.date, start: o.start, dur, km: dists.length ? Math.round(Math.max(...dists) / 10) / 100 : 0,
      hm: AIMP.hoehenmeter(R.map((r) => r.alt)), hr: hr.length ? Math.round(mittel(hr)) : null,
      watt: pw.length >= 30 ? Math.round(mittel(pw.map((r) => r.power))) : null, np: sport === "rad" && pw.length ? AIMP.np(pw.map((r) => r.t), pw.map((r) => r.power)) : null };
  };

  /** TCX-Text → Zusammenfassung (ohne XML-Parser, damit der Teil auch in Node läuft). */
  AIMP.ausTcx = function (text) {
    const t = String(text || "");
    if (!/<TrainingCenterDatabase[\s>]/.test(t)) throw new Error("Das ist keine TCX-Datei.");
    const sp = (t.match(/<Activity\s+Sport="([^"]*)"/) || [])[1] || "";
    const sport = /^running$/i.test(sp) ? "lauf" : /^biking$/i.test(sp) ? "rad" : "andere";
    const startTxt = (t.match(/<Id>\s*([^<\s]+)\s*<\/Id>/) || t.match(/<Lap\s+StartTime="([^"]+)"/) || [])[1];
    const ms = startTxt ? Date.parse(startTxt) : NaN;
    if (!Number.isFinite(ms)) throw new Error("Die Datei enthält keinen Startzeitpunkt.");
    const laps = t.split(/<Lap[\s>]/).slice(1);
    let dur = 0, dist = 0;
    for (const l of laps) {
      dur += parseFloat((l.match(/<TotalTimeSeconds>\s*([\d.]+)/) || [])[1]) || 0;
      dist += parseFloat((l.match(/<DistanceMeters>\s*([\d.]+)/) || [])[1]) || 0;
    }
    const tps = t.split(/<Trackpoint[\s>]/).slice(1);
    const hr = [], pw = [], alt = [], zeit = [];
    let gps = false;
    for (const p of tps) {
      const h = parseFloat((p.match(/<HeartRateBpm[^>]*>\s*<Value>\s*([\d.]+)/) || [])[1]);
      if (h > 0) hr.push(h);
      const w = parseFloat((p.match(/<(?:\w+:)?Watts>\s*([\d.]+)/) || [])[1]);
      const tm = Date.parse((p.match(/<Time>\s*([^<\s]+)/) || [])[1]);
      if (Number.isFinite(w)) { pw.push(w); zeit.push(Number.isFinite(tm) ? tm / 1000 : zeit.length ? zeit[zeit.length - 1] + 1 : 0); }
      const a = parseFloat((p.match(/<AltitudeMeters>\s*(-?[\d.]+)/) || [])[1]);
      if (Number.isFinite(a)) alt.push(a);
      if (/<LatitudeDegrees>/.test(p)) gps = true;
    }
    if (!dist) { const dd = [...t.matchAll(/<DistanceMeters>\s*([\d.]+)/g)].map((m) => parseFloat(m[1])); if (dd.length) dist = Math.max(...dd); }
    const lapHr = laps.map((l) => ({ w: parseFloat((l.match(/<TotalTimeSeconds>\s*([\d.]+)/) || [])[1]) || 0, h: parseFloat((l.match(/<AverageHeartRateBpm[^>]*>\s*<Value>\s*([\d.]+)/) || [])[1]) })).filter((x) => x.h > 0 && x.w > 0);
    const hrMittel = hr.length ? mittel(hr) : lapHr.length ? lapHr.reduce((s, x) => s + x.h * x.w, 0) / lapHr.reduce((s, x) => s + x.w, 0) : null;
    const o = AIMP.ortszeit(ms / 1000);
    return { format: "tcx", sport, indoor: (sport === "rad" || sport === "lauf") && !gps, date: o.date, start: o.start, dur: Math.round(dur), km: Math.round(dist / 10) / 100,
      hm: AIMP.hoehenmeter(alt), hr: hrMittel ? Math.round(hrMittel) : null, watt: pw.length >= 30 ? Math.round(mittel(pw)) : null,
      np: sport === "rad" && pw.length ? AIMP.np(zeit, pw) : null };
  };

  /** Kurzer Hash (cyrb53 → 8 Hex) für die Kennung: gleiche Einheit → gleiche Kennung. */
  AIMP.kennung = function (z) {
    const s = [z.date, z.start, z.dur, z.km].join("|");
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    return "f" + (h1 >>> 0).toString(16).padStart(8, "0");
  };
  /** Zusammenfassung (und deine Wahl für Sportart und Name) → Eintrag für den Eingang. */
  AIMP.eintrag = function (z, wahl, jetzt) {
    wahl = wahl || {};
    const sport = AIMP.SPORTEN.includes(wahl.sport) ? wahl.sport : z.sport;
    const typ = AIMP.LABEL[sport] + (z.indoor ? " drinnen" : "");
    const name = String(wahl.name || "").trim().slice(0, 80) || "Import · " + AIMP.LABEL[sport];
    const e = { id: AIMP.kennung(z), date: z.date, start: z.start, sport, typ, name, dur: z.dur, km: z.km, hm: z.hm || 0, quelle: "datei", format: z.format,
      geaendert: (jetzt || new Date()).toISOString() };
    if (z.indoor) e.indoor = true;
    if (isNum(z.hr)) e.hr = z.hr;
    if (isNum(z.watt)) e.watt = z.watt;
    if (isNum(z.np)) e.np = z.np;
    return e;
  };
  const ganz = (v, lo, hi) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
  const ERLAUBT = ["id", "date", "start", "sport", "typ", "name", "dur", "km", "hm", "quelle", "format", "geaendert", "indoor", "hr", "watt", "np"];
  /** Gleiche Regeln wie tools/merge_daily.py datei_aktivitaet_pruefen. → null oder Grund. heute: Date (nur für Tests). */
  AIMP.pruefen = function (e, heute) {
    if (!e || typeof e !== "object" || Array.isArray(e)) return "kein Eintrag";
    if (Object.keys(e).some((k) => !ERLAUBT.includes(k))) return "unbekannte Felder";
    if (typeof e.id !== "string" || !/^f[0-9a-f]{8}$/.test(e.id)) return "Kennung ungültig";
    const d = e.date;
    const ok = typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d;
    if (!ok) return "Datum fehlt";
    const h = heute || new Date();
    const morgen = new Date(Date.UTC(h.getFullYear(), h.getMonth(), h.getDate() + 1)).toISOString().slice(0, 10);
    if (d < "2000-01-01" || d > morgen) return "Datum nicht plausibel";
    if (typeof e.start !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(e.start)) return "Start hh:mm";
    if (!AIMP.SPORTEN.includes(e.sport)) return "Sportart unbekannt";
    if (typeof e.typ !== "string" || !e.typ || e.typ.length > 40) return "Bezeichnung fehlt";
    if (typeof e.name !== "string" || !e.name || e.name.length > 80) return "Name fehlt";
    if (!ganz(e.dur, 60, 172800)) return "Dauer 1 min bis 48 h";
    if (!isNum(e.km) || e.km < 0 || e.km > 2000) return "Distanz 0–2000 km";
    if (!ganz(e.hm, 0, 10000)) return "Höhenmeter 0–10000";
    if (e.quelle !== "datei") return "Quelle muss «datei» sein";
    if (e.format !== "fit" && e.format !== "tcx") return "Format fit oder tcx";
    let g_ok = false;
    try { g_ok = typeof e.geaendert === "string" && Number.isFinite(Date.parse(e.geaendert)); } catch (x) { g_ok = false; }
    if (!g_ok) return "ohne Zeitpunkt der Änderung";
    if ("indoor" in e && e.indoor !== true) return "indoor nur ja";
    if ("hr" in e && !ganz(e.hr, 30, 230)) return "Puls 30–230";
    if ("watt" in e && !ganz(e.watt, 0, 2500)) return "Leistung 0–2500 W";
    if ("np" in e && !ganz(e.np, 0, 2500)) return "NP 0–2500 W";
    return null;
  };
  /** Gibt es dieselbe Einheit schon (gleicher Tag, gleiche Sportart, Start ±3 min, oder gleiche Kennung)? → Eintrag oder null. */
  AIMP.vorhanden = function (liste, e) {
    const min = (s) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || "")); return m ? +m[1] * 60 + +m[2] : null; };
    const a = min(e.start);
    return (liste || []).find((x) => x && (x.id === e.id || (x.date === e.date && x.sport === e.sport && min(x.start) != null && a != null && Math.abs(min(x.start) - a) <= 3))) || null;
  };
  /** Dauer als h:mm:ss bzw. m:ss. */
  AIMP.dauerText = function (s) { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${p2(m)}:${p2(x)}` : `${m}:${p2(x)}`; };
  AIMP.datumText = (d) => d.slice(8, 10) + "." + d.slice(5, 7) + "." + d.slice(0, 4);

  /* ======================= Browser: Datei wählen, Vorschau, Speichern ======================= */
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /** «Aktivität aus Datei importieren»: Dateiauswahl öffnen (im Tipp-Ereignis aufrufen). opt.zurueck: Rückweg für ‹. */
  AIMP.waehlen = function (opt) {
    opt = opt || {};
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".fit,.tcx,application/octet-stream,text/xml,application/xml"; inp.hidden = true; inp.setAttribute("data-aimp-datei", "");
    document.body.appendChild(inp);
    inp.addEventListener("change", async () => {
      const f = inp.files && inp.files[0];
      inp.remove();
      if (!f) return;
      let z, fehler = null;
      try { z = await AIMP.lesen(f); } catch (err) { fehler = err && err.message ? err.message : "Datei nicht lesbar."; }
      AIMP.vorschau(z, { name: f.name, fehler, zurueck: opt.zurueck });
    });
    inp.click();
  };
  /** Datei → Zusammenfassung (FIT über FK.parseFit, TCX als Text). */
  AIMP.lesen = async function (f) {
    if (f.size > 40 * 1024 * 1024) throw new Error("Die Datei ist zu gross (über 40 MB).");
    const name = String(f.name || "").toLowerCase();
    if (name.endsWith(".tcx")) return AIMP.ausTcx(await f.text());
    if (name.endsWith(".fit")) {
      const FK = window.FK;
      if (!FK || !FK.parseFit) throw new Error("FIT-Leser nicht geladen.");
      return AIMP.ausFit(FK.parseFit(await f.arrayBuffer()));
    }
    throw new Error("Nur .fit und .tcx werden gelesen.");
  };
  AIMP.vorschau = function (z, opt) {
    opt = opt || {};
    const W = window.V6, ic = (k, w) => (W && W.icon ? W.icon(k, w) : "");
    const blatt = (html) => window.V59.blatt("datei-import", html);
    const fuss = `<div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${ic("zurueck", 22)}</button></div>`;
    const kopf = `<div class="blatt-titel">${ic("plus", 34)}<h2 id="v59-ov-h" tabindex="-1">Aktivität importieren</h2><p class="v73-sub">${esc(opt.name || "")}</p></div>`;
    const zurueck = (ov) => { const b = ov.querySelector("[data-x]"); if (b && opt.zurueck) b.addEventListener("click", () => setTimeout(opt.zurueck, 0)); };
    if (opt.fehler || !z) { const ov = blatt(`${kopf}<p class="ai-hinweis ai-fehler" role="alert">${esc(opt.fehler || "Datei nicht lesbar.")}</p>${fuss}`); zurueck(ov); return; }
    const I = window.V5UI && window.V5UI.Inbox, D = (window.V5UI && window.V5UI.C && window.V5UI.C.D) || {};
    const S = { sport: z.sport, name: "" };
    const e0 = () => AIMP.eintrag(z, S);
    const zeigen = () => {
      const e = e0(), fehl = AIMP.pruefen(e), da = AIMP.vorhanden(D.activities, e), lokal = AIMP.vorhanden(I && I.data && I.data.datei_aktivitaet, e);
      const zeilen = [["Datum", AIMP.datumText(z.date)], ["Start", z.start + " Uhr"], ["Dauer", AIMP.dauerText(z.dur)], ["Distanz", z.km ? z.km.toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\./g, ",") + " km" : "–"],
        ["Höhenmeter", z.hm ? z.hm + " m" : "–"], ["Ø Puls", z.hr ? z.hr + " bpm" : "–"], ["Ø Leistung", z.watt ? z.watt + " W" : "–"]];
      const hinweis = fehl ? `<p class="ai-hinweis ai-fehler" role="alert">Nicht importierbar: ${esc(fehl)}.</p>`
        : da ? `<p class="ai-hinweis" role="status" data-aimp-doppelt>Diese Einheit ist schon da (${esc(da.name || da.typ || "Aktivität")}). Sie wird nicht doppelt gezählt.</p>`
        : lokal ? `<p class="ai-hinweis" role="status" data-aimp-wartet>Diese Datei wartet schon auf das nächste Update.</p>`
        : `<p class="ai-hinweis" role="status">Die Einheit kommt mit dem nächsten Update in deine Daten (Training Load, Form).</p>`;
      const ok = !fehl && !da && !lokal && !!I;
      const ov = blatt(`${kopf}
        <div class="ai-sport" role="group" aria-label="Sportart">${AIMP.SPORTEN.map((s) => `<button type="button" data-aimp-sport="${s}" aria-pressed="${s === S.sport}">${esc(AIMP.LABEL[s])}</button>`).join("")}</div>
        <label class="ai-name"><span>Name</span><input type="text" maxlength="80" data-aimp-name value="${esc(S.name)}" placeholder="${esc(e.name)}"></label>
        <div class="ai-karte"><ul class="ai-liste">${zeilen.map(([k, v]) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`).join("")}</ul></div>
        ${hinweis}
        <div class="blatt-fuss"><button type="button" class="btn-zurueck" data-x aria-label="Zurück">${ic("zurueck", 22)}</button>
          <button type="button" class="btn primary gross" data-aimp-ok${ok ? "" : " disabled"}>Importieren</button></div>`);
      zurueck(ov);
      ov.querySelectorAll("[data-aimp-sport]").forEach((b) => (b.onclick = () => { S.sport = b.dataset.aimpSport; S.name = (ov.querySelector("[data-aimp-name]") || {}).value || ""; zeigen(); }));
      const ok_b = ov.querySelector("[data-aimp-ok]");
      if (ok_b) ok_b.onclick = async () => {
        S.name = (ov.querySelector("[data-aimp-name]") || {}).value || "";
        const e2 = e0();
        if (AIMP.pruefen(e2)) return;
        await I.upsert("datei_aktivitaet", e2);
        const ov2 = blatt(`${kopf.replace("Aktivität importieren", "Importiert")}<p class="ai-hinweis" role="status" data-aimp-fertig>${ic("haken", 18)} ${esc(e2.name)} liegt im Eingang und kommt mit dem nächsten Update in deine Daten.</p>${fuss}`);
        zurueck(ov2);
      };
    };
    zeigen();
  };
  return AIMP;
});
