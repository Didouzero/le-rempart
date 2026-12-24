"use client";

import { useEffect, useState } from "react";
import { SKIP_KEY } from "@/components/AudienceBeacon";
import { THEME_STORAGE_KEY } from "@/lib/theme";

type Theme = "light" | "dark";

/** Prévient les autres boutons de la page (en-tête fixe, menu mobile). */
const THEME_EVENT = "rempart-theme-change";

/** Compte le choix, sans rien garder sur le visiteur : une fois par visite et par sens, jamais dans l'admin. */
function countChoice(next: Theme) {
  if (window.location.pathname.startsWith("/admin")) return;
  const e = `theme-${next}`;
  try {
    if (localStorage.getItem(SKIP_KEY) === "1" || sessionStorage.getItem(`rempart-${e}`)) return;
    sessionStorage.setItem(`rempart-${e}`, "1");
  } catch {
    return;
  }
  fetch("/api/audience", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ e }),
  }).catch(() => {});
}

function currentTheme(): Theme {
  return document.documentElement.getAttribute("data-theme") === "light"
    ? "light"
    : "dark";
}

function MoonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className="h-5 w-5"
    >
      {/* Même poids visuel que la loupe et le compte : disque plus grand, rayons plus longs. */}
      <circle cx="12" cy="12" r="5" />
      <path d="M12 1.5v3M12 19.5v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1.5 12h3M19.5 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
    </svg>
  );
}

/** Bascule clair / sombre ; le choix est mémorisé sur l'appareil. */
export function ThemeToggle({
  className = "",
  withLabel = false,
  tabIndex,
}: {
  className?: string;
  /** Icône suivie du texte (menu mobile). */
  withLabel?: boolean;
  tabIndex?: number;
}) {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(currentTheme());
    const onChange = () => setTheme(currentTheme());
    window.addEventListener(THEME_EVENT, onChange);
    return () => window.removeEventListener(THEME_EVENT, onChange);
  }, []);

  function applyTheme(next: Theme) {
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Navigation privée : le choix vaut pour la page en cours.
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    countChoice(next);
    const root = document.documentElement;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const doc = document as Document & {
      startViewTransition?: (update: () => void) => { ready: Promise<void> };
    };

    if (reduced) {
      applyTheme(next);
      return;
    }

    // Cercle qui s'ouvre depuis le bouton jusqu'au coin le plus éloigné de l'écran.
    if (typeof doc.startViewTransition === "function") {
      const rect = event.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );
      const transition = doc.startViewTransition(() => applyTheme(next));
      transition.ready
        .then(() => {
          root.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${radius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 650,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            },
          );
        })
        .catch(() => {});
      return;
    }

    // Repli : fondu des couleurs.
    root.classList.add("theme-fading");
    applyTheme(next);
    window.setTimeout(() => root.classList.remove("theme-fading"), 500);
  }

  const label =
    theme === "dark" ? "Passer en mode clair" : "Passer en mode nuit";

  return (
    <button
      type="button"
      onClick={toggle}
      tabIndex={tabIndex}
      aria-label={label}
      title={label}
      className={
        withLabel
          ? className
          : `icon-bare inline-flex items-center justify-center p-2 text-white/80 transition-colors duration-300 hover:text-accent ${className}`
      }
    >
      {/* Avant hydratation, la lune : le bouton garde sa place sans clignoter. */}
      {theme === "dark" ? (
        <span key="sun" className="theme-icon inline-flex">
          <SunIcon />
        </span>
      ) : (
        <span key="moon" className="theme-icon inline-flex">
          <MoonIcon />
        </span>
      )}
      {withLabel ? (theme === "dark" ? "Mode clair" : "Mode nuit") : null}
    </button>
  );
}
