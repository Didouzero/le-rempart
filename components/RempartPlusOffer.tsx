import Image from "next/image";
import Link from "next/link";
import { HideForPlus, ShowForPlus } from "@/components/PlusProvider";
import { RempartPlusCheckout } from "@/components/RempartPlusCheckout";
import { getStripePublishableKey, isStripeConfigured } from "@/lib/stripe";

const PERKS = [
  {
    kicker: "Chaque matin",
    title: "Le Brief approfondi",
    text: "Chaque matin, les 10 infos essentielles complètes des dernières 24 heures et tout ce que les autres médias glissent sous le tapis.",
  },
  {
    kicker: "Exclusif",
    title: "Dossiers & enquêtes",
    text: "Chaque mercredi et samedi, des enquêtes et révélations privées. Des dossiers exclusifs à garder, à envoyer, à relire.",
  },
  {
    kicker: "Soutien",
    title: "Un média indépendant",
    text: "Ni actionnaire ni subvention : votre abonnement finance directement Le Rempart et sa liberté de ton.",
  },
] as const;

type RempartPlusOfferProps = {
  /** Omis sur les pages en cache : le statut est lu côté navigateur. */
  alreadyPlus?: boolean;
  status?: "success" | "canceled" | null;
  showHowItWorks?: boolean;
  titleAs?: "h1" | "h2";
  /** Page d'abonnement : champ e-mail dès le haut, au lieu du panneau en bas de page. */
  joinOnTop?: boolean;
  /** Enquête d'où vient le lecteur, rappelée en tête. */
  dossier?: { publicId: number; title: string } | null;
};

