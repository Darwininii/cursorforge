import { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";
import { Sprite } from "./Preview";
import { roles, type Detail } from "./api";
export function RolePicker({
  frames,
  role,
  onRole,
}: {
  frames: Detail;
  role: string;
  onRole: (k: string) => void;
}) {
  const [open, toggle] = useState(false);
  const group = useRef<HTMLDivElement>(null),
    button = useRef<HTMLButtonElement>(null);
  const list = Object.keys(roles).filter((k) => frames[k]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!group.current?.contains(e.target as Node)) toggle(false);
    };
    document.addEventListener("pointerdown", outside);
    group.current
      ?.querySelector<HTMLButtonElement>("[aria-selected=true]")
      ?.focus({ preventScroll: true });
    group.current
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest" });
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function close() {
    toggle(false);
    button.current?.focus({ preventScroll: true });
  }
  return (
    <div
      ref={group}
      className="rolePicker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          close();
          return;
        }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        if (!open) {
          toggle(true);
          return;
        }
        const items = [
          ...group.current!.querySelectorAll<HTMLButtonElement>(
            "[role=option]",
          ),
        ];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        items[
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? items.length - 1
              : (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                items.length
        ].focus();
      }}
    >
      <button
        ref={button}
        aria-label={"Cursor a editar · " + roles[role]}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => toggle(!open)}
      >
        <Sprite size={26} seq={frames[role]} />
        {roles[role]}
        <ChevronDown className="ml-auto" size={16} />
      </button>
      {open && (
        <div className="roleList" role="listbox" aria-label="Tipos de cursor">
          {list.map((k) => (
            <button
              key={k}
              role="option"
              aria-selected={k === role}
              tabIndex={k === role ? 0 : -1}
              onClick={() => {
                onRole(k);
                close();
              }}
            >
              <Sprite size={28} seq={frames[k]} />
              {roles[k]}
              {role === k && <Check className="ml-auto" size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
