// Het begin: data laden, schermen kiezen, de run bewaren.
import { el, bg, ICOON, STATUSICOON, KENMERKICOON, opslag, melding, modaal, banner } from "./gemeen.js";
import { zetBibliotheek, DATABESTANDEN, B, kaartDef } from "../motor/bibliotheek.js";
import { nieuweRun, runActie, VERSIE } from "../motor/run.js";
import { maakGevecht, veranderGeest, verlichtDrempel, doe as gevechtDoe } from "../motor/gevecht.js";
import { speelkamer } from "./speelkamer.js";
import { STATUSNAAM, kaartTekst, kenmerkNaam, kenmerkUitleg } from "../motor/tekst.js";
import { kaartEl, eenheidEl, STATUS_UITLEG, zetSpeelklasse } from "./kaart-dom.js";
import { gevechtScherm } from "./gevecht-scherm.js";
import { LESSEN, richtLesIn, maakHulp } from "./oefening.js";
import { kaartScherm, knoopScherm, beloningScherm, eindScherm, stapelScherm, plekArt } from "./run-scherm.js";
import { laadGeluiden, speel, sfeer, zetMuziek, zetGeluid, geluidAan, muziekIsAan, huidigNummer, volgendNummer } from "./geluid.js";

const app = document.getElementById("app");
let run = null;
let meta = opslag.lees("meta", { alles: false, ontgrendeld: [], runs: 0, gewonnen: 0, perHeld: {}, nieuwsGezien: 0 });
let instellingen = opslag.lees("instellingen", { volgorde: true, snel: false });
let nieuws = [];
let balans = null;

async function laad() {
  const data = {};
  await Promise.all(DATABESTANDEN.map(async n => {
    try { const r = await fetch(`data/${n}.json`); data[n] = r.ok ? await r.json() : []; } catch { data[n] = []; }
  }));
  zetBibliotheek(data);
  try { nieuws = await (await fetch("data/nieuws.json")).json(); } catch { nieuws = []; }
  try { balans = await (await fetch("data/winkans.json")).json(); } catch { balans = null; }
  const bewaard = opslag.lees("run", null);
  if (bewaard && bewaard.versie === VERSIE && bewaard.fase !== "einde") run = bewaard;
  laadGeluiden();
  startScherm();
}

const bewaar = () => opslag.schrijf("run", run && run.fase !== "einde" ? run : null);
const bewaarMeta = () => opslag.schrijf("meta", meta);
const bewaarInst = () => { const i = opslag.lees("instellingen", {}); opslag.schrijf("instellingen", { ...i, ...instellingen }); };

/* ───────── startscherm ───────── */

function startScherm() {
  zetSpeelklasse(null);
  document.body.classList.remove("verlicht");
  sfeer("sfeer-start");
  speelkamer(app, {
    nieuw: nieuweRunKiezen, hervat, oefen: lessenKiezen, hoofdkwartier,
    regels: spelregels, nieuws: nieuwsScherm, muziek: muziekMenu, instellingen: instellingenModaal,
  }, nieuws[0], !!run);
}

function hervat() { toonRun(); }

/* ───────── een run kiezen ───────── */

function heldVrij(h) { return meta.alles || h.vrij || meta.ontgrendeld.includes(h.id); }

