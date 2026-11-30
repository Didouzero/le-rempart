import Image from "next/image";
import Link from "next/link";
import { FooterLinks } from "@/components/FooterLinks";
import { HideForPlus } from "@/components/PlusProvider";
import { CrownCircleIcon } from "@/components/BrandIcons";
import { GooglePreferredSource } from "@/components/GooglePreferredSource";
import { FooterNewsletter } from "@/components/FooterNewsletter";

/** Tracés Simple Icons (CC0), les mêmes que les boutons de partage. */
const SOCIAL_LINKS = [
  {
    href:
      process.env.NEXT_PUBLIC_FACEBOOK_PAGE_URL?.trim() ||
      "https://www.facebook.com/934711579721830",
    title: "Suivre sur Facebook",
    path: "M22 12.07C22 6.48 17.52 2 11.93 2S1.86 6.48 1.86 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.02H7.9v-2.91h2.4V9.84c0-2.37 1.4-3.69 3.56-3.69 1.03 0 2.11.19 2.11.19v2.33h-1.19c-1.17 0-1.54.73-1.54 1.48v1.78h2.62l-.42 2.91h-2.2V22c4.78-.75 8.44-4.91 8.44-9.93z",
  },
  {
    href: "https://x.com/rempart_media",
    title: "Suivre sur X",
    path: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
  },
] as const;

function SocialIcon({ path }: { path: string }) {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d={path} />
    </svg>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer mt-0 bg-ink text-white">
      <div
        className="h-[2px] w-full bg-gradient-to-r from-transparent via-accent to-transparent"
        aria-hidden
      />
      <FooterNewsletter />
      <div
        className="h-px w-full bg-gradient-to-r from-transparent via-accent/65 to-transparent"
        aria-hidden
      />
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-sm text-white/70 sm:px-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          {/* Logo et slogan de même largeur, centrés l'un sous l'autre (comme dans l'en-tête). */}
          <div className="inline-flex w-fit flex-col items-center">
            <Image
              src="/logo-wordmark.png"
              alt="Le Rempart"
              width={791}
              height={127}
              className="h-auto w-[10.5rem] sm:w-[12.2rem]"
            />
            <p className="font-tagline mt-2 pl-[0.2em] text-[0.6rem] tracking-[0.2em] text-white/80 sm:text-[0.7rem]">
              Le média de droite assumé
            </p>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-6">
            <GooglePreferredSource onDark />
            <div className="flex items-center gap-3">
              <span className="font-display text-[0.76rem] tracking-[0.12em] text-white">
                Suivez-nous
              </span>
              <ul className="flex items-center gap-2">
                {SOCIAL_LINKS.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={link.title}
                      title={link.title}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 transition duration-300 hover:bg-white/10 hover:text-accent"
                    >
                      <SocialIcon path={link.path} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <HideForPlus>
              <Link
                href="/s-abonner"
                className="group inline-flex w-fit items-center gap-2 rounded-lg border border-accent/50 bg-accent px-3 py-2 text-ink no-underline shadow-[0_8px_24px_rgba(255,189,89,0.35)] transition duration-300 hover:-translate-y-0.5 hover:border-accent hover:bg-accent-deep hover:no-underline hover:shadow-[0_12px_28px_rgba(255,189,89,0.45)]"
              >
                <CrownCircleIcon className="h-[1.6rem] w-[1.6rem]" />
                <span className="flex flex-col leading-tight">
                  <span className="font-display text-[0.76rem] tracking-[0.12em]">
                    S&apos;abonner au Rempart+
                  </span>
                  <span className="text-[0.6rem] text-ink/70">
                    Enquêtes et brief du matin
                  </span>
                </span>
              </Link>
            </HideForPlus>
          </div>
        </div>
        <FooterLinks />
        <p className="max-w-3xl text-xs leading-relaxed text-white/50">
          © {new Date().getFullYear()} Le Rempart — le-rempart.org. Site
          d&apos;information. Les contenus n&apos;engagent que leurs auteurs.
          Droit de réponse : contact@le-rempart.org
        </p>
      </div>
    </footer>
  );
}
