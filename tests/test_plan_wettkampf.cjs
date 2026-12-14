// V9.99.63 wettkampf-liste-1.0 / loeschen-dialog-1.0: Wettkampfplan als Blatt und Rückfrage als niedriges Blatt (ohne Browser: Quelltext und CSS)
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const R = path.join(__dirname, "..");
const ui = fs.readFileSync(path.join(R, "js/v75-ui.js"), "utf8"), v7 = fs.readFileSync(path.join(R, "js/v7-ui.js"), "utf8"), css = fs.readFileSync(path.join(R, "css/v6.css"), "utf8");
const teil = (a, b) => { const i = ui.indexOf(a), j = ui.indexOf(b, i + 1); assert.ok(i > 0 && j > i, a); return ui.slice(i, j); };

test("Wettkampfplan: Titel, Pille «Hinzufügen» vor der Liste, Zeilen mit Datum, Name, Priorität und Kategorie", () => {
  const z = teil("function rennenBlatt(i, zur)", "const zahlLesen");
  for (const t of ["Wettkampfplan", 'class="rn-add"', "data-rn-neu", "rn-liste", "rn-zeile", "rn-dat", "rn-prio rn-p", "rn-kat", "Strecke eintragen"]) assert.ok(z.includes(t), t);
  assert.ok(z.indexOf("rn-add") < z.indexOf("rn-liste"), "Pille steht vor der Liste");
  assert.match(z, /rennenDetail\(i, b\.dataset\.rn, liste\)/); assert.match(z, /rennenEdit\(i, null, liste\)/);
});
test("Plan verwalten: «Wettkampfplan» öffnet das Blatt über V75UI.rennenListe", () => {
  assert.match(v7, /z === "plan-rennen" && U75 && U75\.rennenListe/);
  assert.match(ui, /M\.rennenListe = function \(zurueck\)/);
});
test("Rückfrage: bestaetigen() als Blatt mit Abbrechen und Löschen, kein confirm()", () => {
  const z = teil("function bestaetigen(ov, o)", "function rennenBlatt");
  for (const t of ["alertdialog", "data-dlg-nein", "data-dlg-ja", "Abbrechen", "Escape", "Promise"]) assert.ok(z.includes(t), t);
  assert.ok(!/\bconfirm\s*\(/.test(z));
});
test("Löschen und Ausblenden fragen in Detail und Schritten über bestaetigen() nach", () => {
  assert.ok((ui.match(/await bestaetigen\(ov,/g) || []).length === 2);
  assert.ok(!ui.includes("Wirklich löschen?") && !ui.includes("Wirklich ausblenden?"));
});
test("CSS: neue Blöcke nur mit Variablen", () => {
  for (const k of ["V9.99.63 wettkampf-liste-1.0", "V9.99.63 loeschen-dialog-1.0"]) {
    const i = css.indexOf(k); assert.ok(i > 0, k);
    const j = css.indexOf("/* ----------", i + 10), blk = css.slice(i, j > 0 ? j : undefined);
    assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(blk) && !/rgba\(|color-mix\(|\binset:/.test(blk), k);
  }
});
