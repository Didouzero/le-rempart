"use client";

import Script from "next/script";
import { usePlusStatus } from "@/components/PlusProvider";

/** Compte AdSense du Rempart (identifiant public, le même que dans ads.txt). */
export const ADSENSE_CLIENT =
  process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim() || "ca-pub-4084740211919633";

/**
 * Annonces automatiques Google AdSense : Google place lui-même les pubs, réglées
 * depuis le compte AdSense. Jamais pour les abonnés Rempart+ : le script ne se
 * charge qu'une fois leur statut connu.
 */
export function AdsenseAuto() {
  const { plus, ready } = usePlusStatus();
  if (!ready || plus) return null;
  return (
    <Script
      id="adsense-auto"
      async
      strategy="afterInteractive"
      crossOrigin="anonymous"
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
    />
  );
}