export function RempartPlusOffer({
  alreadyPlus,
  status = null,
  showHowItWorks = true,
  titleAs = "h1",
  joinOnTop = false,
  dossier = null,
}: RempartPlusOfferProps) {
  const Title = titleAs;
  return (
    <div>
      <section className="relative overflow-hidden rounded-lg bg-ink px-5 py-12 text-paper shadow-[var(--shadow-soft)] sm:px-10 sm:py-16">
        <Image
          src="/rempart-plus-hero.jpg"
          alt=""
          fill
          sizes="(min-width: 1024px) 72rem, 100vw"
          className="object-cover object-[center_35%]"
          priority={titleAs === "h1"}
        />
        <div className="pointer-events-none absolute inset-0 bg-black/76" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/55 via-black/20 to-black/35" />
        <div className="relative z-10">
          <p className="font-display text-[0.95rem] tracking-[0.16em] text-accent">
            Le Rempart+
          </p>
          <Title className="font-headline mt-3 max-w-3xl text-[2.1rem] leading-[1.08] sm:text-5xl md:text-[3.4rem]">
            {dossier ? "Lisez la suite de l'enquête." : "L'information que les autres n'ont pas."}
          </Title>
          {dossier ? (
            <p className="font-headline mt-5 max-w-2xl border-l-2 border-accent pl-4 text-lg leading-snug sm:text-xl">
              {dossier.title}
            </p>
          ) : null}
          <p className="mt-5 max-w-2xl text-base text-white/80 sm:text-lg">
            {dossier
              ? "Votre abonnement ouvre cette enquête, toutes les autres et le Brief approfondi chaque matin."
              : "Pour le prix d’un café, levez le rideau sur nos enquêtes, nos dossiers privés et nos révélations documentées, et recevez l'actualité détaillée chaque matin."}
          </p>
          <div className="mt-8 flex flex-wrap items-end gap-4">
            <p className="font-display text-5xl leading-none tracking-[0.04em] text-accent">
              4,90&nbsp;€
            </p>
            <p className="pb-1 text-sm text-white/70">
              / mois · sans engagement · résiliable en ligne à tout moment
            </p>
          </div>
          {alreadyPlus ? null : joinOnTop ? (
            <div id="rejoindre" className="max-w-md scroll-mt-24">
              <RempartPlusCheckout
              configured={isStripeConfigured()}
              publishableKey={getStripePublishableKey()}
              status={status}
              dossierId={dossier?.publicId}
            />
            </div>
          ) : (
            <HideForPlus>
            <a
              href="#rejoindre"
              className="font-display mt-7 inline-flex items-center rounded-lg bg-accent px-6 py-3 text-[1rem] tracking-[0.07em] text-ink no-underline hover:bg-accent-deep hover:no-underline"
            >
              Je m&apos;abonne
            </a>
            </HideForPlus>
          )}
        </div>
      </section>

      {alreadyPlus === undefined ? (
        <ShowForPlus>
          <p className="mt-8 rounded-lg border border-accent/50 bg-accent/15 px-5 py-4 text-ink">
            Vous êtes déjà connecté en Rempart+.{" "}
            <Link
              href="/rubriques/enquetes"
              className="underline decoration-accent"
            >
              Accéder aux enquêtes
            </Link>
            .
          </p>
        </ShowForPlus>
      ) : alreadyPlus ? (
        <p className="mt-8 rounded-lg border border-accent/50 bg-accent/15 px-5 py-4 text-ink">
          Vous êtes déjà connecté en Rempart+.{" "}
          <Link
            href="/rubriques/enquetes"
            className="underline decoration-accent"
          >
            Accéder aux enquêtes
          </Link>
          .
        </p>
      ) : null}

      <section className="mt-10 grid gap-4 md:grid-cols-3">
        {PERKS.map((perk, i) => (
          <article
            key={perk.title}
            className="rounded-lg border border-ink/10 bg-card/55 p-5 shadow-[var(--shadow-soft)]"
          >
            <p className="font-display text-xs tracking-[0.18em] text-gold">
              0{i + 1} · {perk.kicker}
            </p>
            <h3 className="font-headline mt-2 text-[1.4rem] leading-tight">
              {perk.title}
            </h3>
            <p className="mt-3 text-[0.95rem] text-muted">{perk.text}</p>
          </article>
        ))}
      </section>

      <section className={`mt-12 grid gap-8 lg:items-start ${joinOnTop ? "" : "lg:grid-cols-[1.1fr_0.9fr]"}`}>
        <div>
          <p className="section-kicker">Pourquoi s’abonner</p>
          <h3 className="font-headline mt-2 text-3xl leading-tight sm:text-4xl">
            Financez un média qui pense comme vous.
          </h3>
          <div className="mt-6 space-y-4 text-ink">
            <p>
              La newsletter gratuite donne les gros titres du jour. La
              newsletter premium creuse chaque dossier en profondeur pour vous
              donner une longueur d&apos;avance.
            </p>
            <p>
              Un nouveau dossier exclusif est disponible chaque mercredi et
              samedi : subventions cachées, fraudes politiques, scandales
              migratoires. Des enquêtes documentées, que vous ne lirez pas
              ailleurs.
            </p>
          </div>
          <p className="mt-6 text-sm text-muted">
            Déjà abonné ?{" "}
            <Link href="/connexion" className="underline decoration-accent">
              Connectez-vous avec votre e-mail
            </Link>{" "}
            — pas de mot de passe à retenir.
          </p>
        </div>

        {joinOnTop ? null : (
        <div
          id="rejoindre"
          className="night-panel scroll-mt-24 rounded-lg border border-ink bg-ink p-6 text-paper sm:p-8"
        >
          <p className="font-display text-[1.05rem] tracking-[0.18em] text-accent">
            Rejoindre le Rempart+
          </p>
          <p className="mt-2 text-white/80">
            Entrez l’e-mail qui servira de clé d’accès. Après le paiement, vous
            êtes connecté tout de suite — et vous pourrez revenir quand vous
            voulez via un lien envoyé dans votre boîte.
          </p>
          <RempartPlusCheckout
            configured={isStripeConfigured()}
            publishableKey={getStripePublishableKey()}
            status={status}
          />
        </div>
        )}
      </section>

      {showHowItWorks ? (
        <>
          <section className="mt-14 border-t border-ink/15 pt-10">
            <h3 className="font-headline text-2xl leading-tight">
              Que se passe-t-il après mon abonnement ?
            </h3>
            <ol className="mt-5 list-none space-y-4 p-0">
              <li className="flex gap-4">
                <span className="font-display text-accent">1</span>
                <p>
                  Vous payez 4,90&nbsp;€/mois avec l’e-mail de votre choix. Pas
                  de compte à « créer », aucun mot de passe à retenir.
                </p>
              </li>
              <li className="flex gap-4">
                <span className="font-display text-accent">2</span>
                <p>
                  Cet e-mail devient votre accès Le Rempart+. Après votre
                  paiement, vous atterrissez directement dans votre espace
                  abonnés, et vous bénéficiez de tous les avantages du Rempart+.
                </p>
              </li>
              <li className="flex gap-4">
                <span className="font-display text-accent">3</span>
                <p>
                  Si vous changez d&apos;appareil, reconnectez-vous simplement
                  grâce à votre e-mail via le bouton{" "}
                  <Link
                    href="/connexion"
                    className="underline decoration-accent"
                  >
                    Se connecter
                  </Link>{" "}
                  en haut à droite.
                </p>
              </li>
            </ol>
          </section>

          <section className="mt-10 border-t border-ink/15 pt-10">
            <h3 className="font-headline text-2xl leading-tight">
              Que se passe-t-il si je veux résilier ?
            </h3>
            <p className="mt-5 text-ink">
              Rendez-vous sur la page{" "}
              <Link href="/resilier" className="underline decoration-accent">
                Résilier Rempart+
              </Link>
              , aussi accessible en bas de chaque page du site et de nos mails.
              Aucun nouveau prélèvement n&apos;est effectué, et votre accès
              reste ouvert jusqu&apos;à la fin de la période déjà payée.
            </p>
          </section>
        </>
      ) : null}
    </div>
  );
}
