// Turns the editor's current state into files: a web page, or a video of one scroll through.
import { scrollStack } from './effect.js';
import { zip } from '../shared/zip.js';
import { googleFiles } from '../shared/google-fonts.js';

const STYLES = ['font', 'weight', 'stretch', 'size', 'tracking', 'color', 'opacity', 'fill', 'fillOpacity'];
const TYPES = { 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/ogg': 'ogv' };

async function read(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} could not be read`);
  return response;
}

/** Only what the effect needs, without the editor's own keys. Styles that every block shares are written once. */
function toConfig(persistent, segments, scroll, paths) {
  const blocks = [persistent, ...segments];
  const config = { ...scroll };
  const own = STYLES.filter(key => {
    const shared = blocks.every(block => block[key] === persistent[key]);
    if (shared) config[key] = persistent[key];
    return !shared;
  });
  const clean = (block, text) => ({
    text, ...(block.hidden && { hidden: true }), ...(paths.has(block.video) && { video: paths.get(block.video) }),
    ...Object.fromEntries(own.map(key => [key, block[key]])),
  });
  // Hidden words stay out of the page, except the persistent text: its width holds the stack in place.
  config.persistent = clean(persistent, persistent.text);
  config.segments = segments.map(segment => clean(segment, segment.hidden ? '' : segment.text));
  return config;
}

const quoted = text => JSON.stringify(text).replaceAll('<', '\\3c ');
const fontFaces = blocks => [...new Map(blocks.filter(b => b.local).map(b => [b.font, b.local]))].map(([font, local]) =>
  `  @font-face { font-family: ${quoted(font)}; src: ${local.map(name => `local(${quoted(name)})`).join(', ')}; font-weight: 1 1000; font-stretch: 50% 200% }\n`).join('');

/** Resolves to a zip of a page that runs on its own, with nothing from the editor. */
export async function exportCode({ persistent, segments, scroll }) {
  const paths = new Map(), files = [];
  for (const url of new Set(segments.map(s => s.video).filter(Boolean))) {
    const data = await (await read(url)).blob();
    const name = `video/${paths.size + 1}.${TYPES[data.type] ?? 'mp4'}`;
    paths.set(url, name);
    files.push({ name, data });
  }
  const config = JSON.stringify(toConfig(persistent, segments, scroll, paths), null, 2).replaceAll('<', '\\u003c');
  // A classic script, because browsers block module imports on a page opened straight from disk.
  const effect = (await (await read(new URL('./effect.js', import.meta.url))).text()).replace('export function', 'function');
  const blocks = [persistent, ...segments], google = new Map(blocks.filter(b => b.google).map(b => [b.font, b.google]));
  let faces = fontFaces(blocks);
  for (const [font, id] of google) {
    const parts = await googleFiles(id);
    const data = await Promise.all(parts.map(async ({ url }) => (await read(url)).blob()));
    parts.forEach(({ range }, i) => {
      const name = `fonts/${id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i + 1}.woff2`;
      files.push({ name, data: data[i] });
      faces += `  @font-face { font-family: ${quoted(font)}; src: url("${name}") format("woff2"); font-weight: 1 1000; unicode-range: ${range} }\n`;
    });
  }
  const names = [...new Set(blocks.filter(b => !b.google).map(b => b.font))];
  const page = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Scroll Stack</title>
<style>
  body { margin: 0; background: #000 }
  /* The pause button stays out of sight unless someone tabs to it, or needs it because videos start paused. */
  @media (prefers-reduced-motion: no-preference) { .ss-pause:not(:focus-visible) { opacity: 0; pointer-events: none } }
${faces}</style>
<div id="scroll-stack"></div>
<script src="effect.js"></script>
<script>
scrollStack(document.getElementById('scroll-stack'), ${config});
</script>
</html>
`;
  const notes = `# Scroll Stack

Open index.html to see it. It has no dependencies and no build step.

- effect.js: the effect. It defines one function, scrollStack(element, config), documented in the file.
- index.html: the settings to pass to it.
- video/: the clips.
${google.size ? '- fonts/: the font files. The @font-face rules in index.html load them.\n' : ''}
To put it in a website, copy effect.js and the folders beside it, add an empty element, and call scrollStack with the settings from
index.html. In a project that uses imports, write "export" before "function scrollStack" and import it. In a component,
call destroy() on the returned object when it unmounts. No ancestor may have overflow: hidden, or the view will not stick.

${google.size ? `Included fonts: ${[...google.keys()].join(', ')}. They come from Google Fonts under the SIL Open Font License
(https://openfontlicense.org), which allows use on any website, including commercial ones.
` : ''}${names.length ? `Fonts not included: ${names.join(', ')}. They show only on devices that have them installed, and others fall back to
a plain sans-serif. For a public site, get a web licence and replace local(...) in index.html with url(...) to your font file.
` : ''}`;
  return zip([{ name: 'index.html', data: page }, { name: 'effect.js', data: effect }, { name: 'README.md', data: notes }, ...files]);
}

export const SPEED = 150; // px of scrolling per second in the video
const HOLD = 0.75; // seconds of stillness at each end
export const videoLength = distance => distance / SPEED + 2 * HOLD;

/**
 * Plays the effect in a hidden 16:9 view at a constant scroll speed and records it onto the canvas, in real time.
 * width: the preview's width, so the text keeps the proportions seen there. Resolves to a video Blob.
 */
export async function recordVideo({ persistent, segments, scroll }, { canvas, width, signal, onProgress }) {
  const type = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t));
  if (!type) throw new Error('This browser cannot record video. Try Chrome or Edge.');
  Object.assign(canvas, { width: 1920, height: 1080 });
  const scale = canvas.width / width, height = canvas.height / scale;
  const context = canvas.getContext('2d', { alpha: false });

  const view = document.createElement('div'), root = document.createElement('div');
  view.style.cssText = `position: fixed; left: -99999px; top: 0; width: ${width}px; height: ${height}px; overflow: auto; scrollbar-width: none`;
  root.style.setProperty('--view-height', `${height}px`);
  view.inert = true;
  view.append(root);
  document.body.append(view);
  // Copies, so the editor's own blocks are left alone.
  const effect = scrollStack(root, { ...scroll, persistent: { ...persistent }, segments: segments.map(s => ({ ...s })) });
  let recorder;
  try {
    const videos = [...root.querySelectorAll('video')];
    await Promise.all(videos.map(video => video.readyState >= 2 || new Promise(done => {
      for (const event of ['loadeddata', 'error']) video.addEventListener(event, done, { once: true });
      signal.addEventListener('abort', done, { once: true });
    })));
    await document.fonts.ready;
    signal.throwIfAborted();
    const pause = root.querySelector('.ss-pause');
    if (pause.textContent === 'Play video') pause.click(); // it starts paused for people who prefer reduced motion

    await Promise.allSettled(root.getAnimations({ subtree: true }).map(animation => animation.finished)); // open on a full picture, not a fade
    signal.throwIfAborted();
    const clips = [...root.querySelectorAll('.ss-clip')];
    const lines = effect.blocks.map(linesOf);
    const draw = () => {
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.fillStyle = '#000';
      context.fillRect(0, 0, width, height);
      clips.forEach(clip => drawClip(context, clip, width, height));
      effect.blocks.forEach((block, i) => drawBlock(context, block, lines[i], view.getBoundingClientRect()));
      context.globalAlpha = 1;
    };
    draw();
    recorder = new MediaRecorder(canvas.captureStream(60), { mimeType: type, videoBitsPerSecond: 16e6 });
    const chunks = [];
    recorder.addEventListener('dataavailable', e => chunks.push(e.data));
    const finished = new Promise((done, fail) => {
      recorder.addEventListener('stop', done);
      recorder.addEventListener('error', e => fail(e.error));
    });
    recorder.start();
    const total = videoLength(scroll.distance), began = performance.now();
    await new Promise((done, fail) => {
      signal.addEventListener('abort', () => fail(signal.reason), { once: true });
      requestAnimationFrame(function frame(now) {
        if (signal.aborted) return;
        const time = Math.max(0, now - began) / 1000;
        view.scrollTop = Math.min(scroll.distance, Math.max(0, time - HOLD) * SPEED);
        draw();
        onProgress(Math.min(1, time / total));
        if (time < total) requestAnimationFrame(frame); else done();
      });
    });
    recorder.stop();
    await finished;
    return new Blob(chunks, { type: type.split(';')[0] });
  } finally {
    if (recorder?.state === 'recording') recorder.stop();
    effect.destroy();
    view.remove();
  }
}

