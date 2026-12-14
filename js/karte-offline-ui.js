/* Ironman Notebook – V9.99.93 karte-offline-1.0: «Gebiet laden» im Ebenen-Blatt (Reiter «Karte», Zeile «Offline-Karte»).
 * Lädt die Kacheln des sichtbaren Ausschnitts (Schweizer Karte und eingeschaltete Schweizer Ebenen, nur swisstopo) in den Cache-Speicher des Geräts
 * «notebook-kacheln». Der Service Worker (sw.js) liefert sie ohne Netz aus. Die Liste der Gebiete steht im Gerät (localStorage, ohne Demo-Vorsatz:
 * der Kachelspeicher gehört Demo und echter Seite gemeinsam). Gesendet wird nur, was jede Kartenansicht auch sendet (Adresse einer Kachel an wmts.geo.admin.ch).
 * Rechnen, Grenzen und Anzeige-Zahlen: js/karte-offline.js (KO). Hier nur Bedienung und Speicher. */
(function () {
  "use strict";
  const KO = window.KOFF;
  if (!KO) return;
  const $ = (id) => document.getElementById(id);
  let C = null;                       // { map(), base(), esc }
  let stufe = KO.STANDARD_STUFE, laufend = null, meldung = "", nameWert = "", frage = null, fragezeit = 0, gebunden = false, spaet = null;
  const eigenEsc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const esc = (s) => (C && C.esc ? C.esc(s) : eigenEsc(s));
  const warte = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const hatSpeicher = () => typeof caches !== "undefined" && !!caches && typeof caches.open === "function";

  function lesen() { try { return KO.gebieteLesen(JSON.parse(localStorage.getItem(KO.KEY) || "[]")); } catch (e) { return []; } }
  function schreiben(l) { try { localStorage.setItem(KO.KEY, JSON.stringify(l)); return true; } catch (e) { return false; } }
  const offen = () => { const d = $("lay-offline"); return !!d && d.open; };

  function ausschnitt() {
    const m = C && C.map && C.map();
    if (!m || typeof m.getBounds !== "function") return null;
    try { const b = m.getBounds(), a = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]; return a.every(Number.isFinite) ? a : null; } catch (e) { return null; }
  }
  function aktiveEbenen() {
    const m = C && C.map && C.map();
    if (!m) return [];
    return KO.ebenenIds().filter((id) => { try { return !!m.getLayer(id) && m.getLayoutProperty(id, "visibility") === "visible"; } catch (e) { return false; } });
  }
  const datum = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || "") ? iso.slice(8, 10) + "." + iso.slice(5, 7) + "." + iso.slice(0, 4) : "");
  const labels = (keys) => keys.map((k) => (KO.quelle(k) || {}).label || k).join(" + ");

  /* ---------- Anzeige ---------- */
  function fortschrittHtml() {
    const l = laufend, p = l.gesamt ? Math.min(100, Math.round((l.fertig / l.gesamt) * 100)) : 0;
    return `<div class="off-fort" role="status" aria-live="polite">
      <b>«${esc(l.name)}» wird geladen</b>
      <div class="off-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}"><i style="width:${p}%"></i></div>
      <span id="off-zahlen">${esc(KO.zahl(l.fertig))} von ${esc(KO.zahl(l.gesamt))} Kacheln · ${esc(KO.bytesText(l.bytes))}</span>
      <span class="hint">Lass die Seite offen und den Bildschirm an, bis es fertig ist.</span>
      <button class="btn" type="button" data-off="abbruch">Abbrechen</button></div>`;
  }
  function planHtml() {
    const bb = ausschnitt(), base = C.base(), erl = KO.erlaubt(base);
    if (!hatSpeicher()) return `<p class="hint off-nein" role="status">Offline-Karten brauchen die gesicherte Verbindung der Seite (https). Hier steht der Speicher des Geräts nicht zur Verfügung.</p>`;
    if (!erl.ok) return `<p class="hint off-nein" role="status">${esc(erl.grund)} Wähle oben eine Schweizer Karte.</p>`;
    if (!bb) return `<p class="hint off-nein" role="status">Der Kartenausschnitt ist noch nicht bekannt.</p>`;
    const qs = KO.quellenFuer(base, aktiveEbenen());
    const plaene = KO.STUFEN.map((s) => ({ s, p: KO.plan(bb, s.id, qs) }));
    const gewaehlt = plaene.find((x) => x.s.id === stufe) || plaene[1];
    const p = gewaehlt.p;
    const chips = plaene.map(({ s, p: q }) => `<button class="chip off-stufe" type="button" data-off-stufe="${s.id}" aria-pressed="${s.id === stufe}">
        <b>${esc(s.label)}</b><small>${q.ok ? esc(KO.mbText(q.mb)) : "zu gross"}</small></button>`).join("");
    const gross = !p.ok && plaene.some((x) => x.p.ok) ? " Mit weniger Detail würde es gehen." : "";
    return `<div class="off-stufen" role="group" aria-label="Detail">${chips}</div>
      <p class="hint off-text">${esc(gewaehlt.s.text)}. Ausschnitt ${esc(KO.kmText(p.breiteKm))} × ${esc(KO.kmText(p.hoeheKm))} km · ${esc(labels(qs.map((q) => q.key)))} · ${esc(KO.zahl(p.kacheln))} Kacheln</p>
      ${p.ok ? "" : `<p class="hint off-nein" role="status">${esc(p.grund)}${esc(gross)}</p>`}
      <input type="text" id="off-name" maxlength="40" placeholder="Name (freiwillig)" value="${esc(nameWert)}" aria-label="Name des Gebiets" autocomplete="off">
      <button class="btn primary off-los" type="button" data-off="laden"${p.ok ? "" : ' aria-disabled="true"'}>Gebiet laden${p.ok ? " · " + esc(KO.mbText(p.mb)) : ""}</button>`;
  }
  function listeHtml() {
    const alle = lesen();
    if (!alle.length) return "";
    const s = KO.summe(alle);
    const zeilen = alle.map((g) => {
      const frag = frage && frage.id === g.id && Date.now() - fragezeit < 5000;
      return `<li class="off-gebiet" data-id="${esc(g.id)}"><div class="off-kopf"><b>${esc(g.name)}</b>
        <small>${esc(labels(g.quellen))} · ${esc(KO.stufe(g.stufe).label)} · ${esc(KO.bytesText(g.bytes))}${g.komplett === false ? " · <em>unvollständig</em>" : ""}${datum(g.am) ? " · " + esc(datum(g.am)) : ""}</small></div>
        <div class="off-akt"><button class="btn" type="button" data-off="zeige" data-id="${esc(g.id)}">Anzeigen</button>${g.komplett === false ? `<button class="btn" type="button" data-off="weiter" data-id="${esc(g.id)}">Fortsetzen</button>` : ""}
        <button class="btn${frag ? " off-gefahr" : ""}" type="button" data-off="weg" data-id="${esc(g.id)}">${frag ? "Wirklich löschen?" : "Löschen"}</button></div></li>`;
    }).join("");
    const alleFrag = frage && frage.id === "*" && Date.now() - fragezeit < 5000;
    return `<div class="lay-h2">Geladene Gebiete</div><ul class="off-liste">${zeilen}</ul>
      <p class="hint off-text">${esc(KO.zahl(alle.length))} ${alle.length === 1 ? "Gebiet" : "Gebiete"} · ${esc(KO.bytesText(s.bytes))} auf diesem Gerät<span id="off-platz"></span></p>
      ${alle.length > 1 ? `<button class="btn${alleFrag ? " off-gefahr" : ""}" type="button" data-off="alles">${alleFrag ? "Wirklich alle löschen?" : "Alle löschen"}</button>` : ""}`;
  }
  function zeichne() {
    const body = $("off-body");
    if (!body || !C) return;
    const a = document.activeElement;
    if (!laufend && a && a.tagName === "INPUT" && body.contains(a)) return;         // nicht unter dem Finger neu aufbauen, solange getippt wird
    body.innerHTML = (meldung ? `<p class="hint off-meld" role="status">${esc(meldung)}</p>` : "")
      + (laufend ? fortschrittHtml() : `<p class="hint off-text">Speichert den sichtbaren Kartenausschnitt auf dem Gerät, damit die Schweizer Karte auch ohne Netz da ist (Quelle: swisstopo).</p>` + planHtml())
      + (laufend ? "" : listeHtml());
    platzZeile();
  }
  function zeigeFortschritt() {
    const l = laufend; if (!l) return;
    const z = $("off-zahlen"), b = document.querySelector("#off-body .off-bar"), i = b && b.firstElementChild;
    const p = l.gesamt ? Math.min(100, Math.round((l.fertig / l.gesamt) * 100)) : 0;
    if (z) z.textContent = `${KO.zahl(l.fertig)} von ${KO.zahl(l.gesamt)} Kacheln · ${KO.bytesText(l.bytes)}`;
    if (i) i.style.width = p + "%";
    if (b) b.setAttribute("aria-valuenow", String(p));
  }
  function platzZeile() {
    const el = $("off-platz");
    if (!el || !navigator.storage || !navigator.storage.estimate) return;
    navigator.storage.estimate().then((e) => { const z = $("off-platz"); if (z && e && e.quota) z.textContent = ` · Gerätespeicher: ${KO.bytesText(e.usage || 0)} von ${KO.bytesText(e.quota)} belegt`; }).catch(() => null);
  }
  const entprellt = () => { clearTimeout(spaet); spaet = setTimeout(() => { if (offen() && !laufend) zeichne(); }, 200); };

  /* ---------- Laden ---------- */
  async function laden(g, fortsetzen) {
    if (laufend) return;
    if (!hatSpeicher()) return;
    const qs = g.quellen.map((k) => Object.assign({ key: k }, KO.quelle(k))), st = KO.stufe(g.stufe);
    const l = laufend = { abbruch: new AbortController(), gesamt: 0, fertig: 0, neu: 0, bytes: 0, fehlt: 0, fehler: 0, name: g.name, grund: "" };
    meldung = ""; frage = null;
    let sperre = null;
    try { if (navigator.wakeLock && navigator.wakeLock.request) sperre = await navigator.wakeLock.request("screen"); } catch (e) { sperre = null; }
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => null); } catch (e) { /* ohne dauerhaften Speicher weiter */ }
    const urls = [];
    for (const q of qs) for (const [z, x, y] of KO.liste(g.bbox, KO.Z_MIN, st.z2)) urls.push(KO.url(q, z, x, y));
    l.gesamt = urls.length;
    zeichne();
    let cache = null;
    try { cache = await caches.open(KO.CACHE); } catch (e) { l.grund = "speicher"; }
    let naechste = 0, folge = 0;
    const arbeiter = async () => {
      while (cache && !l.abbruch.signal.aborted && !l.grund) {
        const k = naechste++; if (k >= urls.length) return;
        const u = urls[k];
        let ok = false;
        for (let versuch = 0; versuch < 2 && !ok && !l.abbruch.signal.aborted; versuch++) {
          try {
            const da = await cache.match(u);
            if (da) { l.bytes += Number(da.headers.get("content-length")) || 0; ok = true; break; }
            const r = await fetch(u, { signal: l.abbruch.signal, credentials: "omit" });
            if (r.status === 404 || r.status === 204) { l.fehlt++; ok = true; break; }              // ausserhalb dessen, was swisstopo kachelt: keine Kachel, kein Fehler
            if (!r.ok) throw new Error("HTTP " + r.status);
            const buf = await r.arrayBuffer();
            await cache.put(u, new Response(buf, { status: 200, headers: { "content-type": r.headers.get("content-type") || "image/jpeg", "content-length": String(buf.byteLength) } }));
            l.bytes += buf.byteLength; l.neu++; ok = true;
          } catch (e) {
            if (l.abbruch.signal.aborted) return;
            if (e && e.name === "QuotaExceededError") { l.grund = "speicher"; return; }
            await warte(400);
          }
        }
        if (ok) folge = 0; else { l.fehler++; if (++folge >= 6) l.grund = "verbindung"; }
        l.fertig++;
        zeigeFortschritt();
      }
    };
    await Promise.all(Array.from({ length: KO.PARALLEL }, arbeiter));
    const vorhanden = l.fertig - l.fehler - l.fehlt;
    const abgebrochen = l.abbruch.signal.aborted;
    const komplett = !abgebrochen && !l.grund && l.fehler === 0 && l.fertig === urls.length;
    if (vorhanden > 0 || fortsetzen) {
      const rec = KO.gebietNeu(Object.assign({}, g, { kacheln: urls.length, bytes: l.bytes, am: g.am || new Date().toISOString() }));
      rec.komplett = komplett;
      schreiben(KO.gebietEintragen(lesen(), rec) || lesen());
    }
    if (komplett) meldung = `«${l.name}» ist geladen: ${KO.zahl(vorhanden)} Kacheln, ${KO.bytesText(l.bytes)}. Die Karte funktioniert hier jetzt auch ohne Netz.`;
    else if (abgebrochen) meldung = `Abgebrochen. ${KO.zahl(vorhanden)} von ${KO.zahl(urls.length)} Kacheln sind gespeichert; «Fortsetzen» lädt den Rest.`;
    else if (l.grund === "speicher") meldung = "Der Speicher des Geräts ist voll. Lösche ein Gebiet oder wähle weniger Detail.";
    else meldung = vorhanden > 0 ? `Die Verbindung ist abgebrochen. ${KO.zahl(vorhanden)} von ${KO.zahl(urls.length)} Kacheln sind gespeichert; «Fortsetzen» lädt den Rest.` : "Es sind keine Kacheln angekommen. Prüfe die Verbindung und versuche es noch einmal.";
    laufend = null;
    try { if (sperre && sperre.release) await sperre.release(); } catch (e) { /* schon freigegeben */ }
    zeichne();
  }
  function neuesGebiet() {
    const bb = ausschnitt(), qs = KO.quellenFuer(C.base(), aktiveEbenen());
    const p = bb ? KO.plan(bb, stufe, qs) : null;
    if (!p || !p.ok) return null;
    if (lesen().length >= KO.MAX_GEBIETE) { meldung = `Es sind schon ${KO.MAX_GEBIETE} Gebiete gespeichert. Lösche zuerst eines.`; return null; }
    const am = new Date().toISOString();
    const el = $("off-name"), roh = el ? el.value : nameWert;
    return { id: "g" + Date.now().toString(36), name: KO.name(roh, am), bbox: bb, stufe, quellen: qs.map((q) => q.key), am };
  }
  async function loeschen(id) {
    const alle = lesen();
    const urls = KO.verwaist(alle, id);
    try {
      const cache = await caches.open(KO.CACHE);
      for (let i = 0; i < urls.length; i += 50) await Promise.all(urls.slice(i, i + 50).map((u) => cache.delete(u)));
      if (alle.length <= 1) await caches.delete(KO.CACHE);
    } catch (e) { /* Speicher schon weg: Liste trotzdem bereinigen */ }
    schreiben(alle.filter((g) => g.id !== id));
  }
  async function allesLoeschen() { try { await caches.delete(KO.CACHE); } catch (e) { /* schon weg */ } schreiben([]); }
  /* Hat das Gerät den Speicher geleert (zu wenig Platz, lange nicht benutzt), stimmt die Liste nicht mehr */
  async function pruefeSpeicher() {
    if (!hatSpeicher() || !lesen().length) return;
    try { if (!(await caches.has(KO.CACHE))) { schreiben([]); meldung = "Das Gerät hat die gespeicherten Karten gelöscht (wenig Platz oder lange nicht benutzt). Lade das Gebiet neu."; } } catch (e) { /* nicht prüfbar */ }
  }

  /* ---------- Bedienung ---------- */
  async function klick(e) {
    const b = e.target.closest("[data-off], [data-off-stufe]");
    if (!b || !$("off-body").contains(b)) return;
    if (b.dataset.offStufe) { stufe = b.dataset.offStufe; meldung = ""; zeichne(); return; }
    const a = b.dataset.off, id = b.dataset.id;
    if (a === "abbruch") { if (laufend) laufend.abbruch.abort(); return; }
    if (laufend) return;
    if (a === "laden") {
      if (b.getAttribute("aria-disabled") === "true") return;
      const el = $("off-name"); if (el) nameWert = el.value;
      const g = neuesGebiet(); if (!g) { zeichne(); return; }
      nameWert = ""; await laden(g, false); return;
    }
    if (a === "weiter") { const g = lesen().find((x) => x.id === id); if (g) await laden(g, true); return; }
    if (a === "zeige") {
      const g = lesen().find((x) => x.id === id), m = C.map();
      if (g && m && m.fitBounds) m.fitBounds([[g.bbox[0], g.bbox[1]], [g.bbox[2], g.bbox[3]]], { padding: 24 });
      return;
    }
    if (a === "weg" || a === "alles") {
      const ziel = a === "alles" ? "*" : id;
      if (frage && frage.id === ziel && Date.now() - fragezeit < 5000) { frage = null; meldung = ""; if (a === "alles") await allesLoeschen(); else await loeschen(id); meldung = a === "alles" ? "Alle Gebiete sind gelöscht." : "Gebiet gelöscht."; }
      else { frage = { id: ziel }; fragezeit = Date.now(); setTimeout(() => { if (!laufend && offen()) zeichne(); }, 5100); }
      zeichne();
    }
  }
  function binden() {
    const m = C.map();
    if (m && !gebunden && typeof m.on === "function") { m.on("moveend", entprellt); gebunden = true; }
  }
  function init(opt) {
    C = opt;
    const d = $("lay-offline"), body = $("off-body"), layers = $("layers");
    if (!d || !body) return;
    body.addEventListener("click", klick);
    body.addEventListener("input", (e) => { if (e.target && e.target.id === "off-name") nameWert = e.target.value; });
    d.addEventListener("toggle", async () => { if (d.open) { binden(); await pruefeSpeicher(); zeichne(); } });
    if (layers) layers.addEventListener("click", (e) => { if (!e.target.closest("#lay-offline")) entprellt(); });
  }
  window.KOFFUI = { init, zeichne, stand: () => ({ stufe, laufend: !!laufend, meldung, gebiete: lesen() }), laden, loeschen, lesen };
})();
