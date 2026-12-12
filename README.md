# Zero to scale

Zero to scale is a small web app that tells the story of building a company in seven stages, from one idea to a business that has outgrown its chart. It holds 132 one-line claims taken from 69 conversations on The Growth Podcast with Aakash Gupta, selected from an archive of 166 transcripts. Tap "Read the source" on any claim and the app shows the exact words the claim came from, with a link to the moment in the video.

![The first screen of Zero to scale on a laptop](docs/zero-to-scale.jpg)

Machine transcript. Check the audio before quoting.

Independent project. Not affiliated with or endorsed by the podcast, its host or its guests.

## Run it

You need Python 3. From the folder that holds this file:

```
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open http://127.0.0.1:8000/ in a browser. Any other static file server works too. Nothing needs installing or building.

To check the data file you need Node 18 or newer, and nothing else:

```
node tools/check-data.mjs
```

It reads `data/full.json`, prints the number of stages, claims, conversations cited and the stated archive size, and exits with an error unless every claim has its quote, a speaker that looks like a person's name (or the explicit `unverified` state, which names no speaker), its episode and a video link whose time (`t=`) equals its `seconds`, and unless the counts in the file agree with what the file holds. It checks structure only. It does not check who actually spoke, whether a quote matches the audio, or whether a claim is a fair summary.

## How it is built

Plain static files: `index.html`, `style.css`, `app.js`, `scene.js`, the seven stage files in `scenes/`, and the data. There is no framework, no build step and no package file.

- `app.js` reads `data/full.json`, builds every screen with DOM calls and writes the quoted words as plain text.
- The pictures are not image files. `scene.js` and the files in `scenes/` draw each one at run time as SVG, in the size of your window. Reduced-motion settings are honoured.
- `grain.png` is a small noise texture made for this project. The script that generated it was not kept.
- The type is the system font stack. No font file is included.

## The data and its credit

`data/full.json` holds the stories: 7 stages, 132 claims, and for every claim the passage it was taken from, the speaker, the episode, its date and a YouTube link with the second the words were said. The first and last screens say "132 claims from 69 conversations, selected from 166 transcripts": 69 is the number of different episodes the claims quote, and 166 is the number of transcripts in the archive they were selected from. They are two separate fields in the data (`counts.conversations_cited` and `counts.archive_transcripts`), and `tools/check-data.mjs` fails if the first does not match what the file cites. The claims are written by a model; a claim is kept only when a second reader and a code check find the exact words in the source.

The quoted words belong to the people who said them. They come from the machine-made transcripts of The Growth Podcast with Aakash Gupta (https://www.news.aakashg.com), published at https://github.com/aakashg/growth-podcast-transcripts under their own terms. The app credits the podcast and links to it on its first and last screens, in its menu and on every pane that shows a quote. `NOTICE.md` restates those terms. This repository holds no transcript file: the data file holds short excerpts (150 different passages, the longest 421 characters), each with a link to the moment in the video. The transcripts' terms ask for credit and for a link to the moment a quote was said "when you can"; they do not allow re-hosting or reselling the raw transcript files as a dataset of their own. This app goes further than the link request and links every excerpt.

The MIT licence covers the code, not the quoted words.

## Corrections to the machine transcript's speaker labels

The transcripts are machine-made, and their speaker labels are sometimes wrong or missing. Five labels that would have shown a wrong or non-person name on screen were changed in `data/full.json`. The quote and its time were not touched. None of the five was checked against the audio. Four got a name set from context; one could not be settled.

Four names were set from the text of the transcript, read against the lines around the quote. Each is marked `"attribution": "inferred"` in the data, and the source pane shows beside the name: "Attribution inferred from the transcript's context. Audio not checked." They are inferences, not verified speaker labels.

- `c-482f74f9-1`: the transcript labelled the guest "OpenAI's Claude Code". Set to Carl Vellotti. The host introduces the guest as Carl in the episode's opening lines and welcomes him back after an earlier episode, and the same guest appears under that name in other episodes of the archive.
- `c-43879622-4`: labelled "Live Demo". Set to Caitlin Sullivan, the guest the host introduces by name in the opening lines and the one who answers the host's question in the quoted turn.
- `c-f35a30e4-1`: labelled "Henry Schuck (speakers not separated)". Set to Henry Schuck. The turn continues the ZoomInfo founder's own account of the company's onboarding, and a later turn in the same answer replies to the host by name.
- `c-aaa7f2a6-1`: labelled "Speakers (not separated)" in a caption-only transcript. Set to Aparna Dhinakaran, the episode's one guest: the passage continues her own walk-through ("our own open source product").

One could not be settled:

- `c-070a98bc-1`: labelled "Speakers (not separated)" in a caption-only transcript with no speaker separation. The passage is generic pricing advice, and the host says in the opening lines that the topic is "one both of us have spent a lot of time researching", so the words cannot be given to the guest or to the host with confidence. The claim, its quote, its time and its link stay. The data marks it `"attribution": "unverified"`, holds no speaker name for it, and names the episode's guest separately (`episode_guest`: Kyle Poyar). Everywhere the speaker is shown or copied it reads: "Speaker not verified. From the episode with Kyle Poyar."

The `attribution` field on a source has three values: `transcript` (the label as the transcript has it; the default when the field is absent), `inferred` and `unverified`. Twenty-five further passages come from transcripts whose speaker names the archive marks as "inferred". The data file carries no per-passage marker for those, so they are not marked on screen; they were read against the lines around them and left as they were, and a label there can still be wrong. The line "Machine transcript. Check the audio before quoting." applies to every quotation.

## Put your own material in

Replace `data/full.json` with your own file of the same shape, or edit it. The top level has these keys:

- `title`, `counts` (`claims`, `conversations_cited`, `archive_transcripts`, `stages`), `credit`, `check` and `links`. The `credit` block (`name`, `url`, `machine`, `independent`, `model`) is printed on screen. `check` (`drafted`, `kept`, `dropped`, `sources_checked`) gives the numbers for one line in the menu, "Claim checks: ... drafted, ... kept, ... dropped." `links.home` is where the small "lensmith" mark at the top left goes; leave `links` out of the file if you want no link there.
- `stages`: seven items, each with `id`, `name`, `n` (the number of widgets at that stage: 1, 2, 4, 8, 16, 32, 64), `line` (the first sentence is shown), `cards` and `questions`.
- A card: `id`, `figure` (the name of one of the drawings in `scenes/`), `text`, `lead` (how many characters of the text are set large) and `source`.
- A question: `q` and `claims`. Each claim has `id`, `text`, `speaker` and `source`.
- A `source`: `speaker`, `role`, `quote` (the passage), `span` (the part of the quote to underline), `seconds`, `timestamp`, `watch_url` (a YouTube address with `v=` and `t=`), `episode` and `date`. Optional: `attribution` (`transcript`, `inferred` or `unverified`; see the corrections section) and, when it is `unverified`, `episode_guest` in place of `speaker` and `role`.

The stage ids and drawing names are fixed by the drawings that exist in the code, so the seven stages keep their ids (`idea`, `build`, `first-users`, `fit`, `growth`, `team`, `scale`). If you quote other people's material, credit it and link each quote to its source, as this project does. Run `node tools/check-data.mjs` after any change.

## What loads from other hosts, and when

Loading the page, walking through the seven stages and opening the words behind a claim ask no other host for anything. The page fetches only its own files.

The one exception is the video. Until you tap "Play at ..." on a source pane, nothing is requested from the video site. When you tap it, the page adds one frame that loads `https://www.youtube-nocookie.com/embed/<video id>?start=<second>&autoplay=1&rel=0`. That is the only host the app contacts itself. The player that opens in that frame is YouTube's, and it loads whatever else it needs; this project does not control that.

Links that you tap and that leave the page: the credit link (https://www.news.aakashg.com), "Open on YouTube" (shown after you tap Play) and the "lensmith" mark (https://lensmith.ai/). Nothing is requested until you tap one.

This app's own code sets no cookies, includes no analytics and contains no tracking code. It keeps what you chose with "Keep" in its own address (after `#k=`) and nowhere else. Before you tap Play the app makes no video request.

After you tap Play, YouTube's player runs inside the frame under YouTube's own privacy practices. This project did not measure what that player does and does not control it. The frame request sends this page's origin as the referrer (the frame is created with `referrerpolicy="strict-origin-when-cross-origin"`) together with the ordinary connection data that any web request carries, such as your IP address and browser details.

## Licence

- Code and the drawings it makes: MIT, Copyright (c) 2026 Arya Murthi. See `LICENSE`.
- Quoted words in `data/full.json`: not MIT. They belong to their speakers and come from The Growth Podcast with Aakash Gupta under that project's terms. See `NOTICE.md`.
