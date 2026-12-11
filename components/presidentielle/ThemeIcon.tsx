import type { ThemeKey } from "@/lib/presidentielle/themes";

/** Icônes des thèmes, dessinées en traits fins sur une même grille de 24 px. */
const PATHS: Record<ThemeKey, React.ReactNode> = {
  securite: (
    <>
      <path d="M12 2.5l7.5 3v5.6c0 4.6-3.1 8.6-7.5 10.4-4.4-1.8-7.5-5.8-7.5-10.4V5.5z" />
      <path d="M12 8.2l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" />
    </>
  ),
  immigration: (
    <>
      <rect x="5" y="2.5" width="14" height="19" rx="2" />
      <circle cx="12" cy="10" r="3.2" />
      <path d="M8.8 10h6.4M12 6.8c1 .9 1 5.5 0 6.4M12 6.8c-1 .9-1 5.5 0 6.4M8.5 17h7" />
    </>
  ),
  economie: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="1.8" />
      <circle cx="12" cy="12" r="2.8" />
      <path d="M6 9.2h.01M18 14.8h.01" />
    </>
  ),
  fiscalite: (
    <>
      <path d="M6 2.5h8.5l4 4V21a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V3a.5.5 0 0 1 .5-.5z" />
      <path d="M14.5 2.5v4h4M9 17l6-7" />
      <circle cx="9.5" cy="10.8" r="1.2" />
      <circle cx="14.5" cy="16.2" r="1.2" />
    </>
  ),
  retraites: (
    <path d="M7 2.5h10M7 21.5h10M8 2.5c0 4.5 4 5.5 4 9.5s-4 5-4 9.5M16 2.5c0 4.5-4 5.5-4 9.5s4 5 4 9.5M9.5 18.5h5" />
  ),
  energie: <path d="M13.2 2.5L5.5 13.5h6l-1 8 7.8-11h-6z" />,
  europe: (
    <g fill="currentColor" stroke="none">
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return <circle key={i} cx={12 + 7.8 * Math.sin(a)} cy={12 - 7.8 * Math.cos(a)} r={1.15} />;
      })}
    </g>
  ),
  justice: (
    <>
      <path d="M12 3v18M7 21h10M4.5 7h15M12 4.5l-7.5 2.5M12 4.5l7.5 2.5" />
      <path d="M4.5 7l-2.5 6a2.5 2.5 0 0 0 5 0zM19.5 7l-2.5 6a2.5 2.5 0 0 0 5 0z" />
    </>
  ),
  education: (
    <path d="M12 6.5c-2-1.6-5-2-8.5-1.5v13c3.5-.5 6.5-.1 8.5 1.5 2-1.6 5-2 8.5-1.5V5c-3.5-.5-6.5-.1-8.5 1.5zM12 6.5v13" />
  ),
  sante: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M12 7.5v9M7.5 12h9" />
    </>
  ),
};

export function ThemeIcon({ theme, size = 44, className = "" }: { theme: ThemeKey; size?: number; className?: string }) {
  return (
    <span className={`pres-ico ${className}`} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {PATHS[theme]}
      </svg>
    </span>
  );
}
