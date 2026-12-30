import { useState, useEffect } from "react";
import { IoColorPaletteOutline } from "react-icons/io5";
import { ArrowRight, Check } from "lucide-react";
import { sheet, picture, type Detail, type Frame } from "./api";

type RGB = [number, number, number];
const rgb = (hex: string) =>
  [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16)) as RGB;
const hex = (v: RGB) =>
  "#" + v.map((c) => c.toString(16).padStart(2, "0")).join("");
const dist = (a: RGB, b: RGB) =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const labels: Record<string, string> = {
  "#ffffff": "Blanco",
  "#cccccc": "Sombra",
  "#000000": "Negro",
};
async function bitmap(f: Frame) {
  const ctx = sheet();
  ctx.drawImage(await picture(f.url), 0, 0);
  return { ctx, im: ctx.getImageData(0, 0, 64, 64) };
}

// Count opaque interior pixels preferentially, so antialiased contours
// don't become spurious palette entries. Kenney's shadows end at #ccc.
function detect(data: ImageData[]) {
  const counts = new Map<string, number>();
  let shaded = 0,
    total = 0;
  for (const { data: d } of data) {
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 48) continue;
      const v: RGB = [d[i], d[i + 1], d[i + 2]];
      const key = hex(v);
      const flat = [-4, 4, -256, 256].every((step) => {
        const j = i + step;
        return (
          d[j + 3] > 190 &&
          Math.abs(d[j] - v[0]) +
            Math.abs(d[j + 1] - v[1]) +
            Math.abs(d[j + 2] - v[2]) <
            36
        );
      });
      if (
        flat &&
        v[0] >= 195 &&
        v[0] < 248 &&
        Math.max(...v) - Math.min(...v) < 4
      )
        shaded++;
      const weight = ((flat ? 8 : 1) * d[i + 3]) / 255;
      total += weight;
      counts.set(key, (counts.get(key) || 0) + weight);
    }
  }
  const colors: string[] = [];
  if (shaded >= 8 && counts.has("#000000") && counts.has("#ffffff"))
    colors.push("#ffffff", "#cccccc", "#000000");
  for (const [k, w] of [...counts].sort((a, b) => b[1] - a[1])) {
    if (colors.length === 3 || (colors.length && w < total * 0.018)) break;
    if (colors.every((c) => dist(rgb(c), rgb(k)) > 32 ** 2)) colors.push(k);
  }
  return colors.sort(
    (a, b) => parseInt(b.slice(1), 16) - parseInt(a.slice(1), 16),
  );
}
const known = new WeakMap<Frame[], string[]>();
async function palette(seq: Frame[]) {
  const cached = known.get(seq);
  if (cached) return cached;
  const c = detect(
    await Promise.all(seq.map(async (f) => (await bitmap(f)).im)),
  );
  known.set(seq, c);
  return c;
}

// Project edge pixels onto the closest segment between palette stops.
// Preserve the residual, opacity, timing and click point.
function transform(
  im: ImageData,
  colors: string[],
  mapping: Record<string, string>,
) {
  const from = colors.map(rgb),
    to = colors.map((k) => rgb(mapping[k] || k));
  const d = im.data;
  let changed = false;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const p: RGB = [d[i], d[i + 1], d[i + 2]];
    let a = 0,
      b = 0,
      t = 0,
      best = Infinity,
      span = Infinity;
    for (let j = 0; j < from.length; j++)
      for (let k = j; k < from.length; k++) {
        const x = from[j],
          y = from[k],
          length = dist(x, y);
        const w = length
          ? Math.max(
              0,
              Math.min(
                1,
                ((p[0] - x[0]) * (y[0] - x[0]) +
                  (p[1] - x[1]) * (y[1] - x[1]) +
                  (p[2] - x[2]) * (y[2] - x[2])) /
                  length,
              ),
            )
          : 0;
        const err = dist(p, x.map((v, c) => v + (y[c] - v) * w) as RGB);
        if (
          err < best - 0.01 ||
          (Math.abs(err - best) < 0.01 && length < span)
        ) {
          a = j;
          b = k;
          t = w;
          best = err;
          span = length;
        }
      }
    if (best > 28 ** 2) continue;
    for (let c = 0; c < 3; c++) {
      d[i + c] +=
        (to[a][c] - from[a][c]) * (1 - t) + (to[b][c] - from[b][c]) * t;
      if (p[c] !== d[i + c]) changed = true;
    }
  }
  return changed;
}
async function recolor(seq: Frame[], mapping: Record<string, string>) {
  const colors = await palette(seq);
  if (!colors.some((k) => mapping[k] && mapping[k] !== k)) return seq;
  const result = await Promise.all(
    seq.map(async (f) => {
      const { ctx, im } = await bitmap(f);
      if (!transform(im, colors, mapping)) return f;
      ctx.putImageData(im, 0, 0);
      return { ...f, url: ctx.canvas.toDataURL() };
    }),
  );
  if (result.every((f, i) => seq[i] === f)) return seq;
  known.set(result, Array.from(new Set(colors.map((k) => mapping[k] || k))));
  return result;
}

