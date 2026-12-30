import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef } from "react";
import {
  ArrowDownToLine,
  Check,
  Save,
  PackageOpen,
  History,
  LayoutGrid,
  Monitor,
  PackagePlus,
  PenTool,
  Power,
  Search,
  Trash2,
  Upload,
  X,
  LoaderCircle,
  CheckCheck,
  RefreshCw,
} from "lucide-react";
import {
  load,
  decode,
  detail,
  archive,
  upload,
  encode,
  type Detail,
  type Status,
  type Frame,
} from "./api";
import { Stage, Gallery } from "./Preview";
import Editor from "./Editor";
import "./style.css";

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
    [closed, close] = useState(false),
    [broken, fail] = useState("");
  const [revision, refresh] = useState(0);
  const [replace, overwrite] = useState(false);
  const [modal, show] = useState(""),
    [file, pick] = useState<File>(),
    [name, rename] = useState("");
  const ref = useRef<HTMLDialogElement>(null),
    timer = useRef<number>(0);
  const dirty = Object.keys(history[at]).length > 0,
    changes = history[at],
    frames = { ...base, ...changes };
  const t = state?.themes.find((v) => v.id === id);
  const error = (e: unknown) =>
    e instanceof TypeError
      ? "No se pudo conectar. Abre CursorForge de nuevo."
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
    if (dirty && !closed) window.addEventListener("beforeunload", block);
    return () => window.removeEventListener("beforeunload", block);
  }, [dirty, closed]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [edit, id]);
  useEffect(() => {
    if (!edit || modal || busy || closed) return;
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
  }, [edit, modal, busy, closed, history.length]);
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
    if (op === "quit" && !leave()) return;
    if (op === "import" && (!file || !name.trim()))
      return notify("Selecciona el paquete y asígnale un nombre.");
    if (op === "import" && !leave()) return;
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
    if (
      op === "uninstall" &&
      !confirm(
        "¿Desinstalar CursorForge-" +
          id +
          "? El paquete seguirá en la biblioteca. " +
          (!state?.current
            ? "Antes selecciona otro tema desde tu escritorio."
            : ""),
      )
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
      const extra =
        op === "save" ? { changes: await encode(changes), name, replace } : {};
      const res =
        op === "import"
          ? await upload(file!, name)
          : await load(op, {
              id,
              size,
              manual: op === "uninstall" && !state?.current,
              ...extra,
            });
      if (op === "quit") {
        close(true);
        return;
      }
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
      pick(undefined);
      const messages: Record<string, string> = {
        install: "Instalado como CursorForge-" + id + ".",
        apply:
          "Tema aplicado. Vuelve a abrir las aplicaciones que sigan usando el anterior.",
        restore: "Tema y tamaño anteriores restaurados.",
        save: replace
          ? t.installed
            ? "Tema e instalación actualizados. Vuelve a abrir las aplicaciones que usen el anterior."
            : "Tema reemplazado en tu biblioteca."
          : "Copia guardada en tu biblioteca.",
        import: "Paquete añadido. Puedes probarlo antes de instalarlo.",
        uninstall: "Tema desinstalado del escritorio.",
        forget: "Tema eliminado de la biblioteca.",
        status: "Estado actualizado.",
      };
      notify(messages[op]);
    } catch (e) {
      notify(error(e));
      if (op === "apply")
        load()
          .then(sync)
          .catch(() => {});
    } finally {
      wait(false);
    }
  }
  if (closed)
    return (
      <div className="intro">
        CursorForge se cerró. Puedes cerrar esta pestaña.
      </div>
    );
  if (!state || !t)
    return <div className="intro">{broken || "Abriendo CursorForge…"}</div>;
  const filtered = state.themes.filter(
    (v) =>
      (tab === "Todos" ||
        (tab === "Instalados" ? v.installed : v.kind !== "Kenney")) &&
      v.name.toLowerCase().includes(query.toLowerCase()),
  );
  const manual = state.current === null;
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <img width="32" src="/icon.svg" />
          CursorForge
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
          {["Todos", "Instalados", "Míos"].map((x) => (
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
              <img width="29" src={decode(v.icon).url} alt="" />
              <span className="truncate">{v.name}</span>
              {v.active ? (
                <span className="active ml-auto">Activo</span>
              ) : v.installed ? (
                <Check size={16} className="ml-auto" />
              ) : null}
            </button>
          ))}
          {!filtered.length && (
            <p className="p-3 text-sm text-muted">
              No hay temas en esta vista.
            </p>
          )}
        </nav>
        <div className="foot">
          <div className="flex items-center gap-3 min-w-0">
            <Monitor size={18} />
            <div className="min-w-0">
              <strong>{state.desktop}</strong>
              <span
                title={state.current?.[0]}
                className="block truncate text-muted text-xs"
              >
                {state.current?.[0] || "Selección manual"}
              </span>
            </div>
            <button
              title="Actualizar estado"
              className="ml-auto"
              onClick={() => act("status")}
            >
              <RefreshCw size={14} />
            </button>
          </div>
          {state.restore && (
            <button
              className="mt-3 flex items-center gap-2 text-muted text-xs"
              onClick={() => act("restore")}
            >
              <History size={15} /> Restaurar anterior
            </button>
          )}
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
          <button
            className="outlineBtn ml-auto"
            onClick={() => {
              rename("");
              pick(undefined);
              show("import");
            }}
          >
            <PackagePlus /> Importar tema
          </button>
          <button
            className="iconBtn"
            title="Cerrar CursorForge"
            onClick={() => act("quit")}
          >
            <Power />
          </button>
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
                    {t.installed && (
                      <span className="active">
                        {t.active ? "Activo" : "Instalado"}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1 items-center">
                    <h1 title={t.name} className="truncate mr-auto">
                      {t.name}
                    </h1>
                    <button
                      className="iconBtn"
                      title="Exportar tema guardado"
                      disabled={dirty}
                      onClick={() => act("export")}
                    >
                      <PackageOpen />
                    </button>
                    {((t.installed && !t.active) ||
                      (!t.installed && t.kind !== "Kenney")) && (
                      <button
                        className="iconBtn"
                        title={
                          t.installed
                            ? "Desinstalar"
                            : "Eliminar de la biblioteca"
                        }
                        onClick={() =>
                          act(t.installed ? "uninstall" : "forget")
                        }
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
                  ) : manual ? (
                    <>
                      <button
                        className="primary"
                        disabled={t.installed && !t.update}
                        onClick={() => act("install")}
                      >
                        <ArrowDownToLine />
                        {t.update
                          ? "Actualizar tema"
                          : t.installed
                            ? "Instalado"
                            : "Instalar tema"}
                      </button>
                      <p className="text-xs text-muted mt-2 break-all">
                        En tu escritorio, elige CursorForge-{t.id}.
                      </p>
                    </>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        className="primary flex-1"
                        disabled={
                          busy ||
                          (!t.update && t.active && state.current?.[1] === size)
                        }
                        onClick={() => act("apply")}
                      >
                        <CheckCheck />
                        {t.update
                          ? "Actualizar y usar"
                          : t.active && state.current?.[1] === size
                            ? "En uso"
                            : t.installed
                              ? "Aplicar"
                              : "Instalar y usar"}
                      </button>
                      {!t.installed && (
                        <button
                          className="outlineBtn"
                          title="Solo instalar"
                          aria-label="Solo instalar"
                          onClick={() => act("install")}
                        >
                          <ArrowDownToLine />
                        </button>
                      )}
                    </div>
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
            CursorForge {state.version} · Gráficos originales de Kenney (CC0)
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
            <h2>{modal === "save" ? "Guardar tema" : "Importar tema"}</h2>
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
          {modal === "import" && (
            <label className="drop">
              <Upload />
              <b>{file?.name || "Elegir paquete Xcursor"}</b>
              <span>ZIP, TAR, TAR.GZ, TAR.XZ o TAR.BZ2 · 32 MiB</span>
              <input
                type="file"
                aria-label="Elegir paquete"
                accept=".gz,.tgz,.tar,.bz2,.xz,.zip"
                onChange={(e) => {
                  let f = e.target.files?.[0];
                  pick(f);
                  rename(
                    f?.name.replace(/(\.tar)?\.\w+$/i, "").slice(0, 48) || "",
                  );
                }}
              />
            </label>
          )}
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
