import type { CandidateFiche } from "@/lib/presidentielle/types";

/**
 * Photo d'un candidat dans un cadre imposé. Un portrait serré (fit « contain ») est montré en
 * entier, posé sur une version floue de lui-même : ni tête ni menton coupés.
 */
export function CandidatePhoto({
  photo,
  alt,
  className = "",
}: {
  photo: NonNullable<CandidateFiche["photo"]>;
  alt: string;
  className?: string;
}) {
  if (photo.fit !== "contain") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo.url} alt={alt} loading="lazy" className={`h-full w-full object-cover object-top ${className}`} />;
  }
  return (
    <span className="relative block h-full w-full overflow-hidden bg-[#1a1815]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt="" aria-hidden loading="lazy" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-55 blur-xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt={alt} loading="lazy" className={`relative h-full w-full object-contain object-bottom ${className}`} />
    </span>
  );
}
