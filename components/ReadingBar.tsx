"use client";

import { useEffect } from "react";

/**
 * Fine barre dorée en haut de l'écran : où en est le lecteur. Pleine quand la fin du texte
 * (haut de l'élément `end`) entre à l'écran, pas au bas de la page.
 * `start` et `end` sont des sélecteurs CSS, relus à chaque tracé : la page peut changer sous la barre.
 */
export function ReadingBar({ start, end }: { start: string; end: string }) {
  useEffect(() => {
    // Posée sur <body> : dans la page, elle passerait sous l'en-tête collant.
    const bar = document.createElement("div");
    bar.className = "reading-bar";
    bar.setAttribute("aria-hidden", "true");
    document.body.append(bar);

    let frame = 0;
    const draw = () => {
      frame = 0;
      const top = document.querySelector(start)?.getBoundingClientRect().top;
      const bottom = document.querySelector(end)?.getBoundingClientRect().top;
      if (top === undefined || bottom === undefined) return;
      const length = bottom - top - window.innerHeight;
      bar.style.transform = `scaleX(${length > 0 ? Math.min(1, Math.max(0, -top / length)) : 0})`;
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
      bar.remove();
    };
  }, [start, end]);

  return null;
}
