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
const token = location.hash.slice(1);
const headers = { "X-CursorForge": token };
async function result(res: Response) {
  if (res.status === 403)
    throw Error("Abre la dirección completa que indica la terminal.");
  if (!res.ok) throw Error((await res.json()).error);
  return res;
}
export async function api(op: string, data: object = {}) {
  return result(
    await fetch("/api", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ op, ...data }),
    }),
  );
}
export async function load(op = "status", data: object = {}): Promise<Status> {
  return (await api(op, data)).json();
}
export async function upload(file: File, name: string): Promise<Status> {
  if (file.size > 32 * 1024 ** 2) throw Error("El paquete supera 32 MiB.");
  return (
    await result(
      await fetch("/import?name=" + encodeURIComponent(name), {
        method: "POST",
        headers,
        body: file,
      }),
    )
  ).json();
}
export async function archive(t: Theme) {
  const blob = await (await api("export", { id: t.id })).blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "CursorForge-" + t.name + ".tar.gz";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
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
export async function detail(id: string): Promise<Detail> {
  const { mapping, data }: { mapping: Record<string, number>; data: Raw[][] } =
    await (await api("detail", { id })).json();
  return Object.fromEntries(
    Object.entries(mapping).map(([k, i]) => [k, data[i].map(decode)]),
  );
}
export async function picture(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
export async function encode(changes: Detail) {
  return Object.fromEntries(
    await Promise.all(
      Object.entries(changes).map(async ([key, seq]) => [
        key,
        await Promise.all(
          seq.map(async ({ url, x, y, ms }) => {
            const ctx = sheet();
            ctx.drawImage(await picture(url), 0, 0);
            const raw = ctx.getImageData(0, 0, 64, 64).data;
            if (!raw.some((v, i) => i % 4 === 3 && v > 0))
              throw Error(
                "Hay un fotograma vacío en " +
                  roles[key] +
                  ". Dibuja o quítalo.",
              );
            return { x, y, ms, rgba: btoa(String.fromCharCode(...raw)) };
          }),
        ),
      ]),
    ),
  );
}
