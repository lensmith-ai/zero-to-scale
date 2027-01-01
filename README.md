# Zero to scale

![The opening screen on a laptop and on a phone](docs/screens.jpg)

```sh
git clone https://github.com/lensmith-ai/zero-to-scale && python3 zero-to-scale/start.py
```

On Windows (Command Prompt):

```
git clone https://github.com/lensmith-ai/zero-to-scale && py zero-to-scale\start.py
```

You need Git and Python 3.10 or newer, and nothing else. It opens the app. It serves only 127.0.0.1 on a free port, prints the address and opens your browser. Ctrl+C stops it.

Zero to scale is a small web app that tells the story of building a company in seven stages, with 132 one-line claims from [The Growth Podcast with Aakash Gupta](https://www.news.aakashg.com). Every claim opens onto the exact words it rests on and a link to the moment in the video.

The one-line claims were written by Claude, a language model, from passages of the transcripts, and each claim carries the exact words it rests on (`span`). Machine transcript. Check the audio before quoting. Independent project: not affiliated with or endorsed by the podcast, its host or its guests.

## Run it

**The easy way, on any computer:** press the green Code button on GitHub, then Download ZIP. Unzip it and double-click `index.html`. Nothing to install. Opened like this, a source pane shows a link to the moment on YouTube in place of the built-in player.

**With a local server** (the player works too). Nothing to build; you need Python 3.

Mac or Linux, in a terminal:

```sh
curl -L https://github.com/lensmith-ai/zero-to-scale/archive/refs/heads/main.tar.gz | tar xz
cd zero-to-scale-main
python3 -m http.server 8000 --bind 127.0.0.1   # leave this running
```

Windows, in PowerShell:

```powershell
curl.exe -L -o zts.zip https://github.com/lensmith-ai/zero-to-scale/archive/refs/heads/main.zip
tar -xf zts.zip
cd zero-to-scale-main
py -m http.server 8000 --bind 127.0.0.1
```

Then open http://127.0.0.1:8000/ and tap "Begin with the idea". `git clone` and any other static file server work too.

**On the web:** it is a folder of static files. Put it on any static host, also in a subfolder.

Related work by the same author: [Claim Seal and Code-drawn scenes](https://github.com/lensmith-ai).

## What is in the data

`data/full.json` holds 7 stages and 132 claims. Each claim carries the passage it was taken from, the words in it that the claim rests on, the speaker (for the one claim whose speaker is not known, the episode's guest instead), the episode and its date, and a YouTube link with the second the words were said. The 150 passages are short excerpts (the longest 421 characters) from 69 episodes; the app's last screen says "132 claims from 69 conversations. We chose them from 166 transcripts. 7 stages.", where 166 is the size of the archive. One claim, exactly as it is in the file; its quoted words are from The Growth Podcast with Aakash Gupta (https://www.news.aakashg.com):

```json
{
  "id": "c-2c9cf97f-4",
  "text": "Ask users who are proud and delighted to tell others about you, because that is how you bring in more users.",
  "speaker": "Nesrine Changuel",
  "source": {
    "speaker": "Nesrine Changuel",
    "role": "guest",
    "quote": "You need to get the help of your users who will be proud and delighted telling others to bring you more users.",
    "span": "You need to get the help of your users who will be proud and delighted telling others to bring you more users.",
    "seconds": 3301,
    "timestamp": "00:55:01",
    "watch_url": "https://www.youtube.com/watch?v=0rTAZ7qnKgc&t=3301",
    "episode": "How to Engineer Delight Into AI Products: The Complete Playbook from Spotify & Google PM Nesrine Changuel",
    "date": "2025-11-09"
  }
}
```

`quote` is the passage; `span` is the part the claim rests on, which the app underlines. `attribution` says where a speaker's name comes from: `transcript` (the label as the transcript has it; the default), `inferred` (the source pane says "We guessed who said this from the words around it. We did not check the audio.") or `unverified` (no speaker; the source holds `episode_guest` instead, and the app says "We did not check the speaker." and names that guest). Four sources are `inferred` and one is `unverified`. The transcripts' speaker labels are machine-made and can be wrong; for 25 further passages the archive itself marks the names as inferred, and the data does not mark those.

One name is spelled two ways in the transcripts. For one guest, the speaker labels and the `guests` line of the transcript say "Sergio Peireira", while the episode's title says "Sergio Pereira". The data follows the title (3 claims). If you search that transcript for a quote, search for the labels' spelling.

The file's keys, and what the app does and does not take from it, are in [docs/data-format.md](docs/data-format.md).

## How the claims were checked

Claim Seal (MIT) was used when the data was built and plays no part while the app runs. It located the cited words in the passage and sealed the result. It made no model call of its own. 133 claims went in and 132 were kept, which is the "133 drafted, 132 kept, 1 dropped" in the app's menu. The sealed result is not in this repository.

Every claim has a button beside it ("Read the source", or "Explore" beside a claim in a list of questions) that opens its words underlined in the passage.

What the check does not cover: it shows that the words are in the passage, not that the claim is a fair reading of them. A second AI reader, run separately from the one that wrote the claims, judged that.

## The drawings

The drawing engine comes from Code-drawn scenes (MIT, same author). The app runs a slightly changed copy of it, in `scene.js`. The pictures are drawn in your browser. No image model makes them.

## Check the data

You need Node.

```sh
node tools/check-data.mjs
```

(After a change to `data/full.json`, run `node tools/make-offline.mjs`: it writes the same data as `data/full.js`, which the double-click uses.)

It prints the counts and fails unless every claim has its passage, cited words, episode and a video link whose time equals its `seconds`; every claim's cited words are found, character for character, in its passage; every speaker looks like a person's name (or is `unverified`); and the counts in the file agree with the file. On the shipped data it prints `cited words found in their passage: 132 of 132 claims, character for character (150 distinct passages)` and `OK`.

To see it fail, change one letter of one claim's cited words in a copy:

```sh
mkdir ../zts-altered && cp -r data tools ../zts-altered && cd ../zts-altered
python3 - <<'EOF'
p = 'data/full.json'
s = open(p, encoding='utf-8').read()
i = s.index('"span":"') + 8                 # the first cited words in the file
s = s[:i] + ('b' if s[i] != 'b' else 'c') + s[i + 1:]
open(p, 'w', encoding='utf-8').write(s)
EOF
node tools/check-data.mjs; echo "exit $?"
```

It prints `FAIL: 1 problem(s)`, names the claim whose cited words are not an exact piece of its passage, and exits 1.

To compare the passages with the transcripts themselves, clone https://github.com/aakashg/growth-podcast-transcripts, check out commit `e81bffe723bf85a0a60642ab853195588d8878f1`, and run, from this repository:

```sh
node tools/check-data.mjs --transcripts path/to/growth-podcast-transcripts
```

It looks for every passage and cited span in the file of its episode (whitespace and a leading or trailing "..." cut mark are ignored) and prints 150 of 150 passages and 132 of 132 spans. Neither run checks who actually spoke, whether a transcript matches the audio, or whether a claim is a fair reading of its words.

## Use other material

Replacing `data/full.json` is not enough to make this app about something else. The first screen's words, the first screen's copy in `index.html`, the button texts, the layout for exactly seven stages and the drawings are in the code. [docs/data-format.md](docs/data-format.md) lists what is where and what you would change.

## How it is built

Plain static files: `index.html` (it holds the first screen as plain HTML with small stills, so there is something to see before the scripts run), `style.css`, `app.js`, `scene.js` (the drawing engine, with the Idea stage's three drawings), `theme.js`, `scenes/` (one file for each of the other six stages, and `openings.js` for the opening, landing and end paintings) and the data. There is no framework, no build step and no package file. `app.js` reads `data/full.json` and builds the screens with DOM calls; the pictures are drawn at run time as SVG. `theme.js` reads the theme (System, Light or Dark) before the page paints; the menu has the switch, and `?theme=light` or `?theme=dark` on the address picks one for that visit. `grain.png` is a noise texture; `python3 tools/make_grain.py grain.png` writes the same bytes. The type is the system font stack.

## What loads from other hosts

The page fetches only its own files, until you tap "Play at ..." on a source pane. Then it adds one frame that loads `https://www.youtube-nocookie.com/embed/<video id>?start=<second>&autoplay=1&rel=0`; the player in that frame is YouTube's and runs under YouTube's own privacy practices, and it loads more from other YouTube and Google hosts (for example fonts.gstatic.com and www.google.com). The frame request sends this page's origin as the referrer and the ordinary connection data of any web request, such as your IP address. Links that leave the page (the credit link, "Episode at ..., on YouTube", "Open on YouTube") request nothing until you tap them. The app's own code sets no cookies and has no analytics. It keeps two things in your browser: the step you are on, in the address (`?step=`; opening a stage adds an entry to the browser's history, so Back walks the stages), and the theme you chose in the menu, in local storage under `zero-to-scale-theme`.

## Credit and licence

- The quoted words belong to the people who said them. They come from the machine-made transcripts of [The Growth Podcast with Aakash Gupta](https://www.news.aakashg.com), published at https://github.com/aakashg/growth-podcast-transcripts under their own terms. The app credits the podcast, with that link, on its first and last screens, in its menu and on every pane that shows a quote, and every claim links to its moment in the YouTube video. This repository holds no transcript file, only short excerpts.
- Code and drawings: MIT, Copyright (c) 2026 Arya Murthi, see `LICENSE`. The quoted words are not MIT, wherever they appear (the data file, the app's screens, the JSON example above): see `NOTICE.md` for the transcripts' terms and where this repository meets each.

## Maintenance

The commands in this file were run with Python 3.12.3 and Node 22.23.4. Bugs, questions and contributions: open an issue on this repository. Security problems: see `SECURITY.md`.
