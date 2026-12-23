/**
 * Mail de bienvenue de la newsletter : les trois articles les plus lus de la semaine et la
 * dernière enquête, choisis à l'envoi. Si la base ne répond pas, le mail part sans eux.
 */
import { mostReadPublicIds } from "@/lib/article-views";
import { articlePublicPath } from "@/lib/article-url";
import { latestDossier, type PromoDossier } from "@/lib/dossier-promo";
import { EMAIL_COLORS, EMAIL_FONTS, newsletterShell } from "@/lib/email";
import { prisma, withDbTimeout } from "@/lib/prisma";
import { absoluteUrl, dossierPath } from "@/lib/seo";

const ARTICLES = 3;
const UTM = "utm_source=newsletter&utm_campaign=bienvenue";

type WelcomeArticle = { publicId: number; title: string; excerpt: string };

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const articleUrl = (a: WelcomeArticle) => `${absoluteUrl(articlePublicPath(a.publicId))}?${UTM}`;
const dossierUrl = (d: PromoDossier) => `${absoluteUrl(dossierPath(d.publicId))}?${UTM}`;

async function topArticles(): Promise<WelcomeArticle[]> {
  // Un peu de marge : un article retiré garde son compteur quelques jours.
  const ids = await mostReadPublicIds(7, ARTICLES * 3);
  const rows = await withDbTimeout(
    prisma.article.findMany({
      where: { publicId: { in: ids }, status: "published" },
      select: { publicId: true, title: true, excerpt: true },
    }),
  );
  return rows.sort((a, b) => ids.indexOf(a.publicId) - ids.indexOf(b.publicId)).slice(0, ARTICLES);
}

export function renderWelcomeEmail(articles: WelcomeArticle[], dossier: PromoDossier | null) {
  const C = EMAIL_COLORS;
  const F = EMAIL_FONTS;
  const p = (html: string, style = "") =>
    `<p style="margin:0 0 14px;font-family:${F.sans};font-size:16px;line-height:1.55;color:${C.text};${style}">${html}</p>`;
  const kicker = (label: string, color: string) =>
    `<p style="margin:0 0 14px;font-family:${F.label};font-size:13px;font-weight:600;letter-spacing:0.16em;text-transform:uppercase;color:${color};"><span style="display:inline-block;width:10px;height:10px;background:${C.accent};border-radius:2px;margin-right:8px;vertical-align:middle;"></span>${label}</p>`;

  const articlesHtml = articles.length
    ? `<div style="border-top:1px solid ${C.rule};margin:24px 0 0;padding:22px 0 0;">${kicker("Les plus lus de la semaine", C.gold)}${articles
        .map(
          (a) => `
        <p style="margin:0;font-family:${F.serif};font-size:20px;font-weight:700;line-height:1.28;"><a href="${escapeHtml(articleUrl(a))}" style="color:${C.ink};text-decoration:none;">${escapeHtml(a.title)}</a></p>
        <p style="margin:6px 0 20px;font-family:${F.sans};font-size:15px;line-height:1.5;color:${C.muted};">${escapeHtml(a.excerpt)}</p>`,
        )
        .join("")}</div>`
    : "";

  const cover = dossier?.coverImageUrl?.trim();
  const href = dossier ? escapeHtml(dossierUrl(dossier)) : "";
  const dossierHtml = dossier
    ? `
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:separate;margin:4px 0 24px;">
    <tr><td style="background:${C.ink};border-radius:8px;padding:22px;">
      ${kicker("La dernière enquête Rempart+", C.accent)}
      ${cover ? `<a href="${href}" style="text-decoration:none;"><img src="${escapeHtml(cover.startsWith("/") ? absoluteUrl(cover) : cover)}" width="546" alt="" style="display:block;width:100%;max-width:546px;height:auto;border:0;border-radius:6px;margin:0 0 16px;"></a>` : ""}
      <p style="margin:0;font-family:${F.serif};font-size:22px;font-weight:700;line-height:1.25;"><a href="${href}" style="color:#ffffff;text-decoration:none;">${escapeHtml(dossier.title)}</a></p>
      <p style="margin:10px 0 18px;font-family:${F.sans};font-size:15px;line-height:1.5;color:#c9c6c0;">${escapeHtml(dossier.excerpt)}</p>
      <a href="${href}" style="display:inline-block;background:${C.accent};color:${C.ink};border-radius:8px;padding:12px 20px;font-family:${F.label};font-size:15px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;text-decoration:none;">Lire le début</a>
    </td></tr>
  </table>`
    : "";

  const html = newsletterShell({
    title: "Bienvenue au Rempart",
    preheader: "Votre inscription est confirmée. Voici de quoi patienter jusqu'à 7 heures.",
    footerNote: "Vous recevez ce mail car vous venez de vous inscrire à la newsletter du Rempart.",
    bodyHtml: `${p("Votre inscription est confirmée. Chaque matin à 7&nbsp;heures, vous recevrez l'essentiel de l'actu en 10&nbsp;points, choisi et raconté par un média de droite qui l'assume.")}${p(
      `<strong>Un geste utile</strong>&nbsp;: si ce mail est arrivé dans vos spams ou vos promotions, déplacez-le dans votre boîte principale. Le prochain arrivera au bon endroit.`,
      "margin-bottom:0;",
    )}${articlesHtml}${dossierHtml}`,
  });

  const text = [
    "Bienvenue au Rempart.",
    "Votre inscription est confirmée. Chaque matin à 7 heures, vous recevrez l'essentiel de l'actu en 10 points.",
    "Si ce mail est arrivé dans vos spams, déplacez-le dans votre boîte principale.",
    ...(articles.length ? ["LES PLUS LUS DE LA SEMAINE", ...articles.map((a) => `${a.title}\n${articleUrl(a)}`)] : []),
    ...(dossier ? ["LA DERNIÈRE ENQUÊTE REMPART+", `${dossier.title}\n${dossierUrl(dossier)}`] : []),
    `Se désabonner : ${absoluteUrl("/newsletter/desabonnement")}`,
  ].join("\n\n");

  return { subject: "Bienvenue au Rempart", html, text };
}

export async function welcomeEmail() {
  const [articles, dossier] = await Promise.all([
    topArticles().catch((err): WelcomeArticle[] => {
      console.error("welcome mail: articles", err);
      return [];
    }),
    latestDossier().catch((err) => {
      console.error("welcome mail: enquête", err);
      return null;
    }),
  ]);
  return renderWelcomeEmail(articles, dossier);
}
