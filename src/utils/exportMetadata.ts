import { DesignDocument, ProjectAttributionEntry } from '../types/studio';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getDocumentAttributions(doc: DesignDocument): ProjectAttributionEntry[] {
  return Array.isArray(doc.attributions) ? doc.attributions : [];
}

export function formatAttributionsText(doc: DesignDocument): string {
  const attrs = getDocumentAttributions(doc);
  if (attrs.length === 0) return '';
  return attrs.map((a) => a.creditLine).join(' | ');
}

export function formatAuthorsText(doc: DesignDocument): string {
  const attrs = getDocumentAttributions(doc);
  if (attrs.length === 0) return 'LumaCanvas Studio';
  const unique = Array.from(new Set(attrs.map((a) => a.author).filter(Boolean)));
  return unique.join(', ');
}

export function buildXmpPacket(doc: DesignDocument): string {
  const title = escapeXml(doc.title || 'LumaCanvas Design');
  const creator = escapeXml(formatAuthorsText(doc));
  const attrs = getDocumentAttributions(doc);
  const rights =
    attrs.length > 0
      ? escapeXml(attrs.map((a) => `${a.creditLine} [${a.licenseUrl}]`).join(' ; '))
      : 'Created with LumaCanvas Studio';
  const desc =
    attrs.length > 0
      ? escapeXml(`Credits: ${formatAttributionsText(doc)}`)
      : 'Created with LumaCanvas Studio';

  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${title}</rdf:li></rdf:Alt></dc:title>
      <dc:creator><rdf:Seq><rdf:li>${creator}</rdf:li></rdf:Seq></dc:creator>
      <dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${rights}</rdf:li></rdf:Alt></dc:rights>
      <dc:description><rdf:Alt><rdf:li xml:lang="x-default">${desc}</rdf:li></rdf:Alt></dc:description>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

export function buildSvgMetadataXml(doc: DesignDocument): string {
  const title = escapeXml(doc.title || 'LumaCanvas Design');
  const attrs = getDocumentAttributions(doc);
  const creators = attrs.map((a) => `<dc:creator>${escapeXml(a.author)}</dc:creator>`).join('');
  const rights =
    attrs.length > 0
      ? `<dc:rights>${escapeXml(attrs.map((a) => a.creditLine).join(' ; '))}</dc:rights>`
      : '';
  const sources = attrs
    .map((a) => `<dc:source>${escapeXml(a.sourceUrl)}</dc:source>`)
    .join('');
  return `<metadata>
    <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/">
      <rdf:Description>
        <dc:title>${title}</dc:title>
        ${creators}
        ${rights}
        ${sources}
      </rdf:Description>
    </rdf:RDF>
  </metadata>`;
}

// IEEE 802.3 CRC32 for PNG chunks
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildPngTextChunk(keyword: string, value: string): Uint8Array {
  const cleanKey = keyword.replace(/[^\x20-\x7E]/g, '').slice(0, 79) || 'Comment';
  // Convert Unicode text to Latin-1 safe ASCII/escaped bytes for PNG tEXt spec
  const asciiVal = Array.from(value)
    .map((ch) => (ch.charCodeAt(0) <= 255 ? ch : '?'))
    .join('');
  const keyBytes = new TextEncoder().encode(cleanKey);
  const valBytes = new TextEncoder().encode(asciiVal);
  const dataLen = keyBytes.length + 1 + valBytes.length;

  const chunk = new Uint8Array(12 + dataLen);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, dataLen, false);
  chunk[4] = 0x74; // 't'
  chunk[5] = 0x45; // 'E'
  chunk[6] = 0x58; // 'X'
  chunk[7] = 0x74; // 't'
  chunk.set(keyBytes, 8);
  chunk[8 + keyBytes.length] = 0;
  chunk.set(valBytes, 9 + keyBytes.length);
  const crc = crc32(chunk.subarray(4, 8 + dataLen));
  view.setUint32(8 + dataLen, crc, false);
  return chunk;
}