function nieuweRunKiezen() {
  zetSpeelklasse(null);
  const keuze = { klasse: null, held: null, god: null, stand: "normaal" };
  const bib = B();
  const kop = (titel, terug) => el("div", { class: "kop" }, el("button", { class: "icoonknop", html: ICOON.terug, "aria-label": "Terug", onclick: terug }), el("h2", {}, titel));
  const scherm = (titel, terug, uitleg, inhoud, voet) => app.replaceChildren(el("div", { class: "scherm" },
    el("div", { class: "achtergrond", style: { backgroundImage: bg("plekken/bloomsbury.jpg") } }),
    kop(titel, terug), el("div", { class: "midden" }, uitleg ? el("p", { class: "uitleg" }, uitleg) : null, inhoud), voet ? el("div", { class: "voet" }, voet) : null));

  function stapKlasse() {
    const tegels = el("div", { class: "tegels" });
    for (const k of bib.data.klassen) {
      const t = el("button", { class: `tegel klassekeuze ${k.speelbaar ? "" : "dicht"}`, style: { "--rand": k.kleur }, disabled: !k.speelbaar, onclick: () => { keuze.klasse = k.id; stapHeld(); } },
        el("div", { class: "tbeeld", style: { backgroundImage: bg(`klassen/${k.id}.jpg`) } }),
        el("div", { class: "ttekst" }, el("div", { class: "tnaam", style: { color: k.kleur === "#8e2a22" ? "#e88a7a" : undefined } }, k.naam), el("div", { class: "tsub" }, k.rol), el("div", {}, k.kort), k.regel ? el("div", { class: "tsub", style: { color: "var(--goud-licht)" } }, k.regel) : null),
        k.speelbaar ? null : el("span", { class: "slot" }, "komt later"));
      tegels.append(t);
    }
    scherm("Kies een klasse", startScherm, "Je klasse bepaalt je kaarten, je startstapel en je manier van vechten. Per klasse zijn drie helden vrij; elke gewonnen run ontgrendelt er een.", tegels);
  }

  function heldTegel(h, gekozen) {
    const pers = h.persoonlijk.map(id => bib.kaarten[id]?.naam).filter(Boolean).join(" en ");
    return el("button", { class: `tegel breed ${heldVrij(h) ? "" : "dicht"} ${gekozen ? "gekozen" : ""}`, style: { "--rand": "var(--goud)" }, disabled: !heldVrij(h), onclick: () => { keuze.held = h.id; stapGod(); } },
      el("div", { class: "tbeeld", style: { backgroundImage: bg(h.art), height: "220px" } }),
      el("div", { class: "ttekst" },
        el("div", { class: "tnaam" }, h.naam), el("div", { class: "tsub" }, `${h.rol} · Lichaam ${h.lichaam} · Geest ${h.geest}`),
        el("div", {}, el("b", {}, h.vermogen.naam + ": "), h.vermogen.tekst),
        pers ? el("div", { class: "tsub" }, "Neemt mee: " + pers) : null),
      heldVrij(h) ? null : el("span", { class: "slot" }, "op slot"));
  }

  function stapHeld(alle = false) {
    const helden = bib.data.helden.filter(h => h.klasse === keuze.klasse);
    const vrij = helden.filter(heldVrij);
    let toon;
    if (alle) toon = helden;
    else {
      // drie willekeurige ontgrendelde helden
      toon = vrij.map(h => ({ h, k: Math.random() })).sort((a, b) => a.k - b.k).slice(0, 3).map(x => x.h);
    }
    const tegels = el("div", { class: "tegels" }, toon.map(h => heldTegel(h, keuze.held === h.id)));
    scherm("Kies je held", stapKlasse, alle ? "Alle helden van deze klasse. Win runs om er meer te ontgrendelen." : "Drie helden die vannacht wakker zijn.", tegels,
      [el("button", { class: "knop stil", onclick: () => stapHeld(!alle) }, alle ? "Toon er drie" : "Kies zelf uit alle helden")]);
  }

  function stapGod() {
    const tegels = el("div", { class: "tegels" });
    for (const g of bib.data.goden) {
      tegels.append(el("button", { class: `tegel ${g.speelbaar ? "" : "dicht"}`, style: { "--rand": "#5a3a6a" }, disabled: !g.speelbaar, onclick: () => { keuze.god = g.id; stapStand(); } },
        el("div", { class: "tbeeld", style: { backgroundImage: bg(g.art) } }),
        el("div", { class: "ttekst" }, el("div", { class: "tnaam" }, g.naam), el("div", { class: "tsub" }, g.titel), g.regel ? el("div", { style: { fontSize: "14px" } }, g.regel) : null),
        g.speelbaar ? null : el("span", { class: "slot" }, "komt later")));
    }
    scherm("Welke oude god ontwaakt?", () => stapHeld(), "De god bepaalt je vijanden, je bazen, de muziek en één regel die de hele nacht geldt.", tegels,
      [el("button", { class: "knop", onclick: () => { const vrij = bib.data.goden.filter(g => g.speelbaar); keuze.god = vrij[Math.floor(Math.random() * vrij.length)].id; stapStand(); } }, "Willekeurig")]);
  }

  function stapStand() {
    const tegels = el("div", { class: "keuzes" });
    for (const s of bib.data.standen) {
      const kans = balans?.standen?.[s.id];
      tegels.append(el("button", { class: `keuze ${keuze.stand === s.id ? "gekozen" : ""}`, style: keuze.stand === s.id ? { borderColor: "var(--goud-licht)", boxShadow: "0 0 0 2px var(--goud-licht)" } : {}, onclick: () => { keuze.stand = s.id; stapStand(); } },
        el("b", {}, s.naam), el("span", {}, s.tekst), el("span", { style: { color: "var(--goud-licht)" } }, kans != null ? `Geschatte winkans: ${Math.round(kans)}%` : `Doel: ${s.doel}`)));
    }
    const klokken = el("div", { class: "paneel", style: { padding: "14px 16px", maxWidth: "720px", margin: "18px auto 0" } },
      el("b", { style: { color: "var(--goud-licht)", fontFamily: "var(--display)", fontSize: "20px" } }, "De dertien klokken"),
      el("p", { class: "muted", style: { margin: "6px 0 0" } }, "Wie wint, ontgrendelt straks de klokken: extra moeilijkheden die je stapelt, zoals Lege zakken en Dikke mist. Ze komen in een volgende versie."),
      el("div", { style: { display: "flex", gap: "6px", marginTop: "10px", flexWrap: "wrap" } }, ["lege-zakken", "zware-benen", "zwijgende-getuigen", "gesloten-lijnen", "taaie-wezens", "huiveringwekkend", "dikke-mist", "scheurende-stad", "slapeloze-nachten", "geen-tweede-worp", "ongeduldige-god", "geen-genade", "dertien-slagen"].map(k => el("div", { title: k.replace(/-/g, " "), style: { width: "40px", height: "40px", borderRadius: "50%", backgroundImage: bg(`klokken/${k}.jpg`), backgroundSize: "cover", filter: "grayscale(1) brightness(.5)", border: "1px solid var(--line)" } }))));
    scherm("Hoe zwaar wordt de nacht?", stapGod, null, el("div", {}, tegels, klokken),
      [el("button", { class: "knop", onclick: begin }, "Begin de nacht")]);
  }

  async function begin() {
    if (run && run.fase !== "einde") {
      const ok = await modaal("Nieuwe run?", "Je lopende run gaat dan verloren.", [{ tekst: "Annuleren", waarde: false, soort: "stil" }, { tekst: "Nieuwe run", waarde: true, soort: "gevaar" }]);
      if (!ok) return;
    }
    run = nieuweRun({ klasse: keuze.klasse, held: keuze.held, god: keuze.god, stand: keuze.stand });
    meta.runs = (meta.runs || 0) + 1; bewaarMeta();
    bewaar();
    banner(B().goden[run.god].naam, B().goden[run.god].titel, "violet");
    toonRun();
  }
  stapKlasse();
}

