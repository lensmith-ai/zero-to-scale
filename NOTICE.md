# Notice: what the MIT licence does not cover

The MIT licence in `LICENSE` covers the code in this repository (`index.html`,
`style.css`, `app.js`, `scene.js`, `scenes/*.js`, `tools/check-data.mjs`) and the
pictures that the code draws at run time. It also covers `grain.png`, a small
noise texture made for this project.

It does not cover the quoted words in `data/full.json`.

## Where the quoted words come from

The quotes are short passages taken from the machine-made transcripts of
**The Growth Podcast with Aakash Gupta**. The words belong to the people who said
them: the host and his guests. They are used here under the transcripts' own
terms, which are published with the transcripts:

- Credit: The Growth Podcast with Aakash Gupta, https://www.news.aakashg.com
- The transcripts' repository: https://github.com/aakashg/growth-podcast-transcripts

The transcripts' licence is headed "Copyright (c) 2024-2026 Aakash Gupta. The words
in each transcript belong to the people who said them." Read the authoritative text
at the pinned commit of the transcripts' repository:

https://github.com/aakashg/growth-podcast-transcripts/blob/e81bffe723bf85a0a60642ab853195588d8878f1/LICENSE

What follows is a paraphrase of it in plain words, and the paraphrase is not the
authority. If this page and that licence ever differ, the licence is the one that
counts.

### What it allows

Build anything on the transcripts, including open-source tools, apps and products
you charge for. Quote passages in what you build and in what you publish about it.

### What it asks

1. Credit the source. Name "The Growth Podcast with Aakash Gupta" and link to
   https://www.news.aakashg.com wherever the project shows or quotes the
   transcripts. This app does that on the first screen, on the last screen, in the
   menu, and on every pane that shows the words of a speaker.
2. Link quotes back to the moment they were said when you can (the licence names
   the episode's YouTube address plus a timestamp). That is a request, and it is
   qualified by "when you can". This app goes further than the request: every quote
   in `data/full.json` carries the episode's YouTube address with a start time
   (`watch_url`, ending `&t=<seconds>`), and the app plays or opens the video at
   that second.

### What it does not allow

1. Re-hosting or reselling the raw transcript files as a dataset of their own. The
   licence says to link to the transcripts' repository instead. This repository
   holds no transcript file. `data/full.json` holds 132 one-line claims, and next to
   each one the passage it was taken from (150 different passages, the longest 421
   characters, 42,329 characters in all, taken from 69 episodes). The transcripts
   themselves stay in their own repository, linked above.
2. Presenting a guest as endorsing, advising or working with your product. The
   people quoted here did not take part in this project and do not endorse it.
   The app says so on its first and last screens: "Independent project. Not
   affiliated with or endorsed by the podcast, its host or its guests."
3. Imitating a guest's or the host's voice or likeness (the licence's words:
   "voice clones, deepfakes, chatbots that claim to be them"). Nothing here speaks as
   them. The claims are short lines of plain advice, and each opens onto the
   speaker's own words, with the speaker's name or, for the one quote whose speaker
   could not be settled, a note saying so. The licence adds: "An agent that answers
   *from* what they said, with citations, is fine."
4. Claiming the content as your own. The quotes are theirs. The one-line claims were
   written by a model from those quotes, and each is kept only when a second reader
   and a code check found the exact words in the source (see `credit.model` and
   `check` in `data/full.json`).

### No warranty

The licence says: "The transcripts are machine-made from the aired audio and have
errors. They are provided as is, without warranty of any kind. Check a quote against
the episode before you publish it." The app says: "Machine transcript. Check the
audio before quoting."

## If you reuse the data

If you build on the transcripts' words, including the passages in `data/full.json`,
the transcripts' own terms, linked above, are the ones to follow: credit the source,
link quotes to the moment they were said when you can, and keep to the four limits
listed above. For anything these terms do not cover, ask the transcripts' publisher,
as their licence says.

## Speaker labels

The transcripts' speaker labels are machine-made and are sometimes wrong. Five labels
in `data/full.json` were changed from the transcript text and one of them could not be
settled; they are listed in `README.md`, and none was checked against the audio.
