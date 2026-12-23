"use client";

import Link from "next/link";
import { useEffect, useRef, type ComponentProps } from "react";
import { usePlusStatus } from "@/components/PlusProvider";
import type { AudienceEvent } from "@/lib/audience";
import { countEvent } from "@/lib/audience-client";

/** Compte l'affichage d'une étape du parcours Rempart+, jamais pour un abonné. */
export function CountView({ event }: { event: AudienceEvent }) {
  const { plus, ready } = usePlusStatus();
  const done = useRef(false);
  useEffect(() => {
    if (!ready || plus || done.current) return;
    done.current = true;
    countEvent(event);
  }, [ready, plus, event]);
  return null;
}

/** Compte un encadré quand il apparaît vraiment à l'écran, une fois, jamais pour un abonné. */
export function CountSeen({ event }: { event: AudienceEvent }) {
  const { plus, ready } = usePlusStatus();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !ready || plus) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      countEvent(event);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ready, plus, event]);
  return <span ref={ref} aria-hidden className="block h-px" />;
}

/** Lien dont les clics sont comptés, jamais pour un abonné. dossierId : compte aussi l'enquête cliquée. */
export function CountedLink({
  event,
  dossierId,
  ...props
}: ComponentProps<typeof Link> & { event: AudienceEvent; dossierId?: number }) {
  const { plus } = usePlusStatus();
  return <Link {...props} onClick={() => (plus ? undefined : countEvent(event, dossierId))} />;
}
