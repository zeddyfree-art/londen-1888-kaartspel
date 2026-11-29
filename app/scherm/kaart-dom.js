// Een kaart tekenen: CSS en SVG, de afbeelding bovenaan. Namen en getallen komen nooit uit een afbeelding.
import { el, bg, ICOON, STATUSICOON, KENMERKICOON, art } from "./gemeen.js";
import { kaartDef, B, metTalisman } from "../motor/bibliotheek.js";
import { waanzinInStapel } from "../motor/gevecht.js";
import { kaartTekst, STATUSNAAM, kenmerkNaam, kenmerkUitleg } from "../motor/tekst.js";

const SOORTNAAM = { bondgenoot: "bondgenoot", barricade: "barricade", ritueel: "ritueel", spul: "spul", spreuk: "spreuk", middeltje: "middeltje", waanzin: "waanzin", vijand: "vijand", held: "held" };

export function randKlasse(def) {
  if (def.soort === "held") return "held";
  if (def.soort === "vijand") return def.baas ? "baas" : "vijand";
  if (def.soort === "waanzin") return "waanzin";
  return def.klasse || "londen";
}

const isOccult = d => !!(d.effectVerlicht || d.bijToeslaanVerlicht || d.reactieVerlicht || d.occult);

/** De kenmerken die bepalen wie een kaart aanvalt, als kleine tekens naast het sterretje. */
function kenmerkTekens(kenmerken = []) {
  const lijst = kenmerken.filter(k => KENMERKICOON[k]);
  if (!lijst.length) return null;
  return el("div", { class: "kenmerktekens" }, lijst.map(k => {
    const label = `${kenmerkNaam(k)}: ${kenmerkUitleg(k)}`;
    return el("span", { class: `kenmerkteken ${k}`, title: label, "aria-label": label, html: KENMERKICOON[k] });
  }));
}

function stat(soort, waarde, extra = "") {
  const svg = soort === "teller" ? (waarde <= 1 ? ICOON.tellerNul : ICOON.teller) : ICOON[soort];
  return el("div", { class: `stat ${soort} ${extra}`, html: svg }, String(waarde));
}

export function chips(statussen = {}, trofeeen = 0) {
  const c = el("div", { class: "statussen" });
  const lijst = Object.entries(statussen).filter(([, n]) => n > 0);
  if (trofeeen) lijst.push(["trofee", trofeeen]);
  for (const [s, n] of lijst) {
    const naam = s === "trofee" ? "Trofee" : STATUSNAAM[s];
    const label = `${naam} × ${n}`;
    c.append(el("span", { class: `chip ${s}`, title: label, "aria-label": label },
      el("i", { html: STATUSICOON[s] }), el("b", {}, String(n))));
  }
  if (lijst.length > 3) c.append(el("span", { class: "statusrest" }, `+${lijst.length - 3}`));
  return c;
}

function geestFiche(klasse, waarde, uitleg) {
  return el("span", { class: `geestfiche ${klasse}`, title: uitleg, "aria-label": uitleg },
    el("i", { html: ICOON.geest }), el("b", {}, String(waarde)));
}

// Eén fiche per aanleiding, zodat een trek- of toeslaaneffect geen speelprijs lijkt.
function geestWerking(k, def) {
  const groepen = [
    ["Bij spelen", def.effect, def.effectVerlicht], ["Bij toeslaan", def.bijToeslaan, def.bijToeslaanVerlicht],
    ["Bij trekken", def.bijTrekken],
  ];
  for (const [wanneer, normaal, verlicht] of groepen) {
    const waarde = lijst => (lijst || []).filter(e => e.doe === "geest").reduce((n, e) => n + e.aantal, 0);
    const toon = (n, klasse) => {
      if (!n) return;
      const getal = n > 0 ? `+${n}` : `−${-n}`;
      k.append(geestFiche("geestwerking " + klasse, getal, `${wanneer}: ${getal} Geest`));
    };
    toon(waarde(normaal), verlicht ? "bij-normaal" : "");
    if (verlicht) toon(waarde(verlicht), "bij-verlichting");
  }
}

