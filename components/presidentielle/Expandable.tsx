"use client";

import { useRef, useState } from "react";

/**
 * Bloc replié qui s'ouvre en douceur (hauteur animée). Le contenu est dans la page dès le
 * départ : lisible par Google, simplement masqué à l'écran.
 */
export function Expandable({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [height, setHeight] = useState(0);
  const inner = useRef<HTMLDivElement>(null);

  function toggle() {
    const h = inner.current?.scrollHeight ?? 0;
    if (open) {
      // Fige la hauteur réelle, puis repart vers 0 à l'image suivante : la fermeture s'anime aussi.
      setHeight(h);
      requestAnimationFrame(() => requestAnimationFrame(() => setHeight(0)));
    } else {
      setHeight(h);
    }
    setOpen(!open);
  }

  return (
    <div>
      <div
        className="overflow-hidden transition-[height,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ height: open ? height || "auto" : height, opacity: open ? 1 : 0 }}
        onTransitionEnd={() => open && setHeight(0)}
        aria-hidden={!open}
      >
        <div ref={inner}>{children}</div>
      </div>
      <button type="button" onClick={toggle} aria-expanded={open} className="pres-more-summary">
        {open ? "Replier" : label}
        <span className={`inline-block transition-transform duration-300 ${open ? "rotate-180" : ""}`} aria-hidden>
          ▾
        </span>
      </button>
    </div>
  );
}
