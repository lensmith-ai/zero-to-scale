// Checks the structure of data/full.json. No dependencies. Run from the repository root:
//   node tools/check-data.mjs
// Exits 1 unless every claim has its quote, episode and a video link whose time (t) equals the source's seconds, a speaker that looks like a
// person's name (or an explicit "unverified" attribution that names only the episode's guest),
// and unless the counts in the file agree with what the file holds.
// It checks structure only. It does not check who actually spoke, whether a quote matches the audio, or whether a claim is a fair summary.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../data/full.json', import.meta.url));
let data;
try {
  data = JSON.parse(readFileSync(file, 'utf8'));
} catch (error) {
  console.error(`FAIL: data/full.json could not be read as JSON (${error.message})`);
  process.exit(1);
}

const problems = [];
const claims = new Map(); // id -> every place the claim appears
const note = (where, what) => problems.push(`${where}: ${what}`);
const text = (value) => typeof value === 'string' && value.trim() !== '';

const stages = Array.isArray(data.stages) ? data.stages : [];
if (!stages.length) note('stages', 'missing or empty');

stages.forEach((stage, si) => {
  const place = `stage ${si + 1} (${stage && stage.id})`;
  if (!stage || !text(stage.id) || !text(stage.name)) note(place, 'needs an id and a name');
  const list = [];
  ((stage && stage.cards) || []).forEach((claim, i) => list.push([claim, `${place} card ${i + 1}`]));
  ((stage && stage.questions) || []).forEach((question, qi) => {
    if (!question || !text(question.q)) note(`${place} question ${qi + 1}`, 'needs a question');
    ((question && question.claims) || []).forEach((claim, i) => list.push([claim, `${place} question ${qi + 1} claim ${i + 1}`]));
  });
  list.forEach(([claim, where]) => {
    if (!claim || !text(claim.id)) { note(where, 'claim has no id'); return; }
    if (!claims.has(claim.id)) claims.set(claim.id, []);
    claims.get(claim.id).push({ claim, where });
  });
});

