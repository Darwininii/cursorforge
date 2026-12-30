import {
  decode,
  sheet,
  picture,
  type Raw,
  type Theme,
  type Frame,
  type Detail,
  type Status,
} from "./api";
import { archive as packTheme, compile } from "./xcursor";
type Catalog = {
  themes: Record<string, Record<string, string>>;
  assets: Record<string, string>;
  aliases: Record<string, string[]>;
  sizes: number[];
  labels: Record<string, string>;
};
type Project = { id: string; name: string; base: string; patch: Detail };
let data: Catalog;
const store = new Map<string, Project>();
const cache = new Map<string, Uint8Array<ArrayBuffer>>();
const memoryOnly = new Set<string>();
let db: IDBDatabase | undefined;

const ready = open();
async function open() {
  const r = await fetch("/pack.bin");
  if (!r.ok || !r.body) throw Error("No se pudo abrir el catálogo.");
  if (typeof DecompressionStream === "undefined")
    throw Error("Actualiza tu navegador para abrir el catálogo.");
  data = await new Response(
    r.body.pipeThrough(new DecompressionStream("gzip")),
  ).json();
  try {
    const projects = await new Promise<Project[]>((resolve, reject) => {
      const req = indexedDB.open("cursorforge-web", 1);
      req.onupgradeneeded = () =>
        req.result.createObjectStore("themes", { keyPath: "id" });
      req.onerror = req.onblocked = () => reject();
      req.onsuccess = () => {
        db = req.result;
        const all = db.transaction("themes").objectStore("themes").getAll();
        all.onsuccess = () => resolve(all.result);
        all.onerror = () => reject();
      };
    });
    for (const p of projects)
      if (Object.hasOwn(data.themes, p.base)) store.set(p.id, p);
  } catch {
    db = undefined;
  }
}
function persist(id: string, p?: Project) {
  return new Promise<void>((resolve, reject) => {
    if (!db) {
      reject();
      return;
    }
    const tx = db.transaction("themes", "readwrite"),
      obj = tx.objectStore("themes");
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject();
    if (p) obj.put(p);
    else obj.delete(id);
  });
}
function bytes(name: string) {
  if (!cache.has(name))
    cache.set(
      name,
      Uint8Array.from(atob(data.assets[name]), (v) => v.charCodeAt(0)),
    );
  return cache.get(name)!;
}
function frames(name: string, size = 64) {
  const arr = bytes(name),
    view = new DataView(arr.buffer),
    u = (offset: number) => view.getUint32(offset, true),
    list: Raw[] = [];
  for (let i = 0; i < u(12); i++) {
    const index = u(4) + 12 * i;
    if (u(index + 4) !== size) continue;
    const p = u(index + 8),
      w = u(p + 16),
      h = u(p + 20),
      start = p + u(p);
    list.push({
      w,
      h,
      x: u(p + 24),
      y: u(p + 28),
      ms: u(p + 32),
      raw: btoa(String.fromCharCode(...arr.slice(start, start + w * h * 4))),
    });
  }
  return list;
}
export async function detail(id: string): Promise<Detail> {
  await ready;
  const project = store.get(id),
    map = data.themes[project?.base || id];
  const result: Detail = {};
  for (const role of Object.keys(data.aliases))
    result[role] = project?.patch[role] ?? frames(map[role]).map(decode);
  return result;
}
export function thumbnail(t: Theme) {
  return store.get(t.id)?.patch.default?.[0].url || decode(t.icon).url;
}
export function transient(id: string) {
  return memoryOnly.has(id);
}
export async function load(
  op = "status",
  opts: {
    id?: string;
    name?: string;
    changes?: Detail;
    replace?: boolean;
  } = {},
): Promise<Status> {
  await ready;
  let chosen: string | null = null;
  const id = opts.id || "";
  if (op === "save") {
    const prev = store.get(id);
    if (opts.replace && !prev) throw Error("Guarda una copia del original.");
    const name = opts.replace ? prev?.name : opts.name?.trim();
    if (!name || name.length > 48 || !opts.changes)
      throw Error("Escribe un nombre de hasta 48 caracteres.");
    if (
      !opts.replace &&
      ([...store.values()].some(
        (p) => p.name.toLowerCase() === name.toLowerCase(),
      ) ||
        Object.keys(data.themes).some(
          (k) => (data.labels[k] || k).toLowerCase() === name.toLowerCase(),
        ))
    )
      throw Error("Ese nombre ya existe. Elige otro.");
    chosen = opts.replace
      ? id
      : "p" +
        Array.from(crypto.getRandomValues(new Uint8Array(8)), (v) =>
          v.toString(16).padStart(2, "0"),
        ).join("");
    const p = {
      name,
      id: chosen,
      base: prev?.base || id,
      patch: { ...prev?.patch, ...opts.changes },
    };
    for (const [k, seq] of Object.entries(opts.changes)) {
      for (const frame of seq) {
        const c = sheet();
        c.drawImage(await picture(frame.url), 0, 0);
        if (!c.getImageData(0, 0, 64, 64).data.some((v, i) => i % 4 === 3 && v))
          throw Error("Hay un fotograma vacío en " + k + ".");
        if (!Number.isInteger(frame.ms) || frame.ms < 20 || frame.ms > 5000)
          throw Error("Usa una duración entre 20 y 5000 ms.");
      }
    }
    try {
      await persist(chosen, p);
      memoryOnly.delete(chosen);
    } catch {
      if (opts.replace && !memoryOnly.has(chosen))
        throw Error(
          "No se pudo reemplazar el tema. El original se conserva. Comprueba el almacenamiento del navegador.",
        );
      memoryOnly.add(chosen);
    }
    store.set(chosen, p);
  } else if (op === "forget" && store.has(id)) {
    if (!memoryOnly.has(id)) await persist(id);
    store.delete(id);
    memoryOnly.delete(id);
  }
  const theme = (
    id: string,
    name: string,
    base: string,
    kind: string,
  ): Theme => ({
    id,
    name,
    kind,
    installed: false,
    update: false,
    active: false,
    icon: frames(data.themes[base].default, 32)[0],
  });
  const themes = Object.keys(data.themes).map((k) =>
    theme(k, data.labels[k] || k, k, "Kenney"),
  );
  for (const p of store.values())
    themes.push(
      theme(
        p.id,
        p.name,
        p.base,
        transient(p.id) ? "Solo esta sesión" : "En este navegador",
      ),
    );
  return {
    themes,
    chosen,
    desktop: "Web",
    current: null,
    sizes: data.sizes,
    restore: false,
    version: "Web · Beta 3",
  };
}
export async function archive(t: Theme) {
  const p = store.get(t.id),
    theme = data.themes[p?.base || t.id];
  const files = new Map(
    Object.entries(theme).map(([key, asset]) => [key, bytes(asset)]),
  );
  for (const [role, seq] of Object.entries(p?.patch || {})) {
    const value = await compile(seq, data.sizes);
    for (const alias of data.aliases[role]) files.set(alias, value);
  }
  const blob = await packTheme("CursorForge-" + t.id, files);
  const a = document.createElement("a");
  a.download =
    "CursorForge-" +
    t.name.replace(/[^a-zA-Z0-9_áéíóúñÁÉÍÓÚÑ.-]+/g, "-") +
    ".tar.gz";
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
