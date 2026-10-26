/* script.js */
(function(){
  var $ = function(id){ return document.getElementById(id); };

  var state = {
    communes: [],
    selected: null,
    geo: { commune:"", insee:"", dep:"", depName:"", reg:"", regName:"", epci:"" }
  };

  function sanitizeCp(v){ return (v || "").replace(/\D/g,"").slice(0,5); }

  function escapeHtml(s){
    return (s || "")
      .replace(/&/g,"&amp;")
      .replace(/</g,"&lt;")
      .replace(/>/g,"&gt;")
      .replace(/"/g,"&quot;")
      .replace(/'/g,"&#039;");
  }

  function setStatus(msg, isError){
    var el = $("nlfr_cp_status");
    el.innerHTML = msg || "";
    el.style.color = isError ? "#8a1f1f" : "#444";
  }

  function show(el){ el.classList.remove("nlfr-hidden"); }
  function hide(el){ el.classList.add("nlfr-hidden"); }

  function geoSummary(){
    var txt = [];
    if(state.geo.commune) txt.push("<strong>Commune:</strong> " + escapeHtml(state.geo.commune));
    if(state.geo.depName || state.geo.dep) txt.push("<strong>Département:</strong> " + escapeHtml(state.geo.depName ? (state.geo.depName + " ("+state.geo.dep+")") : state.geo.dep));
    if(state.geo.regName || state.geo.reg) txt.push("<strong>Région:</strong> " + escapeHtml(state.geo.regName ? (state.geo.regName + " ("+state.geo.reg+")") : state.geo.reg));
    if(state.geo.epci) txt.push("<strong>EPCI:</strong> " + escapeHtml(state.geo.epci));

    $("nlfr_geo_text").innerHTML = txt.join("<br>");
    if(txt.length) show($("nlfr_geo_summary")); else hide($("nlfr_geo_summary"));
  }

  function applySelectedCommune(idx){
    var c = state.communes[idx];
    if(!c) return;
    state.selected = c;

    state.geo.commune = c.nom || "";
    state.geo.insee = c.code || "";
    state.geo.dep = (c.departement && c.departement.code) ? c.departement.code : "";
    state.geo.depName = (c.departement && c.departement.nom) ? c.departement.nom : "";
    state.geo.reg = (c.region && c.region.code) ? c.region.code : "";
    state.geo.regName = (c.region && c.region.nom) ? c.region.nom : "";
    state.geo.epci = (c.epci && c.epci.nom) ? c.epci.nom : "";

    geoSummary();
  }

  function fetchCommunes(cp){
    var url = "https://geo.api.gouv.fr/communes?codePostal=" + encodeURIComponent(cp) + "&fields=nom,code,departement,region,epci&format=json";
    setStatus("Zoeken…", false);

    return fetch(url, { method:"GET" })
      .then(function(r){ if(!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function(data){
        if(!data || !data.length){
          state.communes = [];
          state.selected = null;
          hide($("nlfr_commune_wrap"));
          hide($("nlfr_geo_summary"));
          setStatus("Geen commune gevonden voor deze postcode. Controleer de 5 cijfers.", true);
          return;
        }

        state.communes = data;
        var sel = $("nlfr_commune");
        sel.innerHTML = "";

        data.forEach(function(c, i){
          var opt = document.createElement("option");
          opt.value = String(i);
          opt.textContent = c.nom + " (INSEE " + c.code + ")";
          sel.appendChild(opt);
        });

        if(data.length > 1) show($("nlfr_commune_wrap")); else hide($("nlfr_commune_wrap"));

        sel.value = "0";
        applySelectedCommune(0);

        setStatus((data.length > 1) ? "Meerdere communes bij deze postcode: kies hieronder." : "Commune gevonden.", false);
      })
      .catch(function(){
        state.communes = [];
        state.selected = null;
        hide($("nlfr_commune_wrap"));
        hide($("nlfr_geo_summary"));
        setStatus("Postcode-lookup mislukt (API tijdelijk onbereikbaar). Gebruik direct het France Rénov’-loket.", true);
      });
  }

  function badge(color, text){
    var bg = (color === "green") ? "rgba(0,128,0,.08)" : (color === "amber") ? "rgba(255,165,0,.12)" : "rgba(220,0,0,.08)";
    var bd = (color === "green") ? "rgba(0,128,0,.35)" : (color === "amber") ? "rgba(255,165,0,.45)" : "rgba(220,0,0,.35)";
    var fg = (color === "green") ? "#1b5e20" : (color === "amber") ? "#8a5a00" : "#8a1f1f";
    return '<span style="display:inline-block;padding:4px 10px;border-radius:999px;border:1px solid '+bd+';background:'+bg+';color:'+fg+';font-weight:800;font-size:13px;">'+escapeHtml(text)+'</span>';
  }

  function linkBtn(href, text, primary){
    var bg = primary ? "#800000" : "rgba(128,0,0,.06)";
    var fg = primary ? "#fff" : "#800000";
    var bd = "rgba(128,0,0,.35)";
    return '<a href="'+href+'" target="_blank" rel="noopener" style="text-decoration:none;display:inline-block;padding:9px 11px;border-radius:10px;border:1px solid '+bd+';background:'+bg+';color:'+fg+';font-weight:800;">'+escapeHtml(text)+'</a>';
  }

  function card(title, statusHtml, bodyHtml, linksHtml){
    return (
      '<div class="nlfr-card">' +
        '<div class="nlfr-card-head">' +
          '<div class="nlfr-card-title">'+escapeHtml(title)+'</div>' +
          '<div>'+statusHtml+'</div>' +
        '</div>' +
        '<div style="margin-top:8px;">'+bodyHtml+'</div>' +
        (linksHtml ? ('<div class="nlfr-card-links">'+linksHtml+'</div>') : '') +
      '</div>'
    );
  }

  // Grenzen die de tool toetst. Bron: décret n° 2020-26 du 14 janvier 2020, art. 1 I 3° a, II 5° a en IV
  // (MaPrimeRénov': woning ten minste 15 jaar voltooid bij de kennisgeving van de toekenning; meer dan 2 jaar
  // als een warmtepomp of warmtenet samengaat met het verwijderen van een stookolietank). Peil-parameter
  // p.fr.renov.maprimerenov_ouderdom_woning (voorgesteld).
  var MPR_OUDERDOM_JAREN = 15;
  // Code de l'énergie R221-22 (zesde en zevende alinea) en arrêté du 4 septembre 2014, annexe 5: een particulier
  // mag de CEE-toezegging nog doen tot 14 dagen na de ondertekening van het devis (date d'engagement) en altijd
  // vóór de start van de werken. Peil-parameter p.fr.renov.cee_termijn_na_engagement (voorgesteld).
  var CEE_TERMIJN_DAGEN = 14;

  function compute(){
    var usage = $("nlfr_usage").value;
    var age = $("nlfr_age").value;
    var stage = $("nlfr_stage").value;
    var work = $("nlfr_work").value;
    var mprPath = $("nlfr_mpr_path").value;

    var isBeforeSignature = (stage === "before" || stage === "quotes");
    var isSignedOrStarted = (stage === "signed" || stage === "started");
    var isStarted = (stage === "started");
    var isRp = (usage === "rp");
    var isRent = (usage === "rent");

    // MaPrimeRénov’
    var mprColor = "green", mprLabel = "Kansrijk (pre-check)", mprWhy = [];
    if(isStarted){
      mprColor = "red"; mprLabel = "Risico: vaak te laat";
      mprWhy.push("Werk is gestart: bij MaPrimeRénov’ mogen de werken pas beginnen nadat de Anah de ontvangst van uw aanvraag heeft bevestigd (ontvangstbewijs). Alleen bij uitzondering, bijvoorbeeld bij dringende werken of schade door storm of een ramp, kan de Anah toch een premie toekennen.");
    } else if(isSignedOrStarted){
      mprColor = "amber"; mprLabel = "Check nodig";
      mprWhy.push("Devis is getekend: laat door het loket bevestigen of dit gevolgen heeft voor uw traject; met de werken beginnen mag pas na het ontvangstbewijs van de Anah.");
    } else {
      mprWhy.push("U zit vóór start: dit is de juiste volgorde voor MaPrimeRénov’ (dossier → ontvangstbewijs van de Anah → uitvoering).");
    }
    if(mprPath === "ampleur"){
      mprWhy.push("Rénovation d’ampleur: doorgaans begeleiding (Mon Accompagnateur Rénov’) en strakkere spelregels.");
    }
    // Hoofdverblijf (art. 1 I 1° en II 1°): een tweede woning heeft geen recht op MaPrimeRénov'.
    if(usage === "second"){
      mprColor = "red"; mprLabel = "Niet passend";
      mprWhy.push("MaPrimeRénov’ geldt alleen voor een hoofdverblijf, of voor een woning die u verhuurt als hoofdverblijf van de huurder. Voor een tweede woning is er geen recht.");
    }
    // Ouderdom (art. 1 I 3° a en IV): ten minste 15 jaar; meer dan 2 jaar alleen bij verwijderen van een stookolietank.
    if(age === "no"){
      mprColor = "red"; mprLabel = "Niet passend";
      mprWhy.push("De woning moet voor MaPrimeRénov’ ten minste " + MPR_OUDERDOM_JAREN + " jaar geleden voltooid zijn. Een woning jonger dan 2 jaar komt in geen geval in aanmerking.");
    } else if(age === "mid"){
      mprWhy.push("Een woning van 2 tot " + MPR_OUDERDOM_JAREN + " jaar oud komt alleen in aanmerking als u een warmtepomp (niet lucht-lucht) of een aansluiting op een warmtenet combineert met het verwijderen van een stookolietank (dan volstaat meer dan 2 jaar). Anders is er geen recht.");
      if(mprColor === "green"){ mprColor = "amber"; mprLabel = "Alleen met stookolietank"; }
    }
    // Maatregelen per geste (décret 2020-26, annexe 1): in Europees Frankrijk alleen warmtepomp (niet lucht-lucht),
    // warmtenet, verwijderen stookolietank en audit. Isolatie en ventilatie alleen binnen een rénovation d'ampleur.
    if(mprPath === "geste" && (work === "envelope" || work === "vent")){
      mprColor = "red"; mprLabel = "Niet via par geste";
      mprWhy.push("Per maatregel geeft MaPrimeRénov’ in Europees Frankrijk alleen nog steun voor een warmtepomp (niet lucht-lucht), een warmtenet, het verwijderen van een stookolietank en een audit. Isolatie en ventilatie kunnen alleen binnen een rénovation d’ampleur.");
    } else if(mprPath === "geste" && work === "heat"){
      mprWhy.push("Per maatregel geeft MaPrimeRénov’ alleen steun voor een warmtepomp (niet lucht-lucht) of een warmtenet, niet voor een ketel.");
      if(mprColor === "green"){ mprColor = "amber"; mprLabel = "Check nodig"; }
    }

    // CEE
    var ceeColor = "green", ceeLabel = "Kansrijk (pre-check)", ceeWhy = [];
    if(isStarted){
      ceeColor = "red"; ceeLabel = "Te laat";
      ceeWhy.push("Het werk is gestart zonder CEE-toezegging: de toezegging moet er vóór de start van de werken zijn. Dan is het te laat.");
    } else if(stage === "signed"){
      ceeColor = "amber"; ceeLabel = "Haast";
      ceeWhy.push("Devis getekend: als particulier kunt u de CEE-toezegging nog doen tot " + CEE_TERMIJN_DAGEN + " dagen na de ondertekening van het devis, en in elk geval vóór de start van de werken. Reken vanaf de datum van ondertekening.");
    } else {
      ceeWhy.push("U zit vóór ondertekenen: dit past bij CEE (eerst inschrijven/akkoord, dan pas devis).");
    }
    if(age === "no"){
      ceeColor = "red"; ceeLabel = "Niet passend";
      ceeWhy.push("CEE geldt doorgaans voor woningen die >2 jaar geleden zijn opgeleverd.");
    }
    // Rénovation d'ampleur (décret 2020-26, art. 3 II 2°): de aanvrager laat de CEE uitsluitend door de Anah verzilveren.
    if(mprPath === "ampleur"){
      ceeWhy.push("Bij rénovation d’ampleur verzilvert de Anah de CEE; een eigen CEE-aanvraag voor dezelfde werken is niet toegestaan.");
      if(ceeColor === "green"){ ceeColor = "amber"; ceeLabel = "Via de Anah"; }
    }
    if(work === "unknown"){
      ceeWhy.push("Type werk onzeker: CEE hangt af van standaardoperaties/werksoort. Laat dit bevestigen.");
      if(ceeColor === "green"){ ceeColor = "amber"; ceeLabel = "Check nodig"; }
    }

    // Éco-PTZ
    var ptzColor = "green", ptzLabel = "Kansrijk (pre-check)", ptzWhy = [];
    if(!isRp && !isRent){
      ptzColor = "red"; ptzLabel = "Niet passend (meestal)";
      ptzWhy.push("Éco-PTZ is gekoppeld aan résidence principale (of bestemd om dat te worden).");
    } else if(isRp){
      ptzWhy.push("Résidence principale: basisvoorwaarde lijkt aanwezig.");
    }
    if(age === "no"){
      ptzColor = "red"; ptzLabel = "Niet passend";
      ptzWhy.push("Éco-PTZ vereist doorgaans dat de woning >2 jaar oud is bij start van de werken.");
    } else if(age === "unknown"){
      ptzWhy.push("Leeftijd woning onbekend: check of het logement >2 jaar oud is.");
      if(ptzColor === "green"){ ptzColor = "amber"; ptzLabel = "Check nodig"; }
    }
    if(isRent && ptzColor !== "red"){
      ptzWhy.push("Verhuur kan: de éco-PTZ is ook voor een woning die u verhuurt of gaat verhuren, op voorwaarde dat de huurder er zijn hoofdverblijf van maakt (binnen zes maanden) en de woning tijdens de looptijd van de lening geen tweede woning of seizoensverhuur wordt. Laat dit bevestigen.");
      if(ptzColor === "green"){ ptzColor = "amber"; ptzLabel = "Check nodig"; }
    }

    // TVA 5,5%
    var tvaColor = "green", tvaLabel = "Kansrijk (pre-check)", tvaWhy = [];
    if(age === "no"){
      tvaColor = "red"; tvaLabel = "Niet passend";
      tvaWhy.push("TVA à 5,5% (en 10%) geldt alleen voor woningen die ten minste 2 jaar geleden zijn voltooid.");
    } else if(age === "unknown"){
      tvaColor = "amber"; tvaLabel = "Check nodig";
      tvaWhy.push("Leeftijd woning onbekend: de 2-jaargrens is meestal bepalend.");
    } else {
      tvaWhy.push("Woning >2 jaar: basisvoorwaarde lijkt aanwezig.");
    }
    tvaWhy.push("Sinds 1 maart 2025 volstaat een ‘simple mention’ op devis/facture (i.p.v. attest) als de voorwaarden zijn vervuld.");
    // Ketel op fossiele brandstof (CGI 278-0 bis A, III bis; BOI-TVA-LIQ-30-20-95 §70): sinds 1 maart 2025 normaal tarief.
    if(work === "heat"){
      tvaWhy.push("Een ketel die op gas of stookolie kan werken (ook als bijverwarming, of in een hybride warmtepomp) valt sinds 1 maart 2025 onder 20% btw, niet onder 5,5% of 10%. Voor een warmtepomp of houtketel geldt 5,5% wel.");
      if(tvaColor === "green"){ tvaColor = "amber"; tvaLabel = "Check nodig"; }
    }
    if(work === "unknown"){
      tvaWhy.push("Type werk onzeker: 5,5% geldt voor energieprestatie-werken met technische criteria.");
      if(tvaColor === "green"){ tvaColor = "amber"; tvaLabel = "Check nodig"; }
    }

    // Local
    var locColor = "amber", locLabel = "Altijd checken", locWhy = [];
    locWhy.push("Lokale regelingen variëren per mairie/EPCI/département/région en wijzigen regelmatig. Routeer altijd via France Rénov’ adviseur + vaste zoekstrategie.");

    // Cards
    var cards = "";
    cards += card(
      "MaPrimeRénov’",
      badge(mprColor, mprLabel),
      "<ul style='margin:0;padding-left:18px;'>" + mprWhy.map(function(x){ return "<li style='margin:6px 0;'>"+escapeHtml(x)+"</li>"; }).join("") + "</ul>",
      linkBtn("https://infofrankrijk.com/ma-prime-renov-in-frankrijk-voorwaarden-werking-en-aandachtspunten/","Detailartikel MaPrimeRénov’", false) +
      linkBtn("https://france-renov.gouv.fr/preparer-projet/trouver-conseiller","France Rénov’ loket", true)
    );

    cards += card(
      "CEE / primes énergie",
      badge(ceeColor, ceeLabel),
      "<ul style='margin:0;padding-left:18px;'>" + ceeWhy.map(function(x){ return "<li style='margin:6px 0;'>"+escapeHtml(x)+"</li>"; }).join("") + "</ul>",
      linkBtn("https://infofrankrijk.com/cee-en-primes-energie-energiebesparingspremies-in-frankrijk-uitgelegd/","Detailartikel CEE", false) +
      linkBtn("https://france-renov.gouv.fr/preparer-projet/trouver-conseiller","Check via France Rénov’", true)
    );

    cards += card(
      "Éco-PTZ (renteloze lening)",
      badge(ptzColor, ptzLabel),
      "<ul style='margin:0;padding-left:18px;'>" + ptzWhy.map(function(x){ return "<li style='margin:6px 0;'>"+escapeHtml(x)+"</li>"; }).join("") + "</ul>",
      linkBtn("https://infofrankrijk.com/eco-ptz-renteloze-lening-voor-energierenovatie-in-frankrijk/","Detailartikel Éco-PTZ", false) +
      linkBtn("https://france-renov.gouv.fr/preparer-projet/trouver-conseiller","Route via adviseur", true)
    );

    cards += card(
      "TVA à 5,5% (verlaagd btw-tarief)",
      badge(tvaColor, tvaLabel),
      "<ul style='margin:0;padding-left:18px;'>" + tvaWhy.map(function(x){ return "<li style='margin:6px 0;'>"+escapeHtml(x)+"</li>"; }).join("") + "</ul>",
      linkBtn("https://infofrankrijk.com/tva-a-55-bij-renovatie-in-frankrijk-wanneer-geldt-het-lage-btw-tarief/","Detailartikel TVA 5,5%", false) +
      linkBtn("https://france-renov.gouv.fr/preparer-projet/trouver-conseiller","Controleer voorwaarden", true)
    );

    cards += card(
      "Lokale steun (commune / EPCI / département / région)",
      badge(locColor, locLabel),
      "<ul style='margin:0;padding-left:18px;'>" + locWhy.map(function(x){ return "<li style='margin:6px 0;'>"+escapeHtml(x)+"</li>"; }).join("") + "</ul>",
      linkBtn("https://infofrankrijk.com/lokale-subsidies-voor-energierenovatie-in-frankrijk-zo-vindt-u-wat-er-geldt/","Zo vindt u lokale steun", false) +
      linkBtn("https://france-renov.gouv.fr/preparer-projet/trouver-conseiller","Loket per postcode", true)
    );

    $("nlfr_cards").innerHTML = cards;

    // Combinations block
    var combo = [];
    combo.push("<div style='margin:0 0 8px 0;'><strong>Meestal probleemloos:</strong></div>");
    combo.push("<ul style='margin:0;padding-left:18px;'>"
      + "<li style='margin:6px 0;'><strong>MaPrimeRénov’ + éco-PTZ</strong> (subsidie + financiering).</li>"
      + "<li style='margin:6px 0;'><strong>MaPrimeRénov’ + TVA 5,5%</strong> (subsidie + btw-tarief).</li>"
      + "<li style='margin:6px 0;'><strong>CEE + TVA 5,5%</strong> (premie + btw-tarief).</li>"
      + "<li style='margin:6px 0;'><strong>MaPrimeRénov’ + lokale hulp</strong> (kan, maar lokaal heeft eigen voorwaarden/deadlines).</li>"
      + "</ul>");

    combo.push("<div style='margin:10px 0 8px 0;'><strong>Waar het in de praktijk misgaat:</strong> timing en ‘dubbele route’.</div>");
    var warn = [];
    if(mprPath === "ampleur"){
      warn.push("Bij rénovation d’ampleur (parcours accompagné) verzilvert de Anah de CEE zelf. Doe daarom geen eigen CEE-aanvraag voor dezelfde werken.");
    }
    if(stage === "signed"){
      warn.push("Als u al tekende: de CEE-toezegging kan als particulier nog tot " + CEE_TERMIJN_DAGEN + " dagen na de ondertekening van het devis, en vóór de start. Regel dit nu en laat het bevestigen.");
    }
    if(isStarted){
      warn.push("Als u al gestart bent: voor CEE is het te laat, want de toezegging moet er vóór de start zijn.");
    }
    if(isStarted){
      warn.push("Als u al gestart bent: laat meteen door het loket beoordelen welke sporen nog open staan.");
    }
    if(warn.length){
      combo.push("<ul style='margin:0;padding-left:18px;'>" + warn.map(function(x){ return "<li style='margin:6px 0;'>"+escapeHtml(x)+"</li>"; }).join("") + "</ul>");
    } else {
      combo.push("<div style='font-size:13px;color:#444;'>U zit nog in de veilige fase (vóór tekenen/start). Houd dat vast totdat loket/voorwaarden bevestigd zijn.</div>");
    }

    $("nlfr_combo_block").innerHTML =
      "<div style='border:1px solid rgba(128,0,0,.16);border-radius:14px;padding:12px 12px;background:#fff;'>"
      + combo.join("")
      + "</div>";

    // Local block
    var geoParts = [];
    if(state.geo.commune) geoParts.push("<strong>Commune:</strong> " + escapeHtml(state.geo.commune));
    if(state.geo.epci) geoParts.push("<strong>EPCI:</strong> " + escapeHtml(state.geo.epci));
    if(state.geo.depName || state.geo.dep) geoParts.push("<strong>Département:</strong> " + escapeHtml(state.geo.depName ? (state.geo.depName + " ("+state.geo.dep+")") : state.geo.dep));
    if(state.geo.regName || state.geo.reg) geoParts.push("<strong>Région:</strong> " + escapeHtml(state.geo.regName ? (state.geo.regName + " ("+state.geo.reg+")") : state.geo.reg));

    var localHtml = "";
    if(geoParts.length){
      localHtml += "<div style='margin:0 0 8px 0;'>" + geoParts.join("<br>") + "</div>";
      localHtml += "<div style='margin:0 0 10px 0;'>Vraag bij uw <strong>mairie</strong> en/of <strong>EPCI</strong> of er een lokaal renovatieprogramma loopt. Verifieer via <strong>France Rénov’</strong>.</div>";
    } else {
      localHtml += "<div style='margin:0 0 10px 0;'>Vul een postcode in om de bestuurslagen te tonen. Als postcode-lookup faalt: gebruik direct het France Rénov’ loket.</div>";
    }
    localHtml += "<div style='display:flex;gap:10px;flex-wrap:wrap;'>";
    localHtml += linkBtn("https://france-renov.gouv.fr/preparer-projet/trouver-conseiller","France Rénov’ adviseur", true);
    localHtml += linkBtn("https://france-renov.gouv.fr/aides/collectivites-locales","Aides locales (France Rénov’)", false);
    localHtml += "</div>";
    $("nlfr_local_block").innerHTML = localHtml;

    // Action plan
    var lines = [];
    lines.push("SUBSIDIE-ROUTE (indicatief) — " + new Date().toLocaleDateString());
    if(state.geo.commune) lines.push("Locatie: " + state.geo.commune + (state.geo.dep ? " ("+state.geo.dep+")" : ""));
    lines.push("");
    lines.push("0) Timing (kritiek):");
    if(isStarted){
      lines.push("- U bent gestart: laat direct beoordelen welke sporen nog open staan (France Rénov’).");
    } else if(isSignedOrStarted){
      lines.push("- U heeft getekend: CEE-toezegging nog mogelijk tot " + CEE_TERMIJN_DAGEN + " dagen na de ondertekening van het devis en vóór de start; MPR: laat bevestigen, en start pas na het ontvangstbewijs van de Anah.");
    } else {
      lines.push("- U zit vóór tekenen/start: houd dit zo totdat loket en voorwaarden zijn bevestigd.");
    }
    lines.push("");
    lines.push("1) Trajectkeuze MPR: " + (mprPath === "ampleur" ? "Rénovation d’ampleur (parcours accompagné)" : (mprPath === "geste" ? "Par geste" : "Onzeker")));
    lines.push("2) Combinaties (algemeen): MPR kan cumuleren met CEE/éco-PTZ/TVA onder voorwaarden; CEE naast MPR/éco-PTZ kan bij MPR per maatregel; bij rénovation d’ampleur verzilvert de Anah de CEE zelf. Verifieer details bij loket.");
    lines.push("");
    lines.push("3) Juiste loketten/links:");
    lines.push("- France Rénov’ adviseur: https://france-renov.gouv.fr/preparer-projet/trouver-conseiller");
    lines.push("- MaPrimeRénov’: https://infofrankrijk.com/ma-prime-renov-in-frankrijk-voorwaarden-werking-en-aandachtspunten/");
    lines.push("- CEE: https://infofrankrijk.com/cee-en-primes-energie-energiebesparingspremies-in-frankrijk-uitgelegd/");
    lines.push("- Éco-PTZ: https://infofrankrijk.com/eco-ptz-renteloze-lening-voor-energierenovatie-in-frankrijk/");
    lines.push("- TVA 5,5%: https://infofrankrijk.com/tva-a-55-bij-renovatie-in-frankrijk-wanneer-geldt-het-lage-btw-tarief/");
    lines.push("- Lokale zoekstrategie: https://infofrankrijk.com/lokale-subsidies-voor-energierenovatie-in-frankrijk-zo-vindt-u-wat-er-geldt/");
    if(window.peilRegelMd){ var peilMd = window.peilRegelMd(); if(peilMd){ lines.push(""); lines.push(peilMd); } }
    $("nlfr_plan").value = lines.join("\n");

    show($("nlfr_results"));
    try{ $("nlfr_results").scrollIntoView({ behavior:"smooth", block:"start" }); }catch(e){}
  }

  $("nlfr_cp_btn").addEventListener("click", function(){
    var cp = sanitizeCp($("nlfr_cp").value);
    $("nlfr_cp").value = cp;
    if(cp.length !== 5){ setStatus("Vul een postcode met 5 cijfers in.", true); return; }
    fetchCommunes(cp);
  });

  $("nlfr_commune").addEventListener("change", function(){
    var idx = parseInt(this.value,10); if(isNaN(idx)) idx = 0;
    applySelectedCommune(idx);
  });

  $("nlfr_calc_btn").addEventListener("click", function(){ compute(); });

  $("nlfr_copy_btn").addEventListener("click", function(){
    var t = $("nlfr_plan").value || "";
    $("nlfr_copy_status").textContent = "";
    if(!t){ return; }

    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(t)
        .then(function(){ $("nlfr_copy_status").textContent = "Gekopieerd."; })
        .catch(function(){ $("nlfr_copy_status").textContent = "Kopiëren lukt niet automatisch; selecteer de tekst handmatig."; });
    } else {
      $("nlfr_copy_status").textContent = "Selecteer de tekst en kopieer handmatig (Ctrl/Cmd+C).";
    }
  });

  $("nlfr_cp").addEventListener("keydown", function(e){
    if(e.key === "Enter"){ e.preventDefault(); $("nlfr_cp_btn").click(); }
  });

})();

(function(){
  // PEIL-BEGIN
  // Peil: het parameterregister van Communities Abroad (privé). De waarden staan als kopie in peil/waarden.json; tests/peil.test.mjs bewaakt dat de tool daarmee overeenkomt.
  // Bij elke controle alleen PEIL_STAND aanpassen (en peil/waarden.json).
  const PEIL_STAND = "2026-10-20";
  // Schakelaar voor het Peil-label (stempel en voettekstalinea). Zolang false toont de tool niets over Peil.
  const PEIL_LABEL_AAN = true;
  const PEIL_UITLEG_URL = "https://infofrankrijk.com/ons-manifest-hoe-wij-werken/";
  // Toolkaart van deze tool; de Peil-stempel linkt hiernaartoe (het manifest blijft de link in de voettekstalinea).
  const PEIL_KAART_URL = "https://communitiesabroad.com/manifest/tool/subsidie-routeplanner-energierenovatie";
  const MAANDEN_NL = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
  const MAANDEN_KORT = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  function peilStandNl() {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(PEIL_STAND);
    return m ? `${parseInt(m[3], 10)} ${MAANDEN_NL[parseInt(m[2], 10) - 1]} ${m[1]}` : PEIL_STAND;
  }
  function peilStandKort() {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(PEIL_STAND);
    return m ? `${parseInt(m[3], 10)} ${MAANDEN_KORT[parseInt(m[2], 10) - 1]} ${m[1]}` : PEIL_STAND;
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  const PEIL_MERK = `<span class="peil-merk" aria-hidden="true">&#10003;</span>`;
  // Compacte stempelknop: merkteken met dubbele ring en vinkje, twee korte regels, het geheel is één link naar het manifest.
  function peilRegelHtml() {
    if (!PEIL_LABEL_AAN) return "";
    const aria = `Bedragen gecontroleerd tegen Peil, stand ${peilStandNl()}, bekijk wat er gecontroleerd is`;
    return `<div class="peil-stempel-rij"><a class="peil-stempel" href="${PEIL_KAART_URL}" target="_blank" rel="noopener" aria-label="${escapeHtml(aria)}"><svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="18.5" fill="#fff" stroke="#800000" stroke-width="1.6"/><circle cx="20" cy="20" r="14.5" fill="none" stroke="#800000" stroke-width="1"/><path d="M13.5 20.5 L18 25 L26.5 15.5" fill="none" stroke="#800000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="peil-stempel__tk" aria-hidden="true"><span class="peil-stempel__t1">Gecontroleerd tegen Peil</span><span class="peil-stempel__t2">stand ${escapeHtml(peilStandKort())}<span class="peil-pijl" aria-hidden="true">&#8599;</span></span></span></a></div>`;
  }
  function peilRegelMd() {
    if (!PEIL_LABEL_AAN) return "";
    return `[Bedragen gecontroleerd tegen Peil, stand ${peilStandNl()}](${PEIL_UITLEG_URL})`;
  }
  function peilVoetHtml() {
    if (!PEIL_LABEL_AAN) return "";
    return `${PEIL_MERK}<strong>Over de bedragen in deze tool.</strong> Alle wettelijke tarieven, bedragen en grenzen komen uit Peil, het register waarin wij deze gegevens bijhouden. Elk daarvan is gecontroleerd bij de officiële bron, de laatste controle was op ${escapeHtml(peilStandNl())}. Waar de tool met een aanname of schatting rekent, staat dat bij de uitkomst. <a href="${PEIL_UITLEG_URL}" target="_blank" rel="noopener">Lees in ons manifest hoe wij werken</a>`;
  }
  { const s = document.getElementById("peilStempel"); if (s) { s.innerHTML = peilRegelHtml(); s.hidden = !PEIL_LABEL_AAN; } }
  { const v = document.getElementById("peilVoet"); if (v) { v.innerHTML = peilVoetHtml(); v.hidden = !PEIL_LABEL_AAN; } }
  // PEIL-EINDE
  window.peilRegelMd = peilRegelMd;
})();
