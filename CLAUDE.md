# CLAUDE.md

Repo: energiebesparing-subsidie-en-fiscale-regelingen

## Wat dit is
Subsidie-routeplanner energierenovatie (Frankrijk) 2026: een statische, onafhankelijke pre-check die per regeling (MaPrimeRénov', CEE, Éco-PTZ, TVA à 5,5%, lokale regelingen) een stoplicht-indicatie geeft, combinaties en timing-regels toont en doorverwijst naar het juiste loket (France Rénov').

## Live adres
Niet in de repo vastgelegd. De README noemt GitHub Pages (en Vercel als optie) en inbedden via een `<iframe>` in WordPress/Divi. De manifestpagina van de tool is `https://communitiesabroad.com/manifest/tool/subsidie-routeplanner-energierenovatie`.

## Opbouw
- `index.html`, `styles.css`, `script.js`
- `peil/waarden.json` (kopie van de waarden uit Peil)
- `tests/` (`peil.test.mjs`, `rekenwijze.test.mjs`)
- `.github/workflows/peil-controle.yml`
- `README.md`, `LICENSE`

## Techniek
Statisch, geen backend, geen frameworks, geen build-stap, geen package.json. Tests zijn Node-scripts zonder afhankelijkheden: `node tests/peil.test.mjs` en `node tests/rekenwijze.test.mjs`.

## Externe diensten en namen van omgevingsvariabelen
Geen omgevingsvariabelen. `geo.api.gouv.fr/communes` (officiële API) voor postcode naar gemeente, département en regio. Links naar `france-renov.gouv.fr` en artikelen op `infofrankrijk.com`.

## Hoe het live gaat
Statische hosting (volgens de README GitHub Pages, eventueel Vercel), op Infofrankrijk ingebed met een iframe. `peil-controle.yml` draait `node tests/peil.test.mjs` bij elke push, wekelijks (maandag) en handmatig.

## Regels en besluiten
Uit `README.md`:
- De tool is een pre-check en routing-instrument: geen garantie op toekenning, geen bedragen, geen vervanging van officiële instanties.
- Doet niet: geen exacte subsidiebedragen, geen automatische aanvragen, geen juridische of fiscale garantie, geen postcode-subsidielijst (die veroudert te snel).
- Gebruikers altijd doorsturen naar het juiste officiële loket (France Rénov').

Laatst nagelopen: 5 november 2026
