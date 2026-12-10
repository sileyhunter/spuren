/* V9.99.4 rennen-1.0 (Silas 9.12.2026: «vergangene Rennen speichern, damit man Vergleiche ziehen kann»): Rennergebnisse aus den eigenen Aktivitäten.
   Reine Rechnung (ohne DOM, ohne Daten zu verändern). Die Rennen stehen in D.rennen_ergebnisse – eine eigene Liste, nicht in der Rennliste des Plans
   (config.races / pe-rennen steuern Phasen, Taper und Erholung; vergangene Einträge dort würden den Plan beeinflussen).
   Eintrag: { id, name, datum, sport: lauf|rad|triathlon, serie?: «bike-marathon» (gleicher Wettkampf über die Jahre), serie_name?, aktivitaeten: [Garmin-IDs der Teile in Reihenfolge],
   notiz?, offiziell?: { zeit_s, platz?, von?, liste?, kat?: { name, platz, von? }, quelle? } (V9.99.15: offizielle Zeit und Platz aus der Rangliste) }. Alle Zahlen kommen aus den Aktivitäten (km, hm, dur, el, hr, watt, np, tss, dr, sp, zones); es wird nichts geschätzt. */
(function () {
  "use strict";
  const RN = { VERSION: "rennen-1.0", OFFIZIELL_VERSION: "rennen-offiziell-1.0", SPORTEN: ["lauf", "rad", "triathlon"], MAX: 60, OFFIZIELL_MAX_S: 48 * 3600 };
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const istDatum = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T12:00:00Z"));

  const ganz = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
  /** V9.99.15 rennen-offiziell-1.0: die offizielle Zeit und der Platz aus der Rangliste → Fehlertext oder null (gleiche Regeln wie tools/merge_daily.py _offiziell_pruefen). */
  RN.offiziellPruefen = function (o) {
    if (!o || typeof o !== "object" || Array.isArray(o)) return "offizielle Zeit: kein Eintrag";
    if (!ganz(o.zeit_s, 60, RN.OFFIZIELL_MAX_S)) return "offizielle Zeit: ganze Sekunden zwischen 1 Minute und 48 Stunden";
    if (o.platz != null && !ganz(o.platz, 1, 99999)) return "offizieller Platz: ganze Zahl ab 1";
    if (o.von != null && (o.platz == null || !ganz(o.von, o.platz, 99999))) return "offiziell «von»: ganze Zahl, nicht kleiner als der Platz, und nur mit Platz";
    if (o.liste != null && !(typeof o.liste === "string" && o.liste.length >= 1 && o.liste.length <= 40)) return "offiziell: Rangliste 1–40 Zeichen";
    if (o.quelle != null && !(typeof o.quelle === "string" && o.quelle.length >= 1 && o.quelle.length <= 40)) return "offiziell: Quelle 1–40 Zeichen";
    if (o.kat != null) {
      const k = o.kat;
      if (!k || typeof k !== "object" || Array.isArray(k) || !(typeof k.name === "string" && k.name.length >= 1 && k.name.length <= 20) || !ganz(k.platz, 1, 99999)) return "offiziell: Kategorie mit Name und Platz";
      if (k.von != null && !ganz(k.von, k.platz, 99999)) return "offiziell: Kategorie «von» nicht kleiner als der Platz";
    }
    return null;
  };
  /** Offizielle Zeit aus Text → ganze Sekunden (abgeschnitten, wie in den Ranglisten) oder null. «1:27:13», «1:27:13,4», «27:13». */
  RN.zeitLesen = function (t) {
    const m = /^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,]\d{1,2})?\s*$/.exec(String(t == null ? "" : t));
    if (!m) return null;
    const h = m[1] != null ? +m[1] : 0, mi = +m[2], se = +m[3];
    if (se > 59 || mi > 59) return null;
    const s = h * 3600 + mi * 60 + se;
    return s >= 60 && s <= RN.OFFIZIELL_MAX_S ? s : null;
  };

  /** Ein Eintrag der Liste → Fehlertext oder null. */
  RN.pruefen = function (r) {
    if (!r || typeof r !== "object" || Array.isArray(r)) return "Rennen: kein Eintrag";
    if (typeof r.id !== "string" || !/^[a-z0-9-]{1,60}$/.test(r.id)) return "Rennen: Kennung fehlt";
    if (typeof r.name !== "string" || r.name.trim().length < 1 || r.name.length > 80) return "Rennen: Name 1–80 Zeichen";
    if (!istDatum(r.datum)) return "Rennen: Datum fehlt";
    if (!RN.SPORTEN.includes(r.sport)) return "Rennen: Sportart lauf, rad oder triathlon";
    if (r.serie != null && !(typeof r.serie === "string" && /^[a-z0-9-]{1,40}$/.test(r.serie))) return "Rennen: Serie nur Kleinbuchstaben, Ziffern und Bindestrich";
    if (!Array.isArray(r.aktivitaeten) || !r.aktivitaeten.length || r.aktivitaeten.length > 5 || !r.aktivitaeten.every((x) => typeof x === "string" && x)) return "Rennen: 1–5 Aktivitäten";
    if (r.offiziell != null) { const f = RN.offiziellPruefen(r.offiziell); if (f) return "Rennen: " + f; }
    return null;
  };

  /** Zeit als h:mm:ss (unter einer Stunde m:ss). */
  RN.hms = function (s) {
    if (!isNum(s) || s < 0) return "–";
    const t = Math.round(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60, z = (n) => String(n).padStart(2, "0");
    return h ? `${h}:${z(m)}:${z(x)}` : `${m}:${z(x)}`;
  };
  RN.pace = (s) => (isNum(s) && s > 0 ? `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}` : "–");

  /** Kennzahlen einer Aktivität (alles aus den Feldern der Aktivität; fehlende bleiben null). */
  RN.teil = function (a) {
    const km = isNum(a.km) && a.km > 0 ? a.km : null, dur = isNum(a.dur) && a.dur > 0 ? a.dur : null, el = isNum(a.el) && a.el > 0 ? a.el : dur;
    const z = Array.isArray(a.zones) && a.zones.length === 5 ? a.zones : null, zs = z ? z.reduce((s, v) => s + (v || 0), 0) : 0;
    const dr = a.dr && isNum(a.dr.x1) && isNum(a.dr.x2) ? a.dr : null;
    return {
      id: a.id, sport: a.sport, typ: a.typ || null, name: a.name || "", datum: a.date, start: a.start || null, t0: isNum(a.t0) ? a.t0 : null,
      zeit_s: el, bewegt_s: dur, km, hm: isNum(a.hm) ? a.hm : null, hr: isNum(a.hr) ? a.hr : null, watt: isNum(a.watt) && a.watt > 0 ? a.watt : null, np: isNum(a.np) && a.np > 0 ? a.np : null,
      tss: isNum(a.tss) ? a.tss : null,
      kmh: km && dur ? Math.round((km / (dur / 3600)) * 100) / 100 : null, pace_s: km && dur ? Math.round((dur / km) * 10) / 10 : null,
      zonen_pct: z && zs > 0 ? z.map((v) => Math.round(((v || 0) / zs) * 100)) : null,
      haelften: dr ? { einheit: dr.unit || null, x1: dr.x1, x2: dr.x2, h1: isNum(dr.h1) ? dr.h1 : null, h2: isNum(dr.h2) ? dr.h2 : null } : null,
      splits: Array.isArray(a.sp) ? a.sp.filter((s) => s && isNum(s.von) && isNum(s.bis)).map((s) => ({ von: s.von, bis: s.bis, pace: isNum(s.pace) ? s.pace : null, hr: isNum(s.hr) ? s.hr : null })) : [],
    };
  };

  /** Grenzen einer Skala des aktiven Zonenprofils: { lt1, lt2 } (Z2/Z3 und Z3/Z4) und die Zonenliste. */
  function skalaGrenzen(profil, disziplin, metrik) {
    const sc = profil && (profil.skalen || []).find((x) => x.disziplin === disziplin && x.metrik === metrik);
    if (!sc) return null;
    const bis = (n) => { const z = (sc.zonen || []).find((x) => x.z === n); return z && isNum(z.bis) ? z.bis : null; };
    return { lt1: bis("Z2"), lt2: bis("Z3"), zonen: sc.zonen || [], unit: sc.unit || "" };
  }
  /** Zone eines Werts: pace (fallend: langsam → schnell) oder aufsteigend (Puls). */
  function zoneVon(zonen, wert, pace) {
    for (const z of zonen) {
      const ab = z.von == null || (pace ? wert <= z.von : wert >= z.von), unter = z.bis == null || (pace ? wert > z.bis : wert < z.bis);
      if (ab && unter) return z.z;
    }
    return null;
  }
  /** Einordnung eines Lauf-Teils gegen die Grenzen des aktiven Profils (nicht gegen die Zonen am Renntag): Tempo gegen LT1 und LT2 (s/km), Puls gegen LT1 und LT2 (bpm). */
  RN.einordnung = function (teil, profil) {
    if (!teil || teil.sport !== "lauf" || !profil) return null;
    const P = skalaGrenzen(profil, "lauf", "pace"), H = skalaGrenzen(profil, "lauf", "puls");
    const o = { profil: profil.name || profil.id || null, gueltig_ab: profil.gueltig_ab || null };
    if (P && isNum(teil.pace_s) && isNum(P.lt1) && isNum(P.lt2)) {
      o.tempo = { pace_s: teil.pace_s, zone: zoneVon(P.zonen, teil.pace_s, true), lt1_s: P.lt1, lt2_s: P.lt2, gegen_lt2_s: Math.round(teil.pace_s - P.lt2), gegen_lt1_s: Math.round(teil.pace_s - P.lt1) };
    }
    if (H && isNum(teil.hr) && isNum(H.lt1) && isNum(H.lt2)) {
      o.puls = { hr: teil.hr, zone: zoneVon(H.zonen, teil.hr, false), lt1: H.lt1, lt2: H.lt2, gegen_lt2: Math.round(teil.hr - H.lt2), gegen_lt1: Math.round(teil.hr - H.lt1) };
    }
    return o.tempo || o.puls ? o : null;
  };

  /** Ein Rennen aus dem Eintrag und den Aktivitäten: Teile, Gesamtzeit, Hinweise. profil = aktives Zonenprofil (für die Einordnung der Läufe) oder null. */
  RN.rennen = function (r, aktivitaeten, profil) {
    const byId = new Map((aktivitaeten || []).map((a) => [a.id, a]));
    const teile = [], fehlt = [];
    for (const id of r.aktivitaeten) { const a = byId.get(id); if (a) teile.push(RN.teil(a)); else fehlt.push(id); }
    const hinweise = [];
    if (fehlt.length) hinweise.push(`${fehlt.length} Aktivität${fehlt.length > 1 ? "en" : ""} nicht in den Daten gefunden.`);
    let gesamt = null, uebergaenge = null;
    if (teile.length === 1) gesamt = teile[0].zeit_s;
    else if (teile.length > 1) {
      if (teile.every((t) => isNum(t.t0) && isNum(t.zeit_s))) {
        const ende = teile[teile.length - 1].t0 + teile[teile.length - 1].zeit_s;
        gesamt = Math.round(ende - teile[0].t0);
        uebergaenge = teile.slice(1).map((t, i) => Math.max(0, Math.round(t.t0 - (teile[i].t0 + teile[i].zeit_s))));
        if (!r.offiziell) hinweise.push("Gesamtzeit aus den Aufzeichnungen (Start des ersten bis Ende des letzten Teils); die offizielle Zeit kann um Sekunden bis Minuten abweichen.");
      } else gesamt = teile.reduce((s, t) => s + (t.zeit_s || 0), 0);
    }
    const km = teile.reduce((s, t) => s + (t.km || 0), 0), hm = teile.reduce((s, t) => s + (t.hm || 0), 0);
    const lauf = teile.find((t) => t.sport === "lauf");
    return {
      id: r.id, name: r.name, datum: r.datum, sport: r.sport, serie: r.serie || null, serie_name: r.serie_name || null, notiz: r.notiz || null,
      teile, gesamt_s: gesamt, offiziell: r.offiziell && isNum(r.offiziell.zeit_s) ? r.offiziell : null,
      diff_s: r.offiziell && isNum(r.offiziell.zeit_s) && isNum(gesamt) ? Math.round(gesamt - r.offiziell.zeit_s) : null, uebergaenge_s: uebergaenge, km: km || null, hm: teile.some((t) => t.hm != null) ? hm : null, hinweise,
      einordnung: lauf ? RN.einordnung(lauf, profil) : null,
    };
  };

  /** Alle Rennen, neueste zuerst; ungültige Einträge werden mit Grund übersprungen. */
  RN.alle = function (D, profil) {
    const liste = Array.isArray(D && D.rennen_ergebnisse) ? D.rennen_ergebnisse.slice(0, RN.MAX) : [];
    const out = [], uebersprungen = [], ids = new Set();
    for (const r of liste) {
      const f = RN.pruefen(r) || (ids.has(r.id) ? "Rennen: Kennung doppelt" : null);
      if (f) { uebersprungen.push({ id: r && r.id, grund: f }); continue; }
      ids.add(r.id);
      out.push(RN.rennen(r, (D && D.activities) || [], profil));
    }
    out.sort((a, b) => (a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0));
    return { rennen: out, uebersprungen };
  };

  /** Das Hauptteil eines Rennens für Vergleiche: bei einem Teil der Teil, sonst keiner (Triathlon wird nach Teilen verglichen). */
  const hauptteil = (r) => (r.teile.length === 1 ? r.teile[0] : null);
  /** Serien (gleicher Wettkampf über die Jahre): je Serie die Rennen aufsteigend nach Datum mit Unterschied zum Vorjahr. Nur Serien mit mindestens zwei Rennen. */
  RN.serien = function (rennen) {
    const m = new Map();
    for (const r of rennen) if (r.serie) { if (!m.has(r.serie)) m.set(r.serie, []); m.get(r.serie).push(r); }
    const out = [];
    for (const [id, L] of m) {
      if (L.length < 2) continue;
      L.sort((a, b) => (a.datum < b.datum ? -1 : 1));
      const zeilen = L.map((r, i) => {
        const t = hauptteil(r), v = i ? hauptteil(L[i - 1]) : null;
        const d = (a, b) => (isNum(a) && isNum(b) ? Math.round((a - b) * 10) / 10 : null);
        return { id: r.id, name: r.name, jahr: +r.datum.slice(0, 4), datum: r.datum, gesamt_s: r.gesamt_s, off_s: r.offiziell ? r.offiziell.zeit_s : null, platz: r.offiziell && isNum(r.offiziell.platz) ? r.offiziell.platz : null, von: r.offiziell && isNum(r.offiziell.von) ? r.offiziell.von : null, aid: t ? t.id : null, sport: t ? t.sport : null, km: t && t.km, hm: t && t.hm, kmh: t && t.kmh, hr: t && t.hr, watt: t && t.watt, np: t && t.np, tss: t && t.tss,
          h1: t && t.haelften && t.haelften.h1, h2: t && t.haelften && t.haelften.h2,
          diff: v && t ? { hr: d(t.hr, v.hr), kmh: d(t.kmh, v.kmh), np: d(t.np, v.np), km: d(t.km, v.km) } : null };
      });
      const k = zeilen.map((z) => z.km).filter(isNum), verschieden = k.length > 1 && (Math.max(...k) - Math.min(...k)) / Math.min(...k) > 0.05;
      out.push({ serie: id, name: L[L.length - 1].serie_name || L[L.length - 1].name, zeilen, strecken_verschieden: verschieden });
    }
    return out;
  };


  /* ---- V9.99.6 rennen-erfassen-1.0: Rennen auf der Seite eintragen, ändern, löschen (reine Rechnung, ohne DOM) ---- */
  const UML = { ä: "ae", ö: "oe", ü: "ue", ß: "ss", é: "e", è: "e", à: "a", ê: "e", ç: "c" };
  /** Text → Kennung aus Kleinbuchstaben, Ziffern und Bindestrichen (höchstens `max` Zeichen). */
  RN.slug = function (t, max) {
    const s = String(t == null ? "" : t).toLowerCase().replace(/[äöüßéèàêç]/g, (c) => UML[c]).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return s.slice(0, max || 60).replace(/-+$/g, "");
  };
  /** Kennung eines neuen Rennens: Name und Datum; bei Gleichheit mit einem vorhandenen wird -2, -3 … angehängt. */
  RN.neueId = function (name, datum, vorhanden) {
    const basis = (RN.slug(name, 48) || "rennen") + "-" + String(datum || "").replace(/[^0-9]/g, "");
    const ids = new Set(vorhanden || []);
    let id = basis.slice(0, 60), n = 2;
    while (ids.has(id)) { const z = "-" + n++; id = basis.slice(0, 60 - z.length) + z; }
    return id;
  };
  /** Aktivitäten, die zu einem Rennen an diesem Tag gehören können (nach Startzeit): Laufen nur Läufe, Rad nur Rad, Triathlon Schwimmen/Rad/Lauf. */
  RN.kandidaten = function (activities, datum, sport) {
    const erlaubt = sport === "triathlon" ? ["schwimm", "rad", "lauf"] : sport === "lauf" ? ["lauf"] : sport === "rad" ? ["rad"] : [];
    return (activities || []).filter((a) => a && a.date === datum && erlaubt.includes(a.sport) && a.id != null)
      .sort((a, b) => (isNum(a.t0) && isNum(b.t0) ? a.t0 - b.t0 : String(a.start || "").localeCompare(String(b.start || ""))))
      .map((a) => ({ id: String(a.id), sport: a.sport, name: a.name || "", km: isNum(a.km) ? a.km : null, dauer_s: isNum(a.el) ? a.el : isNum(a.dur) ? a.dur : null, start: a.start || null }));
  };
  /** Eingabe aus dem Formular → { eintrag } oder { fehler }. Die Reihe ist optional (Name der Reihe, daraus wird die Kennung gebildet). */
  RN.aus = function (f, activities, vorhandeneIds) {
    const name = String((f && f.name) || "").trim(), notiz = String((f && f.notiz) || "").trim();
    const sp = f && f.sport;
    const ak = Array.isArray(f && f.aktivitaeten) ? f.aktivitaeten.map(String) : [];
    if (!name) return { fehler: "Bitte einen Namen eingeben." };
    if (!istDatum(f.datum)) return { fehler: "Bitte ein Datum wählen." };
    if (!RN.SPORTEN.includes(sp)) return { fehler: "Bitte die Sportart wählen." };
    if (!ak.length) return { fehler: "Bitte mindestens eine Aktivität wählen." };
    if (ak.length > 5) return { fehler: "Höchstens fünf Aktivitäten." };
    const byId = new Map((activities || []).map((a) => [String(a.id), a]));
    if (!ak.every((i) => byId.has(i))) return { fehler: "Eine gewählte Aktivität gibt es nicht mehr." };
    const e = { id: f.id || RN.neueId(name, f.datum, vorhandeneIds), name: name.slice(0, 80), datum: f.datum, sport: sp, aktivitaeten: ak };
    const sn = String((f && f.serie_name) || "").trim();
    if (sn) { const sid = RN.slug(f.serie || sn, 40); if (!sid) return { fehler: "Der Name der Reihe braucht Buchstaben oder Ziffern." }; e.serie = sid; e.serie_name = sn.slice(0, 80); }
    if (notiz) e.notiz = notiz.slice(0, 500);
    const ozt = String((f && f.off_zeit) || "").trim(), opl = String((f && f.off_platz) || "").trim(), ovo = String((f && f.off_von) || "").trim();
    if (ozt || opl || ovo) {   // V9.99.15 rennen-offiziell-1.0: offizielle Zeit (freiwillig); Liste, Kategorie und Quelle eines vorhandenen Eintrags bleiben erhalten
      if (!ozt) return { fehler: "Zum Platz gehört die offizielle Zeit: bitte auch die Zeit eintragen." };
      const zs = RN.zeitLesen(ozt);
      if (zs == null) return { fehler: "Offizielle Zeit bitte als h:mm:ss eintragen, z. B. 1:27:13." };
      const o = Object.assign({}, f.off_alt && typeof f.off_alt === "object" && !Array.isArray(f.off_alt) ? f.off_alt : {}, { zeit_s: zs });
      if (opl) { if (!/^\d{1,5}$/.test(opl) || +opl < 1) return { fehler: "Der Platz ist eine ganze Zahl ab 1." }; o.platz = +opl; } else { delete o.platz; delete o.von; delete o.kat; }
      if (ovo) { if (!opl) return { fehler: "«Von» braucht den Platz." }; if (!/^\d{1,5}$/.test(ovo) || +ovo < +opl) return { fehler: "«Von» ist eine ganze Zahl, nicht kleiner als der Platz." }; o.von = +ovo; } else delete o.von;
      e.offiziell = o;
    }
    const fehler = RN.pruefen(e);
    return fehler ? { fehler } : { eintrag: e };
  };
  /** Liste der Daten mit den Eingaben auf diesem Gerät: lokale Fassung ersetzt gleiche Kennung, entfernte fallen weg; lokale tragen _lokal. */
  RN.zusammen = function (daten, lokal, entfernt) {
    const m = new Map();
    for (const e of Array.isArray(daten) ? daten : []) if (e && e.id) m.set(e.id, e);
    for (const e of Array.isArray(lokal) ? lokal : []) if (e && e.id) m.set(e.id, Object.assign({}, e, { _lokal: true }));
    for (const id of Array.isArray(entfernt) ? entfernt : []) m.delete(id);
    return [...m.values()];
  };

  if (typeof module !== "undefined" && module.exports) module.exports = RN;
  if (typeof window !== "undefined") window.RN = RN;
})();