export function PaintButton({
  color,
  choose,
}: {
  color: string;
  choose: (c: string) => void;
}) {
  return (
    <label title="Color de dibujo" className="paintButton">
      <IoColorPaletteOutline size={21} />
      <span style={{ background: color }} />
      <input
        type="color"
        aria-label="Color de dibujo"
        value={color}
        onChange={(e) => choose(e.target.value)}
      />
    </label>
  );
}

// Keep the pending substitutions on the immutable sequence for undo/redo.
type Mapping = Record<string, string>;
const pending = new WeakMap<Frame[], Mapping>();
function compose(before: Mapping, edits: Mapping) {
  const next: Mapping = {};
  for (const [key, v] of Object.entries(before)) next[key] = edits[v] || v;
  for (const [key, v] of Object.entries(edits))
    if (!(key in next)) next[key] = v;
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => k !== v));
}
export function Palette({
  frames,
  role,
  batch,
  notify,
}: {
  frames: Detail;
  role: string;
  batch: (d: Detail) => void;
  notify: (msg: string) => void;
}) {
  const [colors, setColors] = useState<string[]>([]),
    [edits, setEdits] = useState<Record<string, string>>({}),
    [all, setAll] = useState(false);
  const [working, setWorking] = useState(false);
  const seq = frames[role];
  useEffect(() => {
    let alive = true;
    setEdits({});
    setColors([]);
    palette(seq).then((c) => {
      if (alive) setColors(c);
    });
    return () => {
      alive = false;
    };
  }, [seq, role]);
  const previous = pending.get(seq) || {};
  const planned = compose(previous, edits);
  const hasEdit = colors.some((k) => edits[k] && edits[k] !== k);
  const carry = all && Object.keys(previous).length > 0;
  async function apply() {
    setWorking(true);
    try {
      const patch: Detail = {};
      const local = hasEdit ? await recolor(seq, edits) : seq;
      if (local !== seq) patch[role] = local;
      if (all) {
        for (const [key, source] of Object.entries(frames)) {
          if (key === role) continue;
          const updated = await recolor(source, planned);
          if (updated !== source) patch[key] = updated;
        }
      }
      if (!Object.keys(patch).length) {
        notify("No hay más colores coincidentes en este tema.");
        return;
      }
      if (!all) pending.set(local, planned);
      else if (carry && local === seq) {
        // New identity clears the pending operation, without mutating undo history.
        patch[role] = seq.slice();
        known.set(patch[role], await palette(seq));
      }
      batch(patch);
    } catch {
      notify("No se pudo aplicar la paleta. Los originales se conservaron.");
    } finally {
      setWorking(false);
    }
  }
  return (
    <section className="timeline palette">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2>Colores detectados</h2>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => setAll(e.target.checked)}
          />
          Todo el tema
        </label>
      </div>
      <div className="flex gap-2 flex-wrap my-3">
        {colors.map((k) => (
          <label
            key={k}
            className="replace"
            title={k + " → " + (edits[k] || k)}
          >
            <span className="dot" style={{ background: k }} />
            <ArrowRight size={12} />
            <span className="dot" style={{ background: edits[k] || k }} />
            {labels[k] || k}
            <input
              type="color"
              aria-label={"Reemplazar " + (labels[k] || k)}
              value={edits[k] || k}
              onChange={(e) => setEdits({ ...edits, [k]: e.target.value })}
            />
          </label>
        ))}
        {!colors.length && (
          <span className="text-xs text-muted">Sin colores visibles</span>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted">
          {all
            ? carry
              ? "Extiende el cambio anterior al resto del tema."
              : "Sustituye tonos coincidentes en todos los cursores."
            : "Afecta a todos los fotogramas de este cursor."}
        </p>
        <button
          className="outlineBtn shrink-0"
          disabled={working || !(hasEdit || carry)}
          onClick={apply}
        >
          <Check />
          {working ? "Aplicando…" : all ? "Aplicar a todos" : "Aplicar colores"}
        </button>
      </div>
      {working && <div className="fixed inset-0 z-50 cursor-progress" />}
    </section>
  );
}
