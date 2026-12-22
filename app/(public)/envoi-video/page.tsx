import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata } from "@/lib/seo";

// Page d'accueil de l'application Google « Envoi Droitocratie » (exigée par Google, hors menu et hors moteurs).
export const metadata: Metadata = buildPageMetadata({
  title: "Envoi Droitocratie",
  description:
    "Envoi Droitocratie : outil interne qui met en ligne nos vidéos sur nos chaînes YouTube.",
  path: "/envoi-video",
  noIndex: true,
});

export default function EnvoiVideoPage() {
  return (
    <article className="prose-article max-w-3xl animate-fade-up">
      <h1 className="font-headline text-3xl sm:text-4xl">Envoi Droitocratie</h1>
      <p className="mt-4">
        Envoi Droitocratie est un outil interne qui met en ligne nos vidéos sur
        nos chaînes YouTube, Droitocratie et Spittinfakt. Il est réservé à
        l&apos;éditeur de ces chaînes : il n&apos;est ni vendu, ni proposé au public.
      </p>

      <h2>Ce que fait l&apos;outil</h2>
      <ul>
        <li>il envoie sur YouTube une vidéo validée par l&apos;éditeur ;</li>
        <li>
          il ajoute son titre, sa description, ses mots-clés et sa miniature ;
        </li>
        <li>il programme l&apos;heure de mise en ligne ;</li>
        <li>
          il vérifie qu&apos;il s&apos;agit de la bonne chaîne et que la vidéo
          est bien arrivée.
        </li>
      </ul>

      <h2>Accès au compte YouTube</h2>
      <p>
        L&apos;outil utilise les services API YouTube. Il n&apos;accède à une
        chaîne qu&apos;après l&apos;autorisation donnée par son propriétaire sur
        la page de Google. En l&apos;utilisant, son utilisateur accepte les{" "}
        <a href="https://www.youtube.com/t/terms" rel="noopener noreferrer" target="_blank">
          conditions d&apos;utilisation de YouTube
        </a>
        .
      </p>
      <p>
        Le détail des données utilisées figure dans la{" "}
        <Link href="/envoi-video/confidentialite">
          politique de confidentialité d&apos;Envoi Droitocratie
        </Link>
        .
      </p>

      <h2>Contact</h2>
      <p>
        <a href="mailto:contact@le-rempart.org">contact@le-rempart.org</a>
      </p>
    </article>
  );
}
