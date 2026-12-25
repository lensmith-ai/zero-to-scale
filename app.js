(() => {
  'use strict';

  const S = window.Scenes;
  const app = document.getElementById('app');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ART_FLOOR = 200; // a phone painting is never shorter than this, whatever the text height
  const ART_FLOOR_OPENING = 110;
  const ART_WITH_CHART = 250; // the chart on the landing and end returns only when the painting above it can stay this tall
  const ART_OVERLAP = 30; // the painting runs this far under the first line of the copy
  // The end scene has every lamp lit: you walked all seven stages. It is the last of the lit-end scenes openings.js registered.
  const END_SCENE = `endlit${S.ids().filter((id) => /^openingendlit\d+$/.test(id)).length}`;
  const blocks = [[3, 7, 1, 1], [3, 7, 2, 1], [3, 6, 2, 2], [2, 6, 4, 2], [2, 4, 4, 4], [0, 4, 8, 4], [0, 0, 8, 8]];
  let data;
  let steps = [];
  let current = 0;
  let busy = false;
  let menuOpen = false;
  let questionOpen = null;
  let sourceOpen = null;
  let touch = null;
  // The move between two steps. REVEAL_MS is the longest a plate's own choreography may run; its timing is squeezed to fit.
  const REVEAL_MS = 560;
  const MOVE_MS = 720; // after this a move is over: the screen that was left is gone and busy is false
  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  // The drawer: how every pane (the source pane and the menu) comes in and goes out. One set of numbers, taken from the source pane:
  // in 380 ms on the app's ease-out, out 240 ms on an ease-in, and 170 ms when another pane is
  // waiting to open, so a hand-over reads as one quick close and one open. The words inside come up behind the slide, one after another.
  const DRAWER_IN = 380;
  const DRAWER_OUT = 240;
  const DRAWER_QUICK = 150;
  const DRAWER_QUICK_EASE = 'cubic-bezier(.4,0,1,1)';
  const DRAWER_OUT_EASE = 'cubic-bezier(.5,0,.8,.4)';
  // The video is the one thing the page asks another site for, and only after the reader taps play.
  const EMBED = 'https://www.youtube-nocookie.com/embed/';
  let flight = []; // animations of the move that is running
  let ghost = null; // the screen that was left, kept under the new one while it fades
  let moveTimer = 0;
  let pane = null; // the one open drawer, the source pane or the menu: { kind, panel, opener, spec, closing, exit }
  let wanted; // the pane asked for last while another was still leaving: { open } (open is a function, or null to leave none open)
  let running = false; // a hand-over is under way: the open pane is leaving and `wanted` waits for it
  let epoch = 0; // counts screens built again; a hand-over that was waiting for the old screen gives up when it changes
  let backing = false; // the browser has been asked to go back for a layer and has not answered yet
  let afterBack = ''; // where focus goes when the screen is built again after the pane has left
  let downInside = false; // the press that began a click was inside the open pane
  let synthetic = false; // the page itself is passing a click on to a button (the hand-over by a click outside)
  let stale = false; // the window changed size while the pane was open; the screen behind is laid out again when it closes
  let resizeTimer = 0;

  // Two page compositions. The wide one (text column left, one painting right) needs a landscape window of 760 px or more;
  // anything else, a portrait tablet included, gets the phone one. CSS uses the same test: min-width 760px and min-aspect-ratio 23/20.
  const isWide = () => window.innerWidth >= 760 && window.innerWidth >= window.innerHeight * 1.15;
  // The phone paintings are composed for a width under 760 and scaled up to fill a portrait tablet; the wide ones get the real size.
  const paintSize = (w, h) => { const k = isWide() ? 1 : Math.min(1, 759 / w); return [w * k, h * k]; };
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const add = (node, ...children) => {
    children.flat().filter(Boolean).forEach((child) => node.appendChild(child));
    return node;
  };
  const attrs = (node, values) => {
    Object.entries(values).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  };
  const btn = (text, cls, action) => {
    const node = el('button', cls, text);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  };
  // The arrow on the buttons that walk the story: it points right on the way forward and left on the way back.
  const arrowed = (node, back) => {
    const arrow = S.parse('<svg xmlns="http://www.w3.org/2000/svg" class="walk-arrow" viewBox="0 0 20 14" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2.2"><path class="walk-shaft" d="M1 7H18"/><path class="walk-head" d="M12 1L18 7L12 13"/></g></svg>');
    node.classList.add('walk', back ? 'walk-back' : 'walk-on');
    if (back) node.prepend(arrow); else node.appendChild(arrow);
    return node;
  };
  // The primary amber button's one moment: the block doubles. At rest the button is the plain amber block it always was. When it is pressed (finger
  // down, Enter or Space down) a second block of the same size comes out from behind it and settles a step down and to the right (style.css, .filled::after).
  // The press is the authored moment, so it is under way before the click and the next screen never waits for it. The state is held for a moment after the
  // release so the second block does not fold back while the screen being left fades out; sliding off the button or cancelling the touch lets it go at once.
  function doubled(node) {
    let hold = 0;
    const press = () => { window.clearTimeout(hold); node.classList.add('is-press'); };
    const release = (later) => { window.clearTimeout(hold); if (later) hold = window.setTimeout(() => node.classList.remove('is-press'), 700); else node.classList.remove('is-press'); };
    node.addEventListener('pointerdown', press);
    node.addEventListener('pointerup', () => release(true));
    node.addEventListener('pointerleave', () => release(false));
    node.addEventListener('pointercancel', () => release(false));
    node.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') press(); });
    node.addEventListener('keyup', (event) => { if (event.key === 'Enter' || event.key === ' ') release(true); });
    node.addEventListener('blur', () => release(false));
    return node;
  }
  const webLink = (value) => {
    const raw = String(value === undefined || value === null ? '' : value);
    try {
      const url = new URL(raw, location.href);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
      return /^[\s\u0000-\u001f]*https?:/i.test(raw) || url.origin === location.origin;
    } catch (_) { return false; }
  };
  const anchor = (text, cls, href, external) => {
    if (!webLink(href)) return el('span', cls, text);
    const node = el('a', cls, text);
    node.href = href;
    if (external) attrs(node, { target: '_blank', rel: 'noreferrer' });
    return node;
  };
  const stageOf = (i) => data.stages.findIndex((stage) => stage.id === steps[i].split('-').slice(0, -1).join('-') || stage.id === steps[i]);
  const stageStart = (id) => steps.indexOf(id);
  const stepInfo = (i = current) => {
    const name = steps[i];
    if (name === 'landing' || name === 'end') return { kind: name };
    const match = name.match(/^(.*?)(?:-(\d|deeper))?$/);
    const si = data.stages.findIndex((stage) => stage.id === match[1]);
    const suffix = match[2];
    if (!suffix) return { kind: 'stage', si };
    if (suffix === 'deeper') return { kind: 'deeper', si };
    return { kind: 'card', si, ci: Number(suffix) - 1 };
  };
  const proofFor = (info = stepInfo()) => info.kind === 'stage' ? 1 : info.kind === 'card' ? info.ci + 2 : info.kind === 'deeper' ? 5 : 0;
  // A stage caption is its first sentence only; whatever follows it is left off the page.
  // Intl.Segmenter finds the sentences (it also cuts after a CJK full stop); without it a plain pattern does.
  // Either way a cut is refused after a title or an initial ("Dr.", "J."), after an ellipsis, and before a lower-case word.
  const SENTENCES = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(document.documentElement.lang || 'en', { granularity: 'sentence' }) : null;
  const splitSentences = (text) => SENTENCES
    ? [...SENTENCES.segment(text)].map((part) => part.segment)
    : (text.match(/[^]*?(?:[.!?\u2026]+["'\u201d\u2019)\]]*(?=\s|$)|[\u3002\uff01\uff1f]+[\u201d\u2019\u300d\u300f)\]]*|$)\s*/g) || [text]).filter(Boolean);
  const TITLE_END = /(?:^|[\s("'\u201c\u2018])(?:Dr|Mr|Mrs|Ms|Mx|Prof|Sr|Jr|St|Mt|Gen|Gov|Sen|Rep|Lt|Col|Capt|Sgt|Fig|vs)\.$/;
  const keepsGoing = (before, after) => TITLE_END.test(before) || /(?:^|[\s("'\u201c\u2018])[A-Z]\.$/.test(before) || /(?:\.\.|\u2026)$/.test(before) || /^[a-z]/.test(after.trimStart());
  const firstSentence = (text) => {
    const t = String(text || '').trim();
    const parts = splitSentences(t);
    let end = 1;
    while (end < parts.length && keepsGoing(parts[end - 1].trimEnd(), parts[end])) end += 1;
    return parts.slice(0, end).join('').trim();
  };
  const single = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const fmtTime = (seconds) => {
    const n = Number(seconds) || 0;
    const h = Math.floor(n / 3600);
    const m = Math.floor((n % 3600) / 60);
    const s = n % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  };
  // Who is named on a quotation. A source whose speaker could not be settled says so and names only the episode's guest; it never shows a name as the speaker.
  const speakerOf = (claim) => {
    const source = claim.source || {};
    return source.attribution === 'unverified' ? `We did not check the speaker. From the episode with ${source.episode_guest}.` : (source.speaker || claim.speaker || '');
  };
  function claimArt(entry, cls) {
    const frame = attrs(el('div', cls), { 'aria-hidden': 'true' });
    const figure = entry.claim.figure || entry.stage.cards.find((card) => card.id === entry.claim.id)?.figure;
    const [w, h] = paintSize(innerWidth, Math.max(330, innerHeight * .63));
    add(frame, figure ? S.plate(figure, w, h) : S.bandEl(entry.qi, w, 210, entry.si));
    return frame;
  }

  function makeSteps() {
    steps = ['landing'];
    data.stages.forEach((stage) => {
      steps.push(stage.id, `${stage.id}-1`, `${stage.id}-2`, `${stage.id}-3`, `${stage.id}-deeper`);
    });
    steps.push('end');
  }

  // An address from an earlier version may still carry #k=... (kept claims); it is ignored and writeAddress drops it.
  function readAddress() {
    const target = Number(new URLSearchParams(location.search).get('step'));
    current = Number.isInteger(target) && target >= 0 && target < steps.length ? target : 0;
  }

  // The address and the browser's history. Opening a stage is a place in the walk, so it is a history entry (pushState): the browser's Back walks back
  // through the stages a visitor opened. A move inside a stage (its opening, three claims, the five questions) rewrites the entry it is on (replaceState),
  // so Back does not walk every card. A jump made from the menu or a question takes over the entry of that layer (the layer is gone; one Back must not
  // bring it back). A ?theme override stays between steps. The state carries the step so the browser's Back can return to it. Layers (menu, question,
  // source pane) push their own entries, see pushLayer.
  const stageKey = (i) => { const info = stepInfo(i); return info.kind === 'landing' || info.kind === 'end' ? info.kind : String(info.si); };
  function writeAddress(push) {
    const theme = new URLSearchParams(location.search).get('theme');
    history[push ? 'pushState' : 'replaceState']({ step: current }, '', `${location.pathname}?step=${current}${theme ? `&theme=${encodeURIComponent(theme)}` : ''}`);
  }

  function creditFoot() {
    const foot = el('footer', 'credit-foot');
    const transcript = anchor(`Transcripts: ${data.credit.name}`, '', data.credit.url, true);
    add(foot, transcript, el('div', '', data.credit.machine), el('div', '', data.credit.independent));
    return foot;
  }

  // The landing keeps the licence credit and the not-tied line in one line of small print.
  function landingFoot() {
    const foot = el('footer', 'credit-foot');
    const line = el('div', '');
    add(line, document.createTextNode('From '), anchor(data.credit.name, '', data.credit.url, true),
      document.createTextNode('. Machine transcripts. Not tied to the podcast or its guests.'));
    add(foot, line);
    return foot;
  }

  function emblem(stageIndex, proof) {
    const stage = data.stages[stageIndex] || data.stages[0];
    const [x, y, w, h] = blocks[stageIndex] || blocks[0];
    const tile = 12.5;
    const box = el('div', 'mosaic mosaic-small');
    box.dataset.inked = String(stage.n);
    box.dataset.proof = String(proof);
    const solid = el('i', 'emblem-solid');
    solid.style.left = `${x * tile}%`;
    solid.style.top = `${y * tile}%`;
    solid.style.width = `${w * tile}%`;
    solid.style.height = `${h * tile}%`;
    add(box, solid, el('i', `emblem-proof proof-${proof}`));
    return box;
  }

  function curve(stageIndex, cls = '') {
    const chart = el('div', `curve ${cls}`);
    attrs(chart, { role: 'group', 'aria-label': 'Growth curve' });
    const points = data.stages.map((stage, i) => [25 + i * 50, 64 - 54 * stage.n / data.stages.at(-1).n]);
    const d = `M${points.map((p) => p.join(' ')).join('L')}${stageIndex === 6 ? 'L334 -4' : ''}`;
    const svg = S.parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 72" preserveAspectRatio="none" aria-hidden="true"><path d="M25 12V70H325" fill="none" stroke="#9d9690" stroke-opacity=".55"/><path class="curve-future" d="${d}" fill="none" stroke="#b6b4b0" stroke-width="1.5" stroke-dasharray="4 5"/><path class="curve-past" d="${d}" fill="none" stroke="#ffb020" stroke-width="2"/></svg>`);
    chart.appendChild(svg);
    points.forEach(([, y], index) => {
      const stage = data.stages[index];
      const point = btn('', `curve-point${index < stageIndex ? ' is-past' : ''}${index === stageIndex ? ' is-current' : ''}`, () => stageJump(stage.id));
      point.style.setProperty('--point-y', `${y}px`);
      point.setAttribute('aria-label', `${stage.name}, ${single(stage.n, 'widget')}`);
      if (index === stageIndex) point.setAttribute('aria-current', 'step');
      const label = el('span', '', String(stage.n));
      point.appendChild(label);
      chart.appendChild(point);
    });
    const length = stageIndex === 6 ? 100 : stageIndex < 0 ? 0 : (stageIndex + .5) * 100 / 7;
    chart.style.setProperty('--progress', `${length}%`);
    return chart;
  }

  // The id is the `v` of the watch address in the data; it is used only when it is exactly 11 safe characters.
  const videoId = (value) => {
    try {
      const url = new URL(String(value || ''));
      const id = url.searchParams.get('v') || '';
      return url.protocol === 'https:' && /(^|\.)youtube\.com$/.test(url.hostname) && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    } catch (_) { return null; }
  };
  const startSecond = (value) => (Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) < 360000 ? Number(value) : 0);

  // The frame exists only after the tap; closing the pane or leaving the step removes it, which stops the video.
  function mountFrame(stage, id, seconds, title) {
    const frame = document.createElement('iframe');
    attrs(frame, {
      src: `${EMBED}${id}?start=${seconds}&autoplay=1&rel=0`,
      title,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowfullscreen: '',
      referrerpolicy: 'strict-origin-when-cross-origin',
    });
    stage.classList.add('is-playing');
    // The dark panel stays in view until the player has drawn its first picture, so a light page never flashes in a dark screen.
    const ready = () => stage.classList.add('is-ready');
    frame.addEventListener('load', ready);
    window.setTimeout(ready, 4000);
    stage.replaceChildren(frame);
    // Focus stays in the pane, on its first stop, so Escape still closes it; one Tab reaches the player.
    const close = stage.closest('.source-panel');
    if (close) close.querySelector('.source-close').focus({ preventScroll: true });
  }

  // A plain drawn panel with a play button. Nothing is requested from the video site until the button is pressed.
  function playerBlock(source) {
    const block = el('div', 'source-player');
    const id = videoId(source.watch_url);
    const seconds = startSecond(source.seconds);
    const when = source.timestamp || fmtTime(source.seconds);
    const fallback = () => anchor('Open on YouTube', 'source-fallback', source.watch_url || '#', true);
    if (id === null) {
      const link = fallback();
      if (link.tagName === 'A') block.appendChild(link);
      return block;
    }
    const stage = el('div', 'player-stage');
    // A plain link to this claim's own episode at its minute, beside Play. It is only an address: nothing is asked of the video site until a tap.
    const episodeLink = anchor(`Episode at ${when}, on YouTube`, 'source-fallback source-episode-link', source.watch_url, true);
    const start = btn('', 'player-start', () => {
      mountFrame(stage, id, seconds, `Video of ${source.episode || 'the conversation'}, from ${when}`);
      episodeLink.remove(); // the same address comes back as "Open on YouTube" under the frame
      const link = fallback();
      if (link.tagName === 'A') block.appendChild(link);
    });
    add(start, el('span', 'player-mark'), el('span', 'player-label', `Play at ${when}`));
    stage.appendChild(start);
    block.appendChild(stage);
    if (episodeLink.tagName === 'A') block.appendChild(episodeLink);
    return block;
  }

  // Where a source pane was opened from, in words: a card ("Fit . claim 2 of 3") or a question ("Fit: How do I measure retention?").
  function whereFrom(spec) {
    const stage = data.stages[spec.si];
    return spec.type === 'card' ? `${stage.name} \u00b7 claim ${spec.ci + 1} of ${stage.cards.length}` : `${stage.name}: ${stage.questions[spec.qi].q}`;
  }

  function sourcePanel(entry, close, spec) {
    const source = entry.claim.source;
    const panel = el('section', 'source-panel');
    attrs(panel, { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Their words' });
    const body = el('div', 'source-body');
    const quote = el('div', 'source-quote');
    attrs(quote, { role: 'region', 'aria-label': 'Quote' });
    const text = source.quote || '';
    const span = source.span || '';
    const index = span ? text.indexOf(span) : -1;
    if (index < 0) quote.textContent = text;
    else {
      quote.appendChild(document.createTextNode(text.slice(0, index)));
      quote.appendChild(el('mark', 'source-span', span));
      quote.appendChild(document.createTextNode(text.slice(index + span.length)));
    }
    add(body,
      el('p', 'source-meta source-where', whereFrom(spec)),
      el('p', 'source-meta source-speaker', `${speakerOf(entry.claim)}${source.role && source.attribution !== 'unverified' ? `, ${source.role}` : ''}`),
      source.attribution === 'inferred' ? el('p', 'source-meta source-inferred', 'We guessed who said this from the words around it. We did not check the audio.') : null,
      el('p', 'source-meta source-episode', source.episode || ''),
      // The upstream terms ask for the credit and its link wherever the quoted words are shown.
      add(el('p', 'source-meta source-credit'), anchor(`Podcast site: ${data.credit.name}`, '', data.credit.url, true)),
      playerBlock(source),
      quote,
      el('p', 'source-machine', data.credit.machine));
    const art = claimArt(entry, 'source-art');
    // The phone's top controls get a strip once the words have slid up under them (style.css, .source-panel::after).
    panel.addEventListener('scroll', () => panel.classList.toggle('is-scrolled', panel.scrollTop > art.offsetHeight - 80), { passive: true });
    add(panel, topbar(null), art, body, btn('Close', 'quiet source-close', close));
    return panel;
  }

  function landingScreen() {
    const screen = el('section', 'screen story-screen landing');
    const copy = el('div', 'story-copy landing-copy');
    add(copy,
      el('h1', 'focus-target', data.title),
      el('p', 'intro', 'Start small. Ship before you are ready. Then double, and double again.'),
      el('p', 'body-copy', 'Lessons from 150+ episodes of The Growth Podcast.'),
      doubled(arrowed(btn('Begin with the idea', 'filled', () => go(1)))),
      curve(-1),
      landingFoot());
    add(screen, copy);
    return screen;
  }

  function stageScreen(si) {
    const stage = data.stages[si];
    const screen = el('section', 'screen story-screen stage-opening');
    const copy = el('div', 'story-copy opening-copy');
    add(copy,
      el('h1', 'focus-target', stage.name),
      el('p', 'stage-line', firstSentence(stage.line)),
      curve(si),
      controls());
    add(screen, copy);
    return screen;
  }

  // The painting for a landing, an opening or the end. On a phone it is built for the height above the text, so it fills that space.
  // It never gets shorter than its floor (ART_FLOOR for the landing and the end, a lower one for an opening so its Next button stays in view): when the text is taller than the screen the copy starts below the painting and the page scrolls.
  function mountArt(screen, id, floor = ART_FLOOR, chartOptional = false) {
    const copy = screen.querySelector('.story-copy');
    const wide = isWide();
    let h = window.innerHeight;
    const art = attrs(el('div', 'story-art'), { 'aria-hidden': 'true' });
    if (!wide) {
      let natural = Math.round(copy.offsetTop + ART_OVERLAP);
      if (chartOptional && natural < ART_WITH_CHART) {
        // not enough room for the chart and a good painting: leave the chart out, the painting takes its space
        screen.classList.add('no-chart');
        natural = Math.round(copy.offsetTop + ART_OVERLAP);
      }
      h = Math.min(window.innerHeight, Math.max(floor, natural));
      if (natural < floor) copy.style.setProperty('margin-top', `${h - ART_OVERLAP}px`);
      art.style.setProperty('--art-h', `${h}px`);
      art.style.setProperty('--fade-a', '96px');
      art.style.setProperty('--fade-b', '40px');
    }
    add(art, S.plate(`opening${id.replaceAll('-', '')}`, ...paintSize(window.innerWidth, h)));
    screen.insertBefore(art, copy);
  }

  function cardScreen(si, ci) {
    const stage = data.stages[si];
    const card = stage.cards[ci];
    const screen = el('section', 'screen card-screen');
    const plate = el('div', 'plate-wrap');
    plate.appendChild(S.plate(card.figure, ...paintSize(window.innerWidth, Math.max(330, window.innerHeight * 0.63))));
    plate.appendChild(el('div', 'plate-fade'));
    const copy = el('article', 'claim-copy');
    const actions = el('div', 'actions');
    add(actions, btn('Read the source', 'source-action', (event) => toggleSource({ type: 'card', si, ci }, event.currentTarget)));
    const mark = emblem(si, ci + 2);
    mark.classList.add('emblem-chip');
    // The stage emblem sits in the text block, on a phone too: the top bar now carries the wordmark and the way back to the library.
    add(copy,
      mark,
      el('h1', 'claim-lead focus-target', card.text.slice(0, card.lead)),
      el('p', 'claim-rest', card.text.slice(card.lead)),
      el('p', 'source-label', `Source: ${speakerOf(card)}`),
      actions);
    add(screen, plate, copy);
    return screen;
  }

  function band(stageIndex, qi, question) {
    const item = btn('', 'question-band', () => openQuestion(qi, true));
    item.appendChild(S.bandEl(qi, Math.max(220, window.innerWidth * 0.62), 92, stageIndex));
    item.appendChild(el('span', 'band-fade'));
    item.appendChild(el('span', 'band-question', question.q));
    return item;
  }

  function deeperScreen(si) {
    const stage = data.stages[si];
    const screen = el('section', 'screen deeper-screen');
    const head = el('header', 'deeper-head');
    add(head, emblem(si, 5), el('h1', 'focus-target', `${stage.name}: five questions`));
    const list = el('div', 'bands');
    stage.questions.forEach((question, qi) => list.appendChild(band(si, qi, question)));
    add(screen, head, list);
    return screen;
  }

  function endScreen() {
    const screen = el('section', 'screen story-screen end-screen');
    const copy = el('div', 'story-copy end-copy');
    add(copy,
      el('h1', 'focus-target', data.title),
      el('p', 'end-line', `${data.counts.claims} claims from ${data.counts.conversations_cited} conversations. We chose them from ${data.counts.archive_transcripts} transcripts. ${data.counts.stages} stages.`),
      curve(data.stages.length - 1),
      doubled(btn('Start again', 'filled', () => go(0))));
    const quiet = el('div', 'end-actions');
    add(quiet, arrowed(btn('Back', 'quiet', () => go(current - 1)), true), libraryLink('quiet link-button', 'Back to the library'));
    if (data.links && data.links.about) quiet.appendChild(anchor(data.links.about.label, 'quiet link-button', data.links.about.url));
    add(copy, quiet, creditFoot());
    add(screen, copy);
    return screen;
  }

  function questionOverlay(si, qi) {
    const stage = data.stages[si];
    const question = stage.questions[qi];
    const overlay = el('section', 'question-overlay');
    attrs(overlay, { role: 'dialog', 'aria-modal': 'true', 'aria-label': question.q });
    const art = el('div', 'question-art');
    if (isWide()) {
      // A laptop gets the same composition as a card: one full-height painting on the right, the words in a column on the left.
      art.appendChild(S.plate(stage.cards[qi % stage.cards.length].figure, window.innerWidth, window.innerHeight));
      art.appendChild(el('div', 'plate-fade'));
    } else art.appendChild(S.bandEl(qi, ...paintSize(window.innerWidth, 150), si));
    const body = el('div', 'question-body');
    const list = el('div', 'question-claims');
    question.claims.forEach((claim, ci) => {
      const row = el('article', 'question-claim');
      const actions = el('div', 'actions');
      add(actions, attrs(btn('Explore', 'quiet question-source', (event) => toggleSource({ type: 'question', si, qi, ci }, event.currentTarget)), { 'data-claim-index': ci }));
      add(row, el('p', '', claim.text), el('small', '', `Source: ${speakerOf(claim)}`), actions);
      list.appendChild(row);
    });
    add(body, el('h2', 'focus-target', question.q), list);
    // The one way up: in the bottom bar, where Back and Next are on every other screen, and it says where it goes.
    const up = btn('', 'filled overlay-up', () => openQuestion(qi, false));
    add(up, el('i', 'chev chev-left'), el('span', '', `${stage.name}: five questions`));
    doubled(up);
    up.setAttribute('aria-label', `Back up to ${stage.name}: five questions`);
    add(overlay, topbar(menuButton()), art, body, add(attrs(el('nav', 'controls overlay-bar'), { 'aria-label': 'Back up' }), up));
    return overlay;
  }

  // The menu is the stage list: the curve with its seven stops, then the stage names; each is a button to that stage's opening, the current one marked.
  function menuSheet() {
    const sheet = el('aside', 'menu-sheet');
    attrs(sheet, { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Stages' });
    const here = Math.max(-1, stageOf(current));
    add(sheet, topbar(null), btn('Close', 'quiet menu-close', () => menu(false)), el('h2', 'menu-title', 'Stages'));
    const stages = el('section', 'menu-stages');
    stages.appendChild(curve(here, 'menu-curve'));
    data.stages.forEach((stage, i) => {
      const row = btn('', `stage-link${i === here ? ' is-here' : ''}`, () => stageJump(stage.id));
      if (i === here) row.setAttribute('aria-current', 'step');
      add(row, el('strong', '', stage.name), el('span', '', firstSentence(stage.line)));
      stages.appendChild(row);
    });
    const foot = el('section', 'menu-foot');
    add(foot, themeSwitch(), creditFoot(), checkLine());
    if (data.links && data.links.about) foot.appendChild(anchor(data.links.about.label, 'about-link', data.links.about.url));
    add(sheet, stages, foot);
    return sheet;
  }

  // The menu's last line says what did the checking and links to it. The address is in the data (links.claim_seal), so a copy of the app elsewhere
  // can point at another page; without the entry the name is plain text. Same tab, like the wordmark and the library link.
  function checkLine() {
    const line = el('p', 'check-line');
    const seal = data.links && data.links.claim_seal;
    const name = seal && seal.label ? seal.label : 'Claim Seal';
    const word = seal && seal.url ? anchor(name, 'check-link', seal.url) : document.createTextNode(name);
    return add(line, document.createTextNode('Claim checks by '), word, document.createTextNode(`: ${data.check.drafted} drafted, ${data.check.kept} kept, ${data.check.dropped} dropped.`));
  }

  // System, Light, Dark (theme.js owns the stored choice).
  const THEME_CHOICES = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];
  function themeSwitch() {
    const group = el('div', 'theme-switch');
    attrs(group, { role: 'group', 'aria-label': 'Theme' });
    const now = window.zsTheme ? window.zsTheme.choice() : 'system';
    add(group, attrs(el('span', 'theme-switch-label', 'Theme'), { 'aria-hidden': 'true' }));
    THEME_CHOICES.forEach(([value, label]) => {
      const choose = btn(label, 'theme-choice', () => { if (window.zsTheme) window.zsTheme.set(value); });
      attrs(choose, { 'data-theme-choice': value, 'aria-pressed': String(value === now) });
      group.appendChild(choose);
    });
    return group;
  }
  function markThemeSwitch() {
    const now = window.zsTheme ? window.zsTheme.choice() : 'system';
    app.querySelectorAll('.theme-choice').forEach((node) => node.setAttribute('aria-pressed', String(node.dataset.themeChoice === now)));
  }

  // The bar at the bottom is the walk. Back and Next are always the previous and the next step. Between them, on a card and on the questions list,
  // is the stage you are in and where in it, and it is a button: it goes up to that stage's opening.
  let hints = 0;
  const KEY_HINT = 'Tip: the left and right arrow keys also move between steps.';
  function controls(info) {
    const navigation = attrs(el('nav', 'controls'), { 'aria-label': 'Story' });
    let middle = el('span', 'nav-spacer');
    if (info && (info.kind === 'card' || info.kind === 'deeper')) {
      const stage = data.stages[info.si];
      const where = info.kind === 'card' ? `${info.ci + 1} of ${stage.cards.length}` : 'questions';
      middle = btn('', 'stage-up', () => stageJump(stage.id));
      add(middle, el('b', '', stage.name), el('span', '', ` \u00b7 ${where}`));
      middle.setAttribute('aria-label', `${stage.name}, ${info.kind === 'card' ? `claim ${where}` : 'five questions'}. Up to the opening of ${stage.name}`);
    }
    // The arrow keys already move between steps; the group says so once, to people on the keyboard: shown while focus is inside it (:focus-visible),
    // and read out as the group's description. A span, so it adds no stop.
    hints += 1;
    const hint = attrs(el('span', 'key-hint', KEY_HINT), { id: `key-hint-${hints}` });
    navigation.setAttribute('aria-describedby', hint.id);
    add(navigation, hint);
    add(navigation,
      arrowed(btn('Back', 'quiet', () => go(current - 1)), true),
      middle,
      doubled(arrowed(btn('Next', 'filled next-button', () => go(current + 1)))));
    return navigation;
  }

  // The top bar is for leaving: the wordmark (home), the way back to the library, and Menu. Every screen and every layer has one.
  // The wordmark is the house one: the Lensmith icon in front of the word. The drawing's two
  // inner names are made unique here, because a screen and its layers each carry a top bar and a page may not repeat an id.
  const WORDMARK_ICON = '<svg class="wm-ic" viewBox="3 6.8 26 19.6" aria-hidden="true" focusable="false" fill="none"><g id="wm-d" transform="matrix(.8 .22 0 1 17.44 15.696)" stroke="#9a5a0c"><path d="M-4.12-4.24Q0-10.07 4.12-4.24" stroke-width="2.8" stroke-linecap="round"/><circle cx="-7.3" r="5.3" stroke-width="3.2"/><circle cx="7.3" r="5.3" stroke-width="3.2"/></g><use href="#wm-d" x="-.288" y=".141"/><use href="#wm-d" x="-.576" y=".282"/><use href="#wm-d" x="-.864" y=".422"/><use href="#wm-d" x="-1.152" y=".563"/><use href="#wm-d" x="-1.44" y=".704"/><g transform="matrix(.8 .22 0 1 16 16.4)" stroke-width="1.5"><circle cx="7.3" r="7.25" stroke="currentColor"/><circle cx="7.3" r="7.25" stroke="#000" stroke-opacity=".4"/></g><circle transform="matrix(.8 .22 0 1 15.827 16.484)" cx="7.3" r="7.25" stroke="currentColor" stroke-width=".95"/><use href="#wm-d" x="-1.728" y=".845"/><use href="#wm-d" x="-2.016" y=".986"/><use href="#wm-d" x="-2.304" y="1.126"/><use href="#wm-d" x="-2.592" y="1.267"/><g transform="matrix(.8 .22 0 1 14.56 17.104)"><circle cx="-7.3" r="5.3" fill="#223044"/><circle cx="7.3" r="5.3" fill="#223044"/><g stroke="#ffb020"><path d="M-4.12-4.24Q0-10.07 4.12-4.24" stroke-width="2.8" stroke-linecap="round"/><circle cx="-7.3" r="5.3" stroke-width="3.2"/><circle cx="7.3" r="5.3" stroke-width="3.2"/></g><g stroke="#eef0f3" stroke-opacity=".9" stroke-width="1.2" stroke-linecap="round"><path d="M-9.95-.64A2.76 2.76 0 0 1-7.41-2.76"/><path d="M4.65-.64A2.76 2.76 0 0 1 7.19-2.76"/></g></g><g stroke-linecap="round" stroke-linejoin="round"><path d="M27.48 17.66L22.87 19.91L20.81 20.02" stroke="currentColor" stroke-width="1.85"/><path d="M27.48 17.66L22.87 19.91L20.81 20.02" stroke="#000" stroke-opacity=".4" stroke-width="1.85"/><path d="M27.48 17.66L22.87 19.91L20.81 20.02" stroke="currentColor" stroke-width=".95"/></g><circle cx="27.48" cy="17.66" r="1" fill="currentColor" stroke="currentColor" stroke-width=".45"/><circle cx="27.48" cy="17.66" r="1" stroke="#000" stroke-opacity=".4" stroke-width=".45"/><circle cx="22.87" cy="19.91" r=".76" fill="currentColor"/><g stroke="currentColor"><g id="wm-b"><circle transform="matrix(.8 .22 0 1 11.824 18.442)" cx="8.6" cy="-.3" r="3.3"/><circle transform="matrix(.8 .22 0 1 11.608 18.547)" cx="8.6" cy="-.3" r="3.3"/><circle transform="matrix(.8 .22 0 1 11.392 18.653)" cx="8.6" cy="-.3" r="3.3"/></g></g><use href="#wm-b" stroke="#000" opacity=".4"/><g transform="matrix(.8 .22 0 1 11.392 18.653)"><circle cx="8.6" cy="-.3" r="3.3" fill="#2f4a6c" fill-opacity=".86"/><circle cx="8.6" cy="-.3" r="3.3" stroke="currentColor"/><path d="M6.95-.56A1.81 1.81 0 0 1 8.44-2.02" stroke="#eef0f3" stroke-width=".7" stroke-linecap="round"/></g></svg>';
  let wordmarks = 0;
  function wordmarkIcon() {
    wordmarks += 1;
    const drawing = WORDMARK_ICON.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replaceAll('wm-d', `wm-d${wordmarks}`).replaceAll('wm-b', `wm-b${wordmarks}`);
    return S.parse(drawing);
  }
  function mast() {
    const word = data.links && data.links.home ? anchor('', 'mast', data.links.home.url) : el('div', 'mast');
    return add(word, wordmarkIcon(), document.createTextNode('lensmith'));
  }
  function libraryLink(cls = 'library-link', label = 'Library') {
    const lib = (data.links && data.links.library) || { url: 'https://lensmith.ai/library/' };
    const link = anchor('', cls, lib.url, false);
    if (cls === 'library-link') add(link, el('i', 'chev chev-left'), el('span', '', label));
    else link.textContent = label;
    return link;
  }
  function menuButton() {
    const button = btn('Menu', 'menu-button', (event) => menu(!menuOpen, event.currentTarget));
    button.setAttribute('aria-expanded', String(menuOpen));
    return button;
  }
  function topbar(right) {
    const bar = el('div', 'topbar');
    add(bar, add(el('div', 'topbar-left'), mast(), libraryLink()), right);
    return bar;
  }

  function shell(info) {
    const nodes = [topbar(menuButton())];
    if (info.kind === 'card' || info.kind === 'deeper') nodes.push(controls(info));
    return nodes;
  }

  // Everything that is on the screen but a dialog sits behind the dialog; the screen being left is never reachable.
  // While a pane leaves for another one (a hand-over) nothing is reachable at all, so a tap in between cannot land on the screen behind.
  function syncInert() {
    const open = pane && !pane.closing ? pane.panel : app.querySelector(':scope > .question-overlay');
    const hold = Boolean(wanted && wanted.open);
    [...app.children].forEach((node) => { node.inert = hold || node.classList.contains('is-leaving') || node.classList.contains('is-closing') || Boolean(open && node !== open); });
  }

  // A screen for the current step. `left` is the screen being left: it stays underneath, out of reach, while the move runs.
  function render(returnTo, left) {
    if (!data) return null;
    if (!left) endMove();
    dropPane();
    app.replaceChildren();
    if (left) {
      left.classList.add('is-leaving');
      left.setAttribute('aria-hidden', 'true');
      app.appendChild(left);
      ghost = left;
    }
    const info = stepInfo();
    let screen;
    if (info.kind === 'landing') screen = landingScreen();
    else if (info.kind === 'end') screen = endScreen();
    else if (info.kind === 'stage') screen = stageScreen(info.si);
    else if (info.kind === 'card') screen = cardScreen(info.si, info.ci);
    else screen = deeperScreen(info.si);
    app.appendChild(screen);
    if (info.kind === 'landing') mountArt(screen, 'landing', ART_FLOOR, true);
    else if (info.kind === 'stage') mountArt(screen, data.stages[info.si].id, ART_FLOOR_OPENING);
    else if (info.kind === 'end') mountArt(screen, END_SCENE, ART_FLOOR, true);
    // The top bar comes first in the page order, so Tab reaches the wordmark and the way back to the library before the screen's own content.
    const [bar, ...rest] = shell(info);
    app.insertBefore(bar, screen);
    rest.forEach((node) => app.appendChild(node));
    const overlay = questionOpen !== null ? questionOverlay(info.si, questionOpen) : null;
    if (overlay) app.appendChild(overlay);
    // The menu lies over a question when one is open; here it is built again with no motion (a new size, a new theme, a step of the browser's history).
    const sheet = menuOpen ? menuSheet() : null;
    if (sheet) {
      app.appendChild(sheet);
      pane = { kind: 'menu', panel: sheet, opener: null, spec: null, closing: false, exit: null };
    }
    const layer = sheet || overlay;
    syncInert();
    const focus = (returnTo && (layer || app).querySelector(returnTo)) ||
      (layer || screen).querySelector('.menu-close, .focus-target');
    if (focus) {
      if (!focus.matches('button, a, [tabindex]')) focus.tabIndex = -1;
      focus.focus({ preventScroll: !returnTo });
    }
    return screen;
  }

  // ---- the move between two steps ----
  const calm = () => motion.matches;
  // Plays one animation of the move. With nothing to play (reduced motion, no animation support) the content is simply there.
  function fly(node, frames, options) {
    if (!node || calm() || typeof node.animate !== 'function') return null;
    try {
      const animation = node.animate(frames, { fill: 'backwards', easing: EASE, ...options });
      flight.push(animation);
      return animation;
    } catch (_) { return null; }
  }

  function endMove() {
    window.clearTimeout(moveTimer);
    flight.forEach((animation) => { try { animation.cancel(); } catch (_) { } });
    flight = [];
    if (ghost) { ghost.remove(); ghost = null; }
    busy = false;
  }

  // The scenes carry their own choreography (`enter(plate, delay, ctx)`); on a phone it is played here, squeezed to fit the move.
  // Those animations move parts inside the painting, which has to be drawn again every frame. A phone-size painting keeps 24 ms frames
  // with a slow processor; a laptop's full-screen painting does not (measured at 4x slowdown), so there the painting comes up as one piece.
  function plateEnters(plate) {
    if (!plate || calm() || isWide()) return;
    const enter = S.enterFor(plate.dataset.figure);
    if (!enter) return;
    const from = flight.length;
    const ctx = {
      w: Number(plate.dataset.w),
      h: Number(plate.dataset.h),
      wide: false,
      lay: (name) => plate.querySelector(`.pl-${name}`),
      anim: (node, frames, options) => fly(node, frames, options),
    };
    let total = 0;
    try { total = Number(enter(plate, 0, ctx)) || 0; } catch (_) {
      flight.splice(from).forEach((animation) => { try { animation.cancel(); } catch (_) { } });
      return;
    }
    if (total > REVEAL_MS) flight.slice(from).forEach((animation) => { animation.playbackRate = total / REVEAL_MS; });
  }

  function reveal(screen) {
    // The painting comes up out of the dark; it is not moved, because a full-screen painting that moves costs frames on a slow phone.
    fly(screen.querySelector('.story-art, .plate-wrap'), [{ opacity: 0 }, { opacity: 1 }], { duration: 460, easing: 'ease-out' });
    plateEnters(screen.querySelector('.plate'));
    const copy = screen.querySelector('.story-copy, .claim-copy');
    const parts = copy ? [...copy.children] : [screen.querySelector('.deeper-head'), ...screen.querySelectorAll('.question-band')];
    parts.filter(Boolean).forEach((node, i) => fly(node, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { delay: 90 + i * 45, duration: 320 }));
    fly(app.querySelector(':scope > .controls'), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { delay: 220, duration: 280 });
    const leaving = ghost;
    const fade = fly(leaving, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear', fill: 'forwards' });
    if (fade) fade.onfinish = () => { leaving.remove(); if (ghost === leaving) ghost = null; };
    busy = true;
    moveTimer = window.setTimeout(endMove, MOVE_MS);
  }

  function carryOut(panel) {
    panel.classList.add('is-closing');
    panel.setAttribute('aria-hidden', 'true');
    panel.inert = true;
    app.appendChild(panel);
    slideOut(panel, DRAWER_OUT).then(() => panel.remove());
  }

  function go(next) {
    const target = Math.max(0, Math.min(steps.length - 1, Number(next)));
    if (!Number.isFinite(target) || target === current) return;
    // A move that is still running ends here, so a second tap lands on top of it instead of being lost.
    endMove();
    const left = calm() ? null : app.querySelector(':scope > .screen');
    // A menu that is open leaves with the same slide as ever, over the new screen, instead of vanishing.
    const leavingMenu = pane && pane.kind === 'menu' && !pane.closing && !calm() ? pane.panel : null;
    if (leavingMenu) leavingMenu.remove();
    menuOpen = false;
    questionOpen = null;
    const opensStage = stageKey(current) !== stageKey(target) && !layerNow();
    current = target;
    writeAddress(opensStage);
    const screen = render(undefined, left);
    if (screen && !calm()) reveal(screen);
    if (leavingMenu) carryOut(leavingMenu);
  }

  // ---- the panes: the source pane and the menu are one drawer ----
  // One pane is open at a time. Asking for another while one is open is a hand-over: the open one leaves with a quick exit, and only when it is
  // gone is the next one built and slid in (never two at once, never a jump cut). Asking again while that goes on replaces the pending request,
  // so a run of quick taps ends on the last one.
  function sourceEntry(spec) {
    const stage = data.stages[spec.si];
    const claim = spec.type === 'card' ? stage.cards[spec.ci] : stage.questions[spec.qi].claims[spec.ci];
    return { claim, stage, si: spec.si, qi: spec.qi };
  }

  const stopVideo = (panel) => { panel.querySelectorAll('iframe').forEach((frame) => frame.remove()); };
  // Phone: up from the bottom edge. Laptop: in from the side the pane sits on.
  const away = () => (isWide() ? 'translateX(100%)' : 'translateY(100%)');

  // The pane and its frame are gone at once (a new screen), and so is any hand-over that was waiting.
  function dropPane() {
    if (pane) { stopVideo(pane.panel); pane.panel.remove(); }
    pane = null;
    sourceOpen = null;
    wanted = undefined;
    running = false;
    epoch += 1;
  }

  const markMenu = () => app.querySelectorAll('.menu-button').forEach((node) => node.setAttribute('aria-expanded', String(menuOpen)));

  // The one slide in. The words inside come up behind it. If the animations never run, the pane and its words are simply there.
  function slideIn(panel, parts) {
    if (calm() || typeof panel.animate !== 'function') return;
    const moves = [panel.animate([{ transform: away() }, { transform: 'none' }], { duration: DRAWER_IN, easing: EASE, fill: 'backwards' })];
    parts.filter(Boolean).forEach((node, i) => {
      moves.push(node.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { delay: 150 + i * 45, duration: 300, easing: EASE, fill: 'backwards' }));
    });
    window.setTimeout(() => moves.forEach((move) => { if (move.playState !== 'finished') move.cancel(); }), 1200);
  }

  // The one slide out. A pane that is still coming in leaves from where it has got to, so there is no jump.
  function slideOut(panel, ms) {
    const from = getComputedStyle(panel).transform;
    panel.getAnimations().forEach((move) => move.cancel());
    const out = panel.animate([{ transform: from }, { transform: away() }], { duration: ms, easing: ms === DRAWER_QUICK ? DRAWER_QUICK_EASE : DRAWER_OUT_EASE, fill: 'forwards' });
    return new Promise((resolve) => { out.onfinish = resolve; window.setTimeout(resolve, ms + 160); });
  }

  function showPane(kind, panel, opener, spec, parts, still) {
    pane = { kind, panel, opener, spec, closing: false, exit: null };
    menuOpen = kind === 'menu';
    sourceOpen = kind === 'source' ? spec : null;
    app.appendChild(panel);
    markMenu();
    syncInert();
    panel.querySelector(kind === 'menu' ? '.menu-close' : '.source-close').focus({ preventScroll: true });
    if (!still) slideIn(panel, parts);
  }

  function showSource(spec, opener, still) {
    const panel = sourcePanel(sourceEntry(spec), closeSource, spec);
    showPane('source', panel, opener || document.activeElement, spec, [panel.querySelector('.source-art'), ...panel.querySelector('.source-body').children], still);
  }

  function showMenu(opener, still) {
    const sheet = menuSheet();
    showPane('menu', sheet, opener || document.activeElement, null, [...sheet.querySelectorAll(':scope > .menu-title, :scope > .menu-stages, :scope > .menu-foot')], still);
  }

  // Where focus goes when a pane leaves: the button that opened it, or the same button on the screen as it is now.
  function focusBack(leaving) {
    const base = app.querySelector(':scope > .question-overlay') || app;
    const same = leaving.kind === 'menu' ? '.menu-button' : leaving.spec.type === 'card' ? '.source-action' : `.question-source[data-claim-index="${leaving.spec.ci}"]`;
    afterBack = same;
    const back = leaving.opener && leaving.opener.isConnected && !leaving.opener.inert ? leaving.opener : base.querySelector(same);
    if (back) back.focus({ preventScroll: true });
  }

  // The open pane leaves; the promise is kept until it is gone. `quick` is the shortened exit used when another pane is waiting.
  function exitPane(quick) {
    const leaving = pane;
    const { panel } = leaving;
    leaving.closing = true;
    menuOpen = false;
    sourceOpen = null;
    markMenu();
    stopVideo(panel);
    panel.classList.add('is-closing');
    panel.setAttribute('aria-hidden', 'true');
    syncInert();
    if (!quick) focusBack(leaving);
    const gone = () => { panel.remove(); if (pane === leaving) pane = null; };
    if (calm() || typeof panel.animate !== 'function') { gone(); leaving.exit = Promise.resolve(); } else leaving.exit = slideOut(panel, quick ? DRAWER_QUICK : DRAWER_OUT).then(gone);
    return leaving.exit;
  }

  // The panes' one road. `open` shows the next pane (and says to the browser's history that it is there); null leaves none open.
  function askPane(open) {
    if (!running && !pane) { if (open) open(false); return; }
    wanted = { open };
    syncInert();
    pump();
  }

  function pump() {
    if (running) return;
    running = true;
    const mine = epoch;
    (async () => {
      let handed = false; // a pane has left in this run: the next one takes its place in the browser's history
      while (wanted !== undefined && mine === epoch) {
        const job = wanted;
        if (pane) {
          const leaving = pane;
          handed = true;
          if (!leaving.closing) exitPane(Boolean(job.open));
          await leaving.exit;
          if (mine !== epoch) return;
          if (wanted !== job) continue; // asked again meanwhile: only the newest request counts
        }
        wanted = undefined;
        if (job.open) job.open(handed);
      }
      if (mine === epoch) { running = false; syncInert(); settle(); }
    })();
  }

  // The window changed size while the pane was open: the screen behind is laid out again once the pane has gone.
  function settle() {
    if (pane || !stale) return;
    stale = false;
    render(afterBack);
  }

  function openSource(spec, opener, still) {
    if (still) { dropPane(); showSource(spec, opener, true); return; }
    if (pane && !pane.closing && pane.kind === 'source' && sameSpec(pane.spec, spec)) return; // it is open already
    askPane((handed) => { layerChange('pane', { spec }, handed); showSource(spec, opener); });
  }

  // The buttons that open a source pane: pressed again while their pane is open, they close it.
  function toggleSource(spec, opener) {
    if (pane && !pane.closing && pane.kind === 'source' && sameSpec(pane.spec, spec)) closeSource();
    else openSource(spec, opener);
  }

  function closeSource() {
    if (!pane || pane.closing || pane.kind !== 'source') return;
    if (popLayer('pane')) return;
    askPane(null);
  }

  function stageJump(id) {
    const target = stageStart(id);
    if (target === current && menuOpen) menu(false);
    else if (target >= 0) go(target);
  }

  // ---- layers and the browser's Back ----
  // The menu, an open question and the source pane are places in the walk, so each one is a history entry: the browser's Back closes the top one
  // and never leaves the app while one is open. The close buttons, Escape and the way-up button ask the browser to go back when their layer is
  // the current entry, so there is one path (popstate) that does the closing; when the entry is not there (an address opened from outside) they close directly.
  // A hand-over replaces the entry of the pane that left, so the entries stay one deep and one Back closes the pane that is open.
  const layerNow = () => (history.state && history.state.zs) || null;
  function pushLayer(kind, extra) {
    try { history.pushState({ zs: kind, step: current, ...extra }, '', location.href); } catch (_) { }
  }
  function layerChange(kind, extra, handed) {
    const top = layerNow();
    if (handed && (top === 'pane' || top === 'menu')) {
      try { history.replaceState({ zs: kind, step: current, ...extra }, '', location.href); } catch (_) { }
    } else pushLayer(kind, extra);
  }
  function popLayer(kind) {
    if (layerNow() !== kind) return false;
    // one Back per close: a second tap before the browser has answered must not go back twice
    if (!backing) {
      backing = true;
      window.setTimeout(() => { backing = false; }, 400);
      history.back();
    }
    return true;
  }
  const sameSpec = (a, b) => Boolean(a && b) && a.type === b.type && a.si === b.si && a.ci === b.ci && a.qi === b.qi;
  // Show exactly these layers (what a history entry says): the menu, a question (its index or null), a source pane (its spec or null).
  // When only the pane differs, the screen stays and the pane moves; when the screen behind has to change, it is built again.
  function applyLayers(want, rebuild) {
    if (!rebuild && questionOpen === want.question) {
      const now = pane && !pane.closing ? pane : null;
      const same = want.menu ? Boolean(now && now.kind === 'menu') : want.pane ? Boolean(now && now.kind === 'source' && sameSpec(now.spec, want.pane)) : !now;
      if (same && !running) return false;
      askPane(want.menu ? () => showMenu() : want.pane ? () => showSource(want.pane, null) : null);
      return true;
    }
    const hadQuestion = questionOpen;
    menuOpen = want.menu; questionOpen = want.question; sourceOpen = null;
    render(want.menu ? undefined : hadQuestion !== null && want.question === null ? `.question-band:nth-child(${hadQuestion + 1})` : undefined);
    if (want.pane) openSource(want.pane, null, true);
    return true;
  }
  window.addEventListener('popstate', (event) => {
    if (!data) return;
    backing = false;
    const st = event.state || {};
    endMove();
    let moved = false;
    if (Number.isInteger(st.step) && st.step !== current && st.step >= 0 && st.step < steps.length) { current = st.step; menuOpen = false; questionOpen = null; dropPane(); moved = true; }
    const kind = st.zs || null;
    const rendered = applyLayers({
      menu: kind === 'menu',
      question: kind === 'question' ? st.q : kind === 'menu' && Number.isInteger(st.q) ? st.q : kind === 'pane' && st.spec && st.spec.type === 'question' ? st.spec.qi : null,
      pane: kind === 'pane' ? st.spec : null,
    }, moved);
    if (moved && !rendered) render();
  });

  function openQuestion(index, on) {
    if (on) {
      askPane((handed) => {
        questionOpen = index;
        sourceOpen = null;
        render();
        layerChange('question', { q: index }, handed);
      });
      return;
    }
    if (popLayer('question')) return;
    questionOpen = null;
    sourceOpen = null;
    render(`.question-band:nth-child(${index + 1})`);
  }

  function menu(on, opener) {
    if (on) {
      if (pane && !pane.closing && pane.kind === 'menu') return;
      askPane((handed) => { layerChange('menu', { q: questionOpen }, handed); showMenu(opener); });
      return;
    }
    if (!menuOpen) return;
    if (popLayer('menu')) return;
    askPane(null);
  }

  // A click outside the open pane closes it, as a click on the dimmed area outside a dialog does (the click is taken by the page, it does nothing else), except on a
  // button that opens a pane or a question: there it is a hand-over, the open pane leaves and that one opens. The screen behind is out of reach
  // (inert), so the browser never hands such a click to a button; the button under the pointer is found with the screen reachable for that one look.
  const OPENERS = '.menu-button, .source-action, .question-source, .question-band';
  function openerAt(x, y) {
    const behind = [...app.children].filter((node) => node !== pane.panel && !node.classList.contains('is-leaving') && !node.classList.contains('is-closing'));
    const was = behind.map((node) => node.inert);
    behind.forEach((node) => { node.inert = false; });
    const hit = document.elementFromPoint(x, y);
    behind.forEach((node, i) => { node.inert = was[i]; });
    return hit && hit.closest(OPENERS);
  }
  document.addEventListener('pointerdown', (event) => { downInside = Boolean(pane && pane.panel.contains(event.target)); }, true);
  document.addEventListener('click', (event) => {
    if (!data || synthetic || !pane || pane.panel.contains(event.target)) return;
    if (!pane.closing && downInside) return; // a press that began in the pane and ended outside it (a text selection) is not a click outside
    event.preventDefault();
    event.stopPropagation();
    const opener = openerAt(event.clientX, event.clientY);
    if (opener) {
      synthetic = true;
      try { opener.click(); } finally { synthetic = false; }
    } else if (!pane.closing) {
      if (pane.kind === 'menu') menu(false); else closeSource();
    } else if (wanted && wanted.open) askPane(null); // the pane is leaving for another one: a click on nothing cancels that one
  }, true);

  document.addEventListener('keydown', (event) => {
    if (!data) return;
    if (event.key === 'Tab' && (sourceOpen || questionOpen !== null || menuOpen)) {
      const dialog = app.querySelector(sourceOpen ? '.source-panel' : menuOpen ? '.menu-sheet' : '.question-overlay');
      // only what can be reached: on a laptop the pane's own top bar is not shown, so its links are not stops
      const controls = [...dialog.querySelectorAll('button, a[href], [tabindex="0"], iframe')].filter((node) => node.getClientRects().length);
      const edge = event.shiftKey ? controls[0] : controls.at(-1);
      if (document.activeElement === edge || (event.shiftKey && document.activeElement.tabIndex === -1)) {
        event.preventDefault();
        (event.shiftKey ? controls.at(-1) : controls[0]).focus();
      }
    }
    // Close and the top bar's links are fixed to the screen, so the browser's scroll chain from them does not lead to the pane: the pane is scrolled here.
    if (pane && !pane.closing && !event.ctrlKey && !event.metaKey && !event.altKey && document.activeElement && pane.panel.contains(document.activeElement) && document.activeElement.closest('.topbar, .source-close, .menu-close')) {
      const box = pane.panel;
      const by = { PageDown: box.clientHeight * .9, PageUp: -box.clientHeight * .9, ArrowDown: 48, ArrowUp: -48, Home: -box.scrollTop, End: box.scrollHeight };
      if (event.key in by) { event.preventDefault(); box.scrollBy({ top: by[event.key], behavior: 'auto' }); }
    }
    if (event.key === 'Escape') {
      if (sourceOpen) { closeSource(); return; }
      if (menuOpen) { menu(false); return; }
      if (pane) return; // a pane is on its way out: the key has done its work
      if (questionOpen !== null) { openQuestion(questionOpen, false); return; }
    }
    if (menuOpen || questionOpen !== null || sourceOpen || pane) return;
    if (event.key === 'ArrowRight') go(current + 1);
    if (event.key === 'ArrowLeft') go(current - 1);
  });

  document.addEventListener('pointerdown', (event) => { touch = { x: event.clientX, y: event.clientY }; });
  document.addEventListener('pointerup', (event) => {
    if (!touch || menuOpen || questionOpen !== null || sourceOpen || pane) return;
    const dx = event.clientX - touch.x;
    const dy = event.clientY - touch.y;
    touch = null;
    if (Math.abs(dy) < 70 && dx < -60) go(current + 1);
    if (Math.abs(dy) < 70 && dx > 60) go(current - 1);
  });

  // A new size lays the screen out again, once the size has settled. A window that changes size while the pane is open (a phone
  // turned over, say) leaves the pane and a playing video alone; the screen behind catches up when the pane closes.
  const relayout = () => {
    if (!data) return;
    if (pane) { stale = true; return; }
    if (busy) { resizeTimer = window.setTimeout(relayout, 120); return; }
    render();
  };
  window.addEventListener('resize', () => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(relayout, 100); });

  // The theme changed (the switch, another tab, the system setting). The pictures are built for one paint, so the screen is built again for the new
  // one: same step, same open menu, question or source pane, same scroll positions.
  let paintNow = document.documentElement.getAttribute('data-paint') || '';
  function repaint() {
    if (!data) return;
    markThemeSwitch();
    const paint = document.documentElement.getAttribute('data-paint') || '';
    if (paint === paintNow) return;
    paintNow = paint;
    const spots = ['.screen:not(.is-leaving)', '.menu-sheet', '.question-overlay', '.source-panel'].map((q) => [q, app.querySelector(q)]).map(([q, node]) => [q, node ? node.scrollTop : 0]);
    const reopen = pane && !pane.closing && pane.kind === 'source' ? pane.spec : null;
    const active = document.activeElement;
    const back = active && active.classList && active.classList.contains('theme-choice') ? `.theme-choice[data-theme-choice="${active.dataset.themeChoice}"]` : undefined;
    endMove();
    stale = false;
    const screen = render(back);
    if (reopen) openSource(reopen, app.querySelector(reopen.type === 'card' ? '.source-action' : `.question-source[data-claim-index="${reopen.ci}"]`), true);
    spots.forEach(([q, top]) => { const node = app.querySelector(q); if (node && top) node.scrollTop = top; });
    if (screen) fly(screen.querySelector('.story-art, .plate-wrap'), [{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
  }
  document.addEventListener('zero-to-scale-theme', repaint);

  // The landing is already on the page as plain HTML (index.html, the first view); only a deep link, which hides it, shows the waiting line.
  if (document.documentElement.hasAttribute('data-deep')) app.replaceChildren(attrs(el('p', 'error-copy', 'Opening the story…'), { role: 'status' }));
  fetch('data/full.json')
    .then((response) => {
      if (!response.ok) throw new Error('Story data could not load.');
      return response.json();
    })
    .then((loaded) => {
      data = loaded;
      makeSteps();
      readAddress();
      writeAddress(); // gives the first history entry its state and drops an old #k= fragment from the address
      const hook = {
        steps,
        get step() { return current; },
        get busy() { return busy; },
        get inked() { const info = stepInfo(); return info.si === undefined ? 0 : data.stages[info.si].n; },
        get proof() { return proofFor(); },
        firstSentence,
        go,
        stage: stageJump,
        flip(on) { const info = stepInfo(); if (info.kind === 'card') { if (on) openSource({ type: 'card', si: info.si, ci: info.ci }, app.querySelector('.source-action')); else closeSource(); } },
        open: openQuestion,
        words(ci, on) { const info = stepInfo(); if (info.kind === 'deeper' && questionOpen !== null) { if (on) openSource({ type: 'question', si: info.si, qi: questionOpen, ci }, app.querySelector(`.question-source[data-claim-index="${ci}"]`)); else closeSource(); } },
        menu,
      };
      if (['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) window.__mock = hook;
      render();
    })
    .catch(() => app.replaceChildren(attrs(el('p', 'error-copy', 'The story could not open. Refresh to try again.'), { role: 'alert' })));
})();
