# Notice: what the MIT licence does not cover

The MIT licence in `LICENSE` covers the code in this repository (`index.html`,
`style.css`, `app.js`, `scene.js`, `theme.js`, `scenes/*.js`, `tools/check-data.mjs`,
`tools/make_grain.py`) and the pictures that the code draws at run time. It also
covers `grain.png`, a small noise texture that `tools/make_grain.py` writes byte
for byte, and the app's own artwork and layout as shown in `docs/screens.jpg`.
No third-party code, fonts or images are included. The drawing engine in
`scene.js` is a slightly changed copy of the one in Code-drawn scenes
(https://github.com/lensmith-ai/skills), by the same author, also MIT.

It does not cover the quoted words, wherever they appear: in `data/full.json` and its copy `data/full.js`,
on the app's screens, and in the one example in `README.md`. The terms below apply to those words in every place.

The episode titles in `data/full.json` are the podcast's own words too, and are not
under the MIT licence.

The name Lensmith and the Lensmith logo are not under the MIT licence either. They are
not part of this repository any more; earlier versions showed them in the top bar.

## Where the quoted words come from

The quotes are short passages taken from the machine-made transcripts of
**The Growth Podcast with Aakash Gupta**. The words belong to the people who said
them: the host and his guests.

- The podcast: The Growth Podcast with Aakash Gupta, https://www.news.aakashg.com
- The transcripts' repository: https://github.com/aakashg/growth-podcast-transcripts
- The commit this repository's passages were checked against: `e81bffe723bf85a0a60642ab853195588d8878f1`
- The licence text, at that commit: https://github.com/aakashg/growth-podcast-transcripts/blob/e81bffe723bf85a0a60642ab853195588d8878f1/LICENSE
  (a file of 1,338 bytes whose SHA-256 is `a9fb92977b0c4291c7bd5be0a7bbd89b14a776b4fa99458af2fdd80df41a2028`)

That licence begins "Copyright (c) 2024-2026 Aakash Gupta. The words in each
transcript belong to the people who said them." What follows says what it allows
and asks, in words that follow it; where this page and that file differ, the file is
the one that counts. The whole text is not copied here.

### What it allows

Building anything on the transcripts: personal projects, open-source tools, agents,
apps, games, and products you charge money for. Quoting passages in what you build
and in what you publish about it.

### What it asks

1. Credit the source: name "The Growth Podcast with Aakash Gupta" and link to
   https://www.news.aakashg.com wherever the project shows or quotes the transcripts.
2. Link quotes back to the moment they were said when you can (the licence names the
   episode's `youtube_url` plus a timestamp).

### What it does not allow

1. Re-hosting or reselling the raw transcript files as a dataset of their own (it
   says to link to the transcripts' repository instead).
2. Presenting a guest as endorsing, advising or working with your product.
3. Imitating a guest's or the host's voice or likeness (voice clones, deepfakes,
   chatbots that claim to be them). An agent that answers from what they said, with
   citations, is fine.
4. Claiming the content as your own.

### No warranty

The licence says the transcripts are machine-made from the aired audio and have
errors, are provided as is without warranty of any kind, and that you should check a
quote against the episode before you publish it. The app says, on every pane that
shows a quote: "A machine made this transcript. Check the audio before you quote it."

For a use the licence does not cover, it says to reply to any email from
www.news.aakashg.com.

## Where this repository meets each term

| Term | Where it is met |
|---|---|
| Credit by that name, with that link, wherever quotes are shown | The app links the name to https://www.news.aakashg.com on the first screen ("From The Growth Podcast with Aakash Gupta"; `app.js`, `landingFoot`, and the same line in `index.html`), on the last screen and in the menu ("Transcripts: The Growth Podcast with Aakash Gupta"; `app.js`, `creditFoot`) and on every pane that shows a quoted passage ("Podcast site: The Growth Podcast with Aakash Gupta"; the source pane in `app.js`). `data/full.json` holds the name and link in `credit`. `README.md` names the podcast with the link in its first sentence, beside the one quoted passage it shows, and under "Credit and licence". |
| Link quotes to the moment | Every source in `data/full.json` has a `watch_url` that ends `&t=<seconds>`, and `node tools/check-data.mjs` fails if the time differs from `seconds`. The pane links to that moment ("Episode at ..., on YouTube") and can play the video from that second ("Play at ..."). |
| Do not re-host the raw transcript files | No transcript file is in this repository. `data/full.json` holds 150 different passages (the longest 421 characters, 42,329 characters in all, from 69 episodes), each next to the claim it supports. |
| Do not present a guest as endorsing | The first screen says "Not tied to the podcast or its guests." The last screen and the menu say "Independent project. Not affiliated with or endorsed by the podcast, its host or its guests." `README.md` says the same. The guests did not take part in this project. |
| Do not imitate a voice or likeness | Nothing here speaks as a guest or the host. The claims are short lines of plain advice, each opening onto the speaker's own words with the speaker's name, or, for the one quote whose speaker could not be settled, a note saying so. |
| Do not claim the content as your own | The quotes are theirs. The one-line claims were written by a language model from those quotes, and `README.md` says so at the top. |
| Machine-made, may have errors | The first screen says "Machine transcripts." The last screen, the menu and every pane that shows a quote say "A machine made this transcript. Check the audio before you quote it." `README.md` says "Machine transcript. Check the audio before quoting." |

## If you reuse the data

If you build on the transcripts' words, including the passages in `data/full.json`,
the transcripts' own terms, linked above, are the ones to follow.

## Speaker labels

The transcripts' speaker labels are machine-made and are sometimes wrong. Five labels
in `data/full.json` were changed from the transcript text: four are marked
`"attribution": "inferred"` and one `"unverified"`, and none was checked against the
audio.

One more change is a spelling. In one transcript the speaker labels and the `guests`
line write a guest's name "Sergio Peireira", while the episode's title writes it
"Sergio Pereira". `data/full.json` follows the title ("Sergio Pereira", 3 claims).
