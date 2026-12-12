"use client";

import { useRef, useState } from "react";

const DURATION = 520;

/** Douce au départ comme à l'arrivée : ni à-coup à l'ouverture, ni freinage brutal. */
function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Bloc replié qui s'ouvre en douceur. Le contenu est dans la page dès le départ : lisible par
 * Google, simplement masqué à l'écran. En repliant, la page revient exactement là où le lecteur
 * était quand il a déplié : le bouton reprend sa place à l'écran, sans saut.
 */
export function Expandable({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  // Position du bouton dans la fenêtre au moment du dépli : on y revient en repliant.
  const anchor = useRef<number | null>(null);
  const frame = useRef<number | null>(null);

  function animate(from: number, to: number, scrollFrom: number, scrollTo: number, done: () => void) {
    const el = box.current;
    if (!el) return;
    if (frame.current) cancelAnimationFrame(frame.current);
    const root = document.documentElement;
    // Le navigateur ne doit pas « corriger » le défilement pendant qu'on le pilote.
    root.style.overflowAnchor = "none";
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION);
      const e = ease(t);
      el.style.height = `${from + (to - from) * e}px`;
      // « instant » : le site défile en douceur par défaut, ce qui décalerait chaque image.
      if (scrollFrom !== scrollTo) window.scrollTo({ top: scrollFrom + (scrollTo - scrollFrom) * e, behavior: "instant" });
      if (t < 1) {
        frame.current = requestAnimationFrame(step);
      } else {
        frame.current = null;
        root.style.overflowAnchor = "";
        done();
      }
    };
    frame.current = requestAnimationFrame(step);
  }

  function toggle() {
    const el = box.current;
    const h = inner.current?.scrollHeight ?? 0;
    const btn = button.current;
    if (!el || !btn) return;

    if (!open) {
      anchor.current = btn.getBoundingClientRect().top;
      setOpen(true);
      if (reducedMotion()) {
        el.style.height = "auto";
        return;
      }
      animate(el.getBoundingClientRect().height, h, 0, 0, () => {
        el.style.height = "auto";
      });
      return;
    }

    // Où sera le bouton une fois replié, et où il était à l'écran quand on a déplié.
    const startScroll = window.scrollY;
    const btnTopAfter = btn.getBoundingClientRect().top + startScroll - h;
    const wanted = anchor.current ?? btn.getBoundingClientRect().top - h;
    const maxScroll = document.documentElement.scrollHeight - h - window.innerHeight;
    const target = Math.max(0, Math.min(btnTopAfter - wanted, Math.max(0, maxScroll)));
    setOpen(false);
    if (reducedMotion()) {
      el.style.height = "0px";
      window.scrollTo({ top: target, behavior: "instant" });
      return;
    }
    animate(h, 0, startScroll, target, () => {});
  }

  return (
    <div>
      <div
        ref={box}
        className="overflow-hidden"
        style={{ height: 0 }}
        aria-hidden={!open}
        // Masqué : rien n'y est atteignable au clavier tant que c'est replié.
        inert={!open}
      >
        <div
          ref={inner}
          className={`transition-[opacity,transform] duration-500 ease-out ${open ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"}`}
        >
          {children}
        </div>
      </div>
      <button ref={button} type="button" onClick={toggle} aria-expanded={open} className="pres-more-toggle group">
        <span>{open ? "Replier" : label}</span>
        <svg
          viewBox="0 0 16 16"
          aria-hidden
          className={`h-3.5 w-3.5 transition-transform duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] ${open ? "rotate-180" : ""}`}
        >
          <path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
