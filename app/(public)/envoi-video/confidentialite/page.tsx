import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Confidentialité d'Envoi Droitocratie",
  description:
    "Données YouTube utilisées par l'outil interne Envoi Droitocratie.",
  path: "/envoi-video/confidentialite",
  noIndex: true,
});

export default function EnvoiVideoConfidentialitePage() {
  return (
    <article className="prose-article max-w-3xl animate-fade-up">
      <h1 className="font-headline text-3xl sm:text-4xl">
        Politique de confidentialité d&apos;Envoi Droitocratie
      </h1>
      <p className="mt-4">
        Cette page concerne uniquement{" "}
        <Link href="/envoi-video">Envoi Droitocratie</Link>, l&apos;outil
        interne qui met en ligne nos vidéos sur nos chaînes YouTube. Il utilise
        les services API YouTube. Les règles de Google s&apos;appliquent aussi :{" "}
        <a href="https://policies.google.com/privacy" rel="noopener noreferrer" target="_blank">
          règles de confidentialité de Google
        </a>
        .
      </p>

      <h2>Données utilisées</h2>
      <ul>
        <li>le nom et l&apos;identifiant de la chaîne YouTube autorisée ;</li>
        <li>
          l&apos;identifiant, le titre et l&apos;état des vidéos envoyées par
          l&apos;outil ;
        </li>
        <li>la clé d&apos;autorisation fournie par Google.</li>
      </ul>
      <p>
        L&apos;outil ne voit jamais le mot de passe du compte Google et ne
        collecte aucune donnée sur les spectateurs des chaînes.
      </p>

      <h2>Usage</h2>
      <p>
        Ces données servent seulement à envoyer les vidéos sur la bonne chaîne et
        à vérifier leur mise en ligne. Elles ne servent ni à la publicité, ni au
        profilage, ni à l&apos;entraînement d&apos;intelligences artificielles.
      </p>

      <h2>Conservation et partage</h2>
      <p>
        Pour Droitocratie, la clé d&apos;autorisation et l&apos;historique des
        envois sont conservés sur l&apos;ordinateur de l&apos;éditeur.
      </p>
      <p>
        Pour Spittinfakt, les vidéos sont envoyées depuis Telegram. La clé
        d&apos;autorisation est chiffrée et conservée dans la base de données du
        site (OVHcloud, avec une copie de sauvegarde chez Neon), hébergé par
        Vercel.
      </p>
      <p>
        Ces données ne sont ni vendues, ni cédées. En dehors de ces prestataires,
        l&apos;outil ne les échange qu&apos;avec Google, pour l&apos;envoi des
        vidéos. Un assistant d&apos;intelligence artificielle
        (Anthropic), utilisé par l&apos;éditeur pour piloter l&apos;outil, peut
        voir le nom de la chaîne et les informations des vidéos envoyées.
      </p>
      <p>
        L&apos;utilisation des informations reçues des API Google respecte les{" "}
        <a
          href="https://developers.google.com/terms/api-services-user-data-policy"
          rel="noopener noreferrer"
          target="_blank"
        >
          règles de Google sur les données utilisateur
        </a>
        , y compris les exigences d&apos;utilisation limitée.
      </p>

      <h2>Retirer l&apos;autorisation</h2>
      <p>
        L&apos;accès peut être retiré à tout moment depuis les{" "}
        <a
          href="https://security.google.com/settings/security/permissions"
          rel="noopener noreferrer"
          target="_blank"
        >
          paramètres de sécurité Google
        </a>
        . Les données YouTube conservées sont alors supprimées sous 7 jours. Leur
        suppression peut aussi être demandée par e-mail.
      </p>

      <h2>Cookies</h2>
      <p>
        L&apos;outil n&apos;utilise pas de cookies. Ceux du site Le Rempart sont
        décrits dans sa{" "}
        <Link href="/confidentialite">politique de confidentialité</Link>.
      </p>

      <h2>Contact</h2>
      <p>
        <a href="mailto:contact@le-rempart.org">contact@le-rempart.org</a>
      </p>
      <p className="mt-10 text-sm text-muted">
        Dernière mise à jour : 23 décembre 2026
      </p>
    </article>
  );
}
