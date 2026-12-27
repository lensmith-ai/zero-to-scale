// Checks data/full.json. No dependencies. Run from the repository root:
//   node tools/check-data.mjs
//   node tools/check-data.mjs --transcripts path/to/growth-podcast-transcripts     (optional, see below)
// Exits 1 unless
//   - every claim has its quote (the passage), its cited words (`span`), its episode, and a video link whose time (t) equals the source's seconds;
//   - the cited words are an exact piece of the passage, character for character (the exact-words test);
//   - every claim has a speaker that looks like a person's name, or an explicit "unverified" attribution that names only the episode's guest;
//   - the counts in the file agree with what the file holds.
// With --transcripts it also looks for every passage and every cited span in the transcript file of its episode (the folder that holds `episodes/`,
// for example a clone of https://github.com/aakashg/growth-podcast-transcripts). Whitespace is ignored and a leading or trailing "..." cut mark on a passage is ignored.
// It does not check who actually spoke, whether a transcript matches the audio, or whether a claim is a fair reading of its words.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const flag = argv.indexOf('--transcripts');
const transcriptsDir = flag >= 0 ? argv[flag + 1] : null;
if (flag >= 0 && !transcriptsDir) { console.error('usage: node tools/check-data.mjs [--transcripts <folder that holds episodes/>]'); process.exit(2); }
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

if (data === null || typeof data !== 'object') {
  console.error('FAIL: data/full.json does not hold a JSON object');
  process.exit(1);
}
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
const exactWords = new Set(); // claim ids whose cited words are an exact piece of their passage, in every place the claim appears
const brokenWords = new Set(); // claim ids where that fails in at least one place
const passages = new Set();   // distinct passages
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
    // The exact-words test: the cited words (span) must be a character-for-character piece of the passage (quote).
    if (!text(source.span)) { note(label, 'no cited words (span)'); brokenWords.add(id); }
    else if (text(source.quote) && !source.quote.includes(source.span)) { note(label, 'the cited words (span) are not an exact piece of the passage (quote)'); brokenWords.add(id); }
    else if (text(source.quote)) { exactWords.add(id); passages.add(source.quote); }
    else brokenWords.add(id);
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
console.log(`cited words found in their passage: ${[...exactWords].filter((id) => !brokenWords.has(id)).length} of ${claims.size} claims, character for character (${passages.size} distinct passages)`);
console.log(`distinct speaker names:      ${speakers.size}`);
console.log(`attribution:                 ${[...attributions].map(([k, v]) => `${k} ${v}`).join(', ')}${unverified.length ? `; unverified claims: ${[...new Set(unverified)].join(', ')}` : ''}`);
if (counts.claims !== claims.size) note('counts.claims', `says ${counts.claims}, the data holds ${claims.size}`);
if (counts.stages !== stages.length) note('counts.stages', `says ${counts.stages}, the data holds ${stages.length}`);
if (counts.conversations_cited !== episodes.size || episodes.size !== videos.size) note('counts.conversations_cited', `says ${counts.conversations_cited}, the claims cite ${episodes.size} episodes and ${videos.size} videos`);
if (!Number.isInteger(counts.archive_transcripts) || counts.archive_transcripts < episodes.size) note('counts.archive_transcripts', 'must be a whole number, at least the number of conversations cited');
if (transcriptsDir) {
  // Optional: find every passage and every cited span in the transcript file of its episode (matched by YouTube video id).
  const normal = (s) => s.replace(/\s+/g, ' ').trim();
  const uncut = (s) => normal(s).replace(/^(\.\.\.|\u2026)\s*/, '').replace(/\s*(\.\.\.|\u2026)$/, '');
  const byVideo = new Map();
  try {
    for (const name of readdirSync(`${transcriptsDir}/episodes`).filter((n) => n.endsWith('.md'))) {
      const raw = readFileSync(`${transcriptsDir}/episodes/${name}`, 'utf8');
      const id = (/^youtube_url:\s*"?[^\n]*?[?&]v=([A-Za-z0-9_-]{11})/m.exec(raw) || [])[1];
      if (id) byVideo.set(id, normal(raw));
    }
  } catch (error) { console.error(`FAIL: cannot read ${transcriptsDir}/episodes (${error.message})`); process.exit(1); }
  const seen = new Set();
  let found = 0, asIs = 0, spans = 0;
  const spanSeen = new Set();
  for (const [id, places] of claims) for (const { claim } of places) {
    const s = claim.source || {};
    const doc = byVideo.get(videoId(s.watch_url));
    if (!doc) { note(`[${id}]`, `no transcript file with video ${videoId(s.watch_url)} in ${transcriptsDir}/episodes`); continue; }
    const spanKey = `${videoId(s.watch_url)}|${s.span}`;
    if (!spanSeen.has(spanKey)) { spanSeen.add(spanKey); if (text(s.span) && doc.includes(normal(s.span))) spans += 1; else note(`[${id}]`, 'the cited words are not in the transcript file of the episode'); }
    const key = `${videoId(s.watch_url)}|${s.quote}`;
    if (!text(s.quote) || seen.has(key)) continue;
    seen.add(key);
    if (doc.includes(normal(s.quote))) { found += 1; asIs += 1; } else if (doc.includes(uncut(s.quote))) found += 1; else note(`[${id}]`, 'the passage is not in the transcript file of the episode');
  }
  console.log(`transcripts:                 ${byVideo.size} episode files read from ${transcriptsDir}/episodes`);
  console.log(`passages found in them:      ${found} of ${seen.size} (${asIs} as written, ${found - asIs} once a leading or trailing "..." cut mark is ignored)`);
  console.log(`cited words found in them:   ${spans} of ${spanSeen.size} distinct spans`);
}
if (problems.length) {
  console.error(`FAIL: ${problems.length} problem(s)`);
  problems.slice(0, 40).forEach((line) => console.error(`  ${line}`));
  if (problems.length > 40) console.error(`  ... and ${problems.length - 40} more`);
  process.exit(1);
}
console.log('OK: every claim has its passage, cited words, episode, a speaker or an explicit unverified state, and a video link whose time equals its seconds; every claim\'s cited words are an exact piece of its passage; the counts agree.');
console.log(transcriptsDir ? 'Not checked: who spoke, whether a transcript matches the audio, whether a claim is a fair reading of its words.' : 'Not checked: whether the passages match the transcripts (add --transcripts <folder>), who spoke, or whether a claim is a fair reading of its words.');
