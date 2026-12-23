import type { AudienceEvent } from "@/lib/audience";

/** Appareil de l'éditeur : jamais compté (réglé depuis les statistiques de l'admin, ou ?ne-pas-me-compter=1). */
export const SKIP_KEY = "rempart-ne-pas-compter";

/** Compte un événement (totaux par jour, rien sur le visiteur). keepalive : survit au changement de page. */
export function countEvent(name: AudienceEvent, dossierId?: number): void {
  try {
    if (localStorage.getItem(SKIP_KEY) === "1") return;
  } catch {}
  fetch("/api/audience", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ e: name, i: dossierId }),
  }).catch(() => {});
}
