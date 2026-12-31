// What every editor's Export button needs: packing fonts, recording a canvas, and the dialog around both.
import { googleFiles } from './google-fonts.js';

export async function read(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} could not be read`);
  return response;
}

const quoted = text => JSON.stringify(text).replaceAll('<', '\\3c ');

/**
 * styles: objects with the font, local and google values that deviceFonts() hands out.
 * faces: the @font-face rules. fonts: files for zip(). google and missing: names of the fonts that are and are not included.
 */
export async function packFonts(styles) {
  const fonts = [], google = new Map(styles.filter(s => s.google).map(s => [s.font, s.google]));
  let faces = [...new Map(styles.filter(s => s.local).map(s => [s.font, s.local]))].map(([font, local]) =>
    `  @font-face { font-family: ${quoted(font)}; src: ${local.map(name => `local(${quoted(name)})`).join(', ')}; font-weight: 1 1000; font-stretch: 50% 200% }\n`).join('');
  for (const [font, id] of google) {
    const parts = await googleFiles(id);
    const data = await Promise.all(parts.map(async ({ url }) => (await read(url)).blob()));
    parts.forEach(({ range }, i) => {
      const name = `fonts/${id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i + 1}.woff2`;
      fonts.push({ name, data: data[i] });
      faces += `  @font-face { font-family: ${quoted(font)}; src: url("${name}") format("woff2"); font-weight: 1 1000; unicode-range: ${range} }\n`;
    });
  }
  return { faces, fonts, google: [...google.keys()], missing: [...new Set(styles.filter(s => !s.google).map(s => s.font))] };
}

/** Records the canvas in real time while draw(seconds) paints it. Resolves to a video Blob. */
export async function record(canvas, { seconds, draw, signal, onProgress }) {
  const type = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t));
  if (!type) throw new Error('This browser cannot record video. Try Chrome or Edge.');
  draw(0);
  const recorder = new MediaRecorder(canvas.captureStream(60), { mimeType: type, videoBitsPerSecond: 16e6 }), chunks = [];
  recorder.addEventListener('dataavailable', e => chunks.push(e.data));
  const finished = new Promise((done, fail) => {
    recorder.addEventListener('stop', done);
    recorder.addEventListener('error', e => fail(e.error));
  });
  recorder.start();
  try {
    const began = performance.now();
    await new Promise((done, fail) => {
      signal.addEventListener('abort', () => fail(signal.reason), { once: true });
      requestAnimationFrame(function frame(now) {
        if (signal.aborted) return;
        const time = Math.max(0, now - began) / 1000;
        draw(time);
        onProgress(Math.min(1, time / seconds));
        if (time < seconds) requestAnimationFrame(frame); else done();
      });
    });
  } finally {
    if (recorder.state === 'recording') recorder.stop();
  }
  await finished;
  return new Blob(chunks, { type: type.split(';')[0] });
}

function save(blob, name) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000); // long enough for the download to start
}

/**
 * Opens an export dialog from a button.
 *   name: of the saved files, without the ending. codeNote: text. videoNote: a function returning text.
 *   makeCode() resolves to a zip Blob, and makeVideo({ canvas, signal, onProgress }) to a video Blob.
 */
export function exportDialog(button, { name, codeNote, videoNote, makeCode, makeVideo }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'exporter';
  dialog.setAttribute('aria-labelledby', 'exportTitle');
  dialog.innerHTML = `
    <h2 id="exportTitle">Export</h2>
    <div class="choices">
      <button type="button" class="code"><b>Code</b> <span></span></button>
      <button type="button" class="video"><b>Video</b> <span></span></button>
    </div>
    <div class="recording" hidden>
      <canvas></canvas>
      <progress max="1" value="0" aria-label="Recording"></progress>
      <p>Recording in real time. Keep this tab in front until it finishes.</p>
    </div>
    <p class="message" role="status"></p>
    <button type="button" class="close">Cancel</button>`;
  document.body.append(dialog);
  const $ = selector => dialog.querySelector(selector);
  $('.code span').textContent = codeNote;
  let recording; // stops the video being recorded

  function state(message = '', busy = false) {
    $('.message').textContent = message;
    $('.choices').hidden = busy;
    $('.close').textContent = busy ? 'Cancel' : 'Close';
  }
  button.addEventListener('click', () => {
    $('.video span').textContent = videoNote();
    state();
    dialog.showModal();
  });
  $('.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => recording?.abort());

  $('.code').addEventListener('click', async () => {
    state('Packing the files…', true);
    try {
      save(await makeCode(), `${name}.zip`);
      state(`Saved ${name}.zip to your downloads.`);
    } catch (error) {
      console.error(error);
      state('The files could not be packed. Check your connection, and that everything still shows, then try again.');
    }
  });

  $('.video').addEventListener('click', async () => {
    const stop = recording = new AbortController();
    const hidden = () => { if (document.hidden) stop.abort('hidden'); };
    document.addEventListener('visibilitychange', hidden);
    state('', true);
    $('.recording').hidden = false;
    try {
      const blob = await makeVideo({ canvas: $('canvas'), signal: stop.signal, onProgress: part => { $('progress').value = part; } });
      const file = `${name}.${blob.type === 'video/mp4' ? 'mp4' : 'webm'}`;
      save(blob, file);
      state(`Saved ${file} to your downloads.`);
    } catch (error) {
      if (!stop.signal.aborted) console.error(error);
      state(stop.signal.reason === 'hidden' ? 'Recording stopped because this tab was hidden. Keep it in front and try again.'
        : stop.signal.aborted ? '' : 'The video could not be recorded. Try Chrome or Edge.');
    } finally {
      document.removeEventListener('visibilitychange', hidden);
      $('.recording').hidden = true;
      recording = null;
    }
  });
}
