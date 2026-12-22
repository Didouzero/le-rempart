"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

type NewsletterSignupProps = {
  source?: string;
  compact?: boolean;
  /** inline : une ligne et le formulaire, sans cadre (aperçu d'enquête). */
  variant?: "default" | "footer" | "inline";
};

export function NewsletterSignup({
  source = "article",
  compact = false,
  variant = "default",
}: NewsletterSignupProps) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">(
    "idle",
  );
  const [message, setMessage] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");
    try {
      const res = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        emailed?: boolean;
      };
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error || "Inscription impossible. Réessayez.");
        return;
      }
      setStatus("ok");
      try {
        // Le bandeau d'inscription ne se montre plus à un inscrit.
        localStorage.setItem("rempart-nl", "1");
      } catch {}
      setMessage(
        data.emailed === false
          ? "Inscription enregistrée, mais l’e-mail de bienvenue n’a pas pu partir. Vérifiez plus tard ou contactez-nous."
          : "Inscription enregistrée. Vérifiez votre boîte (et les spams) pour le mail de bienvenue.",
      );
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("Erreur réseau. Réessayez.");
    }
  }

  const form = (
    <form
      onSubmit={onSubmit}
      className={`flex flex-row items-stretch gap-2 ${
        variant === "footer" ? "w-full max-w-lg" : ""
      }`}
    >
      <label className="sr-only" htmlFor={`nl-${source}`}>
        Adresse e-mail
      </label>
      <input
        id={`nl-${source}`}
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="votre@email.fr"
        className={
          variant === "footer"
            ? "min-w-0 flex-1 rounded-lg border border-white/20 bg-paper px-3 py-2.5 text-base text-ink outline-none placeholder:text-muted/70 focus:border-accent"
            : "min-w-0 flex-1 rounded-lg border border-white/20 bg-paper px-3 py-2.5 text-base text-ink outline-none placeholder:text-muted/70 focus:border-accent"
        }
      />
      <button
        type="submit"
        disabled={status === "loading"}
        className={
          variant === "footer"
            ? "font-display shrink-0 rounded-lg bg-accent px-5 py-2.5 text-sm tracking-[0.12em] text-ink transition hover:bg-accent-deep disabled:opacity-60"
            : "font-display shrink-0 rounded-lg bg-accent px-4 py-2.5 text-center text-sm tracking-[0.08em] text-ink transition hover:bg-accent-deep disabled:opacity-60"
        }
      >
        {status === "loading" ? "…" : "Je m'inscris"}
      </button>
    </form>
  );

  const statusLine = message ? (
    <p
      className={`text-sm ${
        status === "error" ? "text-red-300" : "text-accent"
      } ${variant === "footer" ? "mt-2" : "mt-2"}`}
      role="status"
    >
      {message}
    </p>
  ) : null;

  const notice = (
    <p className="mt-2 text-xs leading-snug text-white/60">
      Votre e-mail sert uniquement à vous envoyer la newsletter. Désabonnement à
      tout moment.{" "}
      <Link href="/confidentialite" className="underline">
        Confidentialité
      </Link>
    </p>
  );

  if (variant === "inline") {
    return (
      <div className="text-left">
        <p className="mb-3 text-sm leading-snug text-white/80">
          Pas encore prêt ? Recevez gratuitement l&apos;actu en 10 points,
          chaque matin à 7 heures.
        </p>
        {form}
        {statusLine}
        {notice}
      </div>
    );
  }

  if (variant === "footer") {
    return (
      <aside className="bg-ink text-paper" aria-label="Newsletter Le Rempart">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:px-6 sm:py-6">
          <div className="min-w-0 flex-1">
            <p className="font-display text-[0.92rem] tracking-[0.16em] text-accent">
              Rejoignez la newsletter gratuite
            </p>
            <p className="mt-1 text-sm leading-snug text-white/80 sm:text-base">
              Chaque matin, à 7 heures, les 10 infos essentielles de droite des
              dernières 24 heures.
            </p>
          </div>
          <div className="w-full min-w-0 sm:w-[min(100%,28rem)] sm:shrink-0">
            {form}
            {statusLine}
            {notice}
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      className={`newsletter-signup night-panel my-6 max-w-[42rem] border border-ink/15 bg-ink px-4 py-4 text-paper ${
        compact ? "my-5 py-3.5" : ""
      }`}
      aria-label="Newsletter Le Rempart"
      data-nl-signup
    >
      <p className="font-display text-[0.92rem] tracking-[0.16em] text-accent">
        Rejoignez la newsletter gratuite
      </p>
      <p className="mt-1.5 text-sm leading-snug text-white/80">
        Chaque matin, à 7 heures, les 10 infos essentielles de droite des
        dernières 24 heures.
      </p>
      <div className="mt-3">{form}</div>
      {statusLine}
      {notice}
    </aside>
  );
}
