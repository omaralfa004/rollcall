// Scroll Stack: one line of text stays while a stack of others scrolls past it, each with its own background video.
// See README.md for usage. No dependencies.

const STEP = 230; // default px of scrolling per segment, as on area17.com

const CSS = `
.scroll-stack { position: relative; background: #000; color: #fff }
.scroll-stack .ss-view { position: sticky; top: 0; height: var(--view-height, 100lvh); overflow: clip; container-type: inline-size }
.scroll-stack .ss-clip { position: absolute; inset: 0; background: #111; opacity: 0; transition: opacity .5s linear }
.scroll-stack .ss-clip[data-shown] { opacity: 1 }
.scroll-stack .ss-clip video { display: block; width: 100%; height: 100%; object-fit: cover }
.scroll-stack .ss-clip::after { content: ""; position: absolute; inset: 0; background: rgb(0 0 0 / .2) }
.scroll-stack .ss-text { position: absolute; inset: 0; line-height: var(--leading) }
.scroll-stack :is(.ss-text, .ss-block) { font-size: calc(var(--pt) * 1pt) }
@container (max-width: 700px) {
  .scroll-stack :is(.ss-text, .ss-block) { font-size: min(calc(var(--pt) * 1pt), 6.5cqw) }
  .scroll-stack [data-view=bold] .ss-stack .ss-block { font-size: min(calc(var(--pt) * 1pt), 16cqw) }
}
.scroll-stack .ss-unit { --at: flex-start; position: absolute; inset: calc((var(--line) - 1) * 1lh) 16px auto; display: flex; justify-content: var(--at) }
.scroll-stack .ss-unit[data-align=center] { --at: center }
.scroll-stack .ss-unit[data-align=right] { --at: flex-end }
.scroll-stack .ss-stack { list-style: none; margin: 0; padding: 0; min-width: 0; transition: transform .15s cubic-bezier(.4, 0, .2, 1) }
.scroll-stack .ss-persistent { flex: none; height: max-content }
/* A block is exactly one line-height tall per line of text, so stacked blocks touch. */
.scroll-stack .ss-block { --state: 1; position: relative; width: fit-content; min-height: 1lh; margin: 0; padding: 0 calc(1em / 5.6); overflow-wrap: anywhere }
.scroll-stack :is(.ss-label, .ss-fill) { opacity: var(--state); transition: opacity .5s }
.scroll-stack .ss-label { position: relative }
.scroll-stack .ss-fill { position: absolute; inset: 0 }
.scroll-stack .ss-base { position: absolute; top: 0; left: 0; visibility: hidden }
.scroll-stack .ss-base i { display: inline-block }
.scroll-stack .ss-stack .ss-block { --state: .5 }
.scroll-stack .ss-stack [data-past="2"] { --state: .2 }
.scroll-stack .ss-stack [data-past="3"] { --state: .1 }
.scroll-stack .ss-stack [data-past="4"] { --state: 0 }
.scroll-stack .ss-stack [data-active] { --state: 1 }
/* Bold view: the segments share one place under the persistent text, and only the active one shows. */
.scroll-stack .ss-unit[data-view=bold] { flex-direction: column; justify-content: flex-start; align-items: var(--at) }
.scroll-stack [data-view=bold] .ss-persistent { max-width: 100% }
.scroll-stack [data-view=bold] .ss-stack { align-self: stretch; display: grid; place-items: start var(--at) }
.scroll-stack [data-view=bold] .ss-stack .ss-block { grid-area: 1 / 1; --state: 0; pointer-events: none }
.scroll-stack [data-view=bold] .ss-stack .ss-block[data-active] { --state: 1; pointer-events: auto }
.scroll-stack [data-view=bold] :is(.ss-label, .ss-fill) { transition-duration: .25s }
.scroll-stack .ss-block[data-hidden] :is(.ss-label, .ss-fill) { visibility: hidden }
.scroll-stack .ss-pause { position: absolute; right: 12px; bottom: 12px; height: 36px; padding: 0 12px; border: 0; border-radius: 6px; background: rgb(0 0 0 / .5); color: #fff; font: 14px/1 system-ui, sans-serif; cursor: pointer }
@media (prefers-reduced-motion: reduce) { .scroll-stack * { transition: none !important } }
`;

