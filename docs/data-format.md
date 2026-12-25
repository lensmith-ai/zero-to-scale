# The data file and what to change to reuse the app

`data/full.json` is the only data the app reads. `node tools/check-data.mjs` checks it (see the README).

## The file

Top-level keys:

- `contract`: a label (`full-1`). The app does not read it.
- `title`: the title on the first and last screens.
- `counts`: `claims`, `conversations_cited`, `archive_transcripts`, `stages`. The last screen prints all four. The check compares `claims`, `stages` and `conversations_cited` with what the file holds; `archive_transcripts` only has to be a whole number, at least `conversations_cited`.
- `credit`: `name`, `url`, `machine`, `independent` and `model`. `name` is the text of the credit link and `url` its address. `machine` is printed on the source pane, on the last screen and in the menu; `independent` on the last screen and in the menu. The app does not show `model` at present.
- `check`: `drafted`, `kept` and `dropped` are printed in the menu line ("Claim checks by Claim Seal: ..."). The file also holds `sources_checked` (131 here, where `kept` is 132). The app and the checker do not read it, and nothing in this repository says what it counted, so the difference is not explained here.
- `links`: four links to pages on https://lensmith.ai/, `home` has only a `url`; the other three have a `url` and a `label`, and the app shows the `label` of `about` and `claim_seal` (it does not read the `label` of `library`). The first screen's copy in `index.html` has the home, library and credit addresses written into it, so change them there too. `home` is the "lensmith" mark at the top left; `library` is the "Library" link and the "Back to the library" link on the last screen; `about` is "How this was made"; `claim_seal` is the name "Claim Seal" in the menu line. Change the addresses to point elsewhere. Leave out `home` and the mark is not a link; leave out `claim_seal` and the name is plain text; leave out `about` and that link is not shown; leave out `library` and the links go to https://lensmith.ai/library/ (that address is in `app.js`).
- `stages`: seven stages, each with `id`, `name`, `n` (widgets at that stage: 1, 2, 4, 8, 16, 32, 64; the curve is drawn from it), `line` (shown as its first sentence on the stage's opening screen and in the menu), `cards` and `questions`. Each stage here has 3 cards and 5 questions. A question is `q` and a list of `claims` (1, 3 or 4 of them here); each of the 21 card claims also appears in a question list, which is why there are 132 claims in all, not 153.

A claim has `id`, `text` and `source`. A claim in a question list also has `speaker`; a card claim has no `speaker` of its own but has `figure` (the name of one drawing, found in `scene.js` or in `scenes/`) and `lead` (how many characters of the text are set large). In this file: 21 card claims have `figure`, `id`, `lead`, `source` and `text`; 131 question-list claims have `id`, `source`, `speaker` and `text`; 1 question-list claim, the unverified one (`c-070a98bc-1`), has only `id`, `source` and `text`. The source has `quote`, `span`, `seconds`, `timestamp`, `watch_url`, `episode`, `date`, and `speaker` and `role`; or, when the speaker is unverified, `episode_guest` in place of `speaker` and `role` (the one unverified source has no `speaker` and no `role`). `attribution` is present only on the 4 inferred sources and the unverified one, all in question-list claims. The README shows one claim in full.

## What is not in the data file

Replacing `data/full.json` swaps the claims, quotes, credit, stage names and lines. It does not make the app a different product. These stay in the code:

- The first screen is written twice: in `app.js` (`landingScreen` and `landingFoot`) and as plain HTML in `index.html`, which shows before the scripts run. Its words are "Start small. Ship before you are ready. Then double, and double again.", "Lessons from 150+ episodes of The Growth Podcast." and the small print that ends "Machine transcripts. Not tied to the podcast or its guests." "150+ episodes" is the app's own line, not a count from the data (the data cites 69 conversations from an archive of 166). `index.html` also holds the title, the stills of the first painting and the curve, and `style.css` holds the heights of the curve's points (`.curve-first`).
- The "lensmith" name and icon in the top bar are in `app.js` (and in `index.html`) and show even when `links.home` is left out.
- Buttons and screen texts ("Begin with the idea", "Read the source", "Explore", "Back", "Next" and the rest) are in `app.js`.
- The layout is for exactly seven stages: the `blocks` list near the top of `app.js` has seven rows, and the stage ids (`idea`, `build`, `first-users`, `fit`, `growth`, `team`, `scale`) name the opening paintings in `openings.js`, so another number of stages or other ids needs code changes.
- The drawings are code, not data: `scene.js` (with the Idea stage's `reach`, `story` and `facade`), `scenes/` (one file for each of the other six stages, and `openings.js` for the opening, landing and end paintings). A card's `figure` must name one of them.

To use the app for another subject, expect to edit `app.js` for the words, the name and the layout, and to draw your own pictures or reuse these.

## The method behind this data

1. Get transcripts with timestamps and a video link for each.
2. Choose questions and search the archive for passages that answer them. The search is not in this repository.
3. Have a language model write short claims, each citing a passage and copying the exact words it rests on.
4. Have a second reader that did not write them judge each claim against those words, and keep the supported ones.
5. Run an exact-words check on the result, with Claim Seal or with `tools/check-data.mjs`.

If you quote other people's material, credit it and link each quote to its source.
