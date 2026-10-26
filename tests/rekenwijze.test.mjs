// Controle van de stoplichten in compute() tegen de wettekst (keuring 26-10-2026, F1 tot en met F6).
// Draaien: node tests/rekenwijze.test.mjs (geen netwerk, geen afhankelijkheden).
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const script = fs.readFileSync(path.join(here, "..", "script.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(here, "..", "index.html"), "utf8");

function draai(invoer) {
  const waarden = { nlfr_usage: "rp", nlfr_age: "yes", nlfr_stage: "before", nlfr_work: "combo", nlfr_mpr_path: "geste", ...invoer };
  const els = {};
  const el = (id) => els[id] || (els[id] = {
    id, value: waarden[id] ?? "", innerHTML: "", textContent: "", style: {}, hidden: false,
    classList: { add() {}, remove() {} }, addEventListener(t, f) { (this.h ||= {})[t] = f; }, scrollIntoView() {},
  });
  const ctx = { document: { getElementById: el }, console, navigator: {}, fetch: () => Promise.reject(new Error("geen netwerk")) };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(script, ctx);
  el("nlfr_calc_btn").h.click();
  const kleur = { "#1b5e20": "green", "#8a5a00": "amber", "#8a1f1f": "red" };
  const kaarten = el("nlfr_cards").innerHTML.split('<div class="nlfr-card">').slice(1).map((k) => {
    const m = /color:(#[0-9a-f]{6});[^>]*>([^<]*)<\/span>/.exec(k);
    return { kleur: kleur[m[1]], label: m[2], tekst: k.replace(/<[^>]+>/g, " ") };
  });
  const [mpr, cee, ptz, tva] = kaarten;
  return { mpr, cee, ptz, tva, plan: el("nlfr_plan").value, combo: el("nlfr_combo_block").innerHTML };
}

const fouten = [];
const is = (naam, werkelijk, verwacht) => { if (werkelijk !== verwacht) fouten.push(`${naam}: ${werkelijk} in plaats van ${verwacht}`); else console.log(`ok   ${naam}`); };
const bevat = (naam, tekst, deel) => { if (!tekst.includes(deel)) fouten.push(`${naam}: tekst mist "${deel}"`); else console.log(`ok   ${naam}`); };

// Basis blijft groen: hoofdverblijf, 15 jaar of ouder, niets getekend, warmtepomp per maatregel
{ const r = draai({ nlfr_work: "combo" }); is("basis MPR groen", r.mpr.kleur, "green"); is("basis CEE groen", r.cee.kleur, "green"); is("basis btw groen", r.tva.kleur, "green"); is("basis ptz groen", r.ptz.kleur, "green"); }

// F1: tweede woning en ouderdom
is("F1 tweede woning MPR rood", draai({ nlfr_usage: "second" }).mpr.kleur, "red");
is("F1 woning jonger dan 2 jaar MPR rood", draai({ nlfr_age: "no" }).mpr.kleur, "red");
{ const r = draai({ nlfr_age: "mid" }); is("F1 woning van 2 tot 15 jaar MPR niet groen", r.mpr.kleur, "amber"); bevat("F1 uitleg stookolietank", r.mpr.tekst, "stookolietank"); is("F1 2 tot 15 jaar: btw blijft groen", r.tva.kleur, "green"); is("F1 2 tot 15 jaar: ptz blijft groen", r.ptz.kleur, "green"); }
is("F1 15 jaar of ouder blijft groen", draai({ nlfr_age: "yes", nlfr_work: "heat" }).mpr.kleur === "red", false);

// F2: isolatie en ventilatie per maatregel
is("F2 isolatie par geste MPR rood", draai({ nlfr_work: "envelope", nlfr_mpr_path: "geste" }).mpr.kleur, "red");
is("F2 ventilatie par geste MPR rood", draai({ nlfr_work: "vent", nlfr_mpr_path: "geste" }).mpr.kleur, "red");
is("F2 isolatie bij rénovation d'ampleur niet rood", draai({ nlfr_work: "envelope", nlfr_mpr_path: "ampleur" }).mpr.kleur, "green");
is("F2 warmtepomp par geste groen", draai({ nlfr_work: "combo", nlfr_mpr_path: "geste" }).mpr.kleur, "green");
is("F2 ketel par geste niet groen", draai({ nlfr_work: "heat", nlfr_mpr_path: "geste" }).mpr.kleur, "amber");

// F3: CEE na ondertekening
{ const r = draai({ nlfr_stage: "signed" }); is("F3 devis getekend CEE oranje", r.cee.kleur, "amber"); bevat("F3 melding 14 dagen", r.cee.tekst, "14 dagen na de ondertekening van het devis"); bevat("F3 actieplan", r.plan, "14 dagen na de ondertekening"); }
is("F3 werk gestart CEE rood", draai({ nlfr_stage: "started" }).cee.kleur, "red");
is("F3 offertes ontvangen CEE groen", draai({ nlfr_stage: "quotes" }).cee.kleur, "green");

// F4: CEE bij rénovation d'ampleur
{ const r = draai({ nlfr_mpr_path: "ampleur" }); is("F4 ampleur CEE niet groen", r.cee.kleur, "amber"); bevat("F4 Anah verzilvert", r.cee.tekst, "verzilvert de Anah de CEE"); if (/CEE cumul met MPR\/éco-PTZ is toegestaan/.test(r.plan)) fouten.push("F4 actieplan zegt nog dat CEE-cumul zonder voorbehoud is toegestaan"); else console.log("ok   F4 actieplan"); }
is("F4 par geste CEE groen", draai({ nlfr_mpr_path: "geste" }).cee.kleur, "green");

// F5: éco-PTZ voor verhuur
{ const r = draai({ nlfr_usage: "rent" }); is("F5 verhuur ptz oranje", r.ptz.kleur, "amber"); bevat("F5 hoofdverblijf van de huurder", r.ptz.tekst, "hoofdverblijf"); }
is("F5 tweede woning ptz rood", draai({ nlfr_usage: "second" }).ptz.kleur, "red");
is("F5 verhuur in woning jonger dan 2 jaar rood", draai({ nlfr_usage: "rent", nlfr_age: "no" }).ptz.kleur, "red");

// F6: btw bij ketel
{ const r = draai({ nlfr_work: "heat" }); is("F6 ketel btw niet groen", r.tva.kleur, "amber"); bevat("F6 20% sinds 1 maart 2025", r.tva.tekst, "20% btw"); }
is("F6 isolatie btw groen", draai({ nlfr_work: "envelope" }).tva.kleur, "green");

// Teksten
if (/acceptatie/.test(script + indexHtml)) fouten.push('"acceptatie" staat nog in de tool; de grens is het ontvangstbewijs van de Anah'); else console.log("ok   geen 'na acceptatie' meer");
if (/≥ 2 jaar/.test(indexHtml)) fouten.push('Het label "≥ 2 jaar" staat nog in de keuzelijst'); else console.log("ok   label ouderdom per regeling");
if (/[—–]/.test(script.replace(/\/\*[\s\S]*?\*\//, "").split("\n").filter((r) => !/^\s*\/\//.test(r) && !/SUBSIDIE-ROUTE/.test(r)).join("\n"))) console.log("info lange streepjes in script.js (bestaand: actieplan-kop)");

if (fouten.length) { console.log(`\n${fouten.length} afwijking(en):`); fouten.forEach((m) => console.log(`FOUT ${m}`)); process.exit(1); }
console.log("\nAlle stoplichttests komen overeen met de wettekst.");
