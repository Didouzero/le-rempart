import type { CSSProperties } from "react";
import type { CandidateFiche } from "@/lib/presidentielle/types";

type Photo = NonNullable<CandidateFiche["photo"]>;

/**
 * Cadrage d'une photo en plan large dans un cadre donné, à partir de la position du visage :
 * le visage est centré en largeur, placé à `eyeY` de la hauteur, et assez grand pour occuper au
 * moins `target` de la hauteur du cadre. Le cadre est toujours plein : jamais de bande ni de flou.
 */
function frame(photo: Photo, aspect: number, target: number, eyeY: number): CSSProperties | null {
  const f = photo.focus;
  const r = photo.ratio;
  if (!f || !r) return null;
  // Tailles en hauteurs de cadre : l'image couvre au moins le cadre, puis grossit pour le visage.
  const cover = Math.max(1, aspect / r);
  const h = Math.max(cover, target / f.h);
  const w = h * r;
  const left = Math.min(0, Math.max(aspect - w, aspect / 2 - f.x * w));
  const top = Math.min(0, Math.max(1 - h, eyeY - f.y * h));
  return {
    position: "absolute",
    maxWidth: "none",
    width: `${(w / aspect) * 100}%`,
    height: `${h * 100}%`,
    left: `${(left / aspect) * 100}%`,
    top: `${top * 100}%`,
  };
}

/**
 * Photo d'un candidat dans un cadre imposé (rapport largeur / hauteur `aspect`). Une photo en plan
 * large avec `focus` est cadrée sur le visage ; sinon, repli : portrait serré (« contain ») montré
 * en entier sur un fond flou, ou image simplement remplie par le haut.
 */
export function CandidatePhoto({
  photo,
  alt,
  aspect = 4 / 3,
  target = 0.24,
  eyeY = 0.36,
  className = "",
  lazy = true,
}: {
  photo: Photo;
  alt: string;
  aspect?: number;
  target?: number;
  eyeY?: number;
  className?: string;
  lazy?: boolean;
}) {
  const style = frame(photo, aspect, target, eyeY);
  const loading = lazy ? "lazy" : undefined;
  if (style) {
    return (
      <span className="relative block h-full w-full overflow-hidden bg-[#1a1815]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.url} alt={alt} loading={loading} style={style} className={className} />
      </span>
    );
  }
  if (photo.fit !== "contain") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo.url} alt={alt} loading={loading} className={`h-full w-full object-cover object-top ${className}`} />;
  }
  return (
    <span className="relative block h-full w-full overflow-hidden bg-[#1a1815]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt="" aria-hidden loading={loading} className="absolute inset-0 h-full w-full scale-125 object-cover opacity-55 blur-xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt={alt} loading={loading} className={`relative h-full w-full object-contain object-bottom ${className}`} />
    </span>
  );
}

/** Visage rond (trombinoscope, comparatifs) : la même photo, resserrée sur le visage. */
export function CandidateFace({ photo, className = "" }: { photo: Photo; className?: string }) {
  return (
    <span className={`block overflow-hidden rounded-full ${className}`}>
      <CandidatePhoto photo={photo} alt="" aspect={1} target={0.36} eyeY={0.43} />
    </span>
  );
}
