import { sheet, picture, type Frame } from "./api";
// Xcursor image chunks use little-endian integers and premultiplied BGRA.
type Bytes = Uint8Array<ArrayBuffer>;
export async function compile(seq: Frame[], sizes: number[]) {
  const images = await Promise.all(seq.map((f) => picture(f.url)));
  const count = seq.length * sizes.length,
    header = 16 + count * 12;
  const bytes = new Uint8Array(
    header + seq.length * sizes.reduce((n, s) => n + 36 + 4 * s * s, 0),
  );
  const view = new DataView(bytes.buffer);
  function write(offset: number, ...nums: number[]) {
    nums.forEach((n, i) => view.setUint32(offset + 4 * i, n, true));
  }
  write(0, 0x72756358, 16, 0x10000, count);
  let entry = 16,
    pos = header;
  const type = 0xfffd0002;
  for (const s of sizes) {
    const ctx = sheet(s);
    ctx.imageSmoothingQuality = "high";
    seq.forEach((f, j) => {
      ctx.clearRect(0, 0, s, s);
      ctx.drawImage(images[j], 0, 0, s, s);
      const xy = (v: number) => Math.floor(((v + 0.5) * s) / 64);
      write(entry, type, s, pos);
      entry += 12;
      write(
        pos,
        36,
        type,
        s,
        1,
        s,
        s,
        xy(f.x),
        xy(f.y),
        seq.length === 1 ? 0 : f.ms,
      );
      pos += 36;
      const d = ctx.getImageData(0, 0, s, s).data;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3];
        for (let c = 0; c < 3; c++)
          bytes[pos++] = Math.round((d[i + 2 - c] * a) / 255);
        bytes[pos++] = a;
      }
    });
  }
  return bytes;
}
// Fixed, internal ASCII paths. Store each unique cursor once, with relative aliases.
export async function archive(root: string, files: Map<string, Bytes>) {
  const parts: Bytes[] = [],
    enc = new TextEncoder();
  function entry(path: string, body: Bytes, link = "") {
    const h = new Uint8Array(512);
    function field(i: number, s: string) {
      h.set(enc.encode(s), i);
    }
    const oct = (n: number, len: number) =>
      n.toString(8).padStart(len - 1, "0") + "\0";
    const full = root + "/" + path;
    if (full.length >= 100 || link.length >= 100)
      throw Error("Nombre de cursor demasiado largo.");
    field(0, full);
    field(100, oct(420, 8));
    field(108, oct(0, 8));
    field(116, oct(0, 8));
    field(124, oct(body.length, 12));
    field(136, oct(0, 12));
    field(148, "        ");
    field(156, link ? "2" : "0");
    field(157, link);
    field(257, "ustar\0");
    field(263, "00");
    field(
      148,
      oct(
        h.reduce((sum, c) => sum + c, 0),
        7,
      ) + " ",
    );
    parts.push(h, body, new Uint8Array((512 - (body.length % 512)) % 512));
  }
  entry(
    "index.theme",
    enc.encode("[Icon Theme]\nName=" + root + "\nInherits=Adwaita\n"),
  );
  const seen = new Map<Bytes, string>();
  for (const [k, v] of files) {
    const target = seen.get(v);
    if (target) entry("cursors/" + k, new Uint8Array(0), target);
    else {
      entry("cursors/" + k, v);
      seen.set(v, k);
    }
  }
  parts.push(new Uint8Array(1024));
  const stream = new Blob(parts)
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  return new Response(stream, {
    headers: { "Content-Type": "application/gzip" },
  }).blob();
}