/* ───────── de run ───────── */

async function runDoe(actie) {
  try {
    const r = runActie(run, actie);
    run = r.run;
    bewaar();
    return r;
  } catch (e) {
    melding(e.message || String(e));
    throw e;
  }
}

function toonRun() {
  if (!run) return startScherm();
  zetSpeelklasse(run.klasse);
  sfeer(`sfeer-${run.god}`);
  document.body.classList.toggle("verlicht", false);
  switch (run.fase) {
    case "kaart":
      return kaartScherm(app, { run, actie: async a => { const r = await runDoe(a); if (a.soort === "verder" && run.fase === "gevecht") speel("golf"); toonRun(); }, menu: runMenu, stapel: () => stapelScherm(app, run, toonRun) });
    case "knoop":
      return knoopScherm(app, { run, actie: async a => { try { await runDoe(a); } catch { return; } toonRun(); } });
    case "gevecht": {
      const plek = run.gevechtDef?.plek;
      return gevechtScherm(app, {
        g: () => run.gevecht, instellingen, ponden: () => run.ponden, plekArt: plek ? plekArt(plek) : null,
        stuur: async a => { const r = await runDoe(a); return { ev: r.ev }; },
        klaar: () => setTimeout(toonRun, 300),
        menu: runMenu,
      });
    }
    case "beloning":
      return beloningScherm(app, { run, actie: async a => { await runDoe(a); toonRun(); } });
    case "einde": {
      const ontgrendeld = verwerkEinde();
      opslag.schrijf("run", null);
      return eindScherm(app, { run, ontgrendeld, opnieuw: () => { run = null; nieuweRunKiezen(); }, naarStart: () => { run = null; startScherm(); } });
    }
  }
}

function verwerkEinde() {
  if (run.verwerkt) return run.ontgrendeld || [];
  run.verwerkt = true;
  const uit = [];
  const ph = (meta.perHeld[run.held] ??= { runs: 0, gewonnen: 0 });
  ph.runs++;
  if (run.uitslag === "gewonnen") {
    meta.gewonnen = (meta.gewonnen || 0) + 1; ph.gewonnen++;
    // ontgrendel de volgende held van deze klasse
    const dicht = B().data.helden.filter(h => h.klasse === run.klasse && h.speelbaar && !heldVrij(h));
    if (dicht.length) { meta.ontgrendeld.push(dicht[0].id); uit.push(dicht[0].naam); }
  }
  if (run.achtergelaten) meta.achtergelaten = run.achtergelaten;
  bewaarMeta();
  run.ontgrendeld = uit;
  return uit;
}

