import { useState, useRef, useEffect } from "react";
import {
  Image,
  Sun,
  Moon,
  Pause,
  Play,
  MousePointer2,
  Film,
  PenLine,
} from "lucide-react";
import { type Detail, type Frame, roles } from "./api";

function useFlip(seq: Frame[], play: boolean) {
  const [i, go] = useState(0);
  useEffect(() => {
    let timer: number,
      j = 0;
    go(0);
    function next() {
      timer = window.setTimeout(() => {
        j = (j + 1) % seq.length;
        go(j);
        next();
      }, seq[j].ms);
    }
    if (play && seq.length > 1) next();
    return () => clearTimeout(timer);
  }, [seq, play]);
  return seq[i % seq.length];
}
export function Sprite({
  seq,
  size,
  play = true,
}: {
  seq: Frame[];
  size: number;
  play?: boolean;
}) {
  const f = useFlip(seq, play);
  return (
    <img
      draggable={false}
      width={size}
      alt=""
      src={f.url}
      style={{ width: size, height: size }}
    />
  );
}
export function Stage({
  seq,
  size,
  name,
}: {
  seq: Frame[];
  size: number;
  name: string;
}) {
  const [bg, setBg] = useState(0),
    [play, toggle] = useState(true);
  const [pos, move] = useState<[number, number] | null>(null);
  const f = useFlip(seq, play);
  return (
    <div
      className={"stage bg" + bg}
      onPointerLeave={() => move(null)}
      onPointerMove={(e) => {
        if (
          e.pointerType === "touch" ||
          (e.target as Element).closest("button")
        )
          return move(null);
        const b = e.currentTarget.getBoundingClientRect();
        move([
          e.clientX - b.left - (size * f.x) / 64,
          e.clientY - b.top - (size * f.y) / 64,
        ]);
      }}
    >
      <div className="absolute top-4 left-4 flex gap-1 panelGlass">
        {[Image, Moon, Sun].map((I, i) => (
          <button
            key={i}
            title={["Paisaje", "Fondo oscuro", "Fondo claro"][i]}
            className={i === bg ? "glassOn" : ""}
            onClick={() => setBg(i)}
          >
            <I size={15} />
          </button>
        ))}
      </div>
      {seq.length > 1 && (
        <button
          className="absolute top-4 right-4 panelGlass"
          title={play ? "Pausar" : "Reproducir"}
          onClick={() => toggle(!play)}
        >
          {play ? <Pause size={15} /> : <Play size={15} />}
        </button>
      )}
      <img
        alt={name}
        className="absolute pointer-events-none drop-shadow-lg"
        draggable={false}
        src={f.url}
        style={
          pos
            ? { left: pos[0], top: pos[1], width: size }
            : {
                left: "50%",
                top: "48%",
                width: Math.max(56, size * 1.85),
                transform: "translate(-50%,-50%)",
              }
        }
      />
      <div className="absolute bottom-4 right-4 left-4 flex items-center justify-between pointer-events-none">
        <span className="flex items-center gap-2">
          <MousePointer2 size={16} />
          {name}
        </span>
        <span>{pos ? size + " px" : "Mueve el ratón para probar"}</span>
      </div>
    </div>
  );
}

export function Gallery({
  frames,
  current,
  setRole,
  edit,
}: {
  frames: Detail;
  current: string;
  setRole: (s: string) => void;
  edit: () => void;
}) {
  const [cat, filter] = useState("Todos");
  const [light, setLight] = useState(false);
  const available = Object.keys(roles).filter((k) => frames[k]);
  const list = available.filter(
    (k) =>
      cat === "Todos" ||
      (cat === "Animados"
        ? frames[k].length > 1
        : k.includes("resize") || k.includes("size_")),
  );
  const grid = useRef<HTMLDivElement>(null);
  return (
    <section className="gallery">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2>
          Cursores{" "}
          <span className="text-muted font-medium">{available.length}</span>
        </h2>
        <div className="flex gap-1 items-center flex-wrap">
          {["Todos", "Animados", "Redimensionar"].map((x) => (
            <button
              className={"filter " + (cat === x ? "chosen" : "")}
              key={x}
              onClick={() => filter(x)}
            >
              {x}
            </button>
          ))}
          <button
            className="iconBtn ml-1"
            title={light ? "Fondo oscuro" : "Fondo claro"}
            onClick={() => setLight(!light)}
          >
            {light ? <Moon /> : <Sun />}
          </button>
        </div>
      </div>
      <div ref={grid} className={"tiles " + (light ? "light" : "")}>
        {list.map((k) => (
          <div key={k} className="relative">
            <button
              title={k}
              aria-pressed={current === k}
              className={"tile w-full " + (current === k ? "picked" : "")}
              onClick={() => setRole(k)}
              onDoubleClick={() => {
                setRole(k);
                edit();
              }}
            >
              {frames[k].length > 1 && (
                <Film className="absolute top-2 left-2 opacity-55" size={13} />
              )}
              <Sprite size={38} seq={frames[k]} />
              <span>{roles[k]}</span>
            </button>
            <button
              className="tileEdit"
              title={"Editar " + roles[k]}
              aria-label={"Editar " + roles[k]}
              onClick={() => {
                setRole(k);
                edit();
              }}
            >
              <PenLine size={14} />
            </button>
          </div>
        ))}
      </div>
      {!list.length && <p>Este tema no incluye cursores en esa categoría.</p>}
    </section>
  );
}
