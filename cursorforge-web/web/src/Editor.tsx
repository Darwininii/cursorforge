import { useRef, useState, useEffect } from "react";
import {
  RotateCcw,
  Undo2,
  Redo2,
  Pencil,
  Eraser,
  Crosshair,
  Upload,
  ImagePlus,
  Trash2,
  Copy,
  ArrowLeft,
  ArrowRight,
  Plus,
  Save,
} from "lucide-react";
import { sheet, picture, type Detail, type Frame, roles } from "./api";
import { imageFile, types } from "./imageFile";
import { Stage } from "./Preview";
import { RolePicker } from "./RolePicker";
import { Palette, PaintButton } from "./Palette";
type Props = {
  changed: boolean;
  batch: (d: Detail) => void;
  resetRole: () => void;
  frames: Detail;
  role: string;
  onRole: (key: string) => void;
  change: (seq: Frame[]) => void;
  save: () => void;
  dirty: boolean;
  size: number;
  notify: (m: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
};
export default function Editor({
  frames,
  changed,
  batch,
  resetRole,
  role,
  onRole,
  change,
  save,
  dirty,
  size,
  notify,
  undo,
  redo,
  canUndo,
  canRedo,
}: Props) {
  const [tool, pick] = useState(0),
    [color, paint] = useState("#9ff5c6"),
    [width, brush] = useState(2),
    [index, select] = useState(0);
  const seq = frames[role],
    i = Math.min(index, seq.length - 1),
    frame = seq[i];
  const canvas = useRef<HTMLCanvasElement>(null),
    drag = useRef<number[] | null>(null),
    replacement = useRef<HTMLInputElement>(null),
    input = useRef<HTMLInputElement>(null);
  const ready = useRef(false);
  useEffect(() => {
    let live = true;
    ready.current = false;
    picture(frame.url).then((im) => {
      if (live && canvas.current) {
        const ctx = canvas.current.getContext("2d")!;
        ctx.clearRect(0, 0, 64, 64);
        ctx.drawImage(im, 0, 0);
        ready.current = true;
      }
    });
    return () => {
      live = false;
    };
  }, [frame.url]);
  useEffect(() => select(0), [role]);
  function patch(data: Partial<Frame>) {
    if (Object.entries(data).every(([k, v]) => frame[k as keyof Frame] === v))
      return;
    change(seq.map((f, j) => (i === j ? { ...f, ...data } : f)));
  }
  function mark(e: React.PointerEvent<HTMLCanvasElement>, start = false) {
    if (!ready.current || (!start && !drag.current)) return;
    const el = e.currentTarget,
      c = el.getContext("2d")!,
      b = el.getBoundingClientRect();
    const bound = (v: number) => Math.min(63, Math.max(0, Math.floor(v)));
    const x = bound(((e.clientX - b.left) * 64) / b.width),
      y = bound(((e.clientY - b.top) * 64) / b.height);
    if (tool === 2) {
      if (start) patch({ x, y });
      return;
    }
    if (start) el.setPointerCapture(e.pointerId);
    const [u, v] = drag.current || [x, y];
    const steps = Math.max(1, Math.abs(u - x), Math.abs(v - y));
    c.fillStyle = color;
    for (let j = 0; j <= steps; j++) {
      const a = Math.round(u + ((x - u) * j) / steps) - Math.floor(width / 2),
        d = Math.round(v + ((y - v) * j) / steps) - Math.floor(width / 2);
      if (tool === 1) c.clearRect(a, d, width, width);
      else c.fillRect(a, d, width, width);
    }
    drag.current = [x, y];
  }
  function end() {
    if (drag.current && canvas.current) {
      drag.current = null;
      patch({ url: canvas.current.toDataURL() });
    }
  }
  function add(newFrames: Frame[]) {
    if (seq.length + newFrames.length > 32)
      return notify("Máximo de 32 fotogramas por cursor.");
    change([...seq.slice(0, i + 1), ...newFrames, ...seq.slice(i + 1)]);
    select(i + 1);
  }
  function move(delta: number) {
    const list = [...seq];
    list.splice(i, 1);
    list.splice(i + delta, 0, frame);
    change(list);
    select(i + delta);
  }
  const [reading, setReading] = useState(false);
  const current = useRef(seq);
  current.current = seq;
  useEffect(
    () => () => {
      current.current = [];
    },
    [],
  );
  async function readFiles(files: File[], replace = false) {
    if (!files.length || reading) return;
    if (!replace && seq.length + files.length > 32)
      return notify("Máximo de 32 fotogramas por cursor.");
    setReading(true);
    try {
      const pics: Frame[] = [];
      for (const file of files)
        pics.push({ ...frame, url: await imageFile(file) });
      if (current.current !== seq) return;
      if (replace) patch({ url: pics[0].url });
      else add(pics);
    } catch (e) {
      notify(e instanceof Error ? e.message : "No se pudo leer la imagen.");
    } finally {
      setReading(false);
    }
  }
  return (
    <div className="editor">
      <div className="flex gap-2 flex-wrap mb-4 items-center">
        <RolePicker role={role} frames={frames} onRole={onRole} />
        <button
          className="iconBtn"
          title="Deshacer (Ctrl+Z)"
          disabled={!canUndo}
          onClick={undo}
        >
          <Undo2 />
        </button>
        <button
          className="iconBtn"
          title="Rehacer (Ctrl+Y)"
          disabled={!canRedo}
          onClick={redo}
        >
          <Redo2 />
        </button>
        <button
          className="outlineBtn"
          disabled={!changed}
          title="Restablecer este cursor al abrir el tema"
          onClick={() => {
            resetRole();
            select(0);
          }}
        >
          <RotateCcw /> Restablecer
        </button>
        <button className="primary ml-auto" onClick={save} disabled={!dirty}>
          <Save /> Guardar tema
        </button>
      </div>
      <div className="editLayout">
        <div className="workbench">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {[Pencil, Eraser, Crosshair].map((I, j) => (
              <button
                key={j}
                className={"iconBtn " + (tool === j ? "chosen" : "")}
                title={["Lápiz", "Borrador", "Punto de clic"][j]}
                onClick={() => pick(j)}
              >
                <I />
              </button>
            ))}
            <PaintButton
              color={color}
              choose={(c) => {
                paint(c);
                pick(0);
              }}
            />
            {["#ffffff", "#000000", "#9ff5c6", "#ff916f"].map((c) => (
              <button
                key={c}
                style={{ background: c }}
                className="swatch"
                title={c}
                onClick={() => {
                  paint(c);
                  pick(0);
                }}
              />
            ))}
            <select
              className="ml-auto"
              value={width}
              aria-label="Grosor"
              onChange={(e) => brush(+e.target.value)}
            >
              {[1, 2, 3, 4, 6, 8, 12].map((v) => (
                <option key={v} value={v}>
                  {v} px
                </option>
              ))}
            </select>
          </div>
          <div className="drawing">
            <canvas
              width="64"
              height="64"
              ref={canvas}
              aria-label="Lienzo del cursor"
              onPointerDown={(e) => mark(e, true)}
              onPointerMove={(e) => mark(e)}
              onPointerUp={end}
              onLostPointerCapture={end}
              onPointerCancel={end}
            />
            <span
              className="hot"
              style={{
                left: ((frame.x + 0.5) * 100) / 64 + "%",
                top: ((frame.y + 0.5) * 100) / 64 + "%",
              }}
            />
          </div>
          <div className="flex justify-between items-center gap-2 text-xs mt-3 text-muted">
            <span>Lienzo 64 × 64</span>
            <button
              className="inline-flex items-center gap-1"
              title="Fijar la coordenada en el lienzo"
              onClick={() => pick(2)}
            >
              <Crosshair size={14} /> Punto de clic · {frame.x}, {frame.y}
            </button>
          </div>
        </div>
        <div className="min-w-0 flex flex-col gap-4">
          <Stage name={roles[role]} size={size} seq={seq} />
          <Palette frames={frames} role={role} batch={batch} notify={notify} />
          <div className="timeline">
            <div className="flex justify-between items-center">
              <h2>Fotogramas</h2>
              <span className="text-muted text-xs">
                {i + 1} / {seq.length}
              </span>
            </div>
            <div className="frames">
              {seq.map((f, j) => (
                <button
                  key={j}
                  title={"Fotograma " + (j + 1)}
                  className={j === i ? "picked" : ""}
                  onClick={() => select(j)}
                >
                  <img width="31" src={f.url} />
                  {f.ms} ms
                </button>
              ))}
            </div>
            <div className="flex gap-1 items-center flex-wrap">
              <button
                className="iconBtn"
                disabled={!i}
                title="Mover antes"
                onClick={() => move(-1)}
              >
                <ArrowLeft />
              </button>
              <button
                className="iconBtn"
                disabled={i === seq.length - 1}
                title="Mover después"
                onClick={() => move(1)}
              >
                <ArrowRight />
              </button>
              <button
                className="iconBtn"
                title="Duplicar"
                onClick={() => add([{ ...frame }])}
              >
                <Copy />
              </button>
              <button
                className="iconBtn"
                title="Fotograma en blanco"
                onClick={() =>
                  add([{ ...frame, url: sheet().canvas.toDataURL() }])
                }
              >
                <Plus />
              </button>
              <button
                className="iconBtn"
                disabled={seq.length === 1}
                title="Quitar fotograma"
                onClick={() => {
                  change(seq.filter((_, j) => j !== i));
                  select(Math.max(0, i - 1));
                }}
              >
                <Trash2 />
              </button>
              <button
                className="outlineBtn ml-auto"
                disabled={reading || seq.length >= 32}
                onClick={() => input.current?.click()}
              >
                <Upload /> Añadir
              </button>
              <input
                type="file"
                hidden
                multiple
                aria-label="Añadir imágenes"
                accept={types}
                ref={input}
                onChange={(e) => {
                  readFiles(Array.from(e.target.files || []));
                  e.target.value = "";
                }}
              />
            </div>
            <div className="fileRow">
              <button
                className="outlineBtn"
                disabled={reading}
                title={"Reemplazar solo el fotograma " + (i + 1)}
                onClick={() => replacement.current?.click()}
              >
                <ImagePlus /> Reemplazar imagen
              </button>
              <input
                type="file"
                hidden
                aria-label="Reemplazar imagen"
                accept={types}
                ref={replacement}
                onChange={(e) => {
                  readFiles(Array.from(e.target.files || []), true);
                  e.target.value = "";
                }}
              />
              <span>
                {reading ? "Leyendo…" : "SVG, PNG, JPG o WebP · 4 MiB"}
              </span>
            </div>
            <label className="flex items-center gap-3 mt-4 text-xs">
              Duración{" "}
              <input
                className="min-w-0 w-full"
                type="range"
                min="20"
                max="2000"
                step="10"
                value={Math.min(frame.ms, 2000)}
                onChange={(e) => patch({ ms: +e.target.value })}
              />
              <input
                className="num"
                aria-label="Milisegundos"
                type="number"
                min={20}
                max={5000}
                value={frame.ms || ""}
                onChange={(e) => patch({ ms: +e.target.value })}
                onBlur={() =>
                  patch({
                    ms: Math.max(20, Math.min(5000, Math.round(frame.ms))),
                  })
                }
              />
              ms
            </label>
            <p className="text-xs text-muted mt-3">
              {tool === 2
                ? "Marca en el lienzo el píxel que hará clic."
                : "La cruz indica el punto de clic. Añade otro fotograma para animar."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
