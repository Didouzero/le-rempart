"use client";

import Image from "next/image";
import { usePlus } from "@/components/PlusProvider";

/**
 * Logo du site. Les abonnés Rempart+ connectés voient un « + » doré à côté : il est posé
 * hors du flux, donc son arrivée ne décale rien. Mêmes proportions que logo-rempart-plus.png.
 */
export function BrandWordmark({ className = "", priority = false }: { className?: string; priority?: boolean }) {
  const plus = usePlus();
  return (
    <span className={`relative block ${className}`}>
      <Image
        src="/logo-wordmark.png"
        alt={plus ? "Le Rempart+" : "Le Rempart"}
        width={791}
        height={127}
        className="h-auto w-full"
        priority={priority}
      />
      {plus ? (
        <svg
          viewBox="0 0 100 100"
          className="absolute left-[98.9%] top-1/2 w-[6.8%] -translate-y-1/2 fill-accent"
          aria-hidden
        >
          <path d="M37 0h26v37h37v26H63v37H37V63H0V37h37z" />
        </svg>
      ) : null}
    </span>
  );
}