function onweer() {
  return el("div", { class: "onweer", "aria-hidden": "true", html:
    '<svg viewBox="0 0 100 140" preserveAspectRatio="none"><path d="M76 -3 60 22 69 19 50 46 58 43 29 81 45 52 37 55 56 28 49 31Z"/><path d="m54 40 14-4 10-13-7 17-19 7zM45 57 30 60 20 74 27 57 49 51z"/></svg>' });
}

// Statuslagen: elke status een eigen laag boven het portret, in een vaste volgorde (onder → boven),
// zodat ze elkaar niet bedekken. De sterkte (--n) groeit mee met het aantal stapels, tot 5.
export const LAAGVOLGORDE = ["woede", "pest", "doorns", "inkt", "vervloekt", "angst", "bekoring", "mist", "gezegend", "bescherming"];
export function statusLagen(statussen = {}) {
  return el("div", { class: "statuslagen", "aria-hidden": "true" },
    LAAGVOLGORDE.filter(s => statussen[s] > 0).map(s => el("div", { class: `laag ${s}`, style: { "--n": String(Math.min(5, statussen[s])) } },
      s === "pest" ? [el("i"), el("i"), el("i")] : s === "woede" ? [el("i"), el("i")] : s === "mist" ? [el("i"), el("i")] : null)));
}

/**
 * Een kaart uit de hand, de stapel of de winkel.
 * opties: { inst, geestKost, klein }
 */
/* De klasse waarmee nu gespeeld wordt. Kennis betaalt geen extra Geest voor verlichte teksten
   (klasseregel verlichtZonderPrijs, zie gevecht.js); de kaarten laten die prijs dan ook weg. */
let speelklasse = null;
export function zetSpeelklasse(klasse) { speelklasse = klasse || null; }
const verlichtGratis = () => !!(speelklasse && B().klassen[speelklasse]?.verlichtZonderPrijs);
/** De kaart zoals hij voor deze klasse werkt: bij Kennis zonder "Je verliest Geest" in de verlichte speeltekst. */
export function voorSpeler(def) {
  if (!def?.effectVerlicht || !verlichtGratis() || !def.effectVerlicht.some(e => e.doe === "geest" && e.aantal < 0)) return def;
  return { ...def, effectVerlicht: def.effectVerlicht.filter(e => !(e.doe === "geest" && e.aantal < 0)), verlichtPrijsVervalt: true };
}