/**
 * @param {HTMLElement} root  An empty element. It becomes as tall as the scroll needs, so no ancestor may clip overflow
 *   except the one that scrolls. Set --view-height on it if the scroller is not the page.
 * @param {object} config  The whole scroll:
 *   view: 'stack' or 'bold'. align: 'left', 'right' or, in bold view, 'center'.
 *   distance: px of scrolling, shared equally by the segments. lineHeight: a multiple of each block's size.
 *   line: which line of the grid (the persistent text's size x lineHeight) the persistent text sits on, from 1.
 *   persistent: a block. segments: blocks, in scroll order, each with an optional video URL.
 *   onActive(index): called when another segment takes over.
 * A block is { text, hidden, font, weight, stretch, size, tracking, color, opacity, fill, fillOpacity }.
 *   size: points. tracking: space between letters, as a fraction of the size. fill: a colour or 'none'. Opacities: 0 to 1.
 *   Any style a block leaves out is read from the config itself, so a shared style is written once.
 */
export function scrollStack(root, config) {
  let settings = {
    view: 'stack', align: 'left', lineHeight: 1.1, line: 1, distance: STEP * config.segments.length,
    weight: 500, stretch: 'normal', size: 41, tracking: -0.015, color: '#fff', opacity: 1, fill: 'none', fillOpacity: 1, ...config,
  };
  const make = (tag, name, parent) => {
    const el = document.createElement(tag);
    el.className = name;
    parent?.append(el);
    return el;
  };

  function makeBlock(tag, name, parent) {
    const block = make(tag, name, parent);
    make('div', 'ss-fill', block);
    make('i', '', make('div', 'ss-base', block)); // sits on the first baseline, so blocks of any size can line up
    make('span', 'ss-label', block);
    return block;
  }

  if (!document.getElementById('scroll-stack-css')) {
    const style = document.createElement('style');
    style.id = 'scroll-stack-css';
    style.textContent = CSS;
    document.head.prepend(style);
  }
  root.classList.add('scroll-stack');
  const view = make('div', 'ss-view', root);
  const clips = make('div', 'ss-clips', view);
  const text = make('div', 'ss-text', view);
  const unit = make('div', 'ss-unit', text);
  const persistent = makeBlock('p', 'ss-block ss-persistent', unit);
  const stack = make('ul', 'ss-stack', unit);
  const pause = make('button', 'ss-pause', view);
  pause.type = 'button';

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const parts = new Map(); // segment object -> its elements, so an update keeps what did not change
  let active = null, told = 0, paused = reduced;

  const faded = (color, opacity) => `color-mix(in srgb, ${color} ${opacity * 100}%, transparent)`;

  function dressBlock(block, item) {
    const get = key => item[key] ?? settings[key];
    const label = block.querySelector('.ss-label');
    if (label.textContent !== item.text) label.textContent = item.text; // leaves the caret alone while someone types
    block.toggleAttribute('data-hidden', !!item.hidden);
    block.style.fontFamily = `${JSON.stringify(get('font'))}, sans-serif`;
    block.style.fontWeight = get('weight');
    block.style.fontStretch = get('stretch');
    block.style.setProperty('--pt', get('size'));
    block.style.letterSpacing = `${get('tracking')}em`;
    label.style.color = faded(get('color'), get('opacity'));
    block.querySelector('.ss-fill').style.background = get('fill') === 'none' ? 'none' : faded(get('fill'), get('fillOpacity'));
  }

  function update(changes = {}) {
    settings = { ...settings, ...changes };
    const { segments } = settings;
    root.style.height = `calc(var(--view-height, 100lvh) + ${segments.length ? settings.distance : 0}px)`;
    text.style.setProperty('--pt', settings.persistent.size ?? settings.size); // the grid follows the persistent text
    text.style.setProperty('--leading', settings.lineHeight);
    const bold = settings.view === 'bold';
    const align = settings.align === 'center' && !bold ? 'left' : settings.align;
    Object.assign(unit.dataset, { view: settings.view, align });
    unit.style.textAlign = bold ? align : '';
    dressBlock(persistent, settings.persistent);

    for (const [segment, part] of parts) {
      if (!segments.includes(segment)) { part.block.remove(); part.clip.remove(); parts.delete(segment); }
    }
    segments.forEach((segment, i) => {
      if (!parts.has(segment)) {
        const block = makeBlock('li', 'ss-block');
        parts.set(segment, { block, clip: make('div', 'ss-clip') });
      }
      const part = parts.get(segment);
      if (stack.children[i] !== part.block) stack.insertBefore(part.block, stack.children[i] ?? null);
      if (clips.children[i] !== part.clip) clips.insertBefore(part.clip, clips.children[i] ?? null);
      dressBlock(part.block, segment);
      if (part.source !== segment.video) {
        part.source = segment.video;
        part.clip.replaceChildren();
        if (segment.video) {
          const video = make('video', '', part.clip);
          Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto', src: segment.video });
        }
      }
    });
    active = null; // redraw every state below
    layout();
  }

  const travelled = () => view.getBoundingClientRect().top - root.getBoundingClientRect().top;
  const step = () => settings.distance / settings.segments.length;
  const maxLine = () => Math.max(1, Math.floor(view.clientHeight / parseFloat(getComputedStyle(text).lineHeight)));

  function layout() {
    text.style.setProperty('--line', Math.min(settings.line, maxLine()));
    onScroll();
    place();
  }

  // Slide the stack so the active block shares the persistent text's baseline.
  function place() {
    const block = parts.get(settings.segments[active])?.block;
    const baseline = el => el.querySelector('.ss-base i').offsetTop;
    const by = block && settings.view !== 'bold' ? baseline(persistent) - block.offsetTop - baseline(block) : 0;
    stack.style.transform = `translateY(${by}px)`;
  }

  function onScroll() {
    const last = settings.segments.length - 1;
    const next = Math.min(last, Math.max(0, Math.floor(travelled() / step())));
    if (next === active) return;
    active = next;
    settings.segments.forEach((segment, i) => {
      const { block, clip } = parts.get(segment);
      block.toggleAttribute('data-active', i === active);
      // Blocks already passed fade with distance.
      if (active - i > 1) block.dataset.past = Math.min(4, active - i); else delete block.dataset.past;
      // Earlier clips stay beneath, so the new one fades in over them rather than over black.
      clip.toggleAttribute('data-shown', i <= active);
    });
    place();
    play();
    if (active !== told) settings.onActive?.(told = active);
  }

  function play() {
    settings.segments.forEach((segment, i) => {
      const video = parts.get(segment).clip.firstChild;
      if (i === active && !paused) video?.play().catch(() => {}); // the browser may refuse, e.g. in low-power mode
      else video?.pause();
    });
    pause.textContent = paused ? 'Play video' : 'Pause video';
    pause.hidden = !settings.segments[active]?.video;
  }
  pause.addEventListener('click', () => { paused = !paused; play(); });

  /** Jump to a segment's part of the sequence. The slide and the fade supply the motion. */
  function goTo(index) {
    let scroller = root.parentElement;
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    (scroller ?? document.scrollingElement).scrollBy({ top: index * step() + 1 - travelled(), behavior: 'instant' });
    onScroll(); // the scroll event comes a frame late
  }

  addEventListener('scroll', onScroll, { capture: true, passive: true }); // capture hears every scroller, not only the page
  const observer = new ResizeObserver(layout);
  observer.observe(view);
  observer.observe(stack);
  document.fonts.addEventListener('loadingdone', layout); // a late web font moves the baselines
  update();

  return {
    /** Change any setting. Pass the same segment objects back to keep their videos playing. */
    update,
    goTo,
    /** Index of the segment on show, or -1 if there are none. */
    get active() { return active; },
    /** The last grid line that fits the view. */
    get maxLine() { return maxLine(); },
    /** The text blocks on screen: the persistent one, then the segments in order. */
    get blocks() { return [persistent, ...settings.segments.map(s => parts.get(s).block)]; },
    destroy() {
      removeEventListener('scroll', onScroll, { capture: true });
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', layout);
      root.replaceChildren();
      root.classList.remove('scroll-stack');
      root.style.height = '';
    },
  };
}