async function runMenu() {
  const knoppen = [
    { tekst: "Terug naar het begin", waarde: "start", soort: "stil" },
    { tekst: "Geef op", waarde: "opgeven", soort: "gevaar" },
    { tekst: "Instellingen", waarde: "instellingen", soort: "stil" },
    { tekst: "Verder spelen", waarde: null },
  ];
  const w = await modaal("Menu", el("p", { class: "muted" }, "Je run wordt na elke stap bewaard. Je kunt altijd later verder."), knoppen);
  if (w === "start") startScherm();
  else if (w === "instellingen") { await instellingenModaal(); toonRun(); }
  else if (w === "opgeven") {
    const ok = await modaal("Opgeven?", "Je run eindigt hier.", [{ tekst: "Nee", waarde: false, soort: "stil" }, { tekst: "Geef op", waarde: true, soort: "gevaar" }]);
    if (ok) { run.fase = "einde"; run.uitslag = "verloren"; run.stats.verlorenIn = "een nacht die je opgaf"; toonRun(); }
  }
}

function zetLeesschaal() {
  document.documentElement.style.setProperty("--leesschaal", instellingen.groteTekst ? "1.45" : "1.22");
}
zetLeesschaal();

async function instellingenModaal() {
  const rij = (tekst, aan, zet) => el("label", { class: "schakel" }, el("span", {}, tekst), el("input", { type: "checkbox", checked: aan, onchange: e => zet(e.target.checked) }));
  const inhoud = el("div", {},
    rij("Geluid", geluidAan(), v => zetGeluid(v)),
    rij("Muziek", muziekIsAan(), v => zetMuziek(v)),
    rij("Grotere kaarttekst", !!instellingen.groteTekst, v => { instellingen.groteTekst = v; bewaarInst(); zetLeesschaal(); }),
    rij("Snelle animaties", !!instellingen.snel, v => { instellingen.snel = v; bewaarInst(); }),
    rij("Volgorde van toeslaan tonen", instellingen.volgorde !== false, v => { instellingen.volgorde = v; bewaarInst(); }),
    rij("Vraag bevestiging bij het politiefluitje", instellingen.vraagFluitje !== false, v => { instellingen.vraagFluitje = v; bewaarInst(); }),
    rij("Alles vrijgeven (alle helden)", !!meta.alles, v => { meta.alles = v; bewaarMeta(); }));
  await modaal("Instellingen", inhoud, [{ tekst: "Klaar" }]);
}

/* ───────── hoofdkwartier, nieuws, regels, muziek ───────── */

function pagina(titel, inhoud, achtergrond = "plekken/bloomsbury.jpg") {
  app.replaceChildren(el("div", { class: "scherm" },
    el("div", { class: "achtergrond", style: { backgroundImage: bg(achtergrond) } }),
    el("div", { class: "kop" }, el("button", { class: "icoonknop", html: ICOON.terug, "aria-label": "Terug", onclick: startScherm }), el("h2", {}, titel)),
    el("div", { class: "midden" }, el("div", { class: "tekstpagina" }, inhoud))));
}

const HOEKEN = [
  ["rariteitenkabinet", "Het rariteitenkabinet", "Spullen en barricades"],
  ["leeszaal", "De leeszaal", "Spreuken en talismannen"],
  ["gastenboek", "Het gastenboek", "Bondgenoten"],
  ["kaartentafel", "De kaartentafel", "Knooppunten en ontmoetingen"],
  ["torenklok", "De torenklok", "Klokken"],
];

