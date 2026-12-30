// Packs files into an uncompressed zip. Videos are already compressed, so deflating would gain nothing.
// shortcut: no zip64, so the total must stay under 4 GB; use a zip library beyond that.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(bytes) {
  let crc = ~0;
  for (const byte of bytes) crc = TABLE[(crc ^ byte) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}

/** files: [{ name, data }], where data is a string or a Blob. Resolves to a zip Blob. */
export async function zip(files) {
  const body = [], index = [];
  let offset = 0, indexSize = 0;
  const now = new Date();
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
  const date = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
  for (const { name, data } of files) {
    const bytes = new Uint8Array(await new Blob([data]).arrayBuffer());
    const path = new TextEncoder().encode(name);
    // Both headers share these fields: version, UTF-8 names, no compression, time, date, checksum, sizes, name length.
    const common = new DataView(new ArrayBuffer(26));
    [20, 0x800, 0, time, date].forEach((value, i) => common.setUint16(i * 2, value, true));
    [crc32(bytes), bytes.length, bytes.length].forEach((value, i) => common.setUint32(10 + i * 4, value, true));
    common.setUint16(22, path.length, true);
    const place = new DataView(new ArrayBuffer(14));
    place.setUint32(10, offset, true);
    body.push(new Uint8Array([0x50, 0x4B, 3, 4]), common, path, bytes);
    index.push(new Uint8Array([0x50, 0x4B, 1, 2, 20, 0]), common, place, path);
    offset += 30 + path.length + bytes.length;
    indexSize += 46 + path.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054B50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, indexSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...body, ...index, end], { type: 'application/zip' });
}