// A watch link is https://www.youtube.com/watch?v=<11 characters>&t=<seconds>, and the seconds must equal source.seconds.
const watchTime = (value) => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !/(^|\.)youtube\.com$/.test(url.hostname)) return null;
    if (!/^[A-Za-z0-9_-]{11}$/.test(url.searchParams.get('v') || '')) return null;
    return /^\d+$/.test(url.searchParams.get('t') || '') ? Number(url.searchParams.get('t')) : null;
  } catch (_) { return null; }
};
const videoId = (value) => { try { return new URL(value).searchParams.get('v'); } catch (_) { return null; } };
// A speaker value that is plainly not a person's name (a label, a product, a possessive, a bracketed note, a single word) is refused.
const plainlyNotAName = (value) => !/^[\p{Lu}][\p{L}.'\u2019-]*(?: [\p{L}][\p{L}.'\u2019-]*)+$/u.test(value)
  || /[()\[\]\d]/.test(value) || /['\u2019]s\b/.test(value) || /\b(speakers?|guest|host|demo|unknown|not separated)\b/i.test(value);

const episodes = new Set();
const videos = new Set();
const speakers = new Map();
const attributions = new Map();
const unverified = [];
for (const [id, places] of claims) {
  for (const { claim, where } of places) {
    const label = `${where} [${id}]`;
    const source = claim.source;
    if (!text(claim.text)) note(label, 'no claim text');
    if (!source || typeof source !== 'object') { note(label, 'no source'); continue; }
    if (!text(source.quote)) note(label, 'no quote');
    // source.attribution says where the speaker comes from: "transcript" (the label as the transcript has it; also the default when the field is absent),
    // "inferred" (a name set from the transcript's context; the page says so) or "unverified" (the speaker is not known).
    const attribution = source.attribution === undefined ? 'transcript' : source.attribution;
    attributions.set(attribution, (attributions.get(attribution) || 0) + 1);
    if (!['transcript', 'inferred', 'unverified'].includes(attribution)) note(label, `attribution "${source.attribution}" is not transcript, inferred or unverified`);
    else if (attribution === 'unverified') {
      // An unverified quote names no speaker. It names the episode's guest in its own field, and the page shows both facts.
      if (text(source.speaker) || text(claim.speaker)) note(label, 'an unverified source must not carry a speaker name');
      if (!text(source.episode_guest) || plainlyNotAName(source.episode_guest)) note(label, 'an unverified source needs episode_guest, a person\'s name');
      unverified.push(id);
    } else if (!text(source.speaker)) note(label, 'no speaker');
    else {
      speakers.set(source.speaker, (speakers.get(source.speaker) || 0) + 1);
      if (plainlyNotAName(source.speaker)) note(label, `speaker "${source.speaker}" is not plainly a person's name`);
      if (text(claim.speaker) && claim.speaker !== source.speaker) note(label, 'claim.speaker and source.speaker differ');
    }
    if (!text(source.episode)) note(label, 'no episode');
    else episodes.add(source.episode);
    const t = watchTime(source.watch_url);
    if (t === null) note(label, 'watch_url is not a YouTube link carrying a time (&t=seconds)');
    else {
      videos.add(videoId(source.watch_url));
      if (t !== source.seconds) note(label, `watch_url time (t=${t}) is not equal to seconds (${source.seconds})`);
    }
    if (!Number.isInteger(source.seconds) || source.seconds < 0) note(label, 'seconds is not a whole number');
    if (text(source.span) && text(source.quote) && !source.quote.includes(source.span)) note(label, 'the highlighted span is not inside the quote');
  }
}
// A claim that appears twice (a card and a question) must carry the same source both times.
for (const [id, places] of claims) {
  const keys = new Set(places.map(({ claim }) => claim.source && `${claim.source.episode}|${claim.source.seconds}|${claim.source.watch_url}`));
  if (keys.size > 1) note(`[${id}]`, 'the same claim id points at different sources');
}

if (!data.credit || !text(data.credit.name) || !/^https:\/\//.test(data.credit.url || '')) note('credit', 'needs a name and an https link');

const counts = data.counts || {};
console.log(`stages:                      ${stages.length}`);
console.log(`claims:                      ${claims.size}`);
console.log(`conversations cited:         ${episodes.size} (distinct episodes; ${videos.size} distinct videos)`);
console.log(`archive transcripts (stated): ${counts.archive_transcripts}`);
console.log(`distinct speaker names:      ${speakers.size}`);
console.log(`attribution:                 ${[...attributions].map(([k, v]) => `${k} ${v}`).join(', ')}${unverified.length ? `; unverified claims: ${[...new Set(unverified)].join(', ')}` : ''}`);
if (counts.claims !== claims.size) note('counts.claims', `says ${counts.claims}, the data holds ${claims.size}`);
if (counts.stages !== stages.length) note('counts.stages', `says ${counts.stages}, the data holds ${stages.length}`);
if (counts.conversations_cited !== episodes.size || episodes.size !== videos.size) note('counts.conversations_cited', `says ${counts.conversations_cited}, the claims cite ${episodes.size} episodes and ${videos.size} videos`);
if (!Number.isInteger(counts.archive_transcripts) || counts.archive_transcripts < episodes.size) note('counts.archive_transcripts', 'must be a whole number, at least the number of conversations cited');
if (problems.length) {
  console.error(`FAIL: ${problems.length} problem(s)`);
  problems.slice(0, 40).forEach((line) => console.error(`  ${line}`));
  if (problems.length > 40) console.error(`  ... and ${problems.length - 40} more`);
  process.exit(1);
}
console.log('OK: every claim has its quote, episode, a speaker or an explicit unverified state, and a video link whose time equals its seconds; the counts agree.');
console.log('Structure only: this does not check who spoke or whether a quote matches the audio.');