export function kaartEl(id, opties = {}) {
  const inst = opties.inst || {};
  const def = voorSpeler(opties.def || metTalisman(kaartDef(id, inst.verbeterd), inst.talisman));
  const k = el("div", { class: `kaart ${randKlasse(def)} ${isOccult(def) ? "occult" : ""} ${inst.gewond ? "gewond" : ""}`, data: { id } });
  k.append(el("div", { class: "beeld", style: { backgroundImage: bg(def.art) } }));
  k.append(el("div", { class: "soortlabel" }, SOORTNAAM[def.soort] || def.soort));
  if (isOccult(def)) k.append(onweer());
  geestWerking(k, def);
  if (def.soort === "spreuk" || (def.soort === "ritueel" && def.geest)) {
    const kost = opties.geestKost ?? def.geest ?? 0;
    k.append(geestFiche("spreukkost", kost, `Kost ${kost} Geest`));
  }
  if (def.deductie) {
    const kost = opties.aanwijzingKost ?? def.deductie;
    k.append(el("span", { class: "aanwijzingfiche", title: `Deductie: kost ${kost} Aanwijzingen`, "aria-label": `Deductie: kost ${kost} Aanwijzingen` },
      el("i", { style: { backgroundImage: bg("fiches/aanwijzing.jpg") } }), el("b", {}, String(kost))));
  }
  if (def.overgelopen) k.append(el("div", { class: "gewondlabel overloper" }, "overgelopen"));
  if (def.statussen) k.append(chips(def.statussen));
  if (def.talisman) k.append(talismanTeken(def.talisman));
  if (inst.zegel) { k.classList.add("met-zegel"); k.append(lakzegel()); }
  if (inst.gewond) k.append(gewondTeken());
  if (def.isVerbeterd) { k.classList.add("verbeterd"); k.append(verbeterdTeken()); }
  k.append(el("div", { class: "naam" }, def.naam.replace(/\+$/, ""), def.isVerbeterd ? el("span", { class: "verbeterd-teken" }, " +") : null));
  const t = kaartTekst(def, { verbergTrofee: true });
  const vak = el("div", { class: "tekstvak" });
  vak.append(el("div", { class: "gt" }, t.tekst.join(" ") || (def.sfeer ? el("i", {}, def.sfeer) : "")));
  if (t.verlicht.length) vak.append(el("div", { class: "vt" }, t.verlicht.join(" ")));
  // wat er aan deze kaart hangt, onderaan in het tekstvak, in de kleur van het teken
  if (inst.zegel) vak.append(el("div", { class: "extraregel zegelregel" }, el("b", {}, "Zegel: "), "in je beginhand, gratis."));
  if (def.talisman) { const tl = B().talismannen[def.talisman]; vak.append(el("div", { class: "extraregel talismanregel" }, el("b", {}, "Talisman: "), tl.naam)); }
  if (inst.gewond) vak.append(el("div", { class: "extraregel gewondregel" }, el("b", {}, "Gewond: "), "half zo sterk tot hij verzorgd is."));
  k.append(vak);
  pasTekstIn(vak);
  let aanval = def.aanval, leven = def.leven;
  if (inst.gewond) { if (aanval) aanval = Math.floor(aanval / 2); if (leven) leven = Math.ceil(leven / 2); }
  if (aanval != null && def.soort !== "spul") { k.append(stat("aanval", aanval)); const kt = kenmerkTekens(def.kenmerken); if (kt) k.append(kt); }
  if (def.schroot != null) k.append(stat("schroot", def.schroot));
  else if (leven != null) k.append(stat("leven", leven));
  if (def.teller != null) k.append(stat("teller", def.teller));
  return k;
}

/** Een talisman hangt aan een koordje over het beeld. */
function talismanTeken(id) {
  const t = B().talismannen[id];
  const label = `Talisman, ${t.naam}: ${t.tekst}`;
  return el("div", { class: "talisman-teken", title: label, "aria-label": label },
    el("i", { class: "koord" }), el("span", { class: "bedel", style: { backgroundImage: bg(t.art) } }));
}

/** Een rood lakzegel: deze kaart zit altijd in je beginhand en kost geen beurt. */
function lakzegel() {
  const label = "Zegel: deze kaart zit altijd in je beginhand en kost geen beurt";
  return el("div", { class: "lakzegel", title: label, "aria-label": label, html:
    '<svg viewBox="0 0 40 40" aria-hidden="true"><path class="lak" d="M20 1.5c3.6-.3 5.6 2.4 8.6 2.9 3.6.6 5.4 3.3 6.8 6.5 1.3 2.9 3.6 5.1 3.1 9.1-.4 3.3-.6 6.2-2.9 8.6-2.3 2.6-3.9 5.6-7.6 6.6-3 .9-5.3 3.1-8.9 2.8-3.4-.3-5.8-1.9-8.6-3.4-3.1-1.6-5.3-3.5-6.7-6.8-1.2-2.9-3.6-5.4-3.2-9.1.4-3.4 2.2-5.8 3.9-8.4 1.9-2.8 3.8-5.4 7.2-6.6 3.1-1.1 5.1-1.9 8.3-2.2Z"/><circle class="rand" cx="20" cy="20" r="12.5"/><path class="z" d="M14.5 14h11l-11 12h11"/></svg>' });
}

/** Een groen plusje: de verbeterde versie van de kaart. */
function verbeterdTeken() {
  return el("div", { class: "verbeterdteken", title: "Verbeterd: deze kaart werkt sterker", "aria-label": "Verbeterd" }, "+");
}

