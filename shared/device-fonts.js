// Fills a searchable Font and a Weight <select> with Google Fonts and, once allowed, the fonts installed on this device
// (Chrome and Edge on a computer).
import { GOOGLE_FONTS, googleFiles } from './google-fonts.js';
import { searchable } from './search-select.js';

// Fonts only describe a face by its style name, so read weight and width from that.
const WEIGHTS = [[/ultra ?light/i, 50], [/thin|hairline/i, 100], [/extra ?light/i, 200], [/light/i, 300], [/medium/i, 500],
  [/semi ?bold|demi/i, 600], [/(extra|ultra) ?bold|heavy/i, 800], [/black/i, 900], [/bold/i, 700]];
const WIDTHS = [[/compressed|ultra ?condensed/i, 'ultra-condensed'], [/extra ?condensed/i, 'extra-condensed'],
  [/semi ?condensed/i, 'semi-condensed'], [/condensed|narrow/i, 'condensed'], [/expanded|extended|wide/i, 'expanded']];
const weightOf = style => WEIGHTS.find(([name]) => name.test(style))?.[1] ?? 400;
const stretchOf = style => WIDTHS.find(([name]) => name.test(style))?.[1] ?? 'normal';
// Normal width first, then lightest to heaviest, upright before italic.
const rank = style => (WIDTHS.findIndex(([name]) => name.test(style)) + 1) * 1000
  + weightOf(style) + (/italic|oblique/i.test(style) ? 1 : 0);

const STYLES = { 1: 'Thin', 2: 'ExtraLight', 3: 'Light', 4: 'Regular', 5: 'Medium', 6: 'SemiBold', 7: 'Bold', 8: 'ExtraBold', 9: 'Black' };
const googleFamilies = () => Object.entries(GOOGLE_FONTS).map(([family, weights]) =>
  [family, [...weights].map(weight => ({ family, style: STYLES[weight], google: `${family}:${weight}00` }))]);

/**
 * onPick receives ({ family, face, font, weight, stretch, local, google }, changed) when device fonts load or a select changes.
 *   font: a font-family name that is loaded and ready to use. changed: 'load', 'family' or 'face'.
 *   local: for a device font, the names to put in a CSS local() source, for pages outside this one.
 *   google: for a Google font, its id for googleFiles().
 * onProblem receives a message for the user.
 * Returns pick(family, face), which resolves to the same object or null, and show(family, face), which sets the selects.
 */
export function deviceFonts({ sync: button, family, face: faceSelect, onPick, onProblem: report }) {
  const families = new Map(googleFamilies()); // family name -> its faces, lightest first
  const loading = new Map(); // font name -> its promise
  const showFamily = searchable(family, () => button.hidden ? 'No fonts match.' : 'No fonts match. Load my fonts to search this device too.');
  const distance = (a, b) => Math.abs(rank(a) - rank(b));

  const option = (name, chosen) => new Option(name, name, false, name === chosen);
  function fillFamilies(chosen) {
    const names = [...families.keys()].sort((a, b) => a.localeCompare(b));
    // A device font chosen earlier stays listed before the device's fonts are loaded.
    const device = names.filter(name => !(name in GOOGLE_FONTS));
    if (!families.has(chosen)) device.unshift(chosen);
    const group = (label, list) => {
      const el = Object.assign(document.createElement('optgroup'), { label });
      el.append(...list.map(name => option(name, chosen)));
      return el;
    };
    family.replaceChildren(group('Google Fonts', names.filter(name => name in GOOGLE_FONTS)),
      ...device.length ? [group('On this device', device)] : []);
    showFamily();
  }

  async function load(name, face) {
    // The weight and stretch ranges let variable fonts take the values below; others ignore them.
    const wide = { weight: '1 1000', stretch: '50% 200%' };
    const fonts = face.google
      ? (await googleFiles(face.google)).map(({ url, range }) => new FontFace(name, `url(${url})`, { ...wide, unicodeRange: range }))
      : [new FontFace(name, `local(${JSON.stringify(face.postscriptName)}), local(${JSON.stringify(face.fullName)})`, wide)];
    for (const font of await Promise.all(fonts.map(font => font.load()))) document.fonts.add(font);
  }

  async function pick(familyName, style) {
    const faces = families.get(familyName);
    if (!faces) return null;
    // Families name their weights differently, so settle for the closest one.
    const face = faces.find(f => f.style === style)
      ?? faces.reduce((best, f) => distance(f.style, style) < distance(best.style, style) ? f : best);
    // One name per face pins the exact weight, including ones CSS cannot tell apart (e.g. Condensed Black).
    // It always includes the style, or "Helvetica Neue" Regular would replace the whole system family.
    const name = `${face.family} ${face.style}`;
    if (!loading.has(name)) loading.set(name, load(name, face));
    try {
      await loading.get(name);
    } catch {
      loading.delete(name);
      report(face.google ? `${name} could not be downloaded from Google Fonts. Check your connection, then pick it again.`
        : `${name} could not be loaded by the browser. Try another weight or font.`);
      return null;
    }
    return { family: face.family, face: face.style, font: name, weight: weightOf(face.style), stretch: stretchOf(face.style),
      local: face.google ? undefined : [face.postscriptName, face.fullName], google: face.google };
  }

  function show(familyName, style) {
    if ([...family.options].some(o => o.value === familyName)) family.value = familyName; else fillFamilies(familyName);
    showFamily();
    faceSelect.replaceChildren(...(families.get(familyName)?.map(f => f.style) ?? [style]).map(name => option(name, style)));
  }

  async function choose(changed) {
    const wanted = family.value, style = faceSelect.value;
    const font = await pick(wanted, style);
    if (!font || family.value !== wanted || faceSelect.value !== style) return; // changed while loading
    show(font.family, font.face);
    onPick(font, changed);
  }

  async function loadDevice(quiet) {
    const onProblem = quiet === true ? () => {} : report;
    if (!window.queryLocalFonts) {
      onProblem('This browser cannot list device fonts. Use a Google font, or open this page in Chrome or Edge on a computer.');
      return;
    }
    let fonts = [];
    try { fonts = await queryLocalFonts(); } catch (error) { console.warn(error); }
    if (!fonts.length) {
      onProblem('The browser did not share your fonts. Open this page in Chrome or Edge and allow Fonts when asked. If you blocked it before, change it in the site settings.');
      return;
    }
    const found = new Map();
    // Where both have a family, the Google one stays, because exports can include it.
    for (const f of fonts) if (!(f.family in GOOGLE_FONTS)) found.set(f.family, [...found.get(f.family) ?? [], f]);
    for (const [name, faces] of found) families.set(name, faces.sort((a, b) => rank(a.style) - rank(b.style)));
    fillFamilies(family.value);
    button.hidden = true;
    await choose('load');
  }
  button.addEventListener('click', loadDevice);
  family.addEventListener('change', () => choose('family'));
  faceSelect.addEventListener('change', () => choose('face'));
  show(family.value, faceSelect.value);
  fillFamilies(family.value);
  // Once allowed, load the device's fonts without asking again.
  navigator.permissions?.query({ name: 'local-fonts' }).then(p => p.state === 'granted' && loadDevice(true), () => {});
  return { pick, show };
}
