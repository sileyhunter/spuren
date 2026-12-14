/* Ironman Notebook V9.99.82 – Weltweite Ortssuche (welt-suche-1.0).
 * Die Schweizer Suche (swisstopo) bleibt unverändert. Ausserhalb der Schweiz gibt es unter den Treffern den Knopf «Weltweit suchen»:
 * erst nach einmaliger Zustimmung und nur auf Tippen (nie beim Tippen im Feld) geht der Suchtext an Nominatim (nominatim.openstreetmap.org,
 * OpenStreetMap Foundation; Daten © OpenStreetMap-Mitwirkende, ODbL). Ausser dem Suchtext und der Adresse des Geräts geht nichts hinaus.
 * Regeln des Dienstes (operations.osmfoundation.org/policies/nominatim): höchstens eine Anfrage pro Sekunde für die ganze Seite,
 * keine Suche beim Tippen, Ergebnisse zwischenspeichern, Quelle nennen. Das Modul sorgt für alle vier (Wartezeit, Zwischenspeicher, Quellenzeile, nur Knopf).
 * Reiner Teil (läuft auch in Node, tests/test_v99982.cjs): Adresse, Ergebnisse, Zustimmung, Suche mit Wartezeit. Die Liste im Dokument: `WSUCHE.zeile`. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(root);
  else root.WSUCHE = factory(root);
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  const W = {
    VERSION: "welt-suche-1.0",
    URL: "https://nominatim.openstreetmap.org/search",
    RICHTLINIE: "https://operations.osmfoundation.org/policies/nominatim/",
    KEY: "sf.weltsuche",        // gespeichert wird nur {ja, am} auf diesem Gerät
    ABSTAND_MS: 1100,           // mehr als eine Sekunde zwischen zwei Anfragen
    CACHE_MAX: 30,
    TEXT_MAX: 80,
    LIMIT: 8,
  };
  const isNum = (x) => typeof x === "number" && isFinite(x);

  /** Suchtext bereinigt: Leerraum zusammengefasst, höchstens TEXT_MAX Zeichen. */
  W.norm = (t) => String(t == null ? "" : t).replace(/\s+/g, " ").trim().slice(0, W.TEXT_MAX);

  /** Adresse der Anfrage. Gesendet wird nur der Text (kein Standort, keine Kennung). */
  W.url = (text) => `${W.URL}?format=jsonv2&addressdetails=1&limit=${W.LIMIT}&accept-language=de,en&q=${encodeURIComponent(W.norm(text))}`;

  /** Antwort von Nominatim (jsonv2) → [{label, detail, origin:"osm", lon, lat}]. «Name (Ort, Land)» statt der langen Adresse. */
  W.ergebnisse = function (json) {
    const out = [], gesehen = new Set();
    for (const r of Array.isArray(json) ? json : []) {
      const lat = parseFloat(r && r.lat), lon = parseFloat(r && r.lon);
      if (!isNum(lat) || !isNum(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      const a = r.address && typeof r.address === "object" ? r.address : {};
      const teile = String(r.display_name || "").split(",").map((s) => s.trim()).filter(Boolean);
      const name = String(r.name || teile[0] || "").replace(/\s+/g, " ").trim();
      if (!name) continue;
      const ort = String(a.city || a.town || a.village || a.hamlet || a.municipality || a.county || a.state || "").trim();
      const land = String(a.country || (teile.length > 1 ? teile[teile.length - 1] : "")).trim();
      const zusatz = [ort && ort !== name ? ort : "", land && land !== name ? land : ""].filter(Boolean);
      const label = (name + (zusatz.length ? ` (${zusatz.join(", ")})` : "")).slice(0, 120);
      const k = label + "|" + lat.toFixed(3) + "|" + lon.toFixed(3);
      if (gesehen.has(k)) continue;
      gesehen.add(k);
      out.push({ label, detail: String(r.type || ""), origin: "osm", lon: +lon.toFixed(6), lat: +lat.toFixed(6) });
    }
    return out;
  };

  /* ---------- Zustimmung (nur auf diesem Gerät) ---------- */
  W.zugestimmt = (st) => { try { const v = st && st.get(W.KEY, null); return !!(v && v.ja === true); } catch (e) { return false; } };
  W.zustimmen = (st, iso) => st.set(W.KEY, { ja: true, am: iso || new Date().toISOString() });
  W.widerrufen = (st, iso) => st.set(W.KEY, { ja: false, am: iso || new Date().toISOString() });

  /* ---------- Suche mit Wartezeit und Zwischenspeicher (für die ganze Seite gemeinsam) ---------- */
  const zustand = { letzter: -Infinity, kette: Promise.resolve(), cache: new Map() };
  W.zuruecksetzen = () => { zustand.letzter = -Infinity; zustand.kette = Promise.resolve(); zustand.cache.clear(); };
  W.cacheGroesse = () => zustand.cache.size;
  /** opt: {fetch, jetzt, warte} nur für Tests. Wirft bei HTTP-Fehler einen Error mit `status`; Fehler werden nicht zwischengespeichert. */
  W.suche = function (text, opt) {
    const o = opt || {}, q = W.norm(text);
    if (q.length < 2) return Promise.resolve([]);
    const key = q.toLowerCase();
    if (zustand.cache.has(key)) {
      const v = zustand.cache.get(key); zustand.cache.delete(key); zustand.cache.set(key, v);
      return Promise.resolve(v.map((x) => Object.assign({}, x)));
    }
    const f = o.fetch || (typeof root.fetch === "function" ? root.fetch.bind(root) : null);
    if (!f) return Promise.reject(new Error("kein Netz"));
    const jetzt = o.jetzt || Date.now, warte = o.warte || ((ms) => new Promise((r) => setTimeout(r, ms)));
    const lauf = zustand.kette.then(async () => {
      if (zustand.cache.has(key)) return zustand.cache.get(key).map((x) => Object.assign({}, x));     // inzwischen von einer anderen Anfrage geholt
      const w = zustand.letzter + W.ABSTAND_MS - jetzt();
      if (w > 0) await warte(w);
      zustand.letzter = jetzt();
      const r = await f(W.url(q));
      if (!r.ok) { const e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
      const res = W.ergebnisse(await r.json());
      zustand.cache.set(key, res);
      while (zustand.cache.size > W.CACHE_MAX) zustand.cache.delete(zustand.cache.keys().next().value);
      return res.map((x) => Object.assign({}, x));
    });
    zustand.kette = lauf.catch(() => null);
    return lauf;
  };
  W.fehlerText = (e) => (e && (e.status === 429 || e.status === 403)
    ? "Der Dienst bremst gerade (zu viele Anfragen). Bitte in einer Minute noch einmal."
    : "Die weltweite Suche ist im Moment nicht erreichbar.");

  /* ---------- Liste im Dokument ---------- */
  /** Hängt an die Trefferliste `ul` die Zeile «Weltweit suchen: «text»» (nur wenn `text` mindestens 2 Zeichen hat).
   *  Alle weiteren Schritte (Zustimmung, Suche, Treffer) bleiben innerhalb dieser einen Zeile; wird die Liste neu aufgebaut, verschwindet die Zeile,
   *  und eine späte Antwort wird verworfen.
   *  o: {esc, store, onWahl(treffer), knopf (Klasse der Treffer-Knöpfe), suche (nur Tests)}. */
  W.zeile = function (ul, text, o) {
    const q = W.norm(text), esc = o.esc || ((s) => String(s));
    if (!ul || q.length < 2 || typeof document === "undefined") return null;
    const li = document.createElement("li");
    li.className = "welt-zeile";
    ul.appendChild(li);
    const aktiv = () => li.isConnected;
    /* Ein Tipp ersetzt hier den eigenen Knopf: ohne stopPropagation hielte die Seite den Tipp für einen ausserhalb der Liste (Ziel nicht mehr im Dokument) und schlösse die Liste. */
    const klick = (el, fn) => { el.onclick = (e) => { if (e && e.stopPropagation) e.stopPropagation(); fn(); }; };
    const knopf = () => {
      li.innerHTML = `<button type="button" class="welt-knopf" data-welt>Weltweit suchen: «${esc(q)}»</button>`;
      klick(li.querySelector("[data-welt]"), start);
    };
    const frage = () => {
      li.innerHTML = `<div class="welt-box"><b>Weltweit suchen (OpenStreetMap)</b>
        <p class="hint">Dein Suchtext und die Adresse deines Geräts gehen an den Dienst Nominatim (OpenStreetMap Foundation). Das passiert nur, wenn du hier tippst. Aus deinen Trainingsdaten geht nichts hinaus. <a href="${W.RICHTLINIE}" target="_blank" rel="noopener">Nutzungsregeln</a></p>
        <div class="row"><button type="button" class="btn primary" data-welt-ja>Zustimmen und suchen</button><button type="button" class="btn" data-welt-nein>Nein</button></div></div>`;
      klick(li.querySelector("[data-welt-ja]"), () => { W.zustimmen(o.store); zeige(); });
      klick(li.querySelector("[data-welt-nein]"), knopf);
    };
    const start = () => { if (W.zugestimmt(o.store)) zeige(); else frage(); };
    const zeige = async () => {
      li.innerHTML = `<span class="hint"><span class="spin" aria-hidden="true"></span> Weltweit suchen …</span>`;
      let res;
      try { res = await W.suche(q, o.suche); }
      catch (e) { if (aktiv()) { li.innerHTML = `<span class="hint">${esc(W.fehlerText(e))}</span> <button type="button" class="lnk" data-welt-nochmal>Nochmal</button>`; klick(li.querySelector("[data-welt-nochmal]"), start); } return; }
      if (!aktiv()) return;
      li.innerHTML = `<ul class="welt-liste">${res.length
        ? res.map((x, i) => `<li role="option"><button type="button" class="${esc(o.knopf || "")}" data-w="${i}">${esc(x.label)}</button></li>`).join("")
        : `<li class="hint">Weltweit nichts gefunden.</li>`}
        <li class="hint welt-quelle">Orte: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende · <button type="button" class="lnk" data-welt-nein>Zustimmung zurücknehmen</button></li></ul>`;
      li.querySelectorAll("[data-w]").forEach((b) => klick(b, () => o.onWahl(res[+b.dataset.w])));
      klick(li.querySelector("[data-welt-nein]"), () => { W.widerrufen(o.store); knopf(); });
    };
    knopf();
    return li;
  };
  return W;
});
