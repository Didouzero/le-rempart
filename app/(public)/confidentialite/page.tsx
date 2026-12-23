import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Politique de confidentialité",
  description:
    "Politique de confidentialité et protection des données personnelles — Le Rempart.",
  path: "/confidentialite",
});


export default function ConfidentialitePage() {
  return (
    <article className="prose-article max-w-3xl animate-fade-up">
      <p className="section-kicker !mb-3">
        <span className="live-dot" aria-hidden />
        Informations légales
      </p>
      <h1 className="font-headline text-3xl sm:text-4xl">
        Politique de confidentialité
      </h1>
      <p className="mt-4 text-sm text-muted">
        La présente politique décrit comment Le Rempart collecte et utilise les
        données dans le cadre du Site{" "}
        <a href="https://www.le-rempart.org">www.le-rempart.org</a> et des outils
        associés (notamment publication sur les réseaux sociaux).
      </p>

      <h2>1. Responsable du traitement</h2>
      <p>
        Le responsable du traitement est l&apos;éditeur du Site Le Rempart,
        joignable à{" "}
        <a href="mailto:contact@le-rempart.org">contact@le-rempart.org</a>.
      </p>

      <h2>2. Quelles données sont concernées ?</h2>
      <p>Selon les cas, nous pouvons traiter :</p>
      <ul>
        <li>
          des données de navigation techniques (adresse IP, type de navigateur,
          pages consultées), via l&apos;hébergeur ou des outils de mesure ;
        </li>
        <li>
          des données liées à la publicité (cookies / identifiants), si vous
          l&apos;acceptez ;
        </li>
        <li>
          des données fournies volontairement (message e-mail de contact, droit
          de réponse) ;
        </li>
        <li>
          pour la newsletter : adresse e-mail et dates d&apos;inscription, de
          confirmation et de désabonnement ;
        </li>
        <li>
          pour un abonnement Rempart+ : adresse e-mail, statut de
          l&apos;abonnement et références chez Stripe. Le paiement est traité
          par Stripe : nous ne conservons pas vos numéros de carte ;
        </li>
        <li>
          si vous résiliez et choisissez d&apos;y répondre : la raison de votre
          départ, transmise à la rédaction par Telegram sans votre adresse
          e-mail ;
        </li>
        <li>
          pour la rédaction interne uniquement : contenus et images transmis via
          nos outils de publication (par exemple Telegram), afin de publier des
          articles sur le Site et éventuellement sur notre Page Facebook.
        </li>
      </ul>
      <p>
        Nous ne vendons pas de données personnelles. Nous n&apos;utilisons pas
        les données de la plateforme Meta pour profiler le grand public ni pour
        fournir un service à des clients tiers : l&apos;usage Meta sert à gérer{" "}
        <strong>notre propre Page</strong>.
      </p>

      <h2>3. Finalités</h2>
      <ul>
        <li>mettre en ligne et faire fonctionner le Site ;</li>
        <li>publier des contenus d&apos;information ;</li>
        <li>envoyer la newsletter aux personnes inscrites ;</li>
        <li>gérer les abonnements Rempart+ et l&apos;accès des abonnés ;</li>
        <li>
          assurer la sécurité, mesurer l&apos;audience et, le cas échéant,
          afficher de la publicité ;
        </li>
        <li>
          répondre aux demandes de contact et exercer les droits des personnes ;
        </li>
        <li>
          publier des contenus sur nos réseaux sociaux (Facebook) via nos outils
          internes.
        </li>
      </ul>

      <h2>4. Bases légales</h2>
      <p>Selon les traitements :</p>
      <ul>
        <li>intérêt légitime (fonctionnement du Site, sécurité, information) ;</li>
        <li>
          consentement (newsletter, cookies non essentiels, publicité
          personnalisée) ;
        </li>
        <li>exécution du contrat (abonnement Rempart+) ;</li>
        <li>obligation légale le cas échéant.</li>
      </ul>

      <h2 id="cookies">5. Cookies et publicité</h2>
      <p>
        Le Site dépose des cookies strictement nécessaires à son
        fonctionnement, sans consentement préalable : session des abonnés
        Rempart+, session d&apos;administration, mémorisation de vos choix
        (cookies, thème clair ou sombre).
      </p>
      <p>
        La mesure d&apos;audience, assurée par Google Analytics et Google Tag
        Manager (Google Ireland Ltd), n&apos;est utilisée qu&apos;avec votre
        accord, donné dans le bandeau de consentement affiché à votre première
        visite, fourni par Google. Tant que
        vous n&apos;avez pas accepté, aucun cookie Google n&apos;est déposé ;
        seuls des signaux anonymes, sans cookie, sont transmis pour estimer la
        fréquentation.
      </p>
      <p>
        Le Site tient aussi son propre compteur de fréquentation, sans cookie
        et sans aucune donnée personnelle : il ne conserve que des totaux par
        jour (pages vues, lectures par article, provenance générale des visites
        telle que « moteur de recherche » ou « réseau social »). Aucune adresse
        IP, aucun identifiant ni aucun parcours individuel n&apos;est
        enregistré.
      </p>
      <p>
        Pour ne pas vous proposer la newsletter trop souvent, votre navigateur
        garde la date à laquelle le bandeau d&apos;inscription vous a été montré
        et, si vous vous inscrivez, le fait que vous l&apos;êtes déjà. Ces
        informations restent sur votre appareil et ne nous sont jamais
        transmises.
      </p>
      <p>
        Le Site affiche des publicités fournies par Google AdSense (Google
        Ireland Ltd) et ses partenaires, dont la liste figure dans le bandeau.
        Le bandeau vous demande votre accord pour des publicités
        personnalisées. Si vous refusez, ou tant que vous n&apos;avez pas fait
        de choix, Google n&apos;affiche que des publicités limitées, sans
        cookie publicitaire ni profil. Les abonnés Rempart+ connectés ne voient
        ni publicité ni bandeau, et aucun cookie de mesure n&apos;est alors
        déposé.
      </p>
      <p>
        Refuser est aussi simple qu&apos;accepter, et sans conséquence sur
        l&apos;accès aux articles. Vous pouvez changer d&apos;avis à tout
        moment via le lien « Gérer les cookies » en bas de chaque page. Votre
        choix est conservé sur votre appareil, puis le bandeau vous est de
        nouveau présenté.
      </p>

      <h2>6. Destinataires et sous-traitants</h2>
      <p>Les données peuvent être traitées par :</p>
      <ul>
        <li>l&apos;hébergeur du Site (Vercel) ;</li>
        <li>
          les prestataires de base de données : OVHcloud (serveur en France) et
          Neon (copie de sauvegarde quotidienne) ;
        </li>
        <li>
          des prestataires techniques : envoi d&apos;e-mails (Resend), paiement
          (Stripe), mesure d&apos;audience et publicité (Google) ;
        </li>
        <li>
          pour la rédaction interne uniquement : Telegram et des services
          d&apos;intelligence artificielle (Anthropic), qui ne
          reçoivent pas les données de nos lecteurs, hormis la raison de
          départ facultative citée au point 2 ;
        </li>
        <li>
          Meta Platforms, uniquement dans le cadre de la publication sur notre
          Page Facebook, selon les conditions Meta.
        </li>
      </ul>
      <p>
        Des transferts hors Union européenne peuvent avoir lieu (hébergeurs
        américains). Dans ce cas, des garanties appropriées sont recherchées
        (clauses contractuelles types, etc.).
      </p>

      <h2>7. Durées de conservation</h2>
      <p>
        Les données sont conservées le temps nécessaire aux finalités ci-dessus,
        puis supprimées ou anonymisées, sous réserve d&apos;obligations légales
        de conservation. En particulier :
      </p>
      <ul>
        <li>
          newsletter : votre adresse est conservée tant que vous êtes inscrit.
          Après un désabonnement, elle est gardée pour ne plus vous écrire,
          jusqu&apos;à ce que vous demandiez son effacement ;
        </li>
        <li>
          Rempart+ : vos données sont conservées pendant l&apos;abonnement,
          puis jusqu&apos;à ce que vous demandiez leur effacement, sous réserve
          des obligations comptables ;
        </li>
        <li>mesure d&apos;audience (Google Analytics) : 14 mois ;</li>
        <li>session Rempart+ : cookie valable 45 jours ;</li>
        <li>choix relatif aux cookies : 6 mois.</li>
      </ul>

      <h2>8. Vos droits (RGPD)</h2>
      <p>
        Vous disposez, dans les conditions prévues par la réglementation, des
        droits d&apos;accès, de rectification, d&apos;effacement,
        d&apos;opposition, de limitation et, le cas échéant, de portabilité.
        Pour les exercer :{" "}
        <a href="mailto:contact@le-rempart.org">contact@le-rempart.org</a>. La
        marche à suivre pour l&apos;effacement figure sur la page{" "}
        <Link href="/suppression-donnees">suppression des données</Link>.
      </p>
      <p>
        Vous pouvez également introduire une réclamation auprès de la CNIL (
        <a href="https://www.cnil.fr" rel="noopener noreferrer" target="_blank">
          www.cnil.fr
        </a>
        ).
      </p>

      <h2>9. Sécurité</h2>
      <p>
        Nous mettons en œuvre des mesures raisonnables pour protéger les
        données. Aucun système n&apos;étant parfaitement sûr, une absence totale
        de risque ne peut être garantie.
      </p>

      <h2>10. Mineurs</h2>
      <p>
        Le Site n&apos;est pas destiné à collecter sciemment des données de
        mineurs de moins de 15 ans.
      </p>

      <h2>11. Modifications</h2>
      <p>
        Cette politique peut être mise à jour. La date de mise à jour figure
        ci-dessous. Les{" "}
        <Link href="/mentions-legales">mentions légales</Link>, les{" "}
        <Link href="/cgu">conditions d&apos;utilisation</Link> et les{" "}
        <Link href="/cgv">conditions générales de vente</Link> complètent ce
        document.
      </p>

      <p className="mt-10 text-sm text-muted">
        Dernière mise à jour : 23 décembre 2026
      </p>
    </article>
  );
}
