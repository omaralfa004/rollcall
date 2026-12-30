# Rollcall

Make a scrolling roll of names over full-screen video. One line stays put while the names step up to meet it, each with its own clip. Then export it as code or as a video.

- Two views: a stack of names, or one bold name at a time.
- Set font, weight, size, tracking, colour, opacity and fill per block, or drag a setting across to apply it to the whole scroll.
- Reorder, rename, hide and delete blocks in the layer bar.
- Export a self-contained web page (.zip, with videos and Google fonts included) or a 1080p video of one scroll through.
- Work is saved in your browser. Nothing you make or choose is uploaded.

Plain HTML, CSS and JavaScript, with no dependencies and no build step. Recording video and using your device's own fonts need Chrome or Edge on a computer.

## Run it

```bash
python3 -m http.server 4818 --bind 127.0.0.1
```

Then open http://localhost:4818/scroll-stack/.

## What is where

- `scroll-stack/`: the editor and the effect. To use the effect on its own, see [its README](scroll-stack/README.md).
- `shared/`: fonts, controls, zip and storage code used by the editor.

Inspired by the client section of [area17.com](https://area17.com/), and written from scratch with none of their code, videos or fonts. Not affiliated with AREA 17. Stock clips are public domain or CC0: [sources](scroll-stack/sample-media/SOURCES.md).

## Licence

The code is under the [MIT licence](LICENSE). The stock clips are public domain or CC0, and Google fonts keep their own open licence.
