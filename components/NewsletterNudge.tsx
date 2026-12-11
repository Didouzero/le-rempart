"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

/**
 * Bandeau discret d'inscription à la newsletter : il glisse en bas de l'écran quand le
 * lecteur a lu la moitié de l'article, au plus une fois par mois et par navigateur,
 * jamais pour un inscrit, et s'efface dès que l'encart de fin d'article est à l'écran.
 * Seule une date est gardée dans le navigateur (localStorage), rien n'est envoyé.
 */
const SEEN_KEY = "rempart-nl-nudge";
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

export function NewsletterNudge({ target = ".article-dropcap" }: { target?: string }) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!canShow()) return;
    const body = document.querySelector(target);
    if (!body) return;
    let shown = false;
    let endVisible = false;

    const end = document.querySelector("[data-nl-signup]");
    const io = end
      ? new IntersectionObserver(([entry]) => {
          endVisible = entry.isIntersecting;
          if (endVisible) setOpen(false);
        })
      : null;
    if (end && io) io.observe(end);

    const onScroll = () => {
      // Pas tant que le bandeau cookies attend une réponse : les deux se chevaucheraient.
      if (shown || endVisible || document.querySelector('[role="dialog"][aria-label="Cookies"]')) return;
      const rect = body.getBoundingClientRect();
      const read = window.innerHeight - rect.top;
      if (read < rect.height * 0.5) return;
      shown = true;
      setOpen(true);
      try {
        localStorage.setItem(SEEN_KEY, String(Date.now()));
      } catch {}
      fetch("/api/audience", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ e: "nl-banner" }),
      }).catch(() => {});
      window.removeEventListener("scroll", onScroll);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      io?.disconnect();
    };
  }, [target]);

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
        body: JSON.stringify({ email, source: "article-banner" }),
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
      className={`fixed inset-x-3 bottom-3 z-40 mx-auto max-w-[34rem] transition-all duration-300 sm:bottom-5 ${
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
          className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-lg leading-none text-white/60 transition hover:bg-white/10 hover:text-white"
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
            <p className="pr-8 font-display text-[0.85rem] tracking-[0.16em] text-accent">
              L&apos;actu en 10 points, chaque matin
            </p>
            <p className="mt-1 pr-6 text-sm leading-snug text-white/80">
              Les infos essentielles de droite des dernières 24 heures, gratuit, dans votre boîte à 7 heures.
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
                onChange={(e) => setEmail(e.target.value)}
                placeholder="votre@email.fr"
                className="min-w-0 flex-[2] rounded-lg border border-white/20 bg-paper px-3 py-2 text-sm text-ink outline-none placeholder:text-muted/70 focus:border-accent"
              />
              <button
                type="submit"
                disabled={status === "loading"}
                className="font-display min-w-0 flex-1 rounded-lg bg-accent px-2 py-2 text-center text-[0.72rem] tracking-[0.1em] text-ink transition hover:bg-accent-deep disabled:opacity-60 sm:text-xs"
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
