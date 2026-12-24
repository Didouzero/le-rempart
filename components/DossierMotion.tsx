"use client";

import { useEffect, useRef } from "react";

const COUNT_MS = 1300;

/** « 67,9 M€ » → préfixe, nombre, décimales, suffixe. Une année ou une plage ne défile pas. */
function parseFigure(text: string) {
  const m = text.match(/^(\D*)(\d[\d\s\u00a0\u202f]*(?:,\d+)?)(\D*)$/);
  if (!m) return null;
  const raw = m[2]!.trimEnd();
  const value = Number(raw.replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(value) || value <= 0) return null;
  return { prefix: m[1]!, value, decimals: raw.split(",")[1]?.length ?? 0, suffix: m[2]!.slice(raw.length) + m[3]! };
}

/** Texte du chiffre à une étape du défilement, de 0 à 1 (valeur d'origine, mot pour mot). */
function figureAt(final: string, progress: number): string {
  const f = parseFigure(final);
  if (!f || progress >= 1) return final;
  const n = (f.value * progress).toLocaleString("fr-FR", { minimumFractionDigits: f.decimals, maximumFractionDigits: f.decimals });
  return `${f.prefix}${n}${f.suffix}`;
}

/** Fait défiler un chiffre jusqu'à sa valeur ; rend la fonction qui l'arrête. */
function runCount(el: HTMLElement) {
  const final = el.dataset.figure ?? "";
  const start = performance.now();
  let frame = requestAnimationFrame(function step(now) {
    const t = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
    el.textContent = figureAt(final, 1 - (1 - t) ** 4);
    if (t < 1) frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}

/**
 * Mouvement des enquêtes, et d'elles seules : graphiques qui se dessinent,
 * chiffre choc qui défile, une fois, à leur arrivée à l'écran. La page est complète sans ce
 * code : seuls les éléments encore hors de l'écran sont mis en attente.
 */
export function DossierMotion() {
  const anchor = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const page = anchor.current?.closest<HTMLElement>(".dossier-page");
    if (!page) return;

    const stops: Array<() => void> = [];
    const waiting = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? []
      : [...page.querySelectorAll<HTMLElement>(".prose-chart, .prose-figure-key")].filter(
          (el) => el.getBoundingClientRect().top > window.innerHeight,
        );
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          target.classList.remove("motion-wait");
          const figure = target.querySelector<HTMLElement>("[data-figure]");
          if (figure) stops.push(runCount(figure));
        }
      },
      { threshold: 0.35 },
    );
    for (const el of waiting) {
      el.classList.add("motion-wait");
      const figure = el.querySelector<HTMLElement>("[data-figure]");
      if (figure) figure.textContent = figureAt(figure.dataset.figure ?? "", 0);
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
      stops.forEach((stop) => stop());
      for (const el of waiting) {
        el.classList.remove("motion-wait");
        const figure = el.querySelector<HTMLElement>("[data-figure]");
        if (figure) figure.textContent = figure.dataset.figure ?? "";
      }
    };
  }, []);

  return <span ref={anchor} hidden />;
}
