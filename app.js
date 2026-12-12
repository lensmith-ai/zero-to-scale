(() => {
  'use strict';

  const S = window.Scenes;
  const app = document.getElementById('app');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ART_FLOOR = 200; // a phone painting is never shorter than this, whatever the text height
  const ART_FLOOR_OPENING = 110;
  const ART_WITH_CHART = 250; // the chart on the landing and end returns only when the painting above it can stay this tall
  const ART_OVERLAP = 30; // the painting runs this far under the first line of the copy
  // The end scene stands this many lamps and more kept claims light no more. The number is not written here: it is how many lit-end scenes openings.js registered.
  const LAMPS = S.ids().filter((id) => /^openingendlit\d+$/.test(id)).length;
  const blocks = [[3, 7, 1, 1], [3, 7, 2, 1], [3, 6, 2, 2], [2, 6, 4, 2], [2, 4, 4, 4], [0, 4, 8, 4], [0, 0, 8, 8]];
  let data;
  let steps = [];
  let current = 0;
  let busy = false;
  let menuOpen = false;
  let questionOpen = null;
  let sourceOpen = null;
  let touch = null;
  const kept = new Set();
  // The move between two steps. REVEAL_MS is the longest a plate's own choreography may run; its timing is squeezed to fit.
  const REVEAL_MS = 560;
  const MOVE_MS = 720; // after this a move is over: the screen that was left is gone and busy is false
  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  // The video is the one thing the page asks another site for, and only after the reader taps play.
  const EMBED = 'https://www.youtube-nocookie.com/embed/';
  let flight = []; // animations of the move that is running
  let ghost = null; // the screen that was left, kept under the new one while it fades
  let moveTimer = 0;
  let pane = null; // the open source pane: { panel, opener, spec, closing }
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
    return source.attribution === 'unverified' ? `Speaker not verified. From the episode with ${source.episode_guest}.` : (source.speaker || claim.speaker || '');
  };
  const allClaims = () => {
    const seen = new Set();
    return data.stages.flatMap((stage, si) => [
      ...stage.cards.map((claim) => ({ claim, stage, si })),
      ...stage.questions.flatMap((question, qi) => question.claims.map((claim, ci) => ({ claim, stage, si, question, qi, ci }))),
    ]).filter((entry) => !seen.has(entry.claim.id) && seen.add(entry.claim.id));
  };
  const lookup = (id) => allClaims().find((entry) => entry.claim.id === id);

  function claimArt(entry, cls, thumbnail = false) {
    const frame = attrs(el('div', cls), { 'aria-hidden': 'true' });
    const figure = entry.claim.figure || entry.stage.cards.find((card) => card.id === entry.claim.id)?.figure;
    const [w, h] = thumbnail ? [260, 175] : paintSize(innerWidth, Math.max(330, innerHeight * .63));
    add(frame, figure ? S.plate(figure, w, h) : S.bandEl(entry.qi, w, thumbnail ? 140 : 210, entry.si));
    return frame;
  }

  function makeSteps() {
    steps = ['landing'];
    data.stages.forEach((stage) => {
      steps.push(stage.id, `${stage.id}-1`, `${stage.id}-2`, `${stage.id}-3`, `${stage.id}-deeper`);
    });
    steps.push('end');
  }

  function readAddress() {
    try { decodeURIComponent(location.hash.slice(1)); } catch (_) { current = 0; return; }
    const target = Number(new URLSearchParams(location.search).get('step'));
    current = Number.isInteger(target) && target >= 0 && target < steps.length ? target : 0;
    const fragment = new URLSearchParams(location.hash.slice(1)).get('k');
    if (!fragment) return;
    fragment.split('.').filter(Boolean).forEach((id) => {
      if (lookup(id)) kept.add(id);
    });
  }

  function writeAddress() {
    const part = [...kept].map(encodeURIComponent).join('.');
    history.replaceState(null, '', `${location.pathname}?step=${current}${part ? `#k=${part}` : ''}`);
  }

  function creditFoot() {
    const foot = el('footer', 'credit-foot');
    const transcript = anchor(`Transcripts: ${data.credit.name}`, '', data.credit.url, true);
    add(foot, transcript, el('div', '', data.credit.machine), el('div', '', data.credit.independent));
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
    const start = btn('', 'player-start', () => {
      mountFrame(stage, id, seconds, `Video of ${source.episode || 'the conversation'}, from ${when}`);
      const link = fallback();
      if (link.tagName === 'A') block.appendChild(link);
    });
    add(start, el('span', 'player-mark'), el('span', 'player-label', `Play at ${when}`));
    stage.appendChild(start);
    block.appendChild(stage);
    return block;
  }

  function sourcePanel(entry, close) {
    const source = entry.claim.source;
    const panel = el('section', 'source-panel');
    attrs(panel, { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Their words' });
    const body = el('div', 'source-body');
    const quote = el('div', 'source-quote');
    attrs(quote, { tabindex: '0', role: 'region', 'aria-label': 'Quote' });
    const text = source.quote || '';
    const span = source.span || '';
    const index = span ? text.indexOf(span) : -1;
    if (index < 0) quote.textContent = text;
    else {
      quote.appendChild(document.createTextNode(text.slice(0, index)));
      quote.appendChild(el('mark', 'source-span', span));
      quote.appendChild(document.createTextNode(text.slice(index + span.length)));
    }
    const wrap = el('div', 'source-quote-wrap');
    wrap.appendChild(quote);
    // The fade at the bottom of the box is the cue that the quote scrolls; it goes once the end is reached.
    const cue = () => wrap.classList.toggle('has-more', quote.scrollHeight - quote.clientHeight > 2 && quote.scrollTop + quote.clientHeight < quote.scrollHeight - 2);
    quote.addEventListener('scroll', cue);
    panel.__cue = cue;
    add(body,
      el('p', 'source-meta source-speaker', `${speakerOf(entry.claim)}${source.role && source.attribution !== 'unverified' ? `, ${source.role}` : ''}`),
      source.attribution === 'inferred' ? el('p', 'source-meta source-inferred', 'Attribution inferred from the transcript\u2019s context. Audio not checked.') : null,
      el('p', 'source-meta source-episode', source.episode || ''),
      // The upstream terms ask for the credit and its link wherever the quoted words are shown.
      add(el('p', 'source-meta source-credit'), anchor(`Transcript: ${data.credit.name}`, '', data.credit.url, true)),
      playerBlock(source),
      wrap,
      el('p', 'source-machine', data.credit.machine));
    add(panel, claimArt(entry, 'source-art'), body, btn('Close', 'quiet source-close', close));
    return panel;
  }

  function landingScreen() {
    const screen = el('section', 'screen story-screen landing');
    const copy = el('div', 'story-copy landing-copy');
    add(copy,
      el('h1', 'focus-target', data.title),
      el('p', 'intro', `${data.counts.claims} one-line claims from ${data.counts.conversations_cited} conversations on ${data.credit.name}, selected from an archive of ${data.counts.archive_transcripts} transcripts. Each one opens onto the words it came from.`),
      el('p', 'body-copy', 'A widget stands for the thing your company makes. You start with one. Every stage doubles it.'),
      el('p', 'model-note', data.credit.model),
      btn('Begin with the idea', 'filled', () => go(1)),
      curve(-1),
      creditFoot());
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
    const wide = isWide();
    plate.appendChild(S.plate(card.figure, ...paintSize(window.innerWidth, Math.max(330, window.innerHeight * 0.63))));
    plate.appendChild(el('div', 'plate-fade'));
    const copy = el('article', 'claim-copy');
    const actions = el('div', 'actions');
    add(actions,
      btn('Read the source', 'source-action', (event) => openSource({ type: 'card', si, ci }, event.currentTarget)),
      btn(kept.has(card.id) ? 'In your playbook' : 'Keep', `quiet keep-action${kept.has(card.id) ? ' is-kept' : ''}`, () => keepId(card.id)));
    const mark = emblem(si, ci + 2);
    mark.classList.add('emblem-chip');
    // On a laptop the stage emblem sits in the text block; on a phone it is a chip at the top of the screen.
    add(copy,
      wide ? mark : null,
      el('h1', 'claim-lead focus-target', card.text.slice(0, card.lead)),
      el('p', 'claim-rest', card.text.slice(card.lead)),
      el('p', 'source-label', `Source: ${speakerOf(card)}`),
      actions);
    add(screen, plate, copy, wide ? null : mark);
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
    add(head, emblem(si, 5), el('h1', 'focus-target', 'Five questions at this stage'));
    const list = el('div', 'bands');
    stage.questions.forEach((question, qi) => list.appendChild(band(si, qi, question)));
    add(screen, head, list);
    return screen;
  }

  function endScreen() {
    const screen = el('section', 'screen story-screen end-screen');
    const copy = el('div', 'story-copy end-copy');
    const count = kept.size;
    add(copy,
      el('h1', 'focus-target', data.title),
      el('p', 'end-line', `${data.counts.claims} claims from ${data.counts.conversations_cited} conversations, selected from ${data.counts.archive_transcripts} transcripts. ${data.counts.stages} stages.`),
      curve(data.stages.length - 1),
      el('p', 'end-line', count ? `Your playbook holds ${single(count, 'claim')}.` : 'Keep a claim and it lands here. Copy the list when you are done.'));
    if (count) add(copy, btn('Copy playbook', 'filled', copyPlaybook));
    else add(copy, btn('Start again', 'filled', () => go(0)));
    const quiet = el('div', 'end-actions');
    add(quiet, btn('Back', 'quiet', () => go(current - 1)));
    if (count) quiet.appendChild(btn('Start again', 'quiet', () => go(0)));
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
      add(actions,
        attrs(btn('Their words', 'quiet question-source', (event) => openSource({ type: 'question', si, qi, ci }, event.currentTarget)), { 'data-claim-index': ci }),
        attrs(btn(kept.has(claim.id) ? 'In your playbook' : 'Keep for my playbook', `quiet keep-action${kept.has(claim.id) ? ' is-kept' : ''}`, () => keepId(claim.id)), { 'data-claim-index': ci }));
      add(row, el('p', '', claim.text), el('small', '', `Source: ${speakerOf(claim)}`), actions);
      list.appendChild(row);
    });
    add(body, el('h2', 'focus-target', question.q), list, btn('Back to questions', 'quiet', () => openQuestion(qi, false)));
    add(overlay, art, body);
    return overlay;
  }

  function menuSheet() {
    const sheet = el('aside', 'menu-sheet');
    attrs(sheet, { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Your playbook and stages' });
    add(sheet, btn('Close', 'quiet menu-close', () => menu(false)), el('h2', 'menu-title', 'Your playbook'));
    const chosen = allClaims().filter((entry) => kept.has(entry.claim.id));
    if (!chosen.length) sheet.appendChild(el('p', 'empty-copy', 'Keep a claim and it lands here. Copy the list when you are done.'));
    else {
      let previous = -1;
      chosen.forEach((entry, i) => {
        if (entry.si !== previous) {
          sheet.appendChild(el('h3', 'playbook-stage', entry.stage.name));
          previous = entry.si;
        }
        const row = el('article', 'playbook-item');
        add(row, claimArt(entry, 'claim-thumb', true), el('p', 'claim-note', entry.claim.text), el('small', '', `Source: ${speakerOf(entry.claim)}`), attrs(btn('Remove', 'quiet remove', () => removeId(entry.claim.id, i)), { 'data-row': i }));
        sheet.appendChild(row);
      });
      sheet.appendChild(btn('Copy playbook', 'filled copy-button', copyPlaybook));
    }
    const stages = el('section', 'menu-stages');
    stages.appendChild(el('h2', '', 'Stages'));
    stages.appendChild(curve(Math.max(0, Math.min(data.stages.length - 1, stageOf(current))), 'menu-curve'));
    data.stages.forEach((stage) => {
      const row = btn('', 'stage-link', () => stageJump(stage.id));
      add(row, el('strong', '', stage.name), el('span', '', firstSentence(stage.line)));
      stages.appendChild(row);
    });
    const foot = el('section', 'menu-foot');
    add(foot, creditFoot(), el('p', 'check-line', `Claim checks: ${data.check.drafted} drafted, ${data.check.kept} kept, ${data.check.dropped} dropped.`));
    if (data.links && data.links.about) foot.appendChild(anchor(data.links.about.label, 'about-link', data.links.about.url));
    add(sheet, stages, foot);
    return sheet;
  }

  function controls() {
    const navigation = attrs(el('nav', 'controls'), { 'aria-label': 'Story' });
    add(navigation,
      btn('Back', 'quiet', () => go(current - 1)),
      el('span', 'nav-spacer'),
      btn('Next', 'filled next-button', () => go(current + 1)));
    return navigation;
  }

  function shell(info) {
    const mast = data.links && data.links.home ? anchor('lensmith', 'mast', data.links.home.url) : el('div', 'mast', 'lensmith');
    const menuButton = btn('Menu', 'menu-button', () => menu(!menuOpen));
    menuButton.setAttribute('aria-expanded', String(menuOpen));
    const nodes = [mast, menuButton];
    if (info.kind === 'card' || info.kind === 'deeper') nodes.push(controls());
    return nodes;
  }

  // Everything that is on the screen but a dialog sits behind the dialog; the screen being left is never reachable.
  function syncInert() {
    const open = pane && !pane.closing ? pane.panel : app.querySelector(':scope > .menu-sheet, :scope > .question-overlay');
    [...app.children].forEach((node) => { node.inert = node.classList.contains('is-leaving') || node.classList.contains('is-closing') || Boolean(open && node !== open); });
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
    else if (info.kind === 'end') mountArt(screen, `end${kept.size ? `lit${Math.min(kept.size, LAMPS)}` : ''}`, ART_FLOOR, true);
    shell(info).forEach((node) => app.appendChild(node));
    const layer = menuOpen ? menuSheet() : questionOpen !== null ? questionOverlay(info.si, questionOpen) : null;
    if (layer) app.appendChild(layer);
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
    fly(screen.querySelector(':scope > .emblem-chip'), [{ opacity: 0 }, { opacity: 1 }], { delay: 140, duration: 280 });
    fly(app.querySelector(':scope > .controls'), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { delay: 220, duration: 280 });
    const leaving = ghost;
    const fade = fly(leaving, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear', fill: 'forwards' });
    if (fade) fade.onfinish = () => { leaving.remove(); if (ghost === leaving) ghost = null; };
    busy = true;
    moveTimer = window.setTimeout(endMove, MOVE_MS);
  }

  function go(next) {
    const target = Math.max(0, Math.min(steps.length - 1, Number(next)));
    if (!Number.isFinite(target) || target === current) return;
    // A move that is still running ends here, so a second tap lands on top of it instead of being lost.
    endMove();
    const left = calm() ? null : app.querySelector(':scope > .screen');
    menuOpen = false;
    questionOpen = null;
    current = target;
    writeAddress();
    const screen = render(undefined, left);
    if (screen && !calm()) reveal(screen);
  }

  // ---- the source pane ----
  function sourceEntry(spec) {
    const stage = data.stages[spec.si];
    const claim = spec.type === 'card' ? stage.cards[spec.ci] : stage.questions[spec.qi].claims[spec.ci];
    return { claim, stage, si: spec.si, qi: spec.qi };
  }

  const stopVideo = (panel) => { panel.querySelectorAll('iframe').forEach((frame) => frame.remove()); };

  // The pane and its frame are gone at once (a new screen, a new pane).
  function dropPane() {
    if (pane) { stopVideo(pane.panel); pane.panel.remove(); }
    pane = null;
    sourceOpen = null;
  }

  function openSource(spec, opener) {
    dropPane();
    sourceOpen = spec;
    const panel = sourcePanel(sourceEntry(spec), closeSource);
    pane = { panel, opener: opener || document.activeElement, spec, closing: false };
    app.appendChild(panel);
    panel.__cue();
    syncInert();
    panel.querySelector('.source-close').focus({ preventScroll: true });
    if (calm() || typeof panel.animate !== 'function') return;
    // Phone: up from the bottom edge. Laptop: in from the side the pane sits on. The words fade up behind it.
    const moves = [panel.animate([{ transform: isWide() ? 'translateX(100%)' : 'translateY(100%)' }, { transform: 'none' }], { duration: 380, easing: EASE, fill: 'backwards' })];
    [panel.querySelector('.source-art'), ...panel.querySelector('.source-body').children].forEach((node, i) => {
      moves.push(node.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { delay: 150 + i * 45, duration: 300, easing: EASE, fill: 'backwards' }));
    });
    // If the animations never run, the pane and its words are simply there.
    window.setTimeout(() => moves.forEach((move) => { if (move.playState !== 'finished') move.cancel(); }), 1200);
  }

  function closeSource() {
    if (!pane || pane.closing) return;
    const { panel, opener, spec } = pane;
    pane.closing = true;
    sourceOpen = null;
    stopVideo(panel);
    panel.classList.add('is-closing');
    panel.setAttribute('aria-hidden', 'true');
    syncInert();
    const back = opener && opener.isConnected ? opener : app.querySelector(spec.type === 'card' ? '.source-action' : `.question-source[data-claim-index="${spec.ci}"]`);
    if (back) back.focus({ preventScroll: true });
    const done = () => {
      if (!pane || pane.panel !== panel) return;
      panel.remove();
      pane = null;
      if (stale) { stale = false; render(spec.type === 'card' ? '.source-action' : `.question-source[data-claim-index="${spec.ci}"]`); }
    };
    if (calm() || typeof panel.animate !== 'function') { done(); return; }
    const out = panel.animate([{ transform: 'none' }, { transform: isWide() ? 'translateX(100%)' : 'translateY(100%)' }], { duration: 240, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
    out.onfinish = done;
    window.setTimeout(done, 400);
  }

  function stageJump(id) {
    const target = stageStart(id);
    if (target === current && menuOpen) menu(false);
    else if (target >= 0) go(target);
  }

  function keepId(id) {
    if (!lookup(id)) return;
    kept.add(id);
    writeAddress();
    const active = document.activeElement;
    render(active.matches('.keep-action') ? `.keep-action${active.hasAttribute('data-claim-index') ? `[data-claim-index="${active.dataset.claimIndex}"]` : ''}` : undefined);
  }

  function removeId(id, i) {
    kept.delete(id);
    writeAddress();
    render(kept.size ? `.remove[data-row="${Math.min(i, kept.size - 1)}"]` : '.menu-close');
  }

  function copyPlaybook() {
    const lines = [data.title];
    data.stages.forEach((stage) => {
      const entries = allClaims().filter((entry) => entry.si === data.stages.indexOf(stage) && kept.has(entry.claim.id));
      if (!entries.length) return;
      lines.push('', stage.name);
      entries.forEach((entry) => lines.push(`${entry.claim.text}\nSource: ${speakerOf(entry.claim)}${entry.claim.source.attribution === 'unverified' ? ' ' : ', '}${entry.claim.source.episode || ''}\n${entry.claim.source.watch_url || ''}`));
    });
    lines.push('', `Transcripts: ${data.credit.name}`, data.credit.url, data.credit.machine, data.credit.independent);
    const text = lines.join('\n');
    const done = () => {
      const copy = [...app.querySelectorAll('button')].find((node) => node.textContent === 'Copy playbook');
      if (copy) { copy.textContent = 'Copied'; window.setTimeout(() => { if (copy.isConnected) copy.textContent = 'Copy playbook'; }, 2000); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    else fallbackCopy(text, done);
  }

  function fallbackCopy(text, done) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('aria-hidden', 'true');
    area.style.setProperty('position', 'fixed');
    area.style.setProperty('opacity', '0');
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); } catch (_) { }
    area.remove();
    done();
  }

  function openQuestion(index, on) {
    questionOpen = on ? index : null;
    sourceOpen = null;
    render(on ? undefined : `.question-band:nth-child(${index + 1})`);
  }

  function menu(on) {
    menuOpen = Boolean(on);
    questionOpen = null;
    sourceOpen = null;
    render(on ? undefined : '.menu-button');
  }

  document.addEventListener('keydown', (event) => {
    if (!data) return;
    if (event.key === 'Tab' && (sourceOpen || questionOpen !== null || menuOpen)) {
      const dialog = app.querySelector(sourceOpen ? '.source-panel' : menuOpen ? '.menu-sheet' : '.question-overlay');
      const controls = [...dialog.querySelectorAll('button, a[href], [tabindex="0"], iframe')];
      const edge = event.shiftKey ? controls[0] : controls.at(-1);
      if (document.activeElement === edge || (event.shiftKey && document.activeElement.tabIndex === -1)) {
        event.preventDefault();
        (event.shiftKey ? controls.at(-1) : controls[0]).focus();
      }
    }
    if (event.key === 'Escape') {
      if (sourceOpen) { closeSource(); return; }
      if (questionOpen !== null) { openQuestion(questionOpen, false); return; }
      if (menuOpen) { menu(false); return; }
    }
    if (menuOpen || questionOpen !== null || sourceOpen) return;
    if (event.key === 'ArrowRight') go(current + 1);
    if (event.key === 'ArrowLeft') go(current - 1);
  });

  document.addEventListener('pointerdown', (event) => { touch = { x: event.clientX, y: event.clientY }; });
  document.addEventListener('pointerup', (event) => {
    if (!touch || menuOpen || questionOpen !== null || sourceOpen) return;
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

  app.replaceChildren(attrs(el('p', 'error-copy', 'Opening the story…'), { role: 'status' }));
  fetch('data/full.json')
    .then((response) => {
      if (!response.ok) throw new Error('Story data could not load.');
      return response.json();
    })
    .then((loaded) => {
      data = loaded;
      makeSteps();
      readAddress();
      render();
    })
    .catch(() => app.replaceChildren(attrs(el('p', 'error-copy', 'The story could not open. Refresh to try again.'), { role: 'alert' })));
})();
