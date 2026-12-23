"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import type { NudgePitch } from "@/lib/nudge-pitch";

/**
 * Bandeau discret d'inscription à la newsletter : il glisse en bas de l'écran quand le
 * lecteur a lu la moitié de l'article, au plus une fois par mois et par navigateur,
 * jamais pour un inscrit, et s'efface dès que l'encart de fin d'article est à l'écran.
 * Il attend la réponse au bandeau cookies de Google et se pose au-dessus de l'ancre
 * publicitaire (--ancre-h) : le 14/12/2026, elle recouvrait le champ e-mail sur téléphone.
 * Seule une date est gardée dans le navigateur (localStorage), rien n'est envoyé.
 */
// « -2 » : les lecteurs qui ont eu le bandeau recouvert par la pub le revoient une fois.
// « -3 » : texte lié à l'article depuis le 23/12/2026 (0 inscription sur 3 300 affichages avant).
const SEEN_KEY = "rempart-nl-nudge-3";
const SUBSCRIBED_KEY = "rempart-nl";
const COOLDOWN_MS = 30 * 86_400_000;

function canShow(): boolean {
  try {
    if (localStorage.getItem(SUBSCRIBED_KEY) === "1") return false;
    const seen = Number(localStorage.getItem(SEEN_KEY) || 0);
    return !seen || Date.now() - seen > COOLDOWN_MS;
  } catch {
    return false;
  }
}

type TcfApi = (cmd: string, version: number, cb: (data: { eventStatus?: string } | null, ok: boolean) => void) => void;

function count(event: string, variant: NudgePitch["variant"]) {
  try {
    if (localStorage.getItem("rempart-ne-pas-compter") === "1") return;
  } catch {}
  fetch("/api/audience", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ e: event, v: variant }),
  }).catch(() => {});
}

export function NewsletterNudge({ pitch, target = ".article-dropcap" }: { pitch: NudgePitch; target?: string }) {
  const { headline, variant } = pitch;
  const touched = useRef(false);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [message, setMessage] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);

  // Le bouton « remonter » s'efface tant que le bandeau est ouvert : il couvrait sa croix.
  useEffect(() => {
    if (!open) return;
    document.documentElement.dataset.nlNudge = "1";
    return () => {
      delete document.documentElement.dataset.nlNudge;
    };
  }, [open]);

  useEffect(() => {
    if (!canShow()) return;
    const body = document.querySelector(target);
    if (!body) return;
    let shown = false;
    let endVisible = false;
    let consentPending = false;
    let stopped = false;

    const end = document.querySelector("[data-nl-signup]");
    const io = end
      ? new IntersectionObserver(([entry]) => {
          endVisible = entry.isIntersecting;
          // Jamais sous les doigts d'un lecteur en train d'écrire son adresse.
          if (endVisible && !panelRef.current?.contains(document.activeElement)) setOpen(false);
        })
      : null;
    if (end && io) io.observe(end);

    const ready = () => {
      const rect = body.getBoundingClientRect();
      const read = window.innerHeight - rect.top;
      // Pas tant que le bandeau cookies de Google attend une réponse : il couvre tout l'écran.
      return !shown && !endVisible && !consentPending && read >= rect.height * 0.5;
    };
    // Une courte pause avant d'ouvrir : un défilement rapide jusqu'en bas ne consomme pas le mois.
    let pause = 0;
    const onScroll = () => {
      if (pause || !ready()) return;
      pause = window.setTimeout(() => {
        pause = 0;
        if (ready()) show();
      }, 1200);
    };
    const show = () => {
      shown = true;
      setOpen(true);
      try {
        localStorage.setItem(SEEN_KEY, String(Date.now()));
      } catch {}
      count("nl-banner", variant);
      window.removeEventListener("scroll", onScroll);
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // Sans CMP (bloqueur de pub, abonné Rempart+), rien à attendre.
    let tries = 0;
    const timer = window.setInterval(() => {
      const api = (window as Window & { __tcfapi?: TcfApi }).__tcfapi;
      if (!api) {
        if (++tries > 40) window.clearInterval(timer);
        return;
      }
      window.clearInterval(timer);
      api("addEventListener", 2, (data, ok) => {
        if (stopped || !ok || !data) return;
        consentPending = data.eventStatus === "cmpuishown";
        if (!consentPending) onScroll();
      });
    }, 250);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.clearTimeout(pause);
      window.removeEventListener("scroll", onScroll);
      io?.disconnect();
    };
  }, [target, variant]);

  function close() {
    setClosing(true);
    setTimeout(() => setOpen(false), 250);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");
    try {
      const res = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source: `article-banner-${variant}` }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error || "Inscription impossible. Réessayez.");
        return;
      }
      setStatus("ok");
      try {
        localStorage.setItem(SUBSCRIBED_KEY, "1");
      } catch {}
      setTimeout(close, 3500);
    } catch {
      setStatus("error");
      setMessage("Erreur réseau. Réessayez.");
    }
  }

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      style={{ bottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px) + var(--ancre-h, 0px))" }}
      className={`fixed inset-x-3 z-[10045] mx-auto max-w-[34rem] transition-all duration-300 ${
        closing ? "translate-y-4 opacity-0" : "animate-fade-up"
      }`}
      role="dialog"
      aria-label="Inscription à la newsletter"
    >
      <div className="night-panel relative rounded-xl border border-white/10 bg-ink px-4 pb-3.5 pt-3.5 text-paper shadow-[0_12px_40px_rgba(0,0,0,0.35)] sm:px-5">
        <button
          type="button"
          onClick={close}
          aria-label="Fermer"
          className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-full text-xl leading-none text-white/60 transition hover:bg-white/10 hover:text-white"
        >
          ×
        </button>
        {status === "ok" ? (
          <p className="py-2 pr-8 text-sm text-white/90" role="status">
            <span className="font-display tracking-[0.12em] text-accent">C&apos;est noté.</span>{" "}
            Premier brief demain à 7 heures. Pensez à regarder vos spams.
          </p>
        ) : (
          <>
            <p className="font-headline pr-8 text-[1.1rem] font-bold leading-[1.25] text-white">{headline}</p>
            <p className="mt-1 pr-6 text-sm leading-snug text-white/80">
              Nos articles et l&apos;essentiel de l&apos;actu en 10 points, à 7 heures dans votre boîte mail. Gratuit.
            </p>
            <form onSubmit={onSubmit} className="mt-2.5 flex gap-2">
              <label className="sr-only" htmlFor="nl-nudge">
                Adresse e-mail
              </label>
              <input
                id="nl-nudge"
                type="email"
                required
                autoComplete="email"
                value={email}
                onFocus={() => {
                  if (touched.current) return;
                  touched.current = true;
                  count("nl-champ", variant);
                }}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="votre@email.fr"
                className="min-w-0 flex-1 rounded-lg border border-white/20 bg-paper px-3 py-2.5 text-base text-ink outline-none placeholder:text-muted/70 focus:border-accent"
              />
              <button
                type="submit"
                disabled={status === "loading"}
                className="font-display shrink-0 rounded-lg bg-accent px-4 py-2.5 text-center text-sm tracking-[0.08em] text-ink transition hover:bg-accent-deep disabled:opacity-60"
              >
                {status === "loading" ? "…" : "Je m'inscris"}
              </button>
            </form>
            {message ? (
              <p className="mt-1.5 text-xs text-red-300" role="status">
                {message}
              </p>
            ) : (
              <p className="mt-1.5 text-[0.7rem] leading-snug text-white/50">
                Désabonnement en un clic.{" "}
                <Link href="/confidentialite" className="underline">
                  Confidentialité
                </Link>
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