export async function embedPngMetadata(blob: Blob, doc: DesignDocument): Promise<Blob> {
  const attrs = getDocumentAttributions(doc);
  if (attrs.length === 0) return blob;
  try {
    const src = new Uint8Array(await blob.arrayBuffer());
    // Verify PNG signature + IHDR chunk (8 + 25 = 33 bytes)
    if (src.length < 33 || src[0] !== 0x89 || src[1] !== 0x50 || src[2] !== 0x4e || src[3] !== 0x47) {
      return blob;
    }
    const ihdrLen = new DataView(src.buffer, src.byteOffset, src.byteLength).getUint32(8, false);
    const insertOffset = 8 + 12 + ihdrLen;
    if (insertOffset > src.length) return blob;

    const textChunks: Uint8Array[] = [
      buildPngTextChunk('Title', doc.title || 'LumaCanvas Design'),
      buildPngTextChunk('Author', formatAuthorsText(doc)),
      buildPngTextChunk('Copyright', formatAttributionsText(doc)),
      buildPngTextChunk('Description', `Attributions: ${formatAttributionsText(doc)}`),
    ];

    const extraBytes = textChunks.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(src.length + extraBytes);
    out.set(src.subarray(0, insertOffset), 0);
    let cursor = insertOffset;
    for (const c of textChunks) {
      out.set(c, cursor);
      cursor += c.length;
    }
    out.set(src.subarray(insertOffset), cursor);
    return new Blob([out], { type: 'image/png' });
  } catch {
    return blob;
  }
}

export async function embedJpegMetadata(blob: Blob, doc: DesignDocument): Promise<Blob> {
  const attrs = getDocumentAttributions(doc);
  if (attrs.length === 0) return blob;
  try {
    const src = new Uint8Array(await blob.arrayBuffer());
    if (src.length < 4 || src[0] !== 0xff || src[1] !== 0xd8) return blob;

    const encoder = new TextEncoder();
    const commentStr = `${doc.title || 'LumaCanvas Design'} | Credits: ${formatAttributionsText(doc)}`;
    const comPayload = encoder.encode(commentStr.slice(0, 60000));
    const comSeg = new Uint8Array(4 + comPayload.length);
    comSeg[0] = 0xff;
    comSeg[1] = 0xfe; // COM
    new DataView(comSeg.buffer).setUint16(2, comPayload.length + 2, false);
    comSeg.set(comPayload, 4);

    const xmpHeader = encoder.encode('http://ns.adobe.com/xap/1.0/\0');
    const xmpBody = encoder.encode(buildXmpPacket(doc));
    let app1Seg: Uint8Array = new Uint8Array(0);
    if (xmpHeader.length + xmpBody.length + 2 <= 65535) {
      app1Seg = new Uint8Array(4 + xmpHeader.length + xmpBody.length);
      app1Seg[0] = 0xff;
      app1Seg[1] = 0xe1; // APP1
      new DataView(app1Seg.buffer).setUint16(2, xmpHeader.length + xmpBody.length + 2, false);
      app1Seg.set(xmpHeader, 4);
      app1Seg.set(xmpBody, 4 + xmpHeader.length);
    }

    const out = new Uint8Array(src.length + comSeg.length + app1Seg.length);
    out.set(src.subarray(0, 2), 0);
    let cursor = 2;
    out.set(comSeg, cursor);
    cursor += comSeg.length;
    if (app1Seg.length > 0) {
      out.set(app1Seg, cursor);
      cursor += app1Seg.length;
    }
    out.set(src.subarray(2), cursor);
    return new Blob([out], { type: 'image/jpeg' });
  } catch {
    return blob;
  }
}

export async function embedWebpMetadata(blob: Blob, doc: DesignDocument): Promise<Blob> {
  const attrs = getDocumentAttributions(doc);
  if (attrs.length === 0) return blob;
  try {
    const src = new Uint8Array(await blob.arrayBuffer());
    // Must begin with RIFF....WEBP
    if (
      src.length < 16 ||
      src[0] !== 0x52 ||
      src[1] !== 0x49 ||
      src[2] !== 0x46 ||
      src[3] !== 0x46 ||
      src[8] !== 0x57 ||
      src[9] !== 0x45 ||
      src[10] !== 0x42 ||
      src[11] !== 0x50
    ) {
      return blob;
    }
    const xmpBytes = new TextEncoder().encode(buildXmpPacket(doc));
    const padByte = xmpBytes.length % 2 === 1 ? 1 : 0;
    const chunk = new Uint8Array(8 + xmpBytes.length + padByte);
    chunk[0] = 0x58; // 'X'
    chunk[1] = 0x4d; // 'M'
    chunk[2] = 0x50; // 'P'
    chunk[3] = 0x20; // ' '
    new DataView(chunk.buffer).setUint32(4, xmpBytes.length, true);
    chunk.set(xmpBytes, 8);

    const out = new Uint8Array(src.length + chunk.length);
    out.set(src, 0);
    out.set(chunk, src.length);
    // Update RIFF payload size (total - 8)
    new DataView(out.buffer).setUint32(4, out.length - 8, true);
    return new Blob([out], { type: 'image/webp' });
  } catch {
    return blob;
  }
}
