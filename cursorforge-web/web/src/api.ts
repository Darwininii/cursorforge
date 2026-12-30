export type Raw = {
  w: number;
  h: number;
  x: number;
  y: number;
  ms: number;
  raw: string;
};
export type Frame = { url: string; x: number; y: number; ms: number };
export type Theme = {
  id: string;
  name: string;
  kind: string;
  installed: boolean;
  update: boolean;
  active: boolean;
  icon: Raw;
};
export type Status = {
  themes: Theme[];
  current: [string, number] | null;
  restore: boolean;
  desktop: string;
  sizes: number[];
  chosen: string | null;
  version: string;
};
export type Detail = Record<string, Frame[]>;
export const roles: Record<string, string> = {
  default: "Puntero",
  pointer: "Enlace",
  grab: "Agarrar",
  grabbing: "Arrastrar",
  wait: "Cargando",
  progress: "Progreso",
  help: "Ayuda",
  text: "Texto",
  "vertical-text": "Texto vertical",
  copy: "Copiar",
  alias: "Atajo",
  "not-allowed": "Prohibido",
  fleur: "Mover",
  size_hor: "Horizontal",
  size_ver: "Vertical",
  "ne-resize": "Diagonal ↗︎",
  "nw-resize": "Diagonal ↘︎",
  "context-menu": "Menú",
  "w-resize": "Izquierda",
  "e-resize": "Derecha",
  "n-resize": "Arriba",
  "s-resize": "Abajo",
  "col-resize": "Columnas",
  "row-resize": "Filas",
  crosshair: "Precisión",
  cell: "Celda",
  "zoom-in": "Acercar",
  "zoom-out": "Alejar",
  "no-drop": "No soltar",
  "all-scroll": "Desplazar",
  "pointer-help": "Consulta",
  settings: "Ajustes",
  warning: "Alerta",
  "text-alt": "Texto II",
  "vertical-text-alt": "Vertical II",
  pencil: "Lápiz",
  "vertical-bar": "Barra vertical",
  "horizontal-bar": "Barra horizontal",
  "color-picker": "Color",
  X_cursor: "Cerrar",
  center_ptr: "Norte",
  "down-arrow": "Sur",
  "left-arrow": "Oeste",
  "right-arrow": "Este",
  right_ptr: "Alternativo",
};
export function sheet(n = 64) {
  const el = document.createElement("canvas");
  el.width = el.height = n;
  return el.getContext("2d", { willReadFrequently: true })!;
}
const cache = new WeakMap<Raw, Frame>();
export function decode(f: Raw): Frame {
  const known = cache.get(f);
  if (known) return known;
  const src = sheet();
  src.canvas.width = f.w;
  src.canvas.height = f.h;
  const b = atob(f.raw),
    pixels = src.createImageData(f.w, f.h),
    p = pixels.data;
  for (let i = 0; i < b.length; i += 4) {
    const a = b.charCodeAt(i + 3);
    p[i + 3] = a;
    if (a)
      for (let j = 0; j < 3; j++)
        p[i + j] = (b.charCodeAt(i + 2 - j) * 255) / a;
  }
  src.putImageData(pixels, 0, 0);
  const dst = sheet();
  const scale = 64 / Math.max(f.w, f.h);
  dst.drawImage(src.canvas, 0, 0, f.w * scale, f.h * scale);
  const frame = {
    url: dst.canvas.toDataURL(),
    x: Math.floor((f.x + 0.5) * scale),
    y: Math.floor((f.y + 0.5) * scale),
    ms: Math.min(5000, Math.max(20, f.ms || 120)),
  };
  cache.set(f, frame);
  return frame;
}
export async function picture(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
