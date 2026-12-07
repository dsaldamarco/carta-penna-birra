# Carta, Penna & Birra

Web app statica (UI in italiano) per serate al pub con carta e penna: un telefono al centro del tavolo fa da arbitro (turni, timer, parole, ruoli segreti).

- Repo: https://github.com/dsaldamarco/carta-penna-birra — GitHub Pages da `main` / root
- Live: https://dsaldamarco.github.io/carta-penna-birra/
- Nessun build step, nessuna dipendenza da installare. Si pubblica con commit + push su `main`; controlla la build con
  `gh api repos/dsaldamarco/carta-penna-birra/pages/builds/latest --jq '.status+" "+.commit'`.

## File
- `index.html` — tutto CSS + JS principale (script classico): helper condivisi, Pictionary, Telefono Disegnato, Artista Impostore, Nomi Cose Città, Una Parola Sola, Sintonia, home a sezioni.
- `games2.js` — IIFE classico con altri 8 giochi (Il Cappello, Dizionario, Lupus in Tabula, Nomi in Codice, La Spia, Domande da Pub, Cadavere Squisito, 20 Domande). Registra i giochi con `GAMES.push({s,t,e,c,d,f})` ed esporta le funzioni su `window` (servono per gli `onclick` inline).
- `board3d.js` — modulo ES Three.js 0.170 (importmap da jsdelivr) per il tabellone 3D di Pictionary: `window.Board3D={ok,mount,sync,move}`. Se manca o è spento, si usa il tabellone SVG.
- `words.js` — `CATEGORIES` con 14 categorie e oltre 1600 parole (`d` = difficoltà 1–3).

## Convenzioni
- Helper globali in `index.html`: `render`, `title`, `rules`, `seg/bindSeg`, `toggle/bindTg`, `Timer`, `timerHTML`, `pauseBtn`, `drawWord`, `wordCard`, `tc(i)` (colore giocatore), `load/save` (localStorage), `esc`, `pick`, `shuffle`, `rnd`, `ding/buzz/fanfare/confetti`, `countdown`, `keepAwake`.
- Ogni gioco ha uno slot `s` tra le sezioni della home: `draw`, `words`, `bluff`, `pub`.
- Nomi dei giocatori condivisi: `PN` (localStorage `pNames`), `pName(i)`, `namesHTML()` + `plNames(min,max,cb)` nel setup. Li usano Impostore, Lupus e La Spia.
- Dopo aver modificato `games2.js` o `board3d.js` aumenta il `?v=N` nel tag `<script>` di `index.html` (cache dei telefoni).
- Stile board-game: font Fredoka/Nunito, bordi spessi `var(--ink)`, ombre piene; mobile-first (prova a 375×812); rispetta `prefers-reduced-motion`.
- Testa sul sito live dopo la build di Pages, chiamando le funzioni dei giochi dalla console. Il server locale (npx http-server) non è disponibile.
- Commit come `dsaldamarco` con email noreply GitHub (già nella config locale del repo).
