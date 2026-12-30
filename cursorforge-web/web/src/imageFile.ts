import { picture, sheet } from "./api";

export const types =
  ".svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp";
const invalid = "Usa un SVG estático, PNG, JPEG o WebP válido de hasta 4 MiB.";
const limit = 2048;

// Parse the SVG offline, then rasterize as an image. Never attach untrusted markup to the page.
function vector(source: string) {
  if (/<!ENTITY|<\?xml-stylesheet|<!DOCTYPE[^>]*\[/i.test(source))
    throw Error("El SVG contiene referencias externas no admitidas.");
  const doc = new DOMParser().parseFromString(source, "image/svg+xml");
  const root = doc.documentElement;
  if (
    root.localName !== "svg" ||
    root.namespaceURI !== "http://www.w3.org/2000/svg" ||
    doc.querySelector("parsererror")
  )
    throw Error(invalid);
  const elements = doc.querySelectorAll("*");
  if (elements.length > 8000) throw Error("Simplifica el SVG antes de usarlo.");
  for (const node of elements) {
    if (
      /^(script|foreignObject|image|feImage|animate.*|set|iframe|audio|video|a)$/i.test(
        node.localName,
      )
    )
      throw Error("El SVG debe ser estático y autónomo.");
    for (const a of Array.from(node.attributes)) {
      if (
        /^on/i.test(a.localName) ||
        (a.localName === "href" && !/^#[\w.:-]+$/.test(a.value))
      )
        throw Error("El SVG contiene enlaces o eventos no admitidos.");
    }
  }
  if (
    /@import|url\(\s*(?!['"]?#)[^)]/i.test(source.replace(/url\(\s+/gi, "url("))
  )
    throw Error("El SVG no debe cargar recursos externos.");
  // Preserve the intrinsic proportions, even for Kenney's 32-unit art without a viewBox.
  const view = root
    .getAttribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  let width = Number(view?.[2]),
    height = Number(view?.[3]);
  if (!view) {
    width = parseFloat(root.getAttribute("width") || "");
    height = parseFloat(root.getAttribute("height") || "");
    root.setAttribute("viewBox", "0 0 " + width + " " + height);
  }
  if (
    (view && (view.length !== 4 || !view.every(Number.isFinite))) ||
    !(width > 0 && height > 0 && Number.isFinite(width + height))
  )
    throw Error("El SVG necesita dimensiones o un viewBox válido.");
  const scale = 512 / Math.max(width, height);
  root.setAttribute("width", String(Math.max(1, Math.round(width * scale))));
  root.setAttribute("height", String(Math.max(1, Math.round(height * scale))));
  return new Blob([new XMLSerializer().serializeToString(root)], {
    type: "image/svg+xml",
  });
}

export async function imageFile(file: File) {
  if (!file.size || file.size > 4194304) throw Error(invalid);
  const h = new Uint8Array(await file.slice(0, 24).arrayBuffer());
  const png = h[0] === 137 && h[1] === 80 && h[2] === 78 && h[3] === 71;
  const jpeg = h[0] === 255 && h[1] === 216 && h[2] === 255;
  const webp =
    String.fromCharCode(...h.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...h.slice(8, 12)) === "WEBP";
  let blob: Blob;
  if (png || jpeg || webp) {
    if (
      png &&
      h.length === 24 &&
      (new DataView(h.buffer).getUint32(16) > limit ||
        new DataView(h.buffer).getUint32(20) > limit)
    )
      throw Error("El tamaño máximo de mapa de bits es 2048 × 2048.");
    blob = new Blob([file], {
      type: png ? "image/png" : jpeg ? "image/jpeg" : "image/webp",
    });
  } else if (/\.svg$/i.test(file.name) || file.type === "image/svg+xml")
    blob = vector(await file.text());
  else throw Error(invalid);
  const url = URL.createObjectURL(blob);
  try {
    const im = await picture(url).catch(() => {
      throw Error(invalid);
    });
    if (!im.width || !im.height || Math.max(im.width, im.height) > limit)
      throw Error("El tamaño máximo de mapa de bits es 2048 × 2048.");
    const ctx = sheet(),
      scale = 64 / Math.max(im.width, im.height);
    const w = Math.max(1, Math.round(im.width * scale)),
      h = Math.max(1, Math.round(im.height * scale));
    ctx.imageSmoothingEnabled = scale < 1;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(im, Math.floor((64 - w) / 2), Math.floor((64 - h) / 2), w, h);
    if (
      !ctx.getImageData(0, 0, 64, 64).data.some((v, i) => i % 4 === 3 && v > 0)
    )
      throw Error("La imagen está vacía o es totalmente transparente.");
    return ctx.canvas.toDataURL();
  } finally {
    URL.revokeObjectURL(url);
  }
}
