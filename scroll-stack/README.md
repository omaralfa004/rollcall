# Scroll Stack, the effect behind Rollcall

One line of text persists for the whole scroll while a stack of others moves past it, one per scroll step. The active one sits on the persistent text's line, and its video fades in behind.
In bold view the segments are headlines instead: one at a time, under the persistent text.
Inspired by the client section of [area17.com](https://area17.com/); written from scratch, with none of their code, videos or fonts.

- `effect.js`: the effect. This is the only file a website needs. No dependencies, no build step.
- `index.html`: the editor. Uses `../shared/` for its controls.
- `export.js`: the editor's Export button, which saves a ready-to-run page (.zip) or a video of one scroll through. Google fonts go in the zip; device fonts cannot.
- `sample-media/`: stock clips, free to reuse (see `SOURCES.md` there).

## Try it

Run this in the folder above this one, then open http://localhost:4818/scroll-stack/ in Chrome or Edge (other browsers offer Google Fonts only, not the device's own):

```bash
python3 -m http.server 4818 --bind 127.0.0.1
```

## Use it in a website

```html
<div id="clients"></div>
<script type="module">
  import { scrollStack } from './effect.js';
  const effect = scrollStack(document.getElementById('clients'), {
    persistent: { text: 'We partner with' },
    segments: [
      { text: 'Northwind', video: '/video/northwind.mp4' },
      { text: 'Lumen', video: '/video/lumen.mp4', color: '#ffcc00' }, // any block can have its own style
    ],
    font: 'Your Font', weight: 500, size: 41, lineHeight: 1.1, line: 5, align: 'left',
  });
</script>
```

| Setting | Meaning |
| --- | --- |
| `persistent` | A block, shown for the whole scroll. |
| `segments` | Blocks in scroll order, each with a `video`. Hidden or empty text keeps its line, its scroll step and its video. |
| `view` | `stack` (default) or `bold`. |
| `align` | `left`, `right` or, in bold view only, `center`. The two texts keep their relation either way. |
| `distance` | Pixels of scrolling for the whole sequence, split equally between the segments. Default 230 per segment. |
| `lineHeight` | Multiple of each block's size, default 1.1. |
| `line` | Which line the persistent text sits on, from 1. The grid is its size x line height. Kept inside the view. |
| `onActive` | Optional function, called with the index of each segment that takes over. |

A block is `{ text, hidden }` plus any of these styles. Put a style beside `view` and `align` instead to share it: blocks without their own use that one.

| Style | Meaning |
| --- | --- |
| `font`, `weight`, `stretch` | CSS font family, weight (default 500) and width keyword. Load the font with `@font-face`: visitors do not have your device's fonts. |
| `size` | Points, default 41. In a view 700px wide or less it is capped at 6.5% of the width, or 16% for bold view's segments. |
| `tracking` | Space between letters as a fraction of the size, default -0.015 (-1.5%). |
| `color`, `opacity` | Text colour, and 0 to 1. In stack view, blocks that are not active are dimmed further. |
| `fill`, `fillOpacity` | Colour behind the block or `none` (default), and 0 to 1. |

- `effect.update({ line: 3 })` changes any setting. Pass the same segment objects back to keep their videos playing.
- `effect.goTo(index)` scrolls to a segment.
- `effect.destroy()` stops it; call this when a component unmounts.

No ancestor may have `overflow: hidden`, or the view will not stick. If a panel scrolls instead of the page, set `--view-height` on the element to that panel's height.
With reduced motion turned on, videos wait for the play button and nothing slides or fades.