function hoofdkwartier() {
  zetSpeelklasse(null);
  const bib = B();
  const kracht = bib.data.helden;
  pagina("Het hoofdkwartier", [
    el("div", { class: "hoofdkwartierprent", style: { backgroundImage: bg("scherm/hoofdkwartier.jpg") } },
      el("p", { class: "sfeertekst" }, "De achterkamer van een occulte boekwinkel in Bloomsbury. Kaarten van de riolen aan de muur, een pot thee die nooit warm blijft, en een gastenboek met namen die je beter niet hardop zegt."),
      el("div", { class: "cijfers" },
        el("div", {}, el("b", {}, String(meta.runs || 0)), "runs begonnen"),
        el("div", {}, el("b", {}, String(meta.gewonnen || 0)), "runs gewonnen"))),
    el("div", { class: "hoekprent", style: { backgroundImage: bg("hoofdkwartier/wachtkamer.jpg") } }, el("h3", {}, "De wachtkamer: helden")),
    el("p", {}, "Elke gewonnen run ontgrendelt een nieuwe held van die klasse."),
    el("div", { class: "tegels" }, kracht.map(h => el("div", { class: `tegel ${heldVrij(h) ? "" : "dicht"}`, style: { width: "150px", minHeight: "0", cursor: "default" } },
      el("div", { class: "tbeeld", style: { backgroundImage: bg(h.art), height: "150px" } }),
      el("div", { class: "ttekst" }, el("div", { class: "tnaam", style: { fontSize: "16px" } }, h.naam), el("div", { class: "tsub" }, meta.perHeld[h.id] ? `${meta.perHeld[h.id].gewonnen} van ${meta.perHeld[h.id].runs} gewonnen` : heldVrij(h) ? "vrij" : "op slot"))))),
    el("h3", {}, "Nog dicht"),
    el("p", { class: "muted" }, "Deze hoeken gaan open in een volgende versie, met uitdagingen zoals 'Win met elke klasse' en 'Win een gevecht met 1 Lichaam'."),
    el("div", { class: "tegels" }, HOEKEN.map(([id, naam, wat]) => el("div", { class: "tegel breed dicht hoek", style: { cursor: "default", minHeight: "0" } },
      el("div", { class: "tbeeld", style: { backgroundImage: bg(`hoofdkwartier/${id}.jpg`), height: "150px", backgroundPosition: "center" } }),
      el("span", { class: "slot" }, "op slot"),
      el("div", { class: "ttekst" }, el("div", { class: "tnaam", style: { fontSize: "18px" } }, naam), el("div", { class: "tsub" }, wat))))),
    el("button", { class: "knop stil", onclick: async () => { await instellingenModaal(); hoofdkwartier(); } }, "Instellingen"),
  ], "scherm/hoofdkwartier.jpg");
}

function nieuwsScherm() {
  meta.nieuwsGezien = nieuws[0]?.id || 0; bewaarMeta();
  pagina("Wat is er nieuw", nieuws.map(n => el("div", { class: "nieuwsitem" }, el("div", { class: "datum" }, n.datum), el("h3", { style: { marginTop: "2px" } }, n.titel), el("ul", {}, n.punten.map(p => el("li", {}, p))))));
}

function verlichtingProef() {
  const proef = nieuweRun({ klasse: "kracht", held: "tobias-hale", god: "vathrun", seed: 1888 });
  const g = maakGevecht(proef, proef.kaart[0].gedeelten[0].gevecht);
  const grens = Math.floor(g.maxGeest * verlichtDrempel(g));
  veranderGeest(g, grens + 1 - g.geest);
  const d = kaartDef("bloedoffer"), regels = kaartTekst(d);
  const platen = el("div", { class: "proefkaarten" });
  const uitleg = el("p", { class: "proeftekst", role: "status" });
  const wissel = el("button", { class: "knop klein", onclick: () => {
    veranderGeest(g, g.verlicht ? 1 : -1);
    if (g.verlicht) speel("verlicht");
    teken();
  } });
  const inhoud = el("div", { class: "verlichtingsproef" }, platen, uitleg, wissel);
  function teken() {
    inhoud.classList.toggle("verlicht", g.verlicht);
    inhoud.classList.toggle("ontlading", g.verlicht);
    platen.replaceChildren(eenheidEl(g.eenheden[g.held], { g }), kaartEl(d.id));
    uitleg.replaceChildren(el("strong", {}, g.verlicht ? "Bloedoffer bij Verlichting" : "Bloedoffer bij normale Geest"),
      document.createTextNode((g.verlicht ? regels.verlicht : regels.tekst).join(" ")));
    wissel.textContent = g.verlicht ? `Herstel Geest naar ${grens + 1}` : `Verlaag Geest naar ${grens}`;
  }
  teken();
  modaal("Probeer Verlichting", inhoud, [{ tekst: "Sluiten" }]);
}

