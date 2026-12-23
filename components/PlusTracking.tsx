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

/** Lien dont les clics sont comptés, jamais pour un abonné. dossierId : compte aussi l'enquête cliquée. */
export function CountedLink({
  event,
  dossierId,
  ...props
}: ComponentProps<typeof Link> & { event: AudienceEvent; dossierId?: number }) {
  const { plus } = usePlusStatus();
  return <Link {...props} onClick={() => (plus ? undefined : countEvent(event, dossierId))} />;
}
