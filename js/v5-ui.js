/* Spuren & Formkurve – Oberfläche V5: Laktat & Zonen, Bereitschaft, Eingaben auf dem Gerät.
   Rechnet nichts selbst, was in js/formkurve.js steht. Alle Eingaben bleiben verschlüsselt auf dem Gerät,
   bis sie als Datei exportiert und eingespielt werden (Claude: tools/eingaben.mjs + merge_daily.py). */
(function () {
  "use strict";
  const V = (window.V5UI = window.V5UI || {});
  let C = null;
  const $ = (id) => document.getElementById(id);
  const FK = () => window.FK;
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const num = (v, d = 0) => { if (v == null || !isFinite(v)) return "–"; const s = Number(v).toLocaleString("de-CH", { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/\./g, ",").replace(/^[-−]/, "−"); return /^−0(,0+)?$/.test(s) ? s.slice(1) : s; };   // V9.99.50 zahlenformat-1.0: Komma, typografisches Minus
  const isoToday = () => C.iso(C.today);
  const dch = (s) => (s ? C.dateCH(s) : "–");
  V.esc = esc; V.num = num; V.$ = $;
  const PROV = { messung: "Messung", fit: "FIT-abgeleitet", wetter: "Wettermodell", berechnet: "berechnet", plan: "Nutzerplan", abgeleitet: "abgeleitet", ungeprueft: "ungeprüft", manuell: "manuell", zonen: "aus deinen Zonen", garmin: "Garmin", notiz: "Garmin-Notiz" };
  V.prov = (k, title) => `<span class="prov prov-${k}" title="${esc(title || "Herkunft")}">${PROV[k] || k}</span>`;
  // Einheitliche Status-Pillen (V5.5): nie alarmistisch, «unbekannt» und «nicht beurteilbar» neutral
  const BADGE = { "vorläufig": "warn", "nicht bestimmbar": "muted", "bestätigt": "ok", "vorschau": "next", "bestimmbar": "ok", "entwurf": "next", "aktiv": "ok", "bereit": "ok", "normal": "info", "vorsichtig": "warn",
    "nicht beurteilbar": "muted", "unbekannt": "muted", "niedrige Qualität": "muted", "FIT-abgeleitet": "info", "verbessert": "ok", "stabil": "info", "unklar": "muted", "verschlechtert": "warn",
    "vorschlag": "next", "auswählen": "next", "getrennt": "muted", "nicht validiert": "warn", "geschätzt": "warn", "explorativ": "muted",
    "offen": "next", "verbessern": "warn", "manueller Videovergleich": "info", "extern analysiert": "info", "nicht protokolliert": "muted", "gesendet": "info", "geplant": "info",
    "steigt": "warn", "gleich": "ok", "sinkt": "info", "nicht vergleichbar": "muted" };
  V.badge = (s, extra) => `<span class="badge ${BADGE[s] || ""}">${esc(s)}${extra ? " · " + esc(extra) : ""}</span>`;
  const TEST_COLORS = ["#148a7e", "#7a68d8", "#d9694a", "#3a7bd5", "#8a9a2b"];
  const SINGLE_COLOR = "#e08a3c";

  /* ======================= Eingaben auf dem Gerät (verschlüsselt) ======================= */
  const Inbox = (V.Inbox = {
    data: null, vault: null, persistent: false,
    key() { return (C && C.IS_DEMO ? "demo." : "") + "sf.v5.eingaben"; },
    empty() { return { v: 1, fueling: [], befinden: [], test_entwuerfe: [], koppel: [], langfahrt: [], laktat_bestaetigt: [], archiv: [], coach: [], fueling_produkte: null, notizen: {},
      pb: [], css: [], fehler: [], rpe: [], intervalle: [], laktat_punkte: [], saison: [],
      trainingsrouten: [], startorte: null,   // V5.7: gewählte Trainingsrouten; Startorte als ganze Liste (null = keine lokale Änderung)
      routen: [], routen_entfernt: [], rennen: [], rennen_entfernt: [], laktat_punkte_bestaetigt: [],   // V5.9.3: gespeicherte Routen auf alle Geräte, Laktat aus dem Explorer bestätigt
      zonen: [],                                                      // V6.2.2: bestätigte Zonenprofile (zonenvorschlag-1.0) → zonen_add
      garmin_verlauf: null,                                           // V6.2.3: Garmin-Datenexport (Datei aus dem Chat) → garmin_verlauf
      modell: [],                                                     // V6.4: gewähltes Trainingsmodell (modell-1.0) → modell_add → plan_modell
      planwahl: [],                                                   // V6.5: Wahl je Tag Enduco / Vorschlag (planwahl-1.0) → planwahl_add → plan_wahl
      planwoche: [],                                                  // V6.6: Mein Plan je Woche (eigenplan-1.0) → planwoche_add → plan_woche
      verfuegbarkeit: [],                                             // V7.2: Verfügbarkeit je Tag oder Wochentag (verfuegbarkeit-1.0) → plan_verfuegbarkeit
      garmin_senden: [],                                              // V6.6: Auftrag «An Garmin senden» je Tag (garmin-senden-1.0) → garmin_auftraege
      strecke_senden: [],                                             // V9.14.0: Auftrag «Strecke an Garmin senden» (strecken-senden-1.0, Routen 7.2) → strecken_auftraege
      ampel: [],                                                      // V7.4: Entscheid der Ampel je Tag, «Trotzdem wie geplant» (ampel-plan-1.0) → ampel_anpassung
      planeinstellung: [],                                            // V7.5: Planeinstellungen je Gruppe (planeinstellungen-1.0) → plan_einstellungen
      aktivitaet: [],                                                 // V7.7: Aktivität draussen je Tag (aktivitaet-plan-1.0) → plan_aktivitaeten
      verpflegung: [],                                                // V8.1.1: Verpflegung je Einheit angepasst (verpflegung-1.0) → verpflegung_add → plan_verpflegung
      tagescoach: [],                                                 // V8.3: Entscheid zu einem Vorschlag des Tagescoaches (tagescoach-1.0) → tagescoach_add → coach_entscheide
      datei_aktivitaet: [],                                           // V9.99.94: Aktivität aus .fit/.tcx (datei-import-1.0) → datei_aktivitaet_add → activities
      eg: { gesendet: {}, dateien: [] } }; },                          // V5.9.3 eingang-1.0: was schon direkt gesendet ist (js/eingang.js)
    async ensureVault() {
      if (this.vault) return this.vault;
      if (window.SPUREN_VAULT) { this.vault = window.SPUREN_VAULT; this.persistent = true; return this.vault; }
      let raw = null;                                    // ohne Passwort (Testaufbau): Schlüssel nur für diese Sitzung
      try { const s = sessionStorage.getItem("sf.v5.tmpkey"); if (s) raw = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); } catch (e) {}
      if (!raw) { raw = crypto.getRandomValues(new Uint8Array(32)); try { sessionStorage.setItem("sf.v5.tmpkey", btoa(String.fromCharCode(...raw))); } catch (e) {} }
      this.vault = await V.makeVault(raw);
      return this.vault;
    },
    async load() {
      this.data = this.empty();
      try {
        await this.ensureVault();
        const s = localStorage.getItem(this.key());
        if (s) this.data = Object.assign(this.empty(), await this.vault.open(s));
      } catch (e) { this.loadError = "Gespeicherte Eingaben konnten nicht geöffnet werden (anderes Passwort?)."; }
      this.dropSynced();
    },
    async save(opt) {
      try { await this.ensureVault(); localStorage.setItem(this.key(), await this.vault.seal(this.data)); this.savedAt = new Date(); this.saveError = null; }
      catch (e) { this.saveError = "Nicht gespeichert: Speicher auf diesem Gerät nicht verfügbar."; }
      V.syncBar();
      if (!(opt && opt.still) && window.EG && window.EG.geaendert) window.EG.geaendert();   // V5.9.3: direkt speichern (eingang/)
    },
    /** Eingaben, die schon in den Daten stehen (gleiche ID, gleicher Inhalt), werden lokal entfernt. */
    dropSynced() {
      const D = C.D, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      const srv = (k, idf) => new Map((D[k] || []).map((e) => [idf(e), e]));
      const pairs = [["fueling", "fueling", (e) => e.id], ["befinden", "befinden", (e) => e.date], ["test_entwuerfe", "test_entwuerfe", (e) => e.id], ["langfahrt", "langfahrt_plaene", (e) => e.id], ["koppel", "koppel", (e) => e.bike + "|" + e.run],
        ["pb", "pb_offiziell", (e) => e.id], ["css", "css_tests", (e) => e.id], ["fehler", "fehlerboard", (e) => e.id],
        ["rpe", "rpe", (e) => e.id], ["intervalle", "intervall_korr", (e) => e.id], ["laktat_punkte", "laktat_punkte", (e) => e.id], ["saison", "saison_plan", (e) => e.id],
        ["trainingsrouten", "trainingsrouten", (e) => e.id], ["routen", "routes", (e) => e.id], ["rennen", "rennen_ergebnisse", (e) => e.id], ["modell", "plan_modell", (e) => e.id], ["planwahl", "plan_wahl", (e) => e.id], ["planwoche", "plan_woche", (e) => e.id],
        ["verfuegbarkeit", "plan_verfuegbarkeit", (e) => e.id], ["aktivitaet", "plan_aktivitaeten", (e) => e.id], ["verpflegung", "plan_verpflegung", (e) => e.id],
        ["tagescoach", "coach_entscheide", (e) => e.id]];
      for (const [loc, key, idf] of pairs) { const m = srv(key, idf); this.data[loc] = (this.data[loc] || []).filter((e) => !(m.has(idf(e)) && same(m.get(idf(e)), stripLocal(e)))); }
      if (Array.isArray(this.data.startorte) && same(this.data.startorte, D.startorte || [])) this.data.startorte = null;
      // V9.99.94 datei-import-1.0: eine importierte Datei gilt aus den Daten, sobald dieselbe Einheit dort steht (gleiche Kennung oder Tag, Sportart, Start ±3 min – auch von Garmin)
      if (window.AIMP && Array.isArray(this.data.datei_aktivitaet)) this.data.datei_aktivitaet = this.data.datei_aktivitaet.filter((e) => !window.AIMP.vorhanden(D.activities, e));
      // V7.5.1 planeinstellungen-1.0: eine Einstellung gilt aus den Daten, sobald dort dieselbe oder eine neuere Fassung steht; ungültige (z. B. «pe-basis»
      // aus V7.5, bis die Regel feststeht) fallen weg, statt liegen zu bleiben
      const peD = new Map((D.plan_einstellungen || []).map((x) => [x.id, x]));
      this.data.planeinstellung = (this.data.planeinstellung || []).filter((e) => !(window.V75 && window.V75.pruefen(e)) && !(peD.has(e.id) && String(peD.get(e.id).geaendert || "") >= String(e.geaendert || "")));
      const conf = new Set((D.lactate || []).map((l) => l.id));
      this.data.laktat_bestaetigt = (this.data.laktat_bestaetigt || []).filter((id) => !conf.has(id));
      const lpOk = new Set((D.laktat_punkte || []).filter((p) => p.status === "übernommen").map((p) => p.id));       // V5.9.3
      this.data.laktat_punkte_bestaetigt = (this.data.laktat_punkte_bestaetigt || []).filter((id) => !lpOk.has(id));
      this.data.laktat_punkte = (this.data.laktat_punkte || []).filter((p) => !lpOk.has(p.id));                       // übernommen: die Daten gelten
      const rIds = new Set((D.routes || []).map((r) => r.id)), ges = (this.data.eg && this.data.eg.gesendet) || {};
      this.data.routen_entfernt = (this.data.routen_entfernt || []).filter((id) => rIds.has(id) || !ges["routen_entfernt|" + id]);   // bleibt, bis gesendet und aus den Daten weg
      const rnIds = new Set((D.rennen_ergebnisse || []).map((r) => r.id));                           // V9.99.6 rennen-erfassen-1.0: gleiche Regel wie bei den Routen
      this.data.rennen_entfernt = (this.data.rennen_entfernt || []).filter((id) => rnIds.has(id) || !ges["rennen_entfernt|" + id]);
      const zIds = new Set((D.zonen || []).map((z) => z.id));                                        // V6.2.2: eingespielte Zonenprofile gelten aus den Daten
      this.data.zonen = (this.data.zonen || []).filter((z) => !zIds.has(z.id));
      // V6.6 garmin-senden-1.0: ein Auftrag gilt aus den Daten, sobald dort dieselbe oder eine neuere Fassung steht (mit Status) oder er abgelehnt wurde
      const gsD = new Map((D.garmin_auftraege || []).map((a) => [a.id, a])), gsAb = new Set((D.garmin_abgelehnt || []).map((a) => a.id + "|" + a.erstellt));
      this.data.garmin_senden = (this.data.garmin_senden || []).filter((e) => { const s = gsD.get(e.id); return !(s && String(s.erstellt || "") >= String(e.erstellt || "")) && !gsAb.has(e.id + "|" + e.erstellt); });
      // V9.14.0 strecken-senden-1.0: ein Strecken-Auftrag gilt aus den Daten, sobald dort dieselbe oder eine neuere Fassung steht oder er abgelehnt wurde
      const ssD = new Map((D.strecken_auftraege || []).map((a) => [a.id, a])), ssAb = new Set((D.strecken_abgelehnt || []).map((a) => a.id + "|" + a.erstellt));
      this.data.strecke_senden = (this.data.strecke_senden || []).filter((e) => { const s = ssD.get(e.id); return !(s && String(s.erstellt || "") >= String(e.erstellt || "")) && !ssAb.has(e.id + "|" + e.erstellt); });
      const gv = this.data.garmin_verlauf;                                                          // V6.2.3: eingespielt → gilt aus den Daten
      if (gv && (D.garmin_export || []).some((x) => x.id === gv.id)) this.data.garmin_verlauf = null;
      // V7.5 (Nachtrag zu V7.4): ein Ampel-Entscheid gilt aus den Daten, sobald er dort nichts mehr ergänzt (V74.zusammen ergibt den Stand der Daten)
      if (window.V74 && window.V74.zusammen) { const aD = new Map((D.ampel_anpassung || []).map((x) => [x.id, x]));
        const gleich = (x, y) => (window.EG && window.EG.stabil ? window.EG.stabil(x) === window.EG.stabil(y) : same(x, y));     // Schlüsselreihenfolge egal
        this.data.ampel = (this.data.ampel || []).filter((e) => { const s = aD.get(e.id); return !(s && gleich(window.V74.zusammen(s, stripLocal(e)), s)); }); }
      if (this.data.eg && window.EG) this.data.eg.gesendet = window.EG.aufraeumen(this.data, this.data.eg.gesendet);
    },
    upsert(list, item, idf) { idf = idf || ((e) => e.id); const L = this.data[list]; const i = L.findIndex((e) => idf(e) === idf(item)); if (i >= 0) L[i] = item; else L.push(item); return this.save(); },
    remove(list, id, idf) { idf = idf || ((e) => e.id); this.data[list] = this.data[list].filter((e) => idf(e) !== id); return this.save(); },
    count() { const d = this.data || {}; return ["fueling", "befinden", "test_entwuerfe", "koppel", "langfahrt", "coach", "pb", "css", "fehler", "rpe", "intervalle", "laktat_punkte", "saison", "trainingsrouten", "routen", "routen_entfernt", "rennen", "rennen_entfernt", "laktat_punkte_bestaetigt", "modell", "planwahl", "planwoche", "verfuegbarkeit", "garmin_senden", "strecke_senden", "ampel", "planeinstellung", "aktivitaet", "verpflegung", "tagescoach", "datei_aktivitaet"].reduce((s, k) => s + (d[k] || []).length, 0) + (d.laktat_bestaetigt || []).length + (d.fueling_produkte ? 1 : 0) + (Array.isArray(d.startorte) ? 1 : 0); },
    async exportFile() {
      await this.ensureVault();
      const out = { format: "spuren-eingaben-1", erstellt: new Date().toISOString(), demo: !!C.IS_DEMO, salt: this.vault.salt || null, iter: this.vault.iter || null,
        verschluesselt: await this.vault.seal(this.data), hinweis: "Mit dem Seitenpasswort verschlüsselt. Im Chat schicken; eingespielt wird mit tools/eingaben.mjs." };
      const name = `spuren-eingaben-${isoToday()}-${String(new Date().getHours()).padStart(2, "0")}${String(new Date().getMinutes()).padStart(2, "0")}.json`;
      await C.shareOrDownload(name, JSON.stringify(out));
    },
    async importFile(file) {
      const j = JSON.parse(await file.text());
      if (j.format !== "spuren-eingaben-1") throw new Error("keine Eingaben-Datei");
      const d = await this.vault.open(j.verschluesselt);
      if (Array.isArray(d.startorte)) {      // V5.7.1: fehlende Startorte ergänzen (gleiche ID oder gleicher Name bleibt wie hier)
        const L = (Array.isArray(this.data.startorte) ? this.data.startorte : (C && C.D && C.D.startorte) || []).slice();
        for (const o of d.startorte) if (o && !L.some((x) => x.id === o.id || x.name === o.name)) L.push(o);
        this.data.startorte = L;
      }
      for (const k of ["fueling", "befinden", "test_entwuerfe", "koppel", "langfahrt", "coach", "pb", "css", "fehler", "rpe", "intervalle", "laktat_punkte", "saison", "trainingsrouten", "routen", "rennen", "modell", "planwahl", "planwoche", "verfuegbarkeit", "garmin_senden", "strecke_senden", "ampel", "planeinstellung", "aktivitaet", "verpflegung", "tagescoach", "datei_aktivitaet"]) for (const e of d[k] || []) { const L = (this.data[k] = this.data[k] || []); const idf = k === "befinden" ? (x) => x.date : k === "koppel" ? (x) => x.bike + "|" + x.run : (x) => x.id; if (!L.some((x) => idf(x) === idf(e))) L.push(e); }
      for (const k of ["laktat_bestaetigt", "laktat_punkte_bestaetigt", "routen_entfernt", "rennen_entfernt"]) for (const id of d[k] || []) if (!(this.data[k] = this.data[k] || []).includes(id)) this.data[k].push(id);
      if (d.fueling_produkte && !this.data.fueling_produkte) this.data.fueling_produkte = d.fueling_produkte;
      await this.save();
    },
  });
  const stripLocal = (e) => { const c = Object.assign({}, e); delete c._lokal; return c; };
  V.makeVault = async function (raw) {
    const k = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
    const b64e = (u) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    const b64d = (s) => { const bin = atob(s), n = bin.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = bin.charCodeAt(i); return u; };     // start-schneller-2.0: Schleife statt Uint8Array.from
    return {
      async seal(obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(obj)))); return b64e(iv) + "." + b64e(ct); },
      /** V5.9.3 eingang-1.0: Eingabe als aufgefüllte EGS1-Datei (js/eingang.js); der Schlüssel verlässt den Tresor nicht. */
      sealEGS1(obj) { return window.EG.schliessen(k, obj); },
      /** Sekundenreihe → gzip-Bytes. SPS1 (V5.6): «SPS1 | IV | Chiffre+Tag». SPS2 (V5.7.1): verschlüsselt sind «Länge (4 Byte) | gzip |
       *  Nullen» – die Datei ist auf eine Zweierpotenz aufgefüllt, damit ihre Grösse die Dauer nur grob verrät (tools/serienlib.mjs). */
      async openBin(u8) {
        const f = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
        if (f !== "SPS1" && f !== "SPS2") throw new Error("Unbekanntes Dateiformat");
        const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u8.subarray(4, 16) }, k, u8.subarray(16)));
        if (f === "SPS1") return pt;
        const n = ((pt[0] << 24) >>> 0) + (pt[1] << 16) + (pt[2] << 8) + pt[3];
        if (n > pt.length - 4) throw new Error("Sekundenreihe beschädigt");
        return pt.subarray(4, 4 + n);
      },
      async open(s) { const [a, b] = String(s).split("."); const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(a) }, k, b64d(b)); return JSON.parse(new TextDecoder().decode(pt)); },
    };
  };
  /** Daten + lokale Eingaben zusammen (lokale gewinnen bei gleicher ID, tragen aber das Kennzeichen _lokal). */
  V.merged = function (srvKey, locKey, idf) {
    idf = idf || ((e) => e.id);
    const m = new Map((C.D[srvKey] || []).map((e) => [idf(e), e]));
    for (const e of (Inbox.data && Inbox.data[locKey]) || []) m.set(idf(e), Object.assign({}, e, { _lokal: true }));
    return [...m.values()];
  };
  V.syncBar = function () {
    const n = Inbox.data ? Inbox.count() : 0;
    const E = window.EG, es = E && Inbox.data && E.status ? E.status() : null;
    const direkt = !!(es && E.aktiv() && E.hatSchluessel());           // V5.9.3 eingang-1.0
    const offen = direkt ? es.offen : n;
    for (const el of document.querySelectorAll("[data-v5-sync]")) {
      const kopf = direkt ? `<b>Direkt speichern: an.</b> ${es.offen ? `<b>${es.offen}</b> Eingabe${es.offen === 1 ? "" : "n"} noch nicht gesendet. ` : ""}${esc(es.text || "")}`
        : n ? `<b>${n}</b> Eingabe${n === 1 ? "" : "n"} nur auf diesem Gerät, verschlüsselt${Inbox.persistent ? "" : " (nur für diese Sitzung)"}.` : "Keine offenen Eingaben auf diesem Gerät.";
      el.innerHTML = `<div class="syncbar${offen ? " pending" : ""}${es && es.zustand === "fehler" ? " fehler" : ""}" role="status">
        <span>${kopf}${Inbox.savedAt ? ` Gespeichert ${Inbox.savedAt.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })}.` : ""}${Inbox.saveError ? ` <b class="down">${esc(Inbox.saveError)}</b>` : ""}${Inbox.loadError ? ` <b class="down">${esc(Inbox.loadError)}</b>` : ""}${!direkt && es && es.zustand === "fehler" ? ` <b class="down">${esc(es.text)}</b>` : ""}</span>
        <span class="row">${direkt && es.offen ? `<button class="btn primary" data-act="senden">Jetzt senden</button>` : ""}${n ? `<button class="btn${direkt ? "" : " primary"}" data-act="export">Exportieren</button>` : ""}<label class="btn">Sicherung laden<input type="file" accept="application/json,.json" data-act="import" hidden></label>${C && !C.IS_DEMO && window.V59 ? `<button class="btn" data-act="einst">Direkt speichern …</button>` : ""}</span>
        <span class="hint">${direkt ? "Eingaben gehen verschlüsselt ins Repository und kommen mit dem nächsten Morgen- oder Nacht-Update in die Daten. Rückweg: Exportieren und im Chat schicken. Die Datei enthält nur diese Eingaben, mit dem Seitenpasswort verschlüsselt (keine Trainingsdaten)." : C && C.IS_DEMO ? "Demo: Eingaben bleiben auf diesem Gerät." : "Exportierte Datei im Chat schicken: ich spiele sie ein. Mit einem GitHub-Schlüssel geht es von selbst («Direkt speichern»). Ohne Netz bleibt alles hier gespeichert. Die Datei enthält nur diese Eingaben, mit dem Seitenpasswort verschlüsselt (keine Trainingsdaten); mit «Sicherung laden» kommt sie auf ein anderes Gerät."}</span></div>`;
      el.querySelector('[data-act="export"]')?.addEventListener("click", () => Inbox.exportFile());
      el.querySelector('[data-act="senden"]')?.addEventListener("click", () => E.senden());
      el.querySelector('[data-act="einst"]')?.addEventListener("click", () => window.V59 && window.V59.einstellungen && window.V59.einstellungen("direkt"));
      el.querySelector('[data-act="import"]')?.addEventListener("change", async (e) => { try { await Inbox.importFile(e.target.files[0]); V.refreshAll(); } catch (err) { alertBox(el, "Datei nicht lesbar: " + err.message); } });
    }
  };
  function alertBox(el, msg) { const p = document.createElement("p"); p.className = "hint down"; p.textContent = msg; el.appendChild(p); setTimeout(() => p.remove(), 6000); }
  V.refreshAll = function () { for (const f of V._refreshers || []) { try { f(); } catch (e) { console.error(e); } } V.syncBar(); };

  V.init = async function (ctx) {
    C = V.C = ctx;
    await Inbox.load();
    if (window.EG) {                                                   // V5.9.3: Eingaben direkt speichern (eingang-1.0)
      window.EG.beiStatus(() => V.syncBar());
      window.EG.starten({ Inbox, vault: () => (!C.IS_DEMO && window.SPUREN_VAULT) || null, demo: !!C.IS_DEMO });
    }
    V.syncBar();
    window.addEventListener("keydown", (e) => { if (e.key === "Escape") closePop(); });
    document.addEventListener("click", (e) => { if (pop && !pop.contains(e.target) && !e.target.closest(".ltm,.ltna")) closePop(); });
  };

  /* ======================= Laktat & Zonen ======================= */
  const LZ = { sport: "rad", sel: null, mode: "aktuell", shown: null, m1: "basis05", m2: "dickhuth" };
  const protName = (p) => ({ "rad-stufen-120-20-5": "Zwift 5 min +20 W", "labor-3min-40": "Labor 3 min +40 W", "lauf-stufen": "Lauf draussen", "rad-check-220-10": "Kurzcheck" }[p] || p);
  const unitOf = (sport) => (sport === "lauf" ? "km/h" : "W");
  const xMeas = (t, p) => (/^labor/.test(t.protokoll) ? p.x : (p.x_fit ?? p.x));
  function stageMeta(t, nr) {
    const st = (C.D.stufen || []).find((s) => s.id === t.aktivitaet);
    const p = t.punkte.find((x) => x.nr === nr);
    if (!st || !p || p.fit_nr == null) return null;
    return (st.stufen || []).find((s) => s.nr === p.fit_nr) || null;
  }
  V.laktat = function () {
    const D = C.D, L = FK().lactateData(D);
    LZ.L = L;
    const pv = (D.laktat_vorschau || []).filter((p) => p.status === "vorschau").length;
    const tests = L.tests.filter((t) => t.sport === LZ.sport);
    if (!LZ.shown || !LZ.shown.some((id) => tests.find((t) => t.id === id))) {
      const last = tests.filter((t) => !/^labor/.test(t.protokoll)).slice(-2).map((t) => t.id);
      LZ.shown = last.length ? last : tests.slice(-1).map((t) => t.id);
    }
    $("lz-head").innerHTML = `<div class="card-head"><div><h2>Laktat &amp; Trainingszonen</h2>
        <div class="sub">Tests vergleichen · Einzelmessungen öffnen · LT1/LT2 nur aus gültigen Stufentests</div></div>
        <div class="seg" role="group" aria-label="Sportart">${["rad", "lauf"].map((s) => `<button aria-pressed="${LZ.sport === s}" data-sp="${s}">${s === "rad" ? "Rad" : "Lauf"}</button>`).join("")}</div></div>
      ${pv ? `<div class="verdict warn">${pv} Laktatdateien sind Vorschau: die Werte stammen aus deinen Tabellen und dem Chat, du hast sie noch nicht bestätigt (Schritt B1). Schwellen und Marker gelten deshalb als <b>vorläufig</b>.</div>` : ""}`;
    $("lz-head").querySelectorAll("[data-sp]").forEach((b) => b.addEventListener("click", () => { LZ.sport = b.dataset.sp; LZ.shown = null; LZ.sel = null; V.laktat(); }));
    drawMain(tests, L.singles.filter((s) => s.sport === LZ.sport));
    drawDetail();
    V.cockpit();
    V.zonenVorschlag();                 // V6.2.2 zonenvorschlag-1.0
    try { if (window.V77UI) window.V77UI.zonenPruefung(); } catch (e) { console.error(e); }   // V7.7 zonenpruefung-hf-1.0
    drawTrend();
    drawMethods();
    V.library();
  };
  function lt(t) { return ((C.D.schwellen && C.D.schwellen.tests) || []).find((x) => x.test === t.id) || null; }
  const ltPlugin = {
    id: "ltMarks",
    afterDatasetsDraw(chart, args, o) {
      const marks = (o && o.marks) || [];
      const { ctx, chartArea: a, scales } = chart;
      ctx.save();
      const belegt = [];   // V6.4.4 (Audit D20): Beschriftungen nicht übereinander und nicht über den Rand
      for (const m of marks) {
        const x0 = scales.x.getPixelForValue(m.lo), x1 = scales.x.getPixelForValue(m.hi);
        ctx.fillStyle = m.color + "22"; ctx.fillRect(Math.min(x0, x1), a.top, Math.max(2, Math.abs(x1 - x0)), a.bottom - a.top);
        ctx.strokeStyle = m.color; ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
        for (const x of [x0, x1]) { ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.stroke(); }
        ctx.setLineDash([]); ctx.fillStyle = m.color; ctx.font = "600 11px " + C.css("--f-body");
        const tw = ctx.measureText(m.label).width, lx = Math.max(a.left + 2, Math.min(Math.min(x0, x1) + 4, a.right - tw - 2));
        let zeile = 0; while (belegt.some((b) => b.z === zeile && lx < b.r + 4 && b.l < lx + tw + 4)) zeile++;
        belegt.push({ z: zeile, l: lx, r: lx + tw });
        ctx.fillText(m.label, lx, a.top + 12 + zeile * 14);
      }
      ctx.restore();
    },
  };
  function drawMain(tests, singlesAll) {
    LZ.filter = LZ.filter || "alle";
    const shown = LZ.filter === "einzel" ? [] : tests.filter((t) => LZ.shown.includes(t.id));
    const singles = LZ.filter === "stufen" ? [] : singlesAll;
    const u = unitOf(LZ.sport);
    const filt = `<div class="seg lz-filter" role="group" aria-label="Messart">${[["alle", "Alle"], ["stufen", "Stufentests"], ["einzel", "Einzelmessungen"]].map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${LZ.filter === k}">${l}</button>`).join("")}</div>`;
    $("lz-legend").innerHTML = filt + (LZ.filter === "einzel" ? "" : tests.map((t, i) => `<button class="chip" aria-pressed="${LZ.shown.includes(t.id)}" data-t="${esc(t.id)}"><span class="dot" style="background:${TEST_COLORS[i % 5]}"></span>${dch(t.datum)} · ${esc(protName(t.protokoll))}${t.datenstatus === "vorschau" ? " · Vorschau" : ""}</button>`).join("")
      ) + (singles.length ? `<span class="chip static"><span class="dia" style="background:${SINGLE_COLOR}"></span>Einzelmessungen aus dem Training (${singles.length})</span>` : "");
    $("lz-legend").querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { LZ.filter = b.dataset.f; LZ.sel = null; V.laktat(); }));
    $("lz-legend").querySelectorAll("[data-t]").forEach((b) => b.addEventListener("click", () => { const id = b.dataset.t; LZ.shown = LZ.shown.includes(id) ? LZ.shown.filter((x) => x !== id) : LZ.shown.concat(id); V.laktat(); }));
    if (LZ.filter === "einzel") { drawEinzel(singles); return; }
    const prots = [...new Set(shown.map((t) => t.protokoll))];
    const ref = shown.filter((t) => t.protokoll === prots[0]).slice(-1)[0];
    const r = ref && lt(ref);
    const marks = [];
    if (r && r.lt1 && r.lt1.lo != null) marks.push({ lo: r.lt1.lo, hi: r.lt1.hi, color: C.css("--lt1"), label: `LT1 ${r.lt1.status}` });
    if (r && r.lt2 && r.lt2.lo != null) marks.push({ lo: r.lt2.lo, hi: Math.max(r.lt2.hi, r.lt2.lo + (u === "W" ? 1 : 0.05)), color: C.css("--lt2"), label: `LT2 ${r.lt2.status}` });
    $("lz-note").innerHTML = [
      prots.length > 1 ? `<b>Verschiedene Protokolle</b> (${prots.map((x) => esc(protName(x))).join(", ")}): Kurven nicht direkt vergleichbar.` : "",
      r ? `Marker: ${esc(dch(ref.datum))}. LT1 ${r.lt1.lo != null ? `${num(r.lt1.lo, u === "W" ? 0 : 1)}–${num(r.lt1.hi, u === "W" ? 0 : 1)} ${u} (${r.lt1.methoden.map((k) => esc(mName(k))).join(", ")})` : "nicht bestimmbar"}; LT2 ${r.lt2.lo != null ? `${num(r.lt2.lo, u === "W" ? 0 : 1)} ${u} (${r.lt2.methoden.map((k) => esc(mName(k))).join(", ")})` : "nicht bestimmbar"}${r.lt2.grund ? ` – ${esc(r.lt2.grund)}` : ""}.` : "",
      "Linien verbinden nur Stufen desselben Tests (gerade Stücke = keine gemessenen Zwischenwerte). Einzelmessungen bleiben einzelne Punkte; aus ihnen wird keine Schwelle abgeleitet.",
    ].filter(Boolean).join(" ");
    const ds = shown.map((t) => {
      const i = tests.indexOf(t), col = TEST_COLORS[i % 5];
      return { type: "line", label: `${dch(t.datum)} · ${protName(t.protokoll)}`, data: t.punkte.filter((p) => p.la != null).map((p) => ({ x: xMeas(t, p), y: p.la, _r: { k: "stufe", t: t.id, nr: p.nr } })).sort((a, b) => a.x - b.x),
        borderColor: col, backgroundColor: col, borderWidth: 1.5, pointRadius: 4, pointHoverRadius: 7, tension: 0, borderDash: t.datenstatus === "vorschau" ? [] : [] };
    });
    if (singles.length) ds.push({ type: "scatter", label: "Einzelmessungen", data: singles.map((s) => ({ x: s.x, y: s.la, _r: { k: "einzel", id: s.id } })), backgroundColor: SINGLE_COLOR, borderColor: "#fff", borderWidth: 1, pointStyle: "rectRot", pointRadius: 7, pointHoverRadius: 9, showLine: false });
    for (const dr of (Inbox.data.test_entwuerfe || []).filter((d) => d.sport === LZ.sport && (d.stufen || []).some((s) => s.la != null))) {
      ds.push({ type: "line", label: `Entwurf ${dch(dr.datum)}`, data: dr.stufen.filter((s) => s.la != null).map((s) => ({ x: (s.fit && s.fit.x_median) || s.soll, y: s.la, _r: { k: "entwurf", id: dr.id, nr: s.nr } })), borderColor: C.css("--muted"), backgroundColor: C.css("--muted"), borderDash: [5, 4], borderWidth: 1.2, pointRadius: 3, tension: 0 });
    }
    C.chart("c-lac", { type: "scatter", data: { datasets: ds }, plugins: [ltPlugin], options: {
      parsing: { xAxisKey: "x", yAxisKey: "y" }, interaction: { mode: "nearest", intersect: true },
      onClick: (e, els, ch) => { if (!els.length) return; const p = ch.data.datasets[els[0].datasetIndex].data[els[0].index]; LZ.sel = p._r; drawDetail(); },
      scales: { x: { type: "linear", title: { display: true, text: u === "W" ? "Tatsächlich gemessene Stufenleistung (W)" : "Tempo (km/h) · Pace in der Liste" }, ticks: { callback: (v) => (u === "W" ? v : `${v} (${FK().pace(3600 / v)})`) } },
        y: { min: 0, title: { display: true, text: "Blutlaktat (mmol/l)" } } },
      plugins: { ltMarks: { marks }, legend: { display: false }, tooltip: { callbacks: { label: (c) => { const p = c.raw; return `${c.dataset.label}: ${num(p.x, u === "W" ? 0 : 1)} ${u}, ${num(p.y, 1)} mmol/l`; } } } },
    } });
    // Zugängliche Liste aller Punkte (Tastatur, Screenreader)
    const rows = [];
    for (const t of shown) for (const p of t.punkte.filter((p) => p.la != null)) rows.push({ lab: `${dch(t.datum)} Stufe ${p.nr}`, x: xMeas(t, p), la: p.la, hf: p.hf, r: { k: "stufe", t: t.id, nr: p.nr } });
    for (const s of singles) rows.push({ lab: `${dch(s.datum)} Einzelmessung`, x: s.x, la: s.la, hf: s.hf, r: { k: "einzel", id: s.id } });
    $("lz-list").innerHTML = `<table class="t"><tr><th>Messpunkt</th><th>${u}</th><th>mmol/l</th><th>Puls</th><th></th></tr>${rows.map((r, i) => `<tr><td>${esc(r.lab)}</td><td>${num(r.x, u === "W" ? 0 : 2)}</td><td>${num(r.la, 1)}</td><td>${num(r.hf)}</td><td><button class="btn" data-i="${i}">öffnen</button></td></tr>`).join("")}</table>`;
    $("lz-list").querySelectorAll("[data-i]").forEach((b) => b.addEventListener("click", () => { LZ.sel = rows[+b.dataset.i].r; drawDetail(); $("lz-detail").focus(); }));
  }
  /* V5.9.6 laktat-drift-1.0: Einzelmessungen über die Zeit in der Einheit, gleiche Einheit und gleiche Leistung verbunden */
  const zeitTxt = (p) => (p.t_min == null ? "Zeit offen" : p.t_art === "fahrzeit" ? `Min ${C.mmss(Math.round(p.t_min * 60))}` : `Min ~${num(p.t_min)} ab Start`);
  const xTxt = (x, u) => (x == null ? "–" : u === "W" ? `${num(x)} W` : `${FK().pace(3600 / x)} /km`);
  function drawEinzel(singles) {
    const u = unitOf(LZ.sport), G = FK().laktatVerlauf(singles, C.D.activities);
    const pal = [SINGLE_COLOR, C.css("--accent"), C.css("--lt2"), C.css("--sleep"), C.css("--muted")];
    const mitZeit = G.filter((g) => g.punkte.some((p) => p.t_min != null));
    const ohne = G.flatMap((g) => g.punkte.filter((p) => p.t_min == null));
    const ds = mitZeit.map((g, i) => {
      const P = g.punkte.filter((p) => p.t_min != null), xs = P.map((p) => p.x).filter((x) => x != null), col = pal[i % pal.length];
      const gleich = xs.length && Math.max(...xs) - Math.min(...xs) <= FK().LAKTAT_DRIFT.gleich_rel * Math.max(...xs);
      const xl = !xs.length ? "" : gleich ? ` · ${xTxt(xs.reduce((s, x) => s + x, 0) / xs.length, u)}` : " · verschiedene Leistung";
      return { type: "line", label: `${dch(g.datum)}${xl}`, showLine: !!gleich && P.length > 1, tension: 0, borderWidth: 1.5, borderColor: col, backgroundColor: col,
        borderDash: P.some((p) => p.status === "vorschau") ? [5, 4] : [], pointStyle: "rectRot", pointRadius: 7, pointHoverRadius: 9,
        data: P.map((p) => ({ x: Math.round(p.t_min * 10) / 10, y: p.la, _r: { k: "einzel", id: p.id }, _p: p })) };
    });
    C.chart("c-lac", { type: "line", data: { datasets: ds }, options: {
      parsing: { xAxisKey: "x", yAxisKey: "y" }, interaction: { mode: "nearest", intersect: true },
      onClick: (e, els, ch) => { if (!els.length) return; LZ.sel = ch.data.datasets[els[0].datasetIndex].data[els[0].index]._r; drawDetail(); },
      scales: { x: { type: "linear", min: 0, title: { display: true, text: "Zeit in der Einheit bis zum Blockende (min)" } }, y: { min: 0, title: { display: true, text: "Blutlaktat (mmol/l)" } } },
      plugins: { legend: { display: true, position: "bottom", labels: { boxWidth: 12, usePointStyle: true } }, tooltip: { callbacks: { label: (c) => { const p = c.raw._p;
        return `${dch(p.datum)} · ${zeitTxt(p)} · ${xTxt(p.x, u)} · ${num(p.la, 1)} mmol/l${p.hf != null ? ` · Puls ${num(p.hf)}` : ""}${p.status === "vorschau" ? " (Vorschau)" : ""}`; } } } },
    } });
    $("lz-note").innerHTML = `Einzelmessungen nach der Zeit in der Einheit (Fahrzeit bis zum Ende des Blocks). Eine Linie verbindet nur Messungen derselben Einheit bei gleicher Leistung (±5 %); gestrichelt = noch Vorschau. `
      + `Ein Unterschied zählt erst, wenn er grösser ist als die Messgenauigkeit (je Wert ±0,15 mmol/l bzw. 7,5 %), Regel ${esc(FK().VERSIONS.laktat_drift)}.`
      + (ohne.length ? ` Ohne Zeitpunkt in der Einheit: ${ohne.map((p) => dch(p.datum)).join(", ")}.` : "");
    const rows = mitZeit.flatMap((g) => g.punkte.map((p) => ({ lab: `${dch(g.datum)} · ${zeitTxt(p)}`, x: p.x, la: p.la, hf: p.hf, r: { k: "einzel", id: p.id } })))
      .concat(ohne.map((p) => ({ lab: `${dch(p.datum)} · Zeit offen`, x: p.x, la: p.la, hf: p.hf, r: { k: "einzel", id: p.id } })));
    $("lz-list").innerHTML = `<table class="t"><tr><th>Messpunkt</th><th>${u}</th><th>mmol/l</th><th>Puls</th><th></th></tr>${rows.map((r, i) => `<tr><td>${esc(r.lab)}</td><td>${num(r.x, u === "W" ? 0 : 2)}</td><td>${num(r.la, 1)}</td><td>${num(r.hf)}</td><td><button class="btn" data-i="${i}">öffnen</button></td></tr>`).join("")}</table>`;
    $("lz-list").querySelectorAll("[data-i]").forEach((b) => b.addEventListener("click", () => { LZ.sel = rows[+b.dataset.i].r; drawDetail(); $("lz-detail").focus(); }));
  }
  /** «In dieser Einheit»: alle Messungen derselben Einheit, Veränderung je Paar mit Urteil (laktat-drift-1.0). */
  function einheitBox(s, u) {
    const g = FK().laktatVerlauf(LZ.L.singles.filter((x) => x.sport === s.sport), C.D.activities).find((x) => x.punkte.some((p) => p.id === s.id));
    if (!g || g.punkte.length < 2) return "";
    const byId = new Map(g.punkte.map((p) => [p.id, p]));
    const pts = g.punkte.map((p) => `<li><button type="button" class="linkbtn" data-lzsel="${esc(p.id)}"${p.id === s.id ? ' aria-current="true"' : ""}>${esc(zeitTxt(p))} · ${xTxt(p.x, u)} · <b>${num(p.la, 1)} mmol/l</b>${p.hf != null ? ` · Puls ${num(p.hf)}` : ""}</button></li>`).join("");
    const paare = g.paare.map((q) => { const a = byId.get(q.von), b = byId.get(q.bis), sg = (v, d) => (v > 0 ? "+" : v < 0 ? "−" : "±") + num(Math.abs(v), d);
      return `<li>${esc(zeitTxt(a))} → ${esc(zeitTxt(b))}${q.dt_min != null ? ` (${q.dt_min >= 0 ? "+" : "−"}${window.ZEIT.min(Math.abs(q.dt_min))})` : ""}: Laktat ${sg(q.dla, 1)} mmol/l${q.dhf != null ? `, Puls ${sg(q.dhf, 1)}` : ""}`
        + `${q.dx != null ? `, Leistung ${xTxt(a.x, u)} → ${xTxt(b.x, u)}` : ""} ${V.badge(q.urteil)}`
        + `<small class="hint" style="display:block">${q.urteil === "nicht vergleichbar" ? "Leistung unterscheidet sich um mehr als 5 %." : `Grenze ±${num(q.grenze, 2)} mmol/l (Messgenauigkeit beider Werte).`}</small></li>`; }).join("");
    return `<h3 class="mini-h">In dieser Einheit</h3><ul class="lz-einheit">${pts}</ul>${paare ? `<ul class="lz-paare">${paare}</ul>` : ""}`;
  }
  function drawDetail() {
    const box = $("lz-detail"), u = unitOf(LZ.sport);
    const L = LZ.L;
    if (!LZ.sel) {
      const s = L.singles.filter((x) => x.sport === LZ.sport).slice(-1)[0];
      if (s) LZ.sel = { k: "einzel", id: s.id };
      else { box.innerHTML = `<h2>Ausgewählte Messung</h2><p class="hint">Tippe auf einen Punkt im Diagramm oder öffne ihn in der Liste.</p>`; return; }
    }
    const kv = (rows) => `<dl class="dl">${rows.filter((r) => r[1] != null && r[1] !== "").map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>`;
    if (LZ.sel.k === "einzel") {
      const s = L.singles.find((x) => x.id === LZ.sel.id); if (!s) return;
      const a = C.ACT_BY_ID.get(s.aktivitaet);
      const flags = FK().qualityFlags(s);
      const geraet = a ? `${esc(a.typ || "")}${a.indoor || /zwift|rolle|indoor/i.test(a.typ || "") ? " (Rolle, Leistung vom Trainer)" : " (draussen, eigener Leistungsmesser)"}` : null;
      box.innerHTML = `<div class="eyebrow">Ausgewählte Messung · Einzelwert im Training</div><div class="hero">${num(s.la, 1)} <small>mmol/l</small></div>
        <div class="sub2">${s.dauer_s ? `nach ${window.ZEIT.hms(s.dauer_s)} ` : ""}${s.x != null ? `bei ${num(s.x)} ${u}` : ""} · ${esc(a ? a.name : "Aktivität")} · ${dch(s.datum)}</div>${V.badge(s.status)} ${V.prov("messung", "Laktat: eigene Messung")}
        <p class="hint">Kein Stufentest und kein standardisierter Test (z. B. 20 min): vergleichbar nur mit Messungen gleicher Blockdauer, Leistung und Abnahme.</p>
        ${kv([["Art", "Einzelmessung im Training"], ["Sportart", s.sport === "lauf" ? "Laufen" : "Rad"], ["Gerät", geraet], ["Ziel", s.soll != null ? `${num(s.soll)} ${u}` : null], ["Ist (Median im Block)", s.x != null ? `${num(s.x)} ${u} ${V.prov("fit")}` : null],
          ["NP im Block", s.np != null ? `${num(s.np)} W` : null], ["Puls Ø / max", s.hf != null ? `${num(s.hf)} / ${num(s.hf_max)} bpm` : null], ["Puls letzte 30 s", s.hf30 != null ? `${num(s.hf30)} bpm` : null],
          ["Block", s.fenster ? `${s.fenster[0].slice(0, 5)}–${s.fenster[1].slice(0, 5)}` : s.ende ? `endet ${s.ende}` : null], ["Dauer", s.dauer_s ? window.ZEIT.hms(s.dauer_s) : null],
          ["Zeitpunkt in der Einheit", (() => { const z = FK().laktatZeit(s, a); return z.min == null ? null : z.art === "fahrzeit" ? `${window.ZEIT.hms(s.t_s)} Fahrzeit bis zum Blockende${s.ende ? ` (${esc(s.ende)} Uhr)` : ""}` : `~${window.ZEIT.min(z.min)} ab Start (aus der Uhrzeit)`; })()],
          ["Pause für die Messung", s.pause_s != null ? (s.pause_s ? `${window.ZEIT.hms(s.pause_s)} bis zum Weiterfahren${s.pause_timer_s ? `, davon ${window.ZEIT.hms(s.pause_timer_s)} Timer gestoppt` : ""}` : "keine (weitergefahren)") : null],
          ["Vorbelastung (Arbeit vor dem Block)", s.kj_vor != null ? `${num(s.kj_vor)} kJ` : null], ["Abnahme", esc((s.regel && /Blut|Ende/i.test(s.regel) ? s.regel : (s.hinweise || []).find((h) => /Blut|Ende/i.test(h))) || "Zeitpunkt nicht erfasst")],
          ["Ruhezeit vor der Abnahme", "nicht erfasst"], ["Zuordnung", esc(s.zuordnung || "offen")], ["Quelle", esc(s.quelle)]])}
        ${einheitBox(s, u)}
        ${flags.length ? `<ul class="flags">${flags.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
        ${(s.hinweise || []).length ? `<p class="hint">${s.hinweise.map(esc).join(" · ")}</p>` : ""}
        <p class="hint">Einzelwerte zeigen den Verlauf bei fixer Leistung; LT1/LT2 entstehen nur aus Stufentests.</p>`;
      box.querySelectorAll("[data-lzsel]").forEach((b) => b.addEventListener("click", () => { LZ.sel = { k: "einzel", id: b.dataset.lzsel }; drawDetail(); }));
      return;
    }
    if (LZ.sel.k === "entwurf") {
      const d = (Inbox.data.test_entwuerfe || []).find((x) => x.id === LZ.sel.id); if (!d) return;
      const s = d.stufen.find((x) => x.nr === LZ.sel.nr) || {};
      box.innerHTML = `<div class="eyebrow">Entwurf vom Handy</div><div class="hero">${num(s.la, 1)} <small>mmol/l</small></div><div class="sub2">Stufe ${s.nr} · Soll ${num(s.soll, u === "W" ? 0 : 1)} ${u}</div>${V.badge("entwurf")}
        ${kv([["Messzeit", s.zeit || null], ["Ist aus FIT", s.fit ? `${num(s.fit.x_median, u === "W" ? 0 : 1)} ${u}` : "noch keine FIT-Datei"], ["Puls Ø / max", s.fit ? `${num(s.fit.hr_mean)} / ${num(s.fit.hr_max)} bpm` : null], ["Bemerkung", esc(s.notiz || "")]])}`;
      return;
    }
    const t = L.tests.find((x) => x.id === LZ.sel.t); if (!t) return;
    const p = t.punkte.find((x) => x.nr === LZ.sel.nr) || t.punkte.find((x) => x.la != null) || {};   // V9.99.114: fehlt die gewählte Stufe (Stufen ohne Laktat), die erste mit Wert zeigen
    const m = stageMeta(t, p.nr);
    const flags = [t.datenstatus === "vorschau" ? "Vorschau: noch nicht bestätigt" : null, p.hf_tab != null && p.hf != null && Math.abs(p.hf_tab - p.hf) > 3 ? `Puls Tabelle ${p.hf_tab}, FIT ${num(p.hf, 1)} bpm` : null,
      p.x_fit != null && Math.abs(p.x_fit - p.x) > 5 ? `Ist weicht ${num(p.x_fit - p.x)} ${u} vom Soll ab` : null, m && m.entnahme ? `Blutentnahme: ${m.entnahme.art} (${m.entnahme.vor_ende_s} s vor Ende)` : null].filter(Boolean);
    box.innerHTML = `<div class="eyebrow">Ausgewählte Messung · Stufe ${p.nr}</div><div class="hero">${num(p.la, 1)} <small>mmol/l</small></div>
      <div class="sub2">${esc(protName(t.protokoll))} · ${dch(t.datum)}</div>${V.badge(t.datenstatus)} ${V.prov("messung", "Laktat: Tabelle/Bericht")} ${p.x_fit != null ? V.prov("fit", "Leistung und Puls aus der FIT-Datei") : ""}
      ${kv([["Soll", `${num(p.x, u === "W" ? 0 : 2)} ${u}`], ["Ist (Median der Stufe)", p.x_fit != null ? `${num(p.x_fit, u === "W" ? 0 : 2)} ${u}` : "keine Sekundenwerte"],
        ["Puls", p.hf != null ? `${num(p.hf, 1)} bpm (${esc(p.hf_quelle || "")})` : null], ["Puls in der Tabelle", p.hf_tab != null ? `${p.hf_tab} bpm` : null],
        ["Puls Ø / max der Stufe", m && m.hr != null ? `${num(m.hr, 1)} / ${num(m.hr_max)} bpm` : null], ["Stufenende", m && m.uhr ? m.uhr : null], ["Dauer gewertet", m && m.win_s ? window.ZEIT.hms(m.win_s) : null],
        ["Test endet", esc(t.ende || "")], ["Quelle", esc(p.quelle ? Object.entries(p.quelle).map(([k, v]) => `${k} ${v}`).join(", ") : "")]])}
      ${flags.length ? `<ul class="flags">${flags.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}`;
  }
  const mName = (k) => (((C.D.schwellen || {}).methoden || {})[k] || {}).name || k;

  /* ----- Zonen-Cockpit: vier unabhängige Skalen ----- */
  let pop = null, popFrom = null;
  function closePop() { if (pop) { pop.remove(); pop = null; if (popFrom) popFrom.setAttribute("aria-expanded", "false"); popFrom?.focus(); popFrom = null; } }
  function openPop(btn, html) {
    closePop();
    pop = document.createElement("div"); pop.className = "pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", btn.getAttribute("aria-label")); pop.tabIndex = -1;
    pop.innerHTML = html + `<button class="btn pop-x" aria-label="Schliessen">Schliessen</button>`;
    document.body.appendChild(pop);
    const r = btn.getBoundingClientRect();
    const w = Math.min(320, innerWidth - 24);
    pop.style.width = w + "px";
    pop.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + "px";
    pop.style.top = (r.bottom + scrollY + 8) + "px";
    pop.querySelector(".pop-x").addEventListener("click", closePop);
    btn.setAttribute("aria-expanded", "true"); popFrom = btn; pop.focus();
  }
  const fv = (s, v) => (v == null ? "–" : s.metrik === "pace" ? FK().pace(v) + " /km" : `${num(v)} ${s.unit}`);
  V.cockpit = function () {
    const box = $("zc-box"); if (!box) return;
    const ck = FK().cockpit(C.D.zonen, C.D.schwellen, isoToday());
    if (!ck) { box.innerHTML = `<p class="hint">Noch kein Zonenprofil. Zonen entstehen nie automatisch aus LT1/LT2; sie werden mit deiner Freigabe gesetzt.</p>`; V.intensitaetszonen(null); return; }
    const P = ck.profil;
    const ausLt = P.methodik && /^zonenvorschlag-/.test(P.methodik.herkunft || P.methodik.art || "");          // herkunft: nach zonen-zurueck-1.0
    $("zc-meta").innerHTML = `<b>${esc(P.name)}</b> ${V.badge(P.status)} ${ausLt ? V.prov("berechnet", "Aus LT1/LT2 berechnet, von dir bestätigt") : V.prov("manuell", "Von Hand gesetzt")} · gültig ab ${dch(P.gueltig_ab)}${P.gueltig_bis ? " bis " + dch(P.gueltig_bis) : ""}
      <br><span class="hint">Freigabe: ${esc(P.freigabe.text)} Methodik: ${esc(P.methodik.text)}</span>`;
    $("zc-mode").querySelectorAll("button").forEach((b) => { b.setAttribute("aria-pressed", String(b.dataset.m === LZ.mode)); b.onclick = () => { LZ.mode = b.dataset.m; V.cockpit(); }; });
    box.innerHTML = ck.skalen.map((k, si) => scaleHTML(k, si, P)).join("");
    box.classList.toggle("cmp", LZ.mode !== "aktuell");
    box.querySelectorAll(".ltm,.ltna").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); const k = ck.skalen[+b.dataset.s]; openPop(b, popHTML(k, b.dataset.w, b.dataset.which, P)); }));
    V.intensitaetszonen(ck);
  };
  /** V9.17.0 zonen-ansicht-1.0 (js/zonen-ansicht.js): «Intensitätszonen» wie bei enduco – Sportart und Messgrösse wählen, ein Balken, Unterstufen, Liste. Ändert keine Zonen. */
  const IZ = { sport: "rad", metrik: "puls" };
  V.intensitaetszonen = function (ck) {
    const box = $("iz-box"); if (!box) return;
    const ZA = window.ZA, W = window.V6, sp = $("iz-sport"), mt = $("iz-metrik"), meta = $("iz-meta");
    const leer = (t) => { sp.innerHTML = ""; mt.innerHTML = ""; meta.textContent = ""; box.innerHTML = `<p class="hint">${t}</p>`; };
    if (!ZA || !W) return leer("Ansicht nicht verfügbar.");
    if (!ck) return leer("Noch kein Zonenprofil.");
    const angebot = ZA.angebot(ck.skalen.map((k) => k.skala)), kal = IZ.metrik === "kalorien";
    const w0 = ZA.waehle(angebot, IZ.sport, kal ? null : IZ.metrik);
    if (!w0) return leer("Keine Zonen für Rad oder Laufen im Profil.");
    // V9.22.0 kalorien-schaetzung-1.0: «Kalorien» rechnet aus Leistung (Rad) bzw. Pace (Laufen); ohne diese Skala kein Schalter
    const kalM = w0.angebot.metriken.find((m) => m.k === (w0.sport === "rad" ? "leistung" : "pace"));
    const w = kal && kalM ? ZA.waehle(angebot, w0.sport, kalM.k) : w0;
    IZ.sport = w.sport; IZ.metrik = kal && kalM ? "kalorien" : w.metrik;
    sp.innerHTML = angebot.map((a) => `<button type="button" data-izs="${a.sport}" aria-pressed="${a.sport === w.sport}">${esc(a.name)}</button>`).join("");
    mt.innerHTML = w.angebot.metriken.map((m) => `<button type="button" data-izm="${m.k}" aria-pressed="${m.k === w.metrik && IZ.metrik !== "kalorien"}">${esc(m.name)}</button>`).join("")
      + (kalM ? `<button type="button" data-izm="kalorien" aria-pressed="${IZ.metrik === "kalorien"}">Kalorien</button>` : "");
    sp.querySelectorAll("[data-izs]").forEach((b) => b.addEventListener("click", () => { IZ.sport = b.dataset.izs; V.intensitaetszonen(ck); }));
    mt.querySelectorAll("[data-izm]").forEach((b) => b.addEventListener("click", () => { IZ.metrik = b.dataset.izm; V.intensitaetszonen(ck); }));
    const fmt = w.skala.metrik === "pace" ? (v) => FK().pace(v) : (v) => num(v);
    const m = ZA.modell(w.skala, W, { ruhe: ZA.ruhepuls((C.D && C.D.days) || [], isoToday(), 14), fmt });
    meta.textContent = `${ck.profil.name} · gültig ab ${dch(ck.profil.gueltig_ab)}`;
    const kgW = (() => { let b = null; for (const x of (C.D && C.D.weights) || []) if (x && typeof x.kg === "number" && (!b || x.date > b.date)) b = x; return b ? b.kg : null; })();
    box.innerHTML = ZA.html(m, { esc, fmt, kcal: IZ.metrik === "kalorien" ? ZA.kalorien(m, { kg: kgW }) : null });
  };
  function scaleHTML(k, si, P) {
    const s = k.skala, F = FK();
    const fr = (v) => F.scaleFrac(s, v);
    const segs = s.zonen.map((z, i) => {
      const a = fr(z.von == null ? s.umfang[0] : z.von), b = fr(z.bis == null ? s.umfang[1] : z.bis);
      return `<div class="zseg z${i + 1}" style="left:${(a * 100).toFixed(2)}%;width:${((b - a) * 100).toFixed(2)}%" title="${esc(z.z)}: ${z.von == null ? "bis" : fv(s, z.von)}${z.von != null && z.bis != null ? " – " : " "}${z.bis == null ? "und mehr" : fv(s, z.bis)}${z.text ? " · " + esc(z.text) : ""}"><span>${esc(z.z)}</span></div>`;
    }).join("");
    // V6.4.4 (Audit D20): liegen zwei Grenzen sehr nahe beieinander, kommt die zweite Zahl eine Zeile tiefer statt darüber
    const tv = [s.umfang[0], ...s.zonen.slice(1).map((z) => z.von), s.umfang[1]], tz = []; let zwei = false;
    tv.forEach((v, i) => { const p = fr(v), vor = i ? fr(tv[i - 1]) : null; tz.push(i && tz[i - 1] === 0 && Math.abs(p - vor) < 0.11 ? 1 : 0); if (tz[i]) zwei = true; });
    const ticks = tv.map((v, i, arr) => `<span class="tick${i === 0 ? " first" : i === arr.length - 1 ? " last" : ""}${tz[i] ? " tief" : ""}" style="left:${(fr(v) * 100).toFixed(2)}%">${s.metrik === "pace" ? F.pace(v) : num(v)}</span>`).join("");
    const sets = [];
    if (LZ.mode !== "vorher" && k.aktuell) sets.push(["aktuell", k.aktuell]);
    if (LZ.mode !== "aktuell" && k.vorher) sets.push(["vorher", k.vorher]);
    let marks = "", na = "";
    for (const [w, set] of sets) for (const which of ["lt1", "lt2"]) {
      const m = set[which];
      if (!m) continue;
      const label = `${which.toUpperCase()} ${w === "vorher" ? "voriger Test " : ""}${m.status}${m.lo != null ? `: ${fv(s, m.lo)}${m.hi !== m.lo ? " bis " + fv(s, m.hi) : ""}` : ""}, ${s.disziplin === "rad" ? "Rad" : "Lauf"} ${s.metrik}`;
      if (m.lo == null) { na += `<button class="ltna ${which} ${w}" data-s="${si}" data-w="${w}" data-which="${which}" aria-expanded="false" aria-label="${esc(label)}">${which.toUpperCase()}${w === "vorher" ? " (vorher)" : ""}: nicht bestimmbar</button>`; continue; }
      const a = Math.min(fr(m.lo), fr(m.hi)), b = Math.max(fr(m.lo), fr(m.hi));
      marks += `<button class="ltm ${which} ${w}" data-s="${si}" data-w="${w}" data-which="${which}" aria-expanded="false" aria-label="${esc(label)}" style="left:${(a * 100).toFixed(2)}%;width:max(3px,${((b - a) * 100).toFixed(2)}%)"><span>${which.toUpperCase()}</span></button>`;
    }
    const none = !k.aktuell ? `<span class="hint">Kein Test dieser Disziplin mit diesem Protokoll: keine Schwellen.</span>` : LZ.mode !== "aktuell" && !k.vorher ? `<span class="hint">Kein vorheriger vergleichbarer Test (gleiche Sportart, gleiches Protokoll).</span>` : "";
    const name = `${s.disziplin === "rad" ? "Rad" : "Laufen"} / ${{ leistung: "Leistung", puls: "Herzfrequenz", pace: "Pace" }[s.metrik]} (${s.metrik === "pace" ? "min/km" : s.unit})`;
    return `<section class="zscale" aria-label="${esc(name)}"><div class="zhead"><h3>${esc(name)}</h3>${s.metrik === "pace" ? `<span class="hint">langsam → schnell</span>` : ""}${na}</div>
      <div class="zbar" role="group" aria-label="Zonen ${esc(name)}">${segs}${marks}</div><div class="zticks${zwei ? " zwei" : ""}" aria-hidden="true">${ticks}</div>${none}${zonenListe(s)}
      ${s.hinweis ? `<p class="hint">${esc(s.hinweis)}</p>` : ""}</section>`;
  }
  /** V6.0.2 (design-1.0): Zonen als Liste – Farbbalken links, Grenzen rechts, Unterzonen mit Punkt und Bereich. */
  function zonenListe(s, immer) {
    const W = window.V6; if (!W || !LZ || (!immer && LZ.mode !== "aktuell")) return "";
    const pace = s.metrik === "pace", f = (v) => (pace ? FK().pace(v) : num(v)), u = pace ? " /km" : " " + s.unit;
    const mx = s.metrik === "puls" && typeof s.hfmax === "number" && s.hfmax > 0 ? s.hfmax : null;   // V9.9.2: Z5 «bis Max»
    const bereich = (von, bis) => (von == null && bis == null ? "–" : von == null ? (pace ? `langsamer als ${f(bis)}${u}` : `bis ${f(bis)}${u}`)
      : bis == null ? (mx && von < mx ? `${f(von)}–${f(mx)}${u} (Max)` : pace ? `schneller als ${f(von)}${u} (bis Max)` : `ab ${f(von)}${u} (bis Max)`) : `${f(von)}–${f(bis)}${u}`);
    return `<ul class="zliste">${W.zonenZeilen(s.zonen).map((z) => `<li style="--zc:${W.ZONEN[z.key].farbe}"><span class="zl-n"><b>${esc(z.kurz)}</b> ${esc(z.name)}</span><span class="zl-w">${esc(bereich(z.von, z.bis))}</span></li>`
      + z.unter.map((x) => `<li class="unter" style="--zc:${(W.ZONEN[x.key] || W.ZONEN.offen).farbe}"><span class="zl-n"><i class="zpunkt"></i>${esc(x.name)}</span><span class="zl-w">${esc(f(x.lo))}–${esc(f(x.hi))}${esc(u)}</span></li>`).join("")).join("")}</ul>`;
  }
  function popHTML(k, w, which, P) {
    const s = k.skala, m = (w === "vorher" ? k.vorher : k.aktuell)[which];
    const t = ((C.D.schwellen || {}).tests || []).find((x) => x.test === m.test) || {};
    const grenz = Object.entries(s.grenzen || {}).map(([g, txt]) => `${s.metrik === "pace" ? FK().pace(+g) : g} ${s.metrik === "pace" ? "/km" : s.unit}: ${esc(txt)}`).join("<br>");
    let cmp = "";
    if (LZ.mode === "vergleich" && k.aktuell && k.vorher) {
      const v = ((C.D.schwellen || {}).vergleiche || []).find((x) => x.von === k.vorher[which].test && x.bis === k.aktuell[which].test);
      if (v) cmp = Object.entries(v.methoden).filter(([mk, x]) => (k.aktuell[which].methoden || []).includes(mk) && x.gueltig).map(([mk, x]) => {
        const zero = x.band80 && x.band80[0] <= 0 && x.band80[1] >= 0;
        return `${esc(mName(mk))}: ${x.diff > 0 ? "+" : ""}${num(x.diff, s.disziplin === "lauf" ? 2 : 0)} ${s.disziplin === "lauf" ? "km/h" : "W"} (80 %: ${num(x.band80[0], 0)} bis ${num(x.band80[1], 0)})${zero ? " – innerhalb der Messunsicherheit" : ""}`;
      }).join("<br>");
    }
    return `<h4>${which.toUpperCase()} · ${s.disziplin === "rad" ? "Rad" : "Lauf"} · ${{ leistung: "Leistung", puls: "Puls", pace: "Pace" }[s.metrik]}</h4>
      <dl class="dl"><dt>Status</dt><dd>${V.badge(m.status)}${m.grund ? `<br><small>${esc(m.grund)}</small>` : ""}</dd>
      ${m.lo != null ? `<dt>Untergrenze</dt><dd>${fv(s, s.metrik === "pace" ? m.hi : m.lo)}</dd><dt>Obergrenze</dt><dd>${fv(s, s.metrik === "pace" ? m.lo : m.hi)}</dd>` : ""}
      <dt>Methode</dt><dd>${(m.methoden || []).map(mName).map(esc).join(", ") || "–"}</dd>
      <dt>Quelle</dt><dd>Stufentest ${dch(m.datum)} · ${esc(protName(m.protokoll))} · Laktat ${esc(m.datenstatus)}${s.metrik === "puls" ? " · Puls aus FIT (30 s vor Entnahme)" : ""}</dd>
      <dt>Test</dt><dd>${t.ausbelastet ? "ausbelastet" : esc(t.ende || "")}</dd>
      <dt>Zonen</dt><dd>${esc(P.name)}<br><small>${grenz || "keine Angabe"}</small></dd>
      <dt>Freigabe</dt><dd>${esc(P.freigabe.art)} (${dch(P.freigabe.datum)}); Methodik ${P.methodik.bestaetigt ? "bestätigt" : "noch nicht bestätigt"}</dd></dl>
      ${cmp ? `<p class="hint"><b>Vergleich zum vorigen Test</b><br>${cmp}</p>` : ""}`;
  }

  /* ----- V6.2.2 Zonen-Vorschlag aus LT1/LT2 (zonenvorschlag-1.0, Rechnung in js/v62.js): gilt erst nach deiner Bestätigung ----- */
  const ZV = { wahl: { rad: {}, lauf: {} } };
  const zvSport = (sp) => (sp === "lauf" ? "Laufen" : "Rad");
  const zvMetrik = (s) => `${s.disziplin === "lauf" ? "Laufen" : s.disziplin === "schwimm" ? "Schwimmen" : "Rad"} · ${{ leistung: "Leistung", puls: "Puls", pace: "Pace" }[s.metrik]}`;
  const zvWert = (s, v) => (v == null ? "–" : s.metrik === "pace" ? FK().pace(v) + " /km" : `${num(v)} ${s.unit}`);
  const zvX = (sp, x) => (x == null ? "–" : sp === "lauf" ? `${FK().pace(3600 / x)} /km` : `${num(x)} W`);
  /** Neuester Stufentest je Sportart mit gerechneten Methoden (ein Vorschlag entsteht nur aus dem neuesten Test). */
  function zvTest(sp) {
    return ((C.D.schwellen && C.D.schwellen.tests) || []).filter((t) => (t.sport || "rad") === sp && t.methoden && Object.keys(t.methoden).length)
      .sort((a, b) => b.datum.localeCompare(a.datum))[0] || null;
  }
  /** Auf diesem Gerät bestätigt, aber noch nicht eingespielt (neueste zuerst). */
  function zvOffen() {
    const ids = new Set((C.D.zonen || []).map((z) => z.id));
    return (Inbox.data.zonen || []).filter((z) => !ids.has(z.id)).sort((a, b) => b.gueltig_ab.localeCompare(a.gueltig_ab) || b.id.localeCompare(a.id))[0] || null;
  }
  V.zonenVorschlag = function () {
    const box = $("zv-box"), W = window.V62; if (!box) return;
    if (!W || !W.zonenVorschlag) { box.innerHTML = `<p class="hint">Vorschlag nicht verfügbar.</p>`; return; }
    const heute = isoToday(), offen = zvOffen(), aktiv = FK().activeProfile(C.D.zonen, heute), basis = offen || aktiv;
    const namen = {}; for (const [k, m] of Object.entries((C.D.schwellen && C.D.schwellen.methoden) || {})) namen[k] = m.name || k;
    const E = window.EG, gesendet = offen && E && E.istGesendet ? E.istGesendet(Inbox.data, "zonen", offen) : false;
    const sps = offen ? Object.keys((offen.methodik && offen.methodik.je_sportart) || {}).map(zvSport).join(" und ") : "";
    const was = offen && offen.methodik && offen.methodik.art === W.VERSIONS.zonenzurueck ? "frühere Zonen" : `${sps}-Zonen`;
    const vorher = !offen && W.vorherigesProfil ? W.vorherigesProfil(C.D.zonen, aktiv) : null;          // zonen-zurueck-1.0
    const abg = offen && gesendet ? (C.D.zonen_abgelehnt || []).find((x) => x.id === offen.id                // vom Update abgelehnt (merge_daily.zonen_pruefen),
      && !(offen.freigabe && offen.freigabe.zeit && Date.parse(x.zeit) < Date.parse(offen.freigabe.zeit))) : null;   // aber nicht eine ältere Ablehnung
    const kopf = abg ? `<div class="verdict warn" role="status">«${esc(offen.name)}» hat das Update nicht übernommen: ${esc(abg.grund)}. Deine bisherigen Zonen gelten weiter. <button class="btn" type="button" data-zvweg>Entfernen</button></div>`
      : offen ? `<div class="verdict ok" role="status">Bestätigt am ${dch(offen.freigabe && offen.freigabe.datum)}: ${esc(was)} als «${esc(offen.name)}». `
      + `${gesendet ? "Gesendet – das nächste Update übernimmt sie, danach gelten sie auf der Seite." : "Noch nicht gesendet: geht mit «Direkt speichern» bzw. dem Export."} `
      + `Trag sie danach in Garmin und enduco ein; die Seite schreibt nichts dorthin.${gesendet ? "" : ` <button class="btn" type="button" data-zvweg>Zurücknehmen</button>`}</div>`
      : aktiv && aktiv.methodik && aktiv.methodik.art === W.VERSIONS.zonenvorschlag && aktiv.gueltig_ab >= C.iso(new Date(C.today.getTime() - 21 * 864e5))
        ? `<p class="hint keep">«${esc(aktiv.name)}» gilt seit ${dch(aktiv.gueltig_ab)} (aus LT1/LT2, von dir bestätigt). Schon in Garmin und enduco eingetragen? Die Grenzen stehen oben bei den vier Skalen.</p>` : "";
    const VS = {};
    const blocks = ["rad", "lauf"].map((sp) => {
      const t = zvTest(sp);
      if (!t) return `<section class="zv-sp"><h3 class="abschnitt">${zvSport(sp)}</h3><p class="hint">Noch kein Stufentest mit Laktat: kein Vorschlag.</p></section>`;
      const v = (VS[sp] = W.zonenVorschlag(t, ZV.wahl[sp], { namen, basis }));
      const titel = `<h3 class="abschnitt">${zvSport(sp)} · Stufentest ${dch(t.datum)} <small>${esc(protName(t.protokoll))}</small></h3>
        <p class="zv-status">${V.badge(t.datenstatus === "bestätigt" ? "bestätigt" : "vorschau")} ${t.ausbelastet === false ? V.badge("nicht ausbelastet") : t.ausbelastet ? V.badge("ausbelastet") : ""}</p>`;
      if (!v.ok) return `<section class="zv-sp">${titel}<p class="hint keep">Kein Vorschlag: ${esc(v.grund)}.</p></section>`;
      const sel = (which) => {
        const l = v[which], alle = l.alle || l.methoden;
        // V6.6 (Teil 0): ausgeschlossene Methoden mit Grund; bei nur einer gültigen Methode Text statt einer gesperrten Auswahl
        const weg = Object.entries(t.methoden || {}).filter(([k, m]) => m && m.rolle === which.toUpperCase() && !alle.includes(k));
        const wegTxt = weg.length ? `<small class="zv-weg">Nicht verwendet: ${weg.map(([k, m]) => `${esc(namen[k] || k)} – ${esc(m.grund || "nicht gültig")}`).join("; ")}</small>` : "";
        if (alle.length < 2) return `<div class="zv-fix"><span>${which.toUpperCase()}</span><b>${esc(namen[alle[0]] || alle[0])} · ${esc(zvX(sp, l.x))}</b><small>einzige gültige Methode – darum nichts zu wählen</small>${wegTxt}</div>`;
        const opts = [["mitte", `Mitte der Methoden (${zvX(sp, l.lo)} bis ${zvX(sp, l.hi)})`]].concat(alle.map((k) => [k, `${namen[k] || k} · ${zvX(sp, t.methoden[k].x)}`]));
        return `<label>${which.toUpperCase()}<select data-zvsel="${sp}|${which}">${opts.map(([k, txt]) => `<option value="${k}"${(ZV.wahl[sp][which] || "mitte") === k ? " selected" : ""}>${esc(txt)}</option>`).join("")}</select>${wegTxt}</label>`;
      };
      const tabs = v.skalen.map((s) => {
        const a = basis && (basis.skalen || []).find((x) => x.key === s.key), ga = W.grenzenListe(a), gn = W.grenzenListe(s);
        const zeilen = ["Z1 | Z2", "Z2 | Z3 · LT1", "Z3 | Z4 · LT2", "Z4 | Z5"].map((n, i) => {
          const d = ga[i] != null && gn[i] != null ? gn[i] - ga[i] : null;
          const dt = d == null || d === 0 ? "" : ` <small class="hint">(${s.metrik === "pace" ? (d < 0 ? "−" : "+") + Math.abs(d) + " s" : (d > 0 ? "+" : "−") + num(Math.abs(d))})</small>`;
          return `<tr${i === 1 || i === 2 ? ' class="zv-lt"' : ""}><td>${n}</td><td>${zvWert(s, ga[i])}</td><td><b>${zvWert(s, gn[i])}</b>${dt}</td></tr>`;
        }).join("");
        return `<div class="tablewrap"><table class="t zv-t" data-keine-liste><tr><th>${esc(zvMetrik(s))}</th><th>${esc(basis ? (offen ? "Bestätigt" : "Aktiv") : "Aktiv")}</th><th>Vorschlag</th></tr>${zeilen}</table></div>`;
      }).join("");
      const warn = (v.warnungen || []).map((w) => `<p class="verdict warn" role="status">${esc(w)}</p>`);      // stufentest-plausibel-1.0
      if (!v.bestaetigt) warn.push(`<p class="verdict warn">Die Laktatwerte dieses Tests sind noch Vorschau. Übernehmen geht erst, wenn du den Test in der Testbibliothek bestätigt hast (B1) und das Update ihn eingespielt hat.</p>`);
      if (basis && basis.gueltig_ab > t.datum && !(basis.methodik && basis.methodik.je_sportart && basis.methodik.je_sportart[sp] && basis.methodik.je_sportart[sp].test === t.test))
        warn.push(`<p class="hint keep">«${esc(basis.name)}» (gültig ab ${dch(basis.gueltig_ab)}) ist jünger als dieser Test. Übernimm den Vorschlag nur, wenn du sie ersetzen willst.</p>`);
      const schon = basis && basis.methodik && basis.methodik.je_sportart && basis.methodik.je_sportart[sp];
      const gleich = schon && schon.test === t.test && v.skalen.every((s) => JSON.stringify(W.grenzenListe(s)) === JSON.stringify(W.grenzenListe((basis.skalen || []).find((x) => x.key === s.key))));
      return `<section class="zv-sp">${titel}<div class="row zv-wahl">${sel("lt1")}${sel("lt2")}</div>${tabs}
        ${v.hinweise.length ? `<p class="hint">${v.hinweise.map(esc).join(" ")}</p>` : ""}${warn.join("")}
        <div class="row"><button class="btn${gleich ? "" : " primary"}" type="button" data-zvok="${sp}"${v.bestaetigt && !gleich ? "" : " disabled"}>${gleich ? `${zvSport(sp)}: schon so übernommen` : `${zvSport(sp)}-Zonen übernehmen …`}</button></div></section>`;
    }).join("");
    const S = W.ZONEN_SKALA;
    const zurueck = vorher ? `<div class="row zv-zurueck"><button class="btn" type="button" data-zvalt>Vorherige Zonen wiederherstellen …</button></div>` : "";
    box.innerHTML = `${kopf}${blocks}${zurueck}
      <p class="hint">Regel ${esc(W.VERSIONS.zonenvorschlag)}: ${esc(W.zonenRegelText())} Die Grenzen an LT1 und LT2 entsprechen den physiologischen Zonen von Swiss Olympic. Unterzonen wie FatMax übernimmt der Vorschlag nicht. Ohne deine Bestätigung ändert sich nichts.</p>
      <p class="hint">Quellen: <a href="${esc(S.url)}" target="_blank" rel="noopener">${esc(S.quelle)}</a> · <a href="${esc(S.swiss_url)}" target="_blank" rel="noopener">${esc(S.swiss)}</a></p>`;
    box.querySelectorAll("[data-zvsel]").forEach((el) => (el.onchange = () => { const [sp, which] = el.dataset.zvsel.split("|"); ZV.wahl[sp][which] = el.value; V.zonenVorschlag(); }));
    box.querySelectorAll("[data-zvok]").forEach((b) => (b.onclick = () => zvBestaetigen(b.dataset.zvok, VS[b.dataset.zvok])));
    const weg = box.querySelector("[data-zvweg]");
    if (weg) weg.onclick = async () => { await Inbox.remove("zonen", offen.id); V.zonenVorschlag(); };
    const alt = box.querySelector("[data-zvalt]");
    if (alt) alt.onclick = () => zvZurueck(aktiv, vorher);
  };
  /** Neue Kennung für heute (zonen-JJJJMMTT, bei Doppel -2, -3 …). */
  function zvId(heute, offen) {
    const ids = new Set((C.D.zonen || []).map((z) => z.id)), stamm = "zonen-" + heute.replace(/-/g, "");
    let id = offen && offen.gueltig_ab === heute ? offen.id : stamm;
    for (let n = 2; ids.has(id); n++) id = `${stamm}-${n}`;
    return id;
  }
  function zvZurueck(aktiv, vorher) {
    const W = window.V62, B = window.V59; if (!W || !B || !aktiv || !vorher) return;
    const heute = isoToday(), prof = W.zonenZurueck(aktiv, vorher, { heute, id: zvId(heute, null), zeit: new Date().toISOString() });
    const ov = B.blatt("zonen", `<h2 class="blatt-titel" id="v59-ov-h" tabindex="-1">Vorherige Zonen wiederherstellen</h2>
      <p>Dann gelten wieder die Grenzen aus «${esc(vorher.name)}» (gültig ab ${dch(vorher.gueltig_ab)}) statt «${esc(aktiv.name)}».</p>
      ${prof.skalen.map((s) => `<h3 class="abschnitt">${esc(zvMetrik(s))}</h3>${zonenListe(s, true)}`).join("")}
      <p class="hint">Gilt nach dem nächsten Update; beide Fassungen bleiben gespeichert. Die Seite schreibt nichts nach Garmin oder enduco: Trag die Grenzen danach dort selbst ein.</p>
      <div class="blatt-fuss"><button class="btn btn-zurueck" type="button" data-x>Zurück</button><button class="btn primary" type="button" data-ok>Wiederherstellen</button></div>`);
    ov.querySelector("[data-ok]").onclick = async () => { await Inbox.upsert("zonen", prof); B.schliessen(); V.zonenVorschlag(); };
  }
  function zvBestaetigen(sp, v) {
    const W = window.V62, B = window.V59; if (!W || !B || !v || !v.ok || !v.bestaetigt) return;
    const heute = isoToday(), offen = zvOffen(), basis = offen || FK().activeProfile(C.D.zonen, heute);
    const prof = W.zonenProfil(basis, [v], { heute, id: zvId(heute, offen), zeit: new Date().toISOString() });
    const meth = (l) => `${zvX(sp, l.x)}${l.hf != null ? ` · ${num(l.hf)} bpm` : ""} (${l.methoden.map((k) => esc(mName(k))).join(", ")}${l.methoden.length > 1 ? ", Mitte" : ""})`;
    const unv = (prof.methodik.unveraendert || []).length ? `Unverändert bleiben: ${prof.methodik.unveraendert.map((k) => esc(zvMetrik((basis.skalen || []).find((s) => s.key === k) || { disziplin: k.split("_")[0], metrik: { w: "leistung", hf: "puls", pace: "pace" }[k.split("_")[1]] }))).join(", ")}.` : "";
    const ov = B.blatt("zonen", `<h2 class="blatt-titel" id="v59-ov-h" tabindex="-1">${zvSport(sp)}-Zonen übernehmen</h2>
      <p>Aus dem Stufentest vom ${dch(v.datum)}: LT1 ${meth(v.lt1)}, LT2 ${meth(v.lt2)}.</p>
      ${v.skalen.map((s) => `<h3 class="abschnitt">${esc(zvMetrik(s))}</h3>${zonenListe(s, true)}`).join("")}
      <p class="hint">Nach dem nächsten Update gilt ab heute «${esc(prof.name)}»; das bisherige Profil bleibt gespeichert (ersetzt). ${unv} Die Seite schreibt nichts nach Garmin oder enduco: Trag die Grenzen danach dort selbst ein.</p>
      <div class="blatt-fuss"><button class="btn btn-zurueck" type="button" data-x>Zurück</button><button class="btn primary" type="button" data-ok>Zonen bestätigen</button></div>`);
    ov.querySelector("[data-ok]").onclick = async () => { await Inbox.upsert("zonen", prof); B.schliessen(); V.zonenVorschlag(); };
  }

  /* ----- LT1/LT2 im Verlauf ----- */
  const errBars = {
    id: "errBars",
    afterDatasetsDraw(chart) {
      const { ctx, scales } = chart;
      ctx.save();
      chart.data.datasets.forEach((ds, i) => {
        if (!ds._bands || chart.getDatasetMeta(i).hidden) return;
        ctx.strokeStyle = ds.borderColor; ctx.lineWidth = 1.5;
        ds.data.forEach((p, j) => { const b = ds._bands[j]; if (!b) return; const x = scales.x.getPixelForValue(p.x), y0 = scales.y.getPixelForValue(b[0]), y1 = scales.y.getPixelForValue(b[1]); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.moveTo(x - 4, y0); ctx.lineTo(x + 4, y0); ctx.moveTo(x - 4, y1); ctx.lineTo(x + 4, y1); ctx.stroke(); });
      });
      ctx.restore();
    },
  };
  function drawTrend() {
    const S = (C.D.schwellen || {}).tests || [], u = unitOf(LZ.sport), F = FK();
    const tests = S.filter((t) => t.sport === LZ.sport);
    const sel1 = $("lt-m1"), sel2 = $("lt-m2");
    sel1.innerHTML = ["somc", "basis05", "loglog"].map((k) => `<option value="${k}" ${LZ.m1 === k ? "selected" : ""}>${esc(mName(k))}</option>`).join("");
    sel2.innerHTML = ["dickhuth", "moddmax", "dmax"].map((k) => `<option value="${k}" ${LZ.m2 === k ? "selected" : ""}>${esc(mName(k))}</option>`).join("");
    sel1.onchange = () => { LZ.m1 = sel1.value; drawTrend(); }; sel2.onchange = () => { LZ.m2 = sel2.value; drawTrend(); };
    const prots = [...new Set(tests.map((t) => t.protokoll))];
    const ds = [];
    prots.forEach((p, pi) => {
      for (const [mk, col, nm] of [[LZ.m1, C.css("--lt1"), "LT1"], [LZ.m2, C.css("--lt2"), "LT2"]]) {
        const pts = tests.filter((t) => t.protokoll === p && t.methoden[mk] && t.methoden[mk].gueltig);
        if (!pts.length) continue;
        const fam = nm === "LT1" ? ["somc", "basis05", "loglog"] : ["dickhuth", "moddmax", "dmax"];
        const span = (t) => { const v = fam.map((k) => t.methoden[k]).filter((m) => m && m.gueltig).map((m) => m.x); return v.length > 1 ? [Math.min(...v), Math.max(...v), v.length] : null; };
        ds.push({ type: "line", label: `${nm} · ${mName(mk)} · ${protName(p)}`, data: pts.map((t) => ({ x: F.dayNum(t.datum), y: t.methoden[mk].x, st: t.datenstatus, sp: span(t) })), _bands: pts.map((t) => t.methoden[mk].band80),
          borderColor: col, backgroundColor: col, borderDash: pi ? [5, 4] : [], pointStyle: pi ? "triangle" : "circle", pointRadius: 5, tension: 0, showLine: pts.length > 1 });
      }
    });
    const none = tests.filter((t) => !(t.methoden[LZ.m2] || {}).gueltig).map((t) => `${dch(t.datum)}: ${esc(((t.methoden[LZ.m2] || {}).grund) || "nicht bestimmbar")}`);
    $("lt-note").innerHTML = `Punkte = Wert der gewählten Methode. Strich = 80-%-Band nur aus der Messunsicherheit des Laktatgeräts (Simulation) – kein vollständiges Konfidenzintervall: die Unsicherheit der Methode selbst zeigt die Spannweite zwischen den Methoden (im Tooltip und in «Schwellen je Methode»). Jede Linie verbindet nur Tests mit gleichem Protokoll und gleicher Sportart; verschiedene Protokolle (z. B. Labor 3 min +40 W und Zwift 5 min +20 W) werden nie verbunden. ${none.length ? `<br>${esc(mName(LZ.m2))} nicht bestimmbar: ${none.join("; ")}.` : ""}`;
    C.chart("c-ltt", { type: "scatter", data: { datasets: ds }, plugins: [errBars], options: { parsing: { xAxisKey: "x", yAxisKey: "y" },
      scales: { x: { type: "linear", ticks: { callback: (v) => new Date(v * 864e5).toLocaleDateString("de-CH", { month: "short", year: "2-digit" }) }, title: { display: true, text: "Testdatum" } }, y: { title: { display: true, text: u === "W" ? "Leistung (W)" : "Tempo (km/h)" } } },
      plugins: { legend: { position: "bottom" }, tooltip: { callbacks: { label: (c) => [`${c.dataset.label}: ${num(c.raw.y, u === "W" ? 0 : 2)} ${u} · ${new Date(c.raw.x * 864e5).toLocaleDateString("de-CH")}`,
        `Status: ${c.raw.st === "bestätigt" ? "bestätigt" : "Vorschau (nicht bestätigt)"}`, c.raw.sp ? `Spanne der ${c.raw.sp[2]} gültigen Methoden: ${num(c.raw.sp[0], u === "W" ? 0 : 2)}–${num(c.raw.sp[1], u === "W" ? 0 : 2)} ${u}` : "nur eine gültige Methode"] } } } } });
  }
  function drawMethods() {
    const S = (C.D.schwellen || {}), u = unitOf(LZ.sport);
    const tests = (S.tests || []).filter((t) => t.sport === LZ.sport);
    const keys = ["somc", "basis05", "loglog", "dickhuth", "moddmax", "dmax", "fix2", "fix4"];
    $("t-lmeth").innerHTML = `<tr><th>Methode</th>${tests.map((t) => `<th>${dch(t.datum)}<br><small>${esc(protName(t.protokoll))}</small></th>`).join("")}</tr>` + keys.map((k) => {
      const meta = (S.methoden || {})[k] || {};
      return `<tr class="${meta.rolle === "orientierung" ? "subrow" : ""}"><td class="wrap"><b>${esc(meta.name || k)}</b><br><small>${esc(meta.rolle === "orientierung" ? "nur Orientierung, keine Schwelle" : meta.regel || "")}</small></td>${tests.map((t) => {
        const m = t.methoden[k];
        if (!m || m.x == null) return `<td class="wrap"><small>– ${esc((m && m.grund) || "")}</small></td>`;
        return `<td>${num(m.x, u === "W" ? 0 : 2)} ${u}${m.hf != null ? `<br><small>${num(m.hf)} bpm</small>` : ""}${m.band80 ? `<br><small>80 %: ${num(m.band80[0], u === "W" ? 0 : 1)}–${num(m.band80[1], u === "W" ? 0 : 1)}</small>` : ""}${m.gueltig ? "" : `<br><small>${esc(m.grund || "Orientierung")}</small>`}</td>`;
      }).join("")}</tr>`;
    }).join("");
    $("lm-note").textContent = `Unsicherheit: ${(S.simulation || {}).n || "–"} Simulationen mit Messfehler ${(S.simulation || {}).sd || "–"}. Puls an der Schwelle aus der FIT-Datei (30 s vor der Blutentnahme), sonst aus der Tabelle. Version ${S.v || "–"}.`;
  }

  /* ----- Testbibliothek ----- */
  const LIB = { sport: "", prot: "", status: "" };
  V.library = function () {
    const L = LZ.L || FK().lactateData(C.D);
    const arch = new Set(Inbox.data.archiv || []);
    const conf = new Set(Inbox.data.laktat_bestaetigt || []);
    const rows = L.tests.map((t) => ({ id: t.id, datum: t.datum, sport: t.sport, prot: t.protokoll, n: t.punkte.length, quelle: ((C.D.laktat_vorschau || []).find((p) => p.id === t.id) || {}).datei || "bestätigt",
      geraet: /^labor/.test(t.protokoll) ? "Laborergometer" : t.sport === "lauf" ? "GPS" : "Zwift-Rolle", status: t.datenstatus, art: "Stufentest" }))
      .concat(L.singles.map((s) => ({ id: s.id, datum: s.datum, sport: s.sport, prot: "Einzelmessung", n: 1, quelle: s.quelle, geraet: "–", status: s.status, art: "Einzelmessung" })))
      .concat((Inbox.data.test_entwuerfe || []).map((d) => ({ id: d.id, datum: d.datum, sport: d.sport, prot: d.protokoll, n: (d.stufen || []).filter((s) => s.la != null).length, quelle: "Handy", geraet: d.fit ? "FIT geladen" : "ohne FIT", status: "entwurf", art: "Entwurf" })));
    const f = $("lib-f");
    if (!f.dataset.init) {
      f.dataset.init = 1;
      f.innerHTML = `<select data-k="sport" aria-label="Sportart"><option value="">Rad und Lauf</option><option value="rad">Rad</option><option value="lauf">Lauf</option></select>
        <select data-k="prot" aria-label="Protokoll"><option value="">Alle Protokolle</option>${[...new Set(rows.map((r) => r.prot))].map((p) => `<option value="${esc(p)}">${esc(protName(p))}</option>`).join("")}</select>
        <select data-k="status" aria-label="Status"><option value="">Alle Status</option><option value="vorschau">Vorschau</option><option value="bestätigt">bestätigt</option><option value="entwurf">Entwurf</option></select>
        <label class="row hint"><input type="checkbox" data-k="arch"> Archivierte zeigen</label>`;
      f.querySelectorAll("[data-k]").forEach((el) => el.addEventListener("change", () => { LIB[el.dataset.k] = el.type === "checkbox" ? el.checked : el.value; V.library(); }));
    }
    const shown = rows.filter((r) => (!LIB.sport || r.sport === LIB.sport) && (!LIB.prot || r.prot === LIB.prot) && (!LIB.status || r.status === LIB.status) && (LIB.arch || !arch.has(r.id)));
    $("t-lib").innerHTML = `<tr><th>Datum</th><th class="l">Art</th><th class="l">Sport</th><th class="l">Protokoll</th><th>Werte</th><th class="l">Quelle</th><th class="l">Gerät</th><th class="l">Status</th><th class="l">Aktionen</th></tr>` + (shown.map((r) => `<tr>
      <td>${dch(r.datum)}</td><td>${esc(r.art)}</td><td>${r.sport === "lauf" ? "Lauf" : "Rad"}</td><td>${esc(protName(r.prot))}</td><td>${r.n}</td><td class="wrap"><small>${esc(r.quelle)}</small></td><td>${esc(r.geraet)}</td>
      <td>${V.badge(conf.has(r.id) ? "bestätigt" : r.status, conf.has(r.id) ? "kommt mit dem nächsten Update" : "")}${arch.has(r.id) ? " " + V.badge("archiviert") : ""}</td>
      <td class="acts">${r.art !== "Entwurf" ? `<button class="btn" data-a="show" data-id="${esc(r.id)}">Ansehen</button>` : `<button class="btn" data-a="open" data-id="${esc(r.id)}">Weiter</button>`}
        ${r.art === "Stufentest" ? `<button class="btn" data-a="dup" data-id="${esc(r.id)}">Als Vorlage</button>` : ""}
        ${r.status === "vorschau" && !conf.has(r.id) ? `<button class="btn" data-a="conf" data-id="${esc(r.id)}">${r.art === "Stufentest" ? "Test bestätigen" : "Bestätigen"}</button>` : ""}
        <button class="btn" data-a="arch" data-id="${esc(r.id)}">${arch.has(r.id) ? "Zurückholen" : "Archivieren"}</button></td></tr>`).join("") || `<tr><td colspan="9">Keine Tests mit diesen Filtern.</td></tr>`);
    $("t-lib").querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", async () => {
      const id = b.dataset.id, r = rows.find((x) => x.id === id);
      if (b.dataset.a === "show") { LZ.sport = r.sport; if (r.art === "Stufentest") { LZ.shown = Array.from(new Set((LZ.shown || []).concat(id))); const ersteStufe = ((L.tests.find((x) => x.id === id) || {}).punkte || []).find((p) => p.la != null); LZ.sel = { k: "stufe", t: id, nr: ersteStufe ? ersteStufe.nr : 1 }; } else LZ.sel = { k: "einzel", id }; V.laktat(); $("lz-main").scrollIntoView(weich()); }
      if (b.dataset.a === "dup") V.testEntry.open(null, { vorlageVon: id, sport: r.sport, protokoll: r.prot });
      if (b.dataset.a === "open") V.testEntry.open(id);
      if (b.dataset.a === "conf") {          // V5.9.3 (3c): ganzer Test auf einmal, Abweichungen sichtbar (js/v59.js)
        if (window.V59 && window.V59.testBestaetigen(id)) return;
        if (!Inbox.data.laktat_bestaetigt.includes(id)) Inbox.data.laktat_bestaetigt.push(id); await Inbox.save(); V.library();
      }
      if (b.dataset.a === "arch") { Inbox.data.archiv = arch.has(id) ? Inbox.data.archiv.filter((x) => x !== id) : Inbox.data.archiv.concat(id); await Inbox.save(); V.library(); }
    }));
  };

  /* ======================= Test starten (Handy, offline) ======================= */
  const TEMPLATES = {
    "rad-stufen-120-20-5": { sport: "rad", name: "Stufentest Rad (Zwift, ERG)", start: 160, schritt: 20, stufe_s: 300, n: 13 },       // V9.99.124: wie der geplante Test (V64.testVorlage)
    "rad-check-220-10": { sport: "rad", name: "Kurzcheck Rad 220 W", start: 220, schritt: 0, stufe_s: 600, n: 1 },
    "lauf-stufen": { sport: "lauf", name: "Stufentest Lauf (draussen)", start: 10.3, schritt: 1, stufe_s: 270, n: 8, hinweis: "Stufen wie im geplanten Test; Sollwerte bei Bedarf anpassen" },
  };
  V.TEMPLATES = TEMPLATES;
  /** V9.99.124 test-starten-quelle-1.0: Start, Schritt, Stufendauer und Zahl der Stufen kommen aus dem geplanten Test (V64.testVorlage), nicht aus eigenen Zahlen. */
  function vorlagenAusPlan() {
    const V64 = window.V64; if (!V64 || !V64.testVorlage) return;
    for (const [k, sp] of [["rad-stufen-120-20-5", "rad"], ["lauf-stufen", "lauf"]]) { const v = V64.testVorlage(sp); if (v) Object.assign(TEMPLATES[k], { start: v.start, schritt: v.schritt, stufe_s: v.stufe_s, n: v.n }); }
  }
  const TE = (V.testEntry = {
    cur: null,
    open(id, opt) {
      vorlagenAusPlan();
      const ov = $("v5-test");
      ov.hidden = false; document.body.classList.add("noscroll"); if (window.V59 && window.V59.modalAuf) window.V59.modalAuf(ov);   // V6.4.4 (Audit D22)
      if (id) this.cur = JSON.parse(JSON.stringify((Inbox.data.test_entwuerfe || []).find((d) => d.id === id)));
      else this.cur = null;
      this.opt = opt || {};
      this.render();
      ov.querySelector("h2")?.focus();
    },
    close() { $("v5-test").hidden = true; document.body.classList.remove("noscroll"); if (window.V59 && window.V59.modalZu) window.V59.modalZu($("v5-test")); V.laktat && LZ.L && V.laktat(); },
    newDraft(tid, cfg) {
      const T = Object.assign({}, TEMPLATES[tid] || {}, cfg || {});
      const now = new Date();
      const stufen = Array.from({ length: T.n }, (_, i) => ({ nr: i + 1, soll: +(T.start + i * T.schritt).toFixed(2), la: null, zeit: "", notiz: "", status: "ok" }));
      this.cur = { id: "app-" + now.toISOString().replace(/[-:T.Z]/g, "").slice(0, 14), v: "app-test-1", protokoll: tid, sport: T.sport, datum: C.iso(now), start_uhr: now.toTimeString().slice(0, 5),
        stufe_s: T.stufe_s, stufen, notiz: "", status: "entwurf", erstellt: now.toISOString(), geaendert: now.toISOString() };
      return this.save();
    },
    async save() { this.cur.geaendert = new Date().toISOString(); await Inbox.upsert("test_entwuerfe", JSON.parse(JSON.stringify(this.cur))); const s = $("te-saved"); if (s) s.textContent = "gespeichert " + new Date().toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit", second: "2-digit" }); },
    render() {
      const ov = $("v5-test");
      const drafts = Inbox.data.test_entwuerfe || [];
      if (!this.cur) {
        const vorlage = this.opt.protokoll && TEMPLATES[this.opt.protokoll] ? this.opt.protokoll : null;
        ov.innerHTML = `<div class="te-box" role="dialog" aria-modal="true" aria-label="Test starten"><div class="te-head"><h2 tabindex="-1">Test starten</h2><button class="btn" data-x>Schliessen</button></div>
          <p class="hint">Während des Tests brauchst du nur das Laktat. Leistung, Puls und Tempo kommen später aus der FIT-Datei. Alles wird sofort verschlüsselt auf diesem Gerät gespeichert, auch ohne Netz.</p>
          <div class="te-templates">${Object.entries(TEMPLATES).map(([k, t]) => `<button class="te-tpl${vorlage === k ? " on" : ""}" data-t="${k}"><b>${esc(t.name)}</b><small>${t.n} ${t.n === 1 ? "Block" : "Stufen"} · ${window.ZEIT.hms(t.stufe_s)} · ab ${num(t.start, t.sport === "lauf" ? 1 : 0)} ${t.sport === "lauf" ? "km/h" : "W"}${t.schritt ? ` · +${num(t.schritt, t.sport === "lauf" ? 1 : 0)}` : ""}</small>${t.hinweis ? `<small>${esc(t.hinweis)}</small>` : ""}</button>`).join("")}</div>
          <form class="te-cfg inline" id="te-cfg" hidden><label>Start<input type="number" step="any" name="start"></label><label>Schritt<input type="number" step="any" name="schritt"></label><label>Stufe (min)<input type="number" step="0.5" name="min"></label><label>Stufen<input type="number" min="1" max="20" name="n"></label><button class="btn primary" type="submit">Test beginnen</button></form>
          ${drafts.length ? `<h3 class="mini-h">Entwürfe auf diesem Gerät</h3><div class="te-drafts">${drafts.map((d) => `<div class="te-draft"><span><b>${dch(d.datum)}</b> ${esc((TEMPLATES[d.protokoll] || {}).name || d.protokoll)} · ${(d.stufen || []).filter((s) => s.la != null).length} Laktatwerte${d.fit ? " · FIT" : ""}</span><span class="row"><button class="btn" data-o="${esc(d.id)}">Weiter</button><button class="btn" data-d="${esc(d.id)}">Löschen</button></span></div>`).join("")}</div>` : ""}</div>`;
        ov.querySelector("[data-x]").onclick = () => this.close();
        let chosen = vorlage;
        const cfgForm = ov.querySelector("#te-cfg");
        const showCfg = (k) => { chosen = k; const t = TEMPLATES[k]; cfgForm.hidden = false; cfgForm.start.value = t.start; cfgForm.schritt.value = t.schritt; cfgForm.min.value = t.stufe_s / 60; cfgForm.n.value = t.n; ov.querySelectorAll(".te-tpl").forEach((b) => b.classList.toggle("on", b.dataset.t === k)); };
        ov.querySelectorAll(".te-tpl").forEach((b) => (b.onclick = () => showCfg(b.dataset.t)));
        if (vorlage) showCfg(vorlage);
        cfgForm.onsubmit = async (e) => { e.preventDefault(); await this.newDraft(chosen, { start: +cfgForm.start.value, schritt: +cfgForm.schritt.value, stufe_s: Math.round(+cfgForm.min.value * 60), n: +cfgForm.n.value }); this.render(); };
        ov.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => { this.cur = JSON.parse(JSON.stringify(drafts.find((d) => d.id === b.dataset.o))); this.render(); }));
        ov.querySelectorAll("[data-d]").forEach((b) => (b.onclick = async () => { if (b.dataset.armed) { await Inbox.remove("test_entwuerfe", b.dataset.d); this.render(); } else { b.dataset.armed = 1; b.textContent = "Wirklich löschen?"; } }));
        return;
      }
      const d = this.cur, u = d.sport === "lauf" ? "km/h" : "W";
      ov.innerHTML = `<div class="te-box" role="dialog" aria-modal="true" aria-label="Test erfassen"><div class="te-head"><h2 tabindex="-1">${esc((TEMPLATES[d.protokoll] || {}).name || "Test")} · ${dch(d.datum)}</h2><button class="btn" data-x>Fertig</button></div>
        <p class="hint"><span id="te-saved">${d.geaendert ? "gespeichert" : ""}</span> · Stufen ${window.ZEIT.hms(d.stufe_s)} · Laktat in mmol/l</p>
        <div class="te-stages">${d.stufen.map((s, i) => `<div class="te-stage ${s.status !== "ok" ? "flag" : ""}"><div class="te-lab"><b>Stufe ${s.nr}</b><span>${num(s.soll, u === "W" ? 0 : 1)} ${u}</span></div>
          <input class="te-la" type="number" inputmode="decimal" step="0.1" min="0" max="25" placeholder="mmol/l" aria-label="Laktat Stufe ${s.nr}" data-i="${i}" value="${s.la ?? ""}">
          <button class="btn" data-more="${i}" aria-expanded="false">Mehr</button>
          <div class="te-more" hidden data-mi="${i}"><label>Messzeit<span class="row"><input type="time" step="1" data-f="zeit" data-i="${i}" value="${esc(s.zeit)}"><button class="btn" type="button" data-now="${i}">jetzt</button></span></label>
            <label>Soll ändern<input type="number" step="0.5" data-f="soll" data-i="${i}" value="${s.soll}"></label>
            <label>Status<select data-f="status" data-i="${i}">${["ok", "abgebrochen", "Pause", "geändert"].map((x) => `<option ${s.status === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
            <label>Bemerkung<input type="text" data-f="notiz" data-i="${i}" value="${esc(s.notiz)}" placeholder="z. B. schwere Beine"></label></div></div>`).join("")}</div>
        <div class="row"><button class="btn" data-add>+ Stufe</button><label class="btn">FIT-Datei einlesen<input type="file" accept=".fit,application/octet-stream" data-fit hidden></label><button class="btn" data-del>Entwurf löschen</button></div>
        <label class="te-note">Notiz zum Test<textarea rows="2" data-note placeholder="Tageszeit, Mahlzeit, Raumtemperatur, Helfer oder allein">${esc(d.notiz)}</textarea></label>
        <div id="te-fit">${d.fit ? fitTable(d) : `<p class="hint">Ohne FIT-Datei stehen nur deine Eingaben da. Kein Wert wird aufgefüllt.</p>`}</div></div>`;
      ov.querySelector("[data-x]").onclick = () => this.close();
      ov.querySelectorAll(".te-la").forEach((inp) => inp.addEventListener("input", () => { const v = inp.value.replace(",", "."); d.stufen[+inp.dataset.i].la = v === "" ? null : +v; if (!d.stufen[+inp.dataset.i].zeit) d.stufen[+inp.dataset.i].zeit = new Date().toTimeString().slice(0, 8); this.save(); }));
      ov.querySelectorAll("[data-f]").forEach((inp) => inp.addEventListener("change", () => { const s = d.stufen[+inp.dataset.i]; s[inp.dataset.f] = inp.dataset.f === "soll" ? +inp.value : inp.value; if (inp.dataset.f === "soll") s.status = "geändert"; this.save(); }));
      ov.querySelectorAll("[data-now]").forEach((b) => (b.onclick = () => { const s = d.stufen[+b.dataset.now]; s.zeit = new Date().toTimeString().slice(0, 8); this.save(); this.render(); }));
      ov.querySelectorAll("[data-more]").forEach((b) => (b.onclick = () => { const m = ov.querySelector(`[data-mi="${b.dataset.more}"]`); m.hidden = !m.hidden; b.setAttribute("aria-expanded", String(!m.hidden)); }));
      ov.querySelector("[data-add]").onclick = () => { const last = d.stufen[d.stufen.length - 1]; const T = TEMPLATES[d.protokoll] || { schritt: 20 }; d.stufen.push({ nr: d.stufen.length + 1, soll: +((last ? last.soll : 0) + (T.schritt || 0)).toFixed(2), la: null, zeit: "", notiz: "", status: "ok" }); this.save(); this.render(); };
      ov.querySelector("[data-note]").addEventListener("input", (e) => { d.notiz = e.target.value; this.save(); });
      ov.querySelector("[data-del]").onclick = async (e) => { if (e.target.dataset.armed) { await Inbox.remove("test_entwuerfe", d.id); this.cur = null; this.render(); } else { e.target.dataset.armed = 1; e.target.textContent = "Wirklich löschen?"; } };
      ov.querySelector("[data-fit]").addEventListener("change", async (e) => { try { await this.loadFit(e.target.files[0]); this.render(); } catch (err) { $("te-fit").innerHTML = `<p class="hint down">FIT-Datei nicht lesbar: ${esc(err.message)}</p>`; } });
      ov.querySelectorAll("[data-shift]").forEach((inp) => inp.addEventListener("change", () => { const [i, k] = inp.dataset.shift.split(":"); d.fit.shifts[i] = d.fit.shifts[i] || {}; d.fit.shifts[i][k] = +inp.value || 0; this.recompute(); this.save(); this.render(); }));
    },
    async loadFit(file) {
      const F = FK(), d = this.cur;
      const fit = F.parseFit(await file.arrayBuffer());
      const recs = fit.records.filter((r) => r.t);
      if (!recs.length) throw new Error("keine Datensätze");
      const unit = d.sport === "lauf" ? "km/h" : "W";
      let t0 = unit === "W" ? F.findTestStart(recs, d.stufen[0].soll) : null;
      const how = t0 ? "erste Stufe in der Leistung gefunden" : "Start der Aufzeichnung (bitte prüfen)";
      if (!t0) t0 = recs[0].t;
      this.records = recs;
      d.fit = { datei: file.name, records: recs.length, start: t0, wie: how, shifts: {}, geladen: new Date().toISOString() };
      d._recs = null;
      this.recompute();
      await this.save();
    },
    recompute() {
      const F = FK(), d = this.cur, unit = d.sport === "lauf" ? "km/h" : "W";
      if (!d.fit || !this.records) return;
      const w = F.stageWindows(d.fit.start, d.stufen.length, d.stufe_s, d.fit.shifts);
      d.stufen.forEach((s, i) => {
        const st = F.windowStats(this.records, w[i].t0, w[i].t1, unit);
        const flags = [];
        if (st.abdeckung < 0.9) flags.push("Datenlücken");
        if (st.x_median != null && Math.abs(st.x_median - s.soll) > (unit === "W" ? 5 : 0.3)) flags.push("Ist weicht vom Soll ab");
        if (st.puls_abdeckung != null && st.puls_abdeckung < 0.9) flags.push("Puls lückenhaft");
        s.fit = Object.assign(st, { t0: w[i].t0, t1: w[i].t1, pruefen: flags });
      });
    },
  });
  function fitTable(d) {
    const u = d.sport === "lauf" ? "km/h" : "W";
    return `<h3 class="mini-h">FIT: ${esc(d.fit.datei)} · Start ${new Date(d.fit.start * 1000).toLocaleTimeString("de-CH")} (${esc(d.fit.wie)})</h3>
      <div class="tablewrap"><table class="t"><tr><th>Stufe</th><th>Soll</th><th>Ist (Median)</th><th>Puls Ø</th><th>max</th><th>letzte 60 s</th><th>Dauer</th><th>Abdeckung</th><th>Laktat</th><th>Grenzen (s)</th><th>Prüfen</th></tr>
      ${d.stufen.map((s, i) => { const f = s.fit || {}; return `<tr><td>${s.nr}</td><td>${num(s.soll, u === "W" ? 0 : 1)}</td><td>${num(f.x_median, u === "W" ? 0 : 2)}</td><td>${num(f.hr_mean)}</td><td>${num(f.hr_max)}</td><td>${num(f.hr_60)}</td><td>${f.dauer_s ? C.mmss(f.dauer_s) : "–"}</td><td>${f.abdeckung != null ? num(f.abdeckung * 100) + " %" : "–"}</td><td>${num(s.la, 1)}</td>
        <td class="shift"><input type="number" step="5" aria-label="Beginn Stufe ${s.nr} verschieben (s)" data-shift="${i}:start" value="${(d.fit.shifts[i] || {}).start || 0}"><input type="number" step="5" aria-label="Ende Stufe ${s.nr} verschieben (s)" data-shift="${i}:ende" value="${(d.fit.shifts[i] || {}).ende || 0}"></td>
        <td>${(f.pruefen || []).length ? `<span class="badge warn">prüfen</span> <small>${esc(f.pruefen.join(", "))}</small>` : "ok"}</td></tr>`; }).join("")}</table></div>
      <p class="hint">Grenzen verschieben: Sekunden, positiv = später. Stufenwerte = Median der Leistung im Fenster; Puls Ø und letzte 60 s getrennt. Nach dem Export ordne ich die Stufen zusätzlich mit meinen Werkzeugen zu (Vorschau), bevor etwas übernommen wird.</p>`;
  }

  /* ======================= Heute: Bereitschaft ======================= */
  const RD = { n: 21 };
  V.befinden = () => V.merged("befinden", "befinden", (e) => e.date);
  /* V6.3 ampel-pruefung-1.1 (1.1: Morgen-Stand ohne die Last des Tages): Puls bei gleicher Leistung je Ampel-Stand jenes Morgens (formkurve.js), einmal je Seitenaufruf gerechnet */
  let AP = null;
  /** V9.56.0 tagesform-beleg-1.0: dieselben Blöcke, gruppiert nach der Tagesform jenes Morgens (js/wochenurteil.js). */
  function tagesformBeleg() {
    try {
      if (!window.WU || !window.TF || !window.V55 || !AP || !AP.zeilen) return "";
      return `<div class="rd-tf-beleg">${window.V55.belegHTML(C, window.WU.beleg(window.TF, AP.zeilen))}</div>`;
    } catch (e) { console.error(e); return ""; }
  }
  function ampelPruefungZeigen() {
    const box = $("rd-pruef-box"); if (!box) return;
    if (!AP) { try { AP = FK().ampelPruefung(C.D.days, C.D.activities, V.befinden(), isoToday()); } catch (e) { console.error(e); box.innerHTML = `<p class="hint">Nicht berechenbar.</p>`; return; } }
    const name = { bereit: "Bereit", normal: "Normal", vorsichtig: "Vorsicht", "nicht beurteilbar": "nicht beurteilbar", PRIME: "sehr hoch", HIGH: "hoch", MODERATE: "mittel", LOW: "tief", POOR: "sehr tief" };
    const zeile = (g) => `<tr><td>${esc(name[g.k] || g.k)}</td><td>${g.n}</td><td>${g.mittel == null ? (g.n ? "zu wenige" : "–") : `${g.mittel > 0 ? "+" : g.mittel < 0 ? "−" : "±"}${num(Math.abs(g.mittel), 1)} bpm`}</td></tr>`;
    box.innerHTML = AP.n < 10 ? `<p class="hint">Noch zu wenige gleichmässige Blöcke mit Vergleich (${AP.n}); die Prüfung braucht mindestens 10.</p>`
      : `<p class="keep rd-pruef-was">Puls Δ = Puls bei gleicher Leistung gegenüber deinen 60 Tagen davor. Höher heisst: die gleiche Leistung kostete mehr.</p>
      <div class="tablewrap"><table class="t rd-pruef-t" data-keine-liste><tr><th>Ampel</th><th>Anzahl</th><th>Puls Δ</th></tr>${AP.ampel.filter((g) => g.n).map(zeile).join("")}</table></div>
      <div class="tablewrap"><table class="t rd-pruef-t" data-keine-liste><tr><th>Garmin</th><th>Anzahl</th><th>Puls Δ</th></tr>${AP.garmin.filter((g) => g.n).map(zeile).join("")}</table></div>
      ${tagesformBeleg()}
      <p class="hint">Gleichmässige 10-min-Blöcke (Rad um 200 W, Laufen um 5:30/km), je Ampel-Stand bzw. Garmin-Readiness jenes Morgens.</p>
      <p class="hint">${AP.n} Einheiten vom ${dch(AP.von)} bis ${dch(AP.bis)}. Beobachtung, kein Beweis: Hitze, Höhe, Trinken und Gerät wirken mit; Gruppen unter 5 Einheiten ohne Wert. Garmins Readiness fliesst nicht in die Ampel ein. Regel ${esc(AP.v)}.</p>`;
  }
  V.heute = function () {
    const F = FK(), D = C.D, day = isoToday();
    const r = F.readiness(D.days, D.activities, V.befinden(), day);
    V.lastReadiness = r;
    const col = { bereit: C.css("--good"), normal: C.css("--strain"), vorsichtig: C.css("--warn"), "nicht beurteilbar": C.css("--muted") }[r.status];
    if (window.V55) window.V55.heute(C, r);                      // V5.5: Tagesurteil, Datenqualität, drei Kennzahlen
    if (window.V55 && window.V55.ringe) { try { window.V55.ringe(C); } catch (e) { console.error(e); } }   // V5.8: Ringe mit Wochenverlauf (ringe-1.0)
    if (window.V55 && window.V55.ringeHeute) { try { window.V55.ringeHeute(C); } catch (e) { console.error(e); } }   // V9.46.1 ringe-heute-1.0: kleine Fassung auf «Heute»
    const own = (Inbox.data.notizen || {})["plan-" + day];
    const ind = r.indikatoren;
    const row = (k, v, st) => `<div class="rd-row"><span>${k}</span><b class="${/unter|erhöht|kurz|hoch|belastet/.test(st || "") ? "down" : ""}">${esc(v)}</b></div>`;
    $("rd-card").innerHTML = `<div class="eyebrow">Tagesbereitschaft</div><h2 class="rd-status rd-${r.status.replace(/ /g, "-")}">${{ bereit: "Bereit", normal: "Normal", vorsichtig: "Vorsicht bei Intensität", "nicht beurteilbar": "Nicht beurteilbar" }[r.status]}</h2>
      <p class="sub">${esc(r.gruende.join(" · "))}</p>
      <h3 class="mini-h">Was wurde berücksichtigt?</h3>
      ${row("HRV-Trend", ind.hrv.status === "unbekannt" ? ind.hrv.grund : `${ind.hrv.status} (7 Tage Ø ${ind.hrv.wert7} ms)`, ind.hrv.status)}
      ${row("Ruhepuls", ind.rhr.status === "unbekannt" ? ind.rhr.grund : `${ind.rhr.status} (Ø ${num(ind.rhr.wert3, 1)} bpm)`, ind.rhr.status)}
      ${ind.erholung ? row("Erholung der Nacht", ind.erholung.wert != null ? `${ind.erholung.status} (${ind.erholung.wert} %)` : ind.erholung.grund, ind.erholung.status === "tief" ? "unter" : "") : ""}
      ${ind.atem && ind.atem.wert != null ? row("Atemfrequenz im Schlaf", `${num(ind.atem.wert, 1)} /min${ind.atem.status === "unbekannt" ? " · " + ind.atem.grund : ind.atem.diff != null ? ` (${ind.atem.diff >= 0 ? "+" : ""}${num(ind.atem.diff, 1)} gegen Ø 28 Nächte)` : ""}`, ind.atem.status) : ""}
      ${ind.haut && ind.haut.wert != null ? row("Hauttemperatur (Abweichung)", `${ind.haut.wert >= 0 ? "+" : ""}${num(ind.haut.wert, 1)} °C${ind.haut.status === "unbekannt" ? " · " + ind.haut.grund : ""}`, ind.haut.status) : ""}
      ${row("Schlaf", ind.schlaf.wert != null ? `${ind.schlaf.status} (${window.ZEIT.std(ind.schlaf.wert)})` : ind.schlaf.grund, ind.schlaf.status)}
      ${row("Belastung 7 Tage", ind.last.status === "unbekannt" ? ind.last.grund : `${ind.last.status} (${ind.last.akut7} / Ø ${ind.last.chronisch7})`, ind.last.status)}
      ${row("Befinden", ind.befinden.status === "nicht angegeben" ? "nicht angegeben (Check-in oben)" : ind.befinden.status, ind.befinden.status)}${ind.krank ? row("Krankheitszeichen", ind.krank.zeichen.join(", "), "erhöht") : ""}
      <p class="hint">Vertrauen ${esc(r.vertrauen)} · Vorschlag: ${esc(r.empfehlung)} ${r.nachtdienst ? "· Nachtdienst berücksichtigt" : ""}</p>
      <details class="rd-pruef" id="rd-pruef"><summary>Passt die Ampel zu dir?</summary><div id="rd-pruef-box"><p class="hint">Wird beim Öffnen gerechnet …</p></div></details>
      <details class="rd-own"><summary>Selbst entscheiden${own ? " · " + esc(own) : ""}</summary><form class="inline" id="rd-own"><label>Heute mache ich<input type="text" name="t" value="${esc(own || "")}" placeholder="z. B. 60 min locker statt Intervalle"></label><button class="btn" type="submit">Speichern</button></form></details>
      <p class="hint">Kein medizinisches Diagnoseinstrument. Fehlende Werte werden nicht durch «normal» ersetzt. Version ${esc(r.v)}.</p>`;
    const pr = $("rd-pruef");
    if (pr) pr.ontoggle = () => { if (pr.open) ampelPruefungZeigen(); };
    $("rd-own").onsubmit = async (e) => { e.preventDefault(); Inbox.data.notizen = Object.assign({}, Inbox.data.notizen, { ["plan-" + day]: e.target.t.value.trim() }); await Inbox.save(); V.heute(); };
    const v = $("today-verdict");
    v.className = "verdict" + (r.status === "vorsichtig" ? " warn" : r.status === "nicht beurteilbar" ? " muted" : "");
    v.textContent = r.empfehlung;
    $("rd-range").querySelectorAll("button").forEach((b) => { b.setAttribute("aria-pressed", String(+b.dataset.n === RD.n)); b.onclick = () => { RD.n = +b.dataset.n; V.heute(); }; });
    const T = F.readinessTrend(D.days, D.activities, V.befinden(), day, RD.n);
    if (window.V55) window.V55.verlauf(C, T);                    // V5.5: drei synchronisierte Mini-Grafiken
  };
})();
