/**
 * Instagram exige l'index de la vidéo (« moov ») au début du fichier ; CapCut le met à la fin.
 * On le déplace sans toucher à l'image ni au son. Fichier inattendu : renvoyé tel quel.
 */
type Atom = { type: string; start: number; end: number; head: number };

function atoms(b: Buffer, from: number, to: number): Atom[] | null {
  const out: Atom[] = [];
  let o = from;
  while (o + 8 <= to) {
    let size = b.readUInt32BE(o);
    let head = 8;
    if (size === 1) {
      if (o + 16 > to) return null;
      size = Number(b.readBigUInt64BE(o + 8));
      head = 16;
    } else if (size === 0) size = to - o;
    if (size < head || o + size > to) return null;
    out.push({ type: b.toString("latin1", o + 4, o + 8), start: o, end: o + size, head });
    o += size;
  }
  return out;
}

/** Décale les adresses des images et du son. Renvoie false si une adresse ne tient plus. */
function shift(moov: Buffer, from: number, to: number, by: number): boolean {
  for (const a of atoms(moov, from, to) ?? []) {
    const body = a.start + a.head;
    if (["trak", "mdia", "minf", "stbl"].includes(a.type)) {
      if (!shift(moov, body, a.end, by)) return false;
    } else if (a.type === "stco" || a.type === "co64") {
      const wide = a.type === "co64";
      const n = moov.readUInt32BE(body + 4);
      if (body + 8 + n * (wide ? 8 : 4) > a.end) return false;
      for (let i = 0; i < n; i++) {
        const p = body + 8 + i * (wide ? 8 : 4);
        if (wide) moov.writeBigUInt64BE(moov.readBigUInt64BE(p) + BigInt(by), p);
        else {
          const v = moov.readUInt32BE(p) + by;
          if (v > 0xffffffff) return false;
          moov.writeUInt32BE(v, p);
        }
      }
    }
  }
  return true;
}

export function faststart(video: Buffer): Buffer {
  const top = atoms(video, 0, video.length);
  if (!top || top[0]?.type !== "ftyp" || top.some((a) => a.type === "moof")) return video;
  const moovs = top.filter((a) => a.type === "moov");
  const mdats = top.filter((a) => a.type === "mdat");
  const m = moovs[0];
  // rien à faire, ou disposition inhabituelle
  if (moovs.length !== 1 || !mdats.length || mdats.some((d) => d.start > m.start)) return video;
  const moov = Buffer.from(video.subarray(m.start, m.end));
  if (moov.includes("cmov", 0, "latin1") || !shift(moov, m.head, moov.length, moov.length)) return video;
  return Buffer.concat([video.subarray(0, top[0].end), moov, video.subarray(top[0].end, m.start), video.subarray(m.end)]);
}