function drawClip(context, clip, width, height) {
  const alpha = +getComputedStyle(clip).opacity, video = clip.querySelector('video');
  if (!alpha) return;
  context.globalAlpha = alpha;
  context.fillStyle = '#111';
  context.fillRect(0, 0, width, height);
  if (video?.videoWidth) { // as object-fit: cover
    const fit = Math.max(width / video.videoWidth, height / video.videoHeight);
    const w = video.videoWidth * fit, h = video.videoHeight * fit;
    context.drawImage(video, (width - w) / 2, (height - h) / 2, w, h);
  }
  context.fillStyle = 'rgb(0 0 0 / .2)';
  context.fillRect(0, 0, width, height);
}

// The lines the browser broke a block's text into, placed relative to the block.
function linesOf(block) {
  const node = block.querySelector('.ss-label').firstChild, lines = [];
  if (!node) return lines;
  const box = block.getBoundingClientRect(), range = document.createRange();
  const baseline = block.querySelector('.ss-base i').getBoundingClientRect().bottom - box.top;
  let at = 0;
  for (const letter of node.data) {
    range.setStart(node, at);
    range.setEnd(node, at += letter.length);
    const rect = range.getClientRects()[0];
    if (!rect) continue;
    const line = lines.at(-1);
    if (!line || rect.top - line.top > rect.height / 2) lines.push({ text: letter, top: rect.top, left: rect.left });
    else { line.text += letter; line.left = Math.min(line.left, rect.left); }
  }
  return lines.map(({ text, top, left }) => ({ text: text.trimEnd(), x: left - box.left, y: baseline + top - lines[0].top }));
}

function drawBlock(context, block, lines, view) {
  if (block.hasAttribute('data-hidden')) return;
  const box = block.getBoundingClientRect(), x = box.left - view.left, y = box.top - view.top;
  const fill = getComputedStyle(block.querySelector('.ss-fill')), label = getComputedStyle(block.querySelector('.ss-label'));
  context.globalAlpha = +fill.opacity;
  context.fillStyle = fill.backgroundColor;
  context.fillRect(x, y, box.width, box.height);
  context.globalAlpha = +label.opacity;
  context.fillStyle = label.color;
  context.font = `${label.fontWeight} ${label.fontSize} ${label.fontFamily}`;
  context.fontStretch = block.style.fontStretch || 'normal';
  context.letterSpacing = label.letterSpacing === 'normal' ? '0px' : label.letterSpacing;
  for (const line of lines) context.fillText(line.text, x + line.x, y + line.y);
}
