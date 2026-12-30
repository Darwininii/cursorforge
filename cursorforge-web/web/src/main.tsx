import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef } from "react";
import {
  ArrowDownToLine,
  Save,
  LayoutGrid,
  Monitor,
  PenTool,
  Search,
  Trash2,
  X,
  LoaderCircle,
  Github,
  ExternalLink,
} from "lucide-react";
import { load, detail, archive, thumbnail, transient } from "./browser";
import { type Detail, type Status, type Frame } from "./api";
import { Stage, Gallery } from "./Preview";
import Editor from "./Editor";
import "./style.css";

const repo = "https://github.com/Darwininii/cursorforge";
const release = repo + "/releases";
function App() {
  const [state, sync] = useState<Status>(),
    [id, choose] = useState("Retro"),
    [base, loaded] = useState<Detail>({}),
    [role, select] = useState("default");
  const [edit, editing] = useState(false),
    [size, resize] = useState(32),
    [tab, filter] = useState("Todos"),
    [query, search] = useState("");
  const [history, record] = useState<Detail[]>([{}]),
    [at, seek] = useState(0);
  const [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [broken, fail] = useState("");
  const [revision, refresh] = useState(0);
  const [replace, overwrite] = useState(false);
  const [modal, show] = useState(""),
    [name, rename] = useState("");
  const ref = useRef<HTMLDialogElement>(null),
    timer = useRef<number>(0);
  const dirty = Object.keys(history[at]).length > 0,
    changes = history[at],
    frames = { ...base, ...changes };
  const t = state?.themes.find((v) => v.id === id);
  const error = (e: unknown) =>
    e instanceof TypeError
      ? "No se pudo completar la operación. Usa un navegador actualizado y recarga la página."
      : String(e).replace(/^Error: /, "");
  function notify(text: string) {
    say(text);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => say(""), 6000);
  }
  function saveDialog() {
    if (!t || !state) return;
    const root = t.name
      .replace(/ copia(?: \d+)?$/i, "")
      .slice(0, 36)
      .trimEnd();
    let proposal = root + " copia",
      num = 2;
    while (
      state.themes.some(
        (other) => other.name.toLowerCase() === proposal.toLowerCase(),
      )
    )
      proposal = root + " copia " + num++;
    rename(proposal);
    overwrite(t.kind !== "Kenney" || t.installed);
    say("");
    show("save");
  }
  function reset(k: string) {
    choose(k);
    record([{}]);
    seek(0);
    editing(false);
    select("default");
    search("");
    filter("Todos");
    fail("");
  }
  useEffect(() => {
    load()
      .then((s) => {
        sync(s);
        const active = s.themes.find((v) => v.active);
        if (active) {
          choose(active.id);
          if (s.current && s.sizes.includes(s.current[1])) resize(s.current[1]);
        }
      })
      .catch((e) => fail(error(e)));
  }, []);
  useEffect(() => {
    let live = true;
    loaded({});
    detail(id)
      .then((d) => {
        if (live) loaded(d);
      })
      .catch((e) => {
        if (live) fail(error(e));
      });
    return () => {
      live = false;
    };
  }, [id, revision]);
  useEffect(() => {
    if (modal) ref.current?.showModal();
    else ref.current?.close();
  }, [modal]);
  useEffect(() => {
    const block = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    if (dirty) window.addEventListener("beforeunload", block);
    return () => window.removeEventListener("beforeunload", block);
  }, [dirty]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [edit, id]);
  useEffect(() => {
    if (!edit || modal || busy) return;
    function handle(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.isComposing ||
        e.defaultPrevented
      )
        return;
      if (
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable ||
          e.target.matches(
            "textarea, input:not([type=range]):not([type=color]):not([type=checkbox])",
          ))
      )
        return;
      const k = e.key.toLowerCase();
      if (k !== "z" && k !== "y") return;
      e.preventDefault();
      seek((i) =>
        Math.min(
          history.length - 1,
          Math.max(0, i + (k === "y" || e.shiftKey ? 1 : -1)),
        ),
      );
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [edit, modal, busy, history.length]);
  function commit(delta: Detail) {
    if (Object.values(delta).reduce((n, v) => n + v.length, 0) > 96) {
      notify(
        "Máximo 96 fotogramas modificados. Aplica la paleta a menos cursores.",
      );
      return;
    }
    const next = [...history.slice(0, at + 1), delta];
    if (next.length > 51) next.splice(1, 1);
    record(next);
    seek(next.length - 1);
  }
  function leave() {
    return !dirty || confirm("Hay cambios sin guardar. ¿Descartarlos?");
  }
  async function act(op: string) {
    if (busy || !t) return;
    if (
      op === "forget" &&
      (!leave() ||
        !confirm(
          "¿Eliminar «" +
            t.name +
            "» de tu biblioteca local? Exporta primero para conservar una copia.",
        ))
    )
      return;
    wait(true);
    say("");
    try {
      if (op === "export") {
        await archive(t);
        notify("Descarga solicitada. El archivo incluye el tema guardado.");
        return;
      }
      const res = await load(op, { id, name, changes, replace });
      sync(res);
      if (res.chosen) {
        if (res.chosen === id) refresh((v) => v + 1);
        reset(res.chosen);
      }
      if (op === "forget") {
        refresh((v) => v + 1);
        reset("Retro");
      }
      show("");
      if (op === "save")
        notify(
          res.chosen && transient(res.chosen)
            ? "Solo en esta pestaña. Descarga el tema antes de cerrar."
            : replace
              ? "Tema reemplazado en este navegador."
              : "Guardado en este navegador. Descarga el tema para conservar una copia.",
        );
      if (op === "forget") notify("Tema eliminado de este navegador.");
    } catch (e) {
      notify(error(e));
    } finally {
      wait(false);
    }
  }
  if (!state || !t)
    return <div className="intro">{broken || "Abriendo CursorForge…"}</div>;
  const filtered = state.themes.filter(
    (v) =>
      (tab === "Todos" || v.kind !== "Kenney") &&
      v.name.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <img width="32" src="/icon.svg" />
          CursorForge <small className="webtag">WEB</small>
        </div>
        <div className="sidehead">
          <h2>Temas</h2>
          <span>{state.themes.length}</span>
        </div>
        <label className="search">
          <Search size={16} />
          <input
            type="search"
            value={query}
            placeholder="Buscar tema"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="flex gap-1 mb-3">
          {["Todos", "Míos"].map((x) => (
            <button
              key={x}
              onClick={() => filter(x)}
              className={"filter " + (tab === x ? "chosen" : "")}
            >
              {x}
            </button>
          ))}
        </div>
        <nav>
          {filtered.map((v) => (
            <button
              key={v.id}
              disabled={busy}
              className={"theme " + (id === v.id ? "selected" : "")}
              onClick={() => {
                if (id !== v.id && leave()) reset(v.id);
              }}
            >
              <img width="29" src={thumbnail(v)} alt="" />
              <span className="truncate">{v.name}</span>
            </button>
          ))}
          {!filtered.length && (
            <p className="p-3 text-sm text-muted">
              No hay temas en esta vista.
            </p>
          )}
        </nav>
        <div className="foot">
          <a
            className="flex gap-2 items-center"
            href={repo}
            target="_blank"
            rel="noreferrer"
          >
            <Github size={16} />
            GitHub
            <ExternalLink size={13} />
          </a>
        </div>
      </aside>
      <main>
        <header>
          <div className="switcher">
            <button
              className={!edit ? "on" : ""}
              onClick={() => editing(false)}
            >
              <LayoutGrid /> Biblioteca
            </button>
            <button className={edit ? "on" : ""} onClick={() => editing(true)}>
              <PenTool /> Editor{dirty ? " •" : ""}
            </button>
          </div>
          <a
            href={release}
            className="outlineBtn ml-auto"
            target="_blank"
            rel="noreferrer"
          >
            <Monitor />
            <span className="wide">Descargar para Linux</span>
            <span className="short">Linux</span>
          </a>
        </header>
        <div className="content">
          {broken ? (
            <p className="p-6">{broken}</p>
          ) : !frames[role] ? (
            <LoaderCircle className="animate-spin m-8" />
          ) : edit ? (
            <Editor
              role={role}
              frames={frames}
              onRole={select}
              change={(seq: Frame[]) => commit({ ...changes, [role]: seq })}
              changed={!!changes[role]}
              resetRole={() => {
                const delta = { ...changes };
                delete delta[role];
                commit(delta);
              }}
              batch={(patch) => commit({ ...changes, ...patch })}
              save={saveDialog}
              dirty={dirty}
              size={size}
              notify={notify}
              undo={() => seek(at - 1)}
              redo={() => seek(at + 1)}
              canUndo={at > 0}
              canRedo={at < history.length - 1}
            />
          ) : (
            <>
              <div className="hero">
                <Stage seq={frames[role]} size={size} name={t.name} />
                <section className="info">
                  <div className="flex items-center gap-2 text-muted text-xs font-semibold">
                    <span>
                      {t.kind === "Kenney" ? "Colección Kenney" : t.kind}
                    </span>
                  </div>
                  <div className="flex gap-1 items-center">
                    <h1 title={t.name} className="truncate mr-auto">
                      {t.name}
                    </h1>
                    {t.kind !== "Kenney" && (
                      <button
                        className="iconBtn"
                        title="Eliminar de la biblioteca"
                        disabled={busy}
                        onClick={() => act("forget")}
                      >
                        <Trash2 />
                      </button>
                    )}
                  </div>
                  <div className="mt-auto mb-4">
                    <label
                      className="flex items-center justify-between mb-2"
                      htmlFor="range"
                    >
                      Tamaño del cursor{" "}
                      <strong className="mint tabular-nums">{size} px</strong>
                    </label>
                    <input
                      id="range"
                      className="w-full"
                      type="range"
                      min="0"
                      max={state.sizes.length - 1}
                      value={state.sizes.indexOf(size)}
                      onChange={(e) => resize(state.sizes[+e.target.value])}
                    />
                  </div>
                  {dirty ? (
                    <button className="primary" onClick={saveDialog}>
                      <Save /> Guardar tema
                    </button>
                  ) : (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => act("export")}
                    >
                      <ArrowDownToLine /> Descargar tema{" "}
                      <span className="opacity-65">.tar.gz</span>
                    </button>
                  )}
                </section>
              </div>
              <Gallery
                frames={frames}
                current={role}
                setRole={select}
                edit={() => editing(true)}
              />
            </>
          )}
          <footer>
            CursorForge {state.version} · Tus diseños se guardan en este
            navegador ·{" "}
            <a
              href="https://kenney.nl/assets/cursor-pack"
              target="_blank"
              rel="noreferrer"
            >
              Kenney (CC0)
            </a>
          </footer>
        </div>
      </main>
      <dialog
        ref={ref}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) show("");
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act(modal);
          }}
        >
          <div className="flex gap-3 items-center justify-between mb-5">
            <h2>Guardar tema</h2>
            <button
              type="button"
              className="iconBtn"
              disabled={busy}
              onClick={() => show("")}
              title="Cancelar"
            >
              <X />
            </button>
          </div>
          {modal === "save" && (t.kind !== "Kenney" || t.installed) && (
            <div
              className="saveModes"
              role="group"
              aria-label="Modo de guardado"
            >
              <button
                type="button"
                disabled={busy}
                aria-pressed={replace}
                onClick={() => {
                  overwrite(true);
                  say("");
                }}
              >
                Reemplazar
              </button>
              <button
                type="button"
                disabled={busy}
                aria-pressed={!replace}
                onClick={() => {
                  overwrite(false);
                  say("");
                }}
              >
                Guardar copia
              </button>
            </div>
          )}
          {modal === "save" && replace ? (
            <div className="saveTarget">
              <strong>{t.name}</strong>
              <p>
                {t.installed
                  ? "Se actualizarán este tema y su instalación en Linux. Se conservará el nombre."
                  : "Se actualizará el tema actual sin crear otra copia."}
              </p>
            </div>
          ) : (
            <>
              <label>
                Nombre del tema
                <input
                  placeholder="Mi tema"
                  className="field"
                  required
                  maxLength={48}
                  value={name}
                  disabled={busy}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
              <p className="text-muted text-sm my-4">
                {modal === "save"
                  ? "El original se conserva. Encontrarás el nuevo tema en Míos."
                  : "El paquete debe incluir una carpeta cursors. Importarlo no cambia tu puntero."}
              </p>
            </>
          )}
          {msg && (
            <p role="alert" className="mb-4 text-orange-200">
              {msg}
            </p>
          )}
          <button disabled={busy} className="primary w-full" type="submit">
            {busy
              ? "Procesando…"
              : modal === "save"
                ? replace
                  ? "Confirmar reemplazo"
                  : "Guardar copia"
                : "Añadir a mi biblioteca"}
          </button>
        </form>
      </dialog>
      {(msg || busy) && !modal && (
        <div className="toast" role="status">
          {busy ? (
            <>
              <LoaderCircle className="animate-spin" /> Un momento…
            </>
          ) : (
            <>
              {msg}
              <button aria-label="Cerrar aviso" onClick={() => say("")}>
                <X size={16} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
