// Build from the 32-unit CC0 source with sharp 0.34+ from the project root.
const sharp = require("sharp"),
  fs = require("fs"),
  path = require("path");
const sizes = [16, 20, 22, 24, 28, 32, 36, 40, 48, 56, 64];
const hot = {
  tool_bow: [5, 5],
  tool_pickaxe: [2, 24],
  cursor_cogs: [4, 3],
  cursor_exclamation: [7, 2],
};
const sources = {
  arco: "tool_bow",
  pico: "tool_pickaxe",
  interrogacion: "mark_question",
  config: "cursor_cogs",
  alerta: "cursor_exclamation",
  arriba: "tracking_horizontal_up",
  abajo: "tracking_horizontal_down",
  der: "tracking_vertical_right",
  izq: "tracking_vertical_left",
  dobleh: "tracking_vertical",
  doblev: "tracking_horizontal",
};
const ints = (...a) => {
  let b = Buffer.alloc(a.length * 4);
  a.forEach((v, i) => b.writeUInt32LE(v, i * 4));
  return b;
};
const mem = new Map();
async function cursor(sprite) {
  if (mem.has(sprite)) return mem.get(sprite);
  const [x, y] = hot[sprite] || [16, 16],
    type = 0xfffd0002;
  const data = [],
    toc = [];
  const hdr = Buffer.concat([
    Buffer.from("Xcur"),
    ints(16, 0x10000, sizes.length),
  ]);
  let pos = 16 + sizes.length * 12;
  const svg = fs.readFileSync(
    path.join("assets/vectors", sprite + ".svg"),
    "utf8",
  );
  if (/<(?:image|script|foreignObject)|(?:href|src)\s*=\s*["'](?!#)/i.test(svg))
    throw Error(sprite);
  for (const s of sizes) {
    const { data: pix, info } = await sharp(Buffer.from(svg), {
      density: 9 * s,
    })
      .resize(s, s, { kernel: "lanczos3" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (info.channels !== 4 || info.width !== s || info.height !== s)
      throw Error(sprite);
    const xy = (n) => Math.floor((n * s) / 32);
    let hx = xy(x),
      hy = xy(y);
    const alpha = (a, b) => pix[4 * (b * s + a) + 3];
    if (hot[sprite] && alpha(hx, hy) < 150) {
      const choices = [];
      for (let j = Math.max(0, hy - 1); j <= Math.min(s - 1, hy + 1); j++)
        for (let i = Math.max(0, hx - 1); i <= Math.min(s - 1, hx + 1); i++)
          if (alpha(i, j) >= 150)
            choices.push([
              i,
              j,
              (i + 0.5 - (x * s) / 32) ** 2 +
                (j + 0.5 - (y * s) / 32) ** 2 -
                0.003 * alpha(i, j),
            ]);
      if (choices.length) [hx, hy] = choices.sort((a, b) => a[2] - b[2])[0];
    }
    const h = ints(36, type, s, 1, s, s, hx, hy, 0);
    for (let i = 0; i < pix.length; i += 4) {
      const r = pix[i],
        g = pix[i + 1],
        b = pix[i + 2],
        a = pix[i + 3];
      pix[i] = Math.round((b * a) / 255);
      pix[i + 1] = Math.round((g * a) / 255);
      pix[i + 2] = Math.round((r * a) / 255);
    }
    toc.push(ints(type, s, pos));
    data.push(h, pix);
    pos += h.length + pix.length;
  }
  const buffer = Buffer.concat([hdr, ...toc, ...data]);
  mem.set(sprite, buffer);
  return buffer;
}
async function build() {
  for (const [id, sprite] of Object.entries(sources))
    fs.writeFileSync("assets/xcursors/" + id, await cursor(sprite));
}
build().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
