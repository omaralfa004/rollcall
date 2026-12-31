// Google Fonts offered by the font picker. All are under the SIL Open Font License, so exports may include the files.
// Family -> its weights in hundreds. To add one, look up its weights on fonts.google.com.
export const GOOGLE_FONTS = {
  'Amiri': '47',
  'Anton': '4',
  'Aref Ruqaa': '47',
  'Archivo': '123456789',
  'Archivo Black': '4',
  'Barlow': '123456789',
  'Barlow Condensed': '123456789',
  'Bebas Neue': '4',
  'Bricolage Grotesque': '2345678',
  'Cairo': '23456789',
  'Cormorant Garamond': '34567',
  'DM Mono': '345',
  'DM Sans': '123456789',
  'DM Serif Display': '4',
  'EB Garamond': '45678',
  'Figtree': '3456789',
  'Fraunces': '123456789',
  'Hanken Grotesk': '123456789',
  'IBM Plex Mono': '1234567',
  'IBM Plex Sans': '1234567',
  'IBM Plex Sans Arabic': '1234567',
  'Instrument Sans': '4567',
  'Instrument Serif': '4',
  'Inter': '123456789',
  'Inter Tight': '123456789',
  'JetBrains Mono': '12345678',
  'Lato': '13479',
  'Libre Baskerville': '4567',
  'Libre Franklin': '123456789',
  'Lora': '4567',
  'Manrope': '2345678',
  'Merriweather': '3456789',
  'Montserrat': '123456789',
  'Newsreader': '2345678',
  'Noto Kufi Arabic': '123456789',
  'Noto Naskh Arabic': '4567',
  'Noto Nastaliq Urdu': '4567',
  'Noto Sans': '123456789',
  'Nunito': '23456789',
  'Open Sans': '345678',
  'Oswald': '234567',
  'Outfit': '123456789',
  'Playfair Display': '456789',
  'Plus Jakarta Sans': '2345678',
  'Poppins': '123456789',
  'Raleway': '123456789',
  'Roboto': '123456789',
  'Roboto Condensed': '123456789',
  'Rubik': '3456789',
  'Sora': '12345678',
  'Source Serif 4': '23456789',
  'Space Grotesk': '34567',
  'Space Mono': '47',
  'Syne': '45678',
  'Tajawal': '2345789',
  'Unbounded': '23456789',
  'Work Sans': '123456789',
};

const cache = new Map();
/** id: 'Inter:500'. Resolves to [{ url, range }]: one file per group of alphabets, with the characters it covers. */
export function googleFiles(id) {
  if (!cache.has(id)) {
    const [family, weight] = id.split(':');
    const files = fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}`)
      .then(response => { if (!response.ok) throw new Error(`Google Fonts has no ${id}`); return response.text(); })
      .then(css => [...css.matchAll(/url\((https:[^)]+)\)[^}]*?unicode-range: ([^;]+);/g)].map(([, url, range]) => ({ url, range })));
    cache.set(id, files);
    files.catch(() => cache.delete(id)); // so a dropped connection can be retried
  }
  return cache.get(id);
}
