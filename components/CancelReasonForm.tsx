"use client";

import { FormEvent, useState } from "react";
import {
  CANCEL_COMMENT_MAX,
  CANCEL_REASONS,
  type CancelReason,
} from "@/lib/cancel-reasons";

/** Question facultative, affichée une fois la résiliation enregistrée. */
export function CancelReasonForm({ token }: { token: string | null }) {
  const [reason, setReason] = useState<CancelReason | null>(null);
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "ok">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!reason) return;
    setStatus("loading");
    setError("");
    try {
      const res = await fetch("/api/plus/cancel/reason", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(token ? { token } : {}),
          reason,
          ...(reason === "autre" && comment.trim() ? { comment } : {}),
        }),
      });
      if (res.ok) {
        setStatus("ok");
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error || "Envoi impossible. Réessayez.");
    } catch {
      setError("Erreur réseau. Réessayez.");
    }
    setStatus("idle");
  }

  if (status === "ok") {
    return (
      <p className="text-sm text-ink" role="status">
        Merci, votre réponse nous aide à améliorer Rempart+.
      </p>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-3 border-t border-ink/15 pt-5"
    >
      <fieldset>
        <legend className="font-headline text-xl">Pourquoi partez-vous ?</legend>
        <p className="mt-1 text-sm text-muted">
          Réponse facultative, transmise à la rédaction sans votre adresse.
        </p>
        <div className="mt-2 flex flex-col">
          {(Object.keys(CANCEL_REASONS) as CancelReason[]).map((key) => (
            <label key={key} className="flex cursor-pointer items-center gap-3 py-2 text-base">
              <input
                type="radio"
                name="cancel-reason"
                value={key}
                checked={reason === key}
                onChange={() => setReason(key)}
                className="h-4 w-4 shrink-0 accent-accent"
              />
              {CANCEL_REASONS[key]}
            </label>
          ))}
        </div>
      </fieldset>
      {reason === "autre" ? (
        <textarea
          aria-label="Votre raison"
          rows={3}
          maxLength={CANCEL_COMMENT_MAX}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Dites-nous en plus"
          className="rounded-lg border border-ink/15 bg-paper px-3 py-3 text-base outline-none focus:border-accent"
        />
      ) : null}
      <button
        type="submit"
        disabled={!reason || status === "loading"}
        className="btn-ink font-display rounded-lg bg-ink px-5 py-3 text-sm tracking-[0.14em] text-paper transition hover:bg-accent hover:text-ink disabled:opacity-60"
      >
        {status === "loading" ? "…" : "Envoyer ma réponse"}
      </button>
      {error ? (
        <p className="text-sm text-red-700" role="alert">{error}</p>
      ) : null}
    </form>
  );
}