function spelregels() {
  const S = (t, ...p) => [el("h3", {}, t), ...p.map(x => el("p", {}, x))];
  pagina("Spelregels", [
    el("p", { class: "sfeertekst" }, "Eén nacht in Londen, drie akten, en aan het eind een oude god die wakker wordt. Je trekt met een held en een stapel kaarten door de stad."),
    el("div", { class: "oefenknoppen" }, el("button", { class: "knop", onclick: lessenKiezen }, "Oefenlessen"),
      el("button", { class: "knop stil", onclick: verlichtingProef }, "Probeer Verlichting")),
    ...S("Het doel",
      "Je speelt een run: één nacht in Londen, in drie akten. In elke akte reis je over de kaart van de stad en vecht je tegen vijanden. Aan het eind van elke akte wacht een baas. Versla je de laatste baas, dan heb je gewonnen.",
      "Je held is de belangrijkste kaart. Valt het Lichaam van je held op 0, dan is de run voorbij."),
    ...S("Het slagveld",
      "Jouw kaarten staan links, de vijanden rechts. Elke kant heeft twee rijen van drie vakken: de Straat boven en het Riool onder.",
      "Het vak het dichtst bij het midden is het voorste vak. Kaarten in het voorste vak worden het eerst geraakt. Zet daarom sterke bondgenoten en barricades vóór je held.",
      "Een kaart valt normaal de voorste vijand in haar eigen rij aan. Is die rij leeg, dan valt ze de voorste vijand in de andere rij aan. Sommige kaarten kiezen hun doel anders. Dat zie je aan het teken naast het sterretje (zie Kenmerken)."),
    ...S("Tellers en toeslaan",
      "Elke kaart op het veld heeft een teller: het klokje rechtsboven. Aan het eind van elke beurt gaat elke teller 1 omlaag. Komt de teller op 0, dan slaat de kaart toe: ze valt aan en doet wat er bij ‘Bij toeslaan’ staat. Daarna begint de teller weer bij het begin.",
      "Eerst slaan de vijanden toe, daarna jouw kant. De nummertjes onder de kaarten tonen de volgorde. Een rood vizier laat zien wie deze beurt wordt aangevallen. Een rode teller betekent: deze kaart slaat aan het eind van deze beurt toe."),
    ...S("Je beurt",
      "Aan het begin van je beurt trek je kaarten tot je er 6 in je hand hebt. Daarna doe je één ding. Dat kan op drie manieren:",
      "1. Een kaart spelen. Een bondgenoot of barricade zet je in een leeg vak. Een spul of spreuk gebruik je op een doel.",
      "2. Het politiefluitje blazen. Je legt al je kaarten uit je hand af en trekt 6 nieuwe. Handig als je hand slecht is. Normaal kost dat je beurt. Heb je 4 beurten niet gefloten, dan is het fluitje opgeladen en kost fluiten geen beurt. Je mag zo vaak fluiten als je wilt.",
      "3. Een bondgenoot terugroepen. Sleep hem naar het vak Bondgenoot terugroepen. Hij verlaat het veld en gaat gezond naar je aflegstapel. Hij komt pas terug als je stapel opnieuw geschud wordt. Zo red je een bondgenoot die bijna valt.",
      "Gratis, dus zonder je beurt te gebruiken: je eigen kaarten verplaatsen naar een ander vak, en middeltjes uit je zak gebruiken. Een kaart met een Zegel kost ook geen beurt. Je kunt geen beurt overslaan.",
      "Let op: de held Owen Marsh heeft ook een kaart die Politiefluitje heet. Die kaart is iets anders: ze geeft een vijand Mist."),
    ...S("Golven",
      "Vijanden komen in golven. Big Ben, de klok bovenaan, telt af naar de volgende golf. Is het veld leeg, dan komt de volgende golf meteen. Je wint het gevecht als alle golven verslagen zijn. Versla je een baas, dan slaan de andere vijanden op de vlucht."),
    ...S("Lichaam, Geest en Verlichting",
      "Je held heeft Lichaam en Geest. Lichaam is zijn leven. Geest is zijn verstand.",
      "Monsters doen ook Gruwel. Gruwel op je held gaat van zijn Geest af. Gruwel op een bondgenoot wordt Angst.",
      "Staat je Geest op de helft of lager, dan ben je verlicht. Kaarten met een paarse bliksem gebruiken dan hun verlichte tekst. Die is vaak sterker, maar kost soms Geest. Sommige helden en artefacten verhogen de grens. Tik op je held om je eigen grens te zien.",
      "Valt je Geest op 0, dan krijg je een Waanzin-kaart in je stapel en komt je Geest terug op de helft. In de Kerk raak je Waanzin weer kwijt."),
    ...S("Herstellen en maximaal",
      "‘Herstel 5 Lichaam’ betekent: je krijgt 5 Lichaam terug, maar nooit meer dan je maximum. Staat je Lichaam al vol, dan gebeurt er niets.",
      "‘+3 maximaal Lichaam’ betekent: de grens zelf wordt 3 hoger. Je kunt dus meer Lichaam hebben dan eerst. Voor Geest werkt het net zo."),
    el("h3", {}, "Statussen"),
    el("p", {}, "Statussen zijn tekentjes op een kaart. Het getal zegt hoe sterk de status is. Sommige gaan elke beurt 1 omlaag, andere blijven tot ze gebruikt zijn."),
    el("dl", { class: "statusboek" }, Object.entries(STATUS_UITLEG).map(([id, uitleg]) =>
      el("div", {}, el("dt", {}, el("i", { class: `uitlegicoon ${id}`, html: STATUSICOON[id] }), STATUSNAAM[id]), el("dd", {}, uitleg)))),
    el("h3", {}, "Kenmerken"),
    el("p", {}, "Een kenmerk bepaalt wie een kaart aanvalt. Je ziet het als een klein rond teken naast het sterretje."),
    el("dl", { class: "statusboek" }, ["achterhoede", "salvo", "scherpschutter", "trofee"].map(k =>
      el("div", {}, el("dt", {}, KENMERKICOON[k] ? el("i", { class: "uitlegicoon kenmerk", html: KENMERKICOON[k] }) : el("i", { class: "uitlegicoon trofee", html: STATUSICOON.trofee }), kenmerkNaam(k)), el("dd", {}, kenmerkUitleg(k))))),
    ...S("Kennis",
      "De occultist. Spreuken kosten vaak Geest en hebben een verlichte tekst. Als occultist betaal je voor die verlichte tekst geen extra Geest. Elke spreuk zet de teller van je held 1 lager, zodat hij sneller toeslaat.",
      "Rituelen zet je op het veld, net als een bondgenoot. Ze hebben een lange teller. Ze slaan één keer toe met een groot effect en gaan daarna naar de aflegstapel.",
      "Waanzin is voor de occultist ook kracht: een paar verlichte spreuken worden sterker voor elke Waanzin-kaart in je stapel."),
    ...S("Waarneming",
      "De speurder. Je held valt altijd de zwakste vijand aan. Hij krijgt 1 Aanwijzing telkens als hij toeslaat, en sommige kaarten geven ook Aanwijzingen.",
      "Deducties zijn sterke kaarten. Je betaalt ze met Aanwijzingen in plaats van Geest.",
      "Ontmaskeren geeft een vijand 1 Vervloekt. Hij blijft ontmaskerd tot hij valt: elke treffer op hem doet 2 schade extra."),
    ...S("Charisma",
      "De aanvoerder. Je mag zes bondgenoten in je stapel hebben in plaats van vier.",
      "Overtuigen laat een menselijke vijand met weinig Leven overlopen naar jouw kant. Mensen zijn bijvoorbeeld cultisten, logebroeders en lantaarndragers. Met sommige kaarten blijft hij voorgoed in je stapel.",
      "Bekoring laat een vijand bij zijn volgende aanval zijn eigen kant raken."),
    ...S("Kracht",
      "De vechter. Kaarten van Kracht verdienen trofeeën: doodt zo'n kaart een vijand, dan krijgt ze +1 aanval tot het eind van het gevecht.",
      "Barricades hebben schroot in plaats van Leven. Elke treffer kost precies 1 schroot, hoe hard de klap ook is. Zo houdt een barricade ook een zware klap tegen."),
    ...S("De kaart van Londen",
      "Elke akte heeft drie delen. In elk deel kies je een van twee paden. Op een pad liggen plekken zoals een markt, een ziekenhuis, een kerk of een ontmoeting. Elk deel eindigt met een gevecht.",
      "Tik op een pad om het te bekijken. Tik op een medaillon om te lezen wat die plek doet, en op een vijand om zijn kaart te lezen. Je kiest pas echt als je op de knop Neem pad drukt.",
      "Je hebt hooguit vier bondgenoten in je stapel. De rest wacht in de reserve. Valt een bondgenoot in een gevecht, dan is hij gewond: halve aanval en half Leven. In het Ziekenhuis of de Logementen wordt hij weer beter."),
    ...S("Bediening",
      "Sleep een kaart naar een vak of een doel. Of tik op een kaart en daarna op het doel. De gekozen kaart wordt twee keer zo groot, zodat je hem goed kunt lezen. Een kaart zonder doel speel je door er twee keer op te tikken. Bedenk je je, tik dan op Terugleggen boven je hand, op een lege plek, of druk op Escape.",
      "Meer weten? Tik op een vijand: je ziet zijn kaart, wat hij doet en wat zijn statussen betekenen. Tik twee keer op een eigen kaart op het veld voor hetzelfde. Houd een kaart lang ingedrukt (of houd de muis erboven) voor de hele tekst met uitleg. In de winkel, bij een beloning en in de kist opent het ⓘ-knopje de kaart zonder hem te kiezen.",
      "Op elke kaart staat linksonder het sterretje: de aanval, zoveel schade doet een treffer. Rechtsonder het hart: het Leven. Rechtsboven de teller."),
  ]);
}