/** Een verband: de bondgenoot is gewond. */
function gewondTeken() {
  const label = "Gewond: halve aanval en half Leven tot hij verzorgd wordt (Ziekenhuis of Logementen)";
  return el("div", { class: "gewondteken", title: label, "aria-label": label, html:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(-40 12 12)"><rect x="1.5" y="8" width="21" height="8" rx="4" fill="#f3e6cf" stroke="#7a1d14" stroke-width="1.2"/><rect x="9" y="8" width="6" height="8" fill="#d9c2a0" stroke="#7a1d14" stroke-width="1"/><circle cx="11" cy="10.5" r=".7" fill="#a8342a"/><circle cx="13" cy="13.5" r=".7" fill="#a8342a"/><circle cx="12.6" cy="10.8" r=".6" fill="#a8342a"/></g></svg>' });
}

/** Laat de kaarttekst passen: is hij te lang voor het tekstvak, dan wordt hij in kleine stappen kleiner (tot 70%). */
export function pasTekstIn(vak) {
  requestAnimationFrame(() => {
    if (!vak.isConnected || !vak.clientHeight) return;
    vak.style.fontSize = "";
    const basis = parseFloat(getComputedStyle(vak).fontSize);
    for (let f = 1; f >= 0.6 && vak.scrollHeight > vak.clientHeight + 1; f -= 0.05) vak.style.fontSize = `${(basis * f).toFixed(2)}px`;
  });
}

/** Een eenheid op het slagveld. */
export function eenheidEl(u, opties = {}) {
  const def = u.soort === "held" ? { ...B().helden[u.id], soort: "held" } : metTalisman(kaartDef(u.id, u.verbeterd), u.talisman);
  const k = el("div", {
    class: `kaart veld ${u.soort === "held" ? "held" : randKlasse(def)} ${isOccult(def) ? "occult" : ""} ${u.groot ? "groot" : ""} ${u.gewond ? "gewond" : ""} ${u.statussen.mist > 0 ? "mistig" : ""}`,
    data: { uid: u.uid },
  });
  k.append(el("div", { class: "beeld", style: { backgroundImage: bg(def.art || u.art) } }));
  k.append(statusLagen(u.statussen));
  if (u.talisman) k.append(talismanTeken(u.talisman));
  if (u.gewond) k.append(gewondTeken());
  if (u.verbeterd && u.soort !== "held") { k.classList.add("verbeterd"); k.append(verbeterdTeken()); }
  if (u.soort === "held" || (u.kant === "speler" && isOccult(def))) k.append(onweer());
  if (u.soort === "held" && opties.g) {
    const { geest, maxGeest } = opties.g;
    k.append(geestFiche("heldgeest", `${geest}/${maxGeest}`, `Geest ${geest} van ${maxGeest}`));
  }
  k.append(el("div", { class: "naam" }, u.naam.replace(/\+$/, "")));
  if (u.ontmaskerd) k.append(el("div", { class: "ontmaskerd-label", title: "Ontmaskerd: neemt extra schade van elke treffer" }, "ontmaskerd"));
  if (u.overgelopen) k.append(el("div", { class: "ontmaskerd-label overloper", title: "Overgelopen naar jouw kant" }, "overgelopen"));
  if (u.aanval != null) {
    k.append(stat("aanval", Math.max(0, u.aanval + (u.statussen.woede || 0) - (u.statussen.angst || 0)), u.statussen.woede ? "plus" : ""));
    const kt = kenmerkTekens(u.kenmerken); if (kt) k.append(kt);
  }
  if (u.schroot != null) k.append(stat("schroot", Math.max(0, u.schroot)));
  else if (u.leven != null) k.append(stat("leven", Math.max(0, u.leven)));
  if (u.teller != null) {
    const s = stat("teller", u.teller, u.teller <= 1 && !u.statussen.mist ? "dreig nul" : "");
    k.append(s);
  }
  if (u.kant === "speler" && def.bijToeslaanVerlicht) geestWerking(k, def);
  k.append(chips(u.statussen, u.trofeeen));
  if (opties.mikpunt) k.append(el("div", { class: "mikpunt", html: ICOON.mik, title: "Wordt deze beurt aangevallen" }));
  return k;
}

/** Werk de getallen en statussen van een bestaand kaart-element bij (tijdens het afspelen). */
export function werkBij(k, u) {
  if (!k || !u) return;
  const nieuw = eenheidEl(u);
  for (const sel of [".stat.aanval", ".stat.leven", ".stat.schroot", ".stat.teller", ".statussen", ".statuslagen"]) {
    const oud = k.querySelector(sel), n = nieuw.querySelector(sel);
    if (oud && n) oud.replaceWith(n); else if (oud) oud.remove(); else if (n) k.append(n);
  }
  k.classList.toggle("mistig", u.statussen.mist > 0);
  k.classList.toggle("angstig", u.statussen.angst > 0);
}

/** Een uitleg voor de lange-druk- en muisweergave. */
export function uitlegEl(def, eenheid, opties = {}) {
  def = voorSpeler(def);
  const t = kaartTekst(def);
  const kinderen = [el("h3", {}, def.naam)];
  if (def.soort === "held") kinderen.push(el("p", {}, el("b", {}, def.vermogen.naam + ": "), def.vermogen.tekst));
  if (def.soort === "held" && opties.g) {
    kinderen.push(el("p", { class: "geestuitleg" }, `Geest ${opties.g.geest}/${opties.g.maxGeest} · Verlicht bij ${opties.grens} of lager.`));
  }
  for (const r of t.tekst) kinderen.push(el("p", {}, r));
  if (t.verlicht.length) kinderen.push(el("p", { class: "vl" }, el("b", {}, opties.g?.verlicht ? "Verlichting actief: " : "Verlicht: "), t.verlicht.join(" ")));
  if (def.verlichtPrijsVervalt) kinderen.push(el("p", { class: "muted" }, "Als occultist betaal je geen extra Geest voor de verlichte tekst."));
  if (opties.g && JSON.stringify(def).includes('"perWaanzin"')) {
    const n = waanzinInStapel(opties.g);
    kinderen.push(el("p", { class: "vl" }, el("b", {}, "Waanzin in je stapel: "), n ? `${n}, dus +${n}.` : "geen, dus nog niets extra."));
  }
  if (def.soort === "spreuk") kinderen.push(el("p", { class: "muted" }, `Kost ${opties.geestKost ?? def.geest ?? 0} Geest.`));
  const statussen = Object.entries(eenheid?.statussen || def.statussen || {}).filter(([, n]) => n > 0);
  const kenm = (eenheid?.kenmerken || def.kenmerken || []);
  if (eenheid?.trofeeen) kinderen.push(el("p", {}, `Trofee × ${eenheid.trofeeen}`));
  if (statussen.length || kenm.length) {
    const dl = el("dl", { class: "uitleglijst" });
    for (const k of kenm) dl.append(el("div", {}, el("dt", {}, KENMERKICOON[k] ? el("i", { class: "uitlegicoon kenmerk", html: KENMERKICOON[k] }) : null, kenmerkNaam(k) + ": "), el("dd", {}, kenmerkUitleg(k))));
    for (const [s, n] of statussen) dl.append(el("div", {}, el("dt", {}, el("i", { class: `uitlegicoon ${s}`, html: STATUSICOON[s] }), `${STATUSNAAM[s]} ${n}: `), el("dd", {}, STATUS_UITLEG[s])));
    kinderen.push(dl);
  }
  // Statussen en woorden die in de kaarttekst staan, kort uitgelegd.
  const tekst = [...t.tekst, ...t.verlicht, def.vermogen?.tekst || ""].join(" ");
  const alGezien = new Set(statussen.map(([s]) => s));
  const woorden = el("dl", { class: "uitleglijst begrippen" });
  for (const [s, naam] of Object.entries(STATUSNAAM)) {
    if (alGezien.has(s) || !new RegExp(`\\b${naam}\\b`).test(tekst)) continue;
    woorden.append(el("div", {}, el("dt", {}, el("i", { class: `uitlegicoon ${s}`, html: STATUSICOON[s] }), naam + ": "), el("dd", {}, STATUS_UITLEG[s])));
  }
  for (const [patroon, naam, uitleg] of BEGRIP_UITLEG) {
    if (patroon.test(tekst)) woorden.append(el("div", {}, el("dt", {}, naam + ": "), el("dd", {}, uitleg)));
  }
  if (woorden.children.length) kinderen.push(el("p", { class: "begripkop" }, "Wat betekent dat?"), woorden);
  if (eenheid?.aanval != null || eenheid?.leven != null) {
    const delen = [];
    if (eenheid.aanval != null) delen.push(`Aanval ${Math.max(0, eenheid.aanval + (eenheid.statussen?.woede || 0) - (eenheid.statussen?.angst || 0))} (het sterretje): zoveel schade doet een treffer.`);
    if (eenheid.schroot != null) delen.push(`Schroot ${eenheid.schroot}: elke treffer kost 1.`);
    else if (eenheid.leven != null) delen.push(`Leven ${eenheid.leven} van ${eenheid.maxLeven} (het hart).`);
    kinderen.push(el("p", { class: "muted" }, delen.join(" ")));
  }
  if (eenheid?.teller != null) kinderen.push(el("p", { class: "muted" }, `Slaat toe over ${eenheid.teller} ${eenheid.teller === 1 ? "slag" : "slagen"}${eenheid.statussen.mist ? " (staat stil door Mist)" : ""}.`));
  if (eenheid?.gruwel) kinderen.push(el("p", { class: "muted" }, `Doet ${eenheid.gruwel} Gruwel per treffer.`));
  if (eenheid?.ontmaskerd) kinderen.push(el("p", {}, el("b", {}, "Ontmaskerd: "), "neemt extra schade van elke treffer."));
  if (def.deductie) kinderen.push(el("p", { class: "muted" }, `Deductie: kost ${opties.aanwijzingKost ?? def.deductie} Aanwijzingen. Waarneming krijgt Aanwijzingen van kaarten en telkens als de held toeslaat.`));
  if (eenheid?.mens || def.mens) kinderen.push(el("p", { class: "muted" }, "Een mens, geen monster."));
  if (def.baas) kinderen.push(el("p", { class: "muted" }, "Baas: versla hem en de rest slaat op de vlucht."));
  if (def.isVerbeterd) kinderen.push(el("p", {}, el("b", {}, "Verbeterd: "), "dit is de sterkere versie van de kaart, herkenbaar aan het groene plusje."));
  if (def.talisman) { const t = B().talismannen[def.talisman]; kinderen.push(el("p", {}, el("b", {}, `Talisman, ${t.naam}: `), t.tekst, " De talisman blijft de hele run aan deze kaart hangen.")); }
  if (def.sfeer) kinderen.push(el("p", { class: "sfeer" }, def.sfeer));
  return kinderen;
}

/* Uitleg van de statussen, in eenvoudige zinnen (taalniveau B1). Ook gebruikt in de spelregels. */
export const STATUS_UITLEG = {
  mist: "De kaart staat stil. Haar teller gaat niet omlaag, dus ze slaat niet toe. Ook haar reacties (de regels met !) werken niet. Aan het eind van elke beurt gaat er 1 Mist af.",
  pest: "De kaart is ziek. Aan het eind van elke beurt krijgt ze evenveel schade als ze Pest heeft. Daarna gaat er 1 Pest af. Met 3 Pest krijgt ze dus eerst 3 schade, dan 2, dan 1. Dit is geen treffer: Gezegend houdt het niet tegen, Bescherming wel.",
  doorns: "De kaart prikt terug. Treft een tegenstander deze kaart, dan krijgt die tegenstander zelf evenveel schade als de kaart Doorns heeft. Doorns gaat niet vanzelf weg.",
  gezegend: "De volgende treffer op deze kaart doet helemaal niets: geen schade en geen Gruwel. Per tegengehouden treffer gaat er 1 Gezegend af. Met 2 Gezegend houdt de kaart dus 2 treffers tegen. Schade van Pest of Doorns houdt het niet tegen.",
  bescherming: "Een schild van punten. Krijgt de kaart schade, dan gaat die eerst van de Bescherming af en pas daarna van het Leven. Een voorbeeld: 3 Bescherming en 5 schade. De Bescherming is dan op en het Leven gaat 2 omlaag. Bescherming gaat niet vanzelf weg.",
  vervloekt: "De volgende treffer op deze kaart doet dubbele schade. Daarna is de vloek helemaal weg, ook als de kaart meer dan 1 Vervloekt had.",
  inkt: "De kaart valt nog wel gewoon aan, maar haar extra vermogens werken niet: geen ‘Bij toeslaan’ en geen reacties (de regels met !). Aan het eind van elke beurt gaat er 1 Inkt af.",
  bekoring: "De kaart is in de war. Haar volgende aanval raakt niet de tegenstander, maar haar eigen kant: de voorste kaart in haar rij. Daarna is de Bekoring weg.",
  angst: "De kaart is bang en slaat zachter. Elke Angst geeft 1 aanval minder. Na elke aanval van deze kaart gaat er 1 Angst af. Gruwel op een bondgenoot wordt Angst.",
  woede: "De kaart is boos en slaat harder. Elke Woede geeft 1 schade extra bij haar volgende aanval. Na die aanval is alle Woede weg.",
};

/* Woorden die op kaarten staan, met een korte uitleg. De kaartuitleg toont alleen de woorden die op die kaart voorkomen. */
export const BEGRIP_UITLEG = [
  [/treffer|treft/i, "Treffer", "Een aanval die een doel raakt. Schade van Pest of Doorns is geen treffer."],
  [/gruwel/i, "Gruwel", "Schade aan het verstand. Op je held gaat Gruwel van de Geest af. Op een bondgenoot wordt elke punt Gruwel 1 Angst. Vijanden hebben geen Geest."],
  [/toeslaan|toeslaat|slaat .*toe/i, "Toeslaan", "De teller van een kaart op het veld komt op 0. De kaart valt dan aan en doet wat er bij ‘Bij toeslaan’ staat. Daarna begint de teller opnieuw."],
  [/teller/i, "Teller", "Het klokje op een kaart. Aan het eind van elke beurt gaat het 1 omlaag. Op 0 slaat de kaart toe."],
  [/verbann/i, "Verbannen", "De kaart is weg tot het eind van dit gevecht. In het volgende gevecht heb je hem weer."],
  [/aanwijzing/i, "Aanwijzingen", "Punten van de speurder (Waarneming). Je betaalt er Deducties mee: sterke kaarten die Aanwijzingen kosten in plaats van Geest."],
  [/ontmasker/i, "Ontmaskeren", "De vijand krijgt 1 Vervloekt en blijft ontmaskerd tot hij valt. Elke treffer op hem doet 1 schade extra; speel je met Waarneming, dan 2 extra."],
  [/overtuig|overloopt|loopt over/i, "Overtuigen", "Een menselijke vijand met weinig Leven komt aan jouw kant staan. Hij vecht dan voor jou."],
  [/geest/i, "Geest", "Het verstand van je held. Bij de helft of lager ben je verlicht. Valt de Geest op 0, dan krijg je een Waanzin-kaart."],
  [/lichaam/i, "Lichaam", "Het leven van je held. Valt het op 0, dan is de run voorbij."],
  [/herstel|geneest/i, "Herstellen", "Je krijgt punten terug die je kwijt was, maar nooit meer dan je maximum. ‘Maximaal’ of ‘maximum’ betekent dat de grens zelf hoger wordt."],
  [/schroot/i, "Schroot", "Het leven van een barricade. Elke treffer kost precies 1 schroot, hoe hard de klap ook is."],
  [/golf/i, "Golf", "Een groep vijanden die tegelijk binnenkomt. Big Ben telt af naar de volgende golf."],
  [/big ben/i, "Big Ben", "De klok bovenaan. Slaat hij, dan komt de volgende golf vijanden."],
  [/afleg/i, "Aflegstapel", "Gespeelde kaarten gaan naar de aflegstapel. Is je trekstapel leeg, dan wordt de aflegstapel geschud en wordt hij je nieuwe trekstapel."],
];

export function artefactEl(id) {
  const a = B().artefacten[id];
  return el("div", { class: "artefact-ik", style: { backgroundImage: bg(a.art) }, title: `${a.naam}: ${a.tekst}`, data: { artefact: id } });
}

export { art };
