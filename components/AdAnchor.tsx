"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ADSENSE_CLIENT } from "@/components/AdSlot";
import { usePlusStatus } from "@/components/PlusProvider";
import { isAdFree } from "@/lib/ad-free";

/** Bloc AdSense « Ancre maison bas d'écran » (display, créé le 14/12/2026). */
const ANCHOR_SLOT = "6797508793";
const CLOSED_KEY = "rempart-ancre-fermee";
/** Place réservée en bas de l'écran : bande de 58 px et ses onglets « Publicité » et croix. */
const RESERVED = 90;

/**
 * Ancre maison : une bannière fine (320×50) collée en bas de l'écran sur téléphone et tablette,
 * à la place de l'ancre automatique de Google, trop grande. Elle n'apparaît qu'après un peu
 * de défilement, se ferme d'une croix pour le reste de la visite, disparaît si Google n'a
 * rien à afficher, et jamais pour les abonnés Rempart+.
 */
/** Démontée sur les pages sans pub : une nouvelle bannière est demandée au retour sur une page normale. */
export function AdAnchor() {
  return isAdFree(usePathname()) ? null : <Anchor />;
}

function Anchor() {
  const { plus, ready } = usePlusStatus();
  const [closed, setClosed] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  const [unfilled, setUnfilled] = useState(false);
  const insRef = useRef<HTMLModElement>(null);
  const pushed = useRef(false);

  useEffect(() => {
    try {
      setClosed(sessionStorage.getItem(CLOSED_KEY) === "1");
    } catch {
      setClosed(false);
    }
    const onScroll = () => {
      if (window.scrollY > 300) setScrolled(true);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const active = ready && !plus && !closed;
  // En développement Google ne sert rien : on garde la bande pour juger de sa forme.
  const visible = active && scrolled && (!unfilled || process.env.NODE_ENV !== "production");

  // La bannière est demandée dès que l'ancre peut s'afficher, pour être prête au défilement.
  useEffect(() => {
    const ins = insRef.current;
    if (!active || !ins || pushed.current) return;
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    pushed.current = true;
    try {
      ((window as Window & { adsbygoogle?: unknown[] }).adsbygoogle ||= []).push({});
    } catch {}
    const watch = new MutationObserver(() => {
      if (ins.getAttribute("data-ad-status") === "unfilled") setUnfilled(true);
    });
    watch.observe(ins, { attributes: true, attributeFilter: ["data-ad-status"] });
    return () => watch.disconnect();
  }, [active]);

  // Le bouton « remonter » et le bas de page se décalent pour ne jamais recouvrir la pub.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--ancre-h", visible ? `${RESERVED}px` : "0px");
    return () => {
      root.style.setProperty("--ancre-h", "0px");
    };
  }, [visible]);

  if (!active) return null;

  const close = () => {
    setClosed(true);
    try {
      sessionStorage.setItem(CLOSED_KEY, "1");
    } catch {}
  };

  return (
    <div
      aria-label="Publicité"
      className={`fixed inset-x-0 bottom-0 z-[10040] border-t border-rule bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_rgba(0,0,0,0.18)] transition-transform duration-300 lg:hidden ${
        visible ? "translate-y-0" : "pointer-events-none translate-y-full"
      }`}
    >
      <span className="absolute -top-6 left-2 flex h-6 items-center rounded-t-md border border-b-0 border-rule bg-card px-2 text-[9px] uppercase tracking-[0.14em] text-muted">
        Publicité
      </span>
      <button
        type="button"
        onClick={close}
        aria-label="Fermer la publicité"
        className="absolute -top-7 right-2 flex h-7 w-9 items-center justify-center rounded-t-md border border-b-0 border-rule bg-card text-muted hover:text-ink"
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
        </svg>
      </button>
      <div className="mx-auto flex h-[57px] items-center justify-center">
        <ins
          ref={insRef}
          className="adsbygoogle"
          style={{ display: "inline-block", width: 320, height: 50 }}
          data-ad-client={ADSENSE_CLIENT}
          data-ad-slot={ANCHOR_SLOT}
        />
      </div>
    </div>
  );
}