/* ───────── oefenlessen (app/scherm/oefening.js) ───────── */
async function lessenKiezen() {
  const gedaan = new Set(meta.oefeningen || []);
  const lijst = el("div", { class: "lessen" }, LESSEN.map(les =>
    el("button", { class: `knop les ${gedaan.has(les.id) ? "gedaan" : ""}`, onclick: () => { lijst.closest(".modaal")?.remove(); oefengevecht(les); } },
      el("b", {}, les.naam, gedaan.has(les.id) ? " ✓" : ""), el("small", {}, les.kort))));
  await modaal("Oefenlessen", el("div", {},
    el("p", {}, "Vijf korte gevechten op Ontspannen. De tips verschijnen zodra er iets voor het eerst gebeurt. Een les telt niet als run."), lijst),
    [{ tekst: "Sluiten" }]);
}

function oefengevecht(les = LESSEN[0]) {
  const oud = run;
  const oefen = nieuweRun({ klasse: les.klasse, held: les.held, god: "vathrun", stand: "ontspannen", seed: 1888 });
  oefen.oefening = true;
  zetSpeelklasse(les.klasse);
  oefen.gevecht = richtLesIn(les, oefen, (r, def) => { oefen.gevechtDef = def; return maakGevecht(r, def); });
  oefen.fase = "gevecht";
  const ctx = { run: oefen };
  const hulp = maakHulp(les);
  const volgende = LESSEN[LESSEN.indexOf(les) + 1];
  gevechtScherm(app, {
    g: () => ctx.run.gevecht, instellingen, ponden: () => 0, plekArt: plekArt(les.plek),
    stuur: async a => { const r = gevechtDoe(ctx.run.gevecht, a); ctx.run.gevecht = r.g; return { ev: r.ev }; },
    klaar: async () => {
      const won = ctx.run.gevecht.uitslag === "gewonnen";
      if (won && !(meta.oefeningen || []).includes(les.id)) { meta.oefeningen = [...(meta.oefeningen || []), les.id]; bewaarMeta(); }
      const knoppen = won && volgende ? [{ tekst: "Terug", waarde: "terug", soort: "stil" }, { tekst: `Volgende les`, waarde: "volgende" }]
        : won ? [{ tekst: "Terug", waarde: "terug" }] : [{ tekst: "Terug", waarde: "terug", soort: "stil" }, { tekst: "Opnieuw", waarde: "opnieuw" }];
      const w = await modaal(won ? "Goed gedaan" : "Helaas", won ? les.klaar : "Probeer het nog eens: zet bondgenoten en barricades vóór je held.", knoppen);
      run = oud;
      if (w === "volgende") return oefengevecht(volgende);
      if (w === "opnieuw") return oefengevecht(les);
      startScherm();
    },
    menu: async () => { const w = await modaal(les.naam, "Wil je stoppen met oefenen?", [{ tekst: "Stoppen", waarde: true, soort: "stil" }, { tekst: "Verder", waarde: false }]); if (w) { run = oud; startScherm(); } },
    hulp,
  });
}

async function muziekMenu() {
  const nu = huidigNummer();
  const w = await modaal("Muziek", el("div", {}, el("p", {}, "De acht stukken uit Londen 1888 spelen zacht onder de sfeer van de nacht."), nu ? el("p", { class: "muted" }, `Nu: ${nu}`) : null),
    [{ tekst: muziekIsAan() ? "Muziek uit" : "Muziek aan", waarde: "wissel", soort: "stil" }, ...(muziekIsAan() ? [{ tekst: "Volgend stuk", waarde: "volgend", soort: "stil" }] : []), { tekst: "Klaar" }]);
  if (w === "wissel") zetMuziek(!muziekIsAan());
  if (w === "volgend") volgendNummer();
}

/* PWA */
if ("serviceWorker" in navigator && location.protocol !== "file:" && !location.hostname.match(/^(localhost|127\.)/)) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

laad().catch(e => { app.replaceChildren(el("div", { style: { padding: "30px" } }, "Het spel kon niet laden: " + e.message)); console.error(e); });
window.__spel = { get run() { return run; } };
