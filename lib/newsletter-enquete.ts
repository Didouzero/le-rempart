/**
 * Encart « L'enquête Rempart+ » de la newsletter : le lendemain de la parution d'une
 * enquête (jeudi et dimanche, puisqu'elles sortent le mercredi et le samedi), le brief
 * gratuit en montre le début pour donner envie de s'abonner ; le brief Rempart+ rappelle
 * simplement qu'elle est en ligne.
 */
import { EMAIL_COLORS, EMAIL_FONTS } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { absoluteUrl, dossierPath } from "@/lib/seo";

export type EnqueteTeaser = {
  title: string;
  excerpt: string;
  lead: string;
  href: string;
  coverUrl: string | null;
};

const LEAD_CHARS = 650;

const parisDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Texte brut des premiers paragraphes (sans titres, images, liens ni notes). */
export function enqueteLead(markdown: string, maxChars = LEAD_CHARS): string {
  const paragraphs = markdown
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p && !/^(#|!\[|>|\||[-*_]{3,}|\[\^)/.test(p))
    .map((p) =>
      p
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/\[\^[^\]]+\]/g, "")
        .replace(/[*_`]+/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((p) => p.length > 40);
  let out = "";
  for (const p of paragraphs) {
    if (out.length >= maxChars) break;
    out = out ? `${out}\n\n${p}` : p;
  }
  if (out.length <= maxChars) return out;
  // Coupe à la dernière fin de phrase avant la limite, sinon au dernier mot.
  const cut = out.slice(0, maxChars);
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(" ? "), cut.lastIndexOf(" ! "));
  return sentence > maxChars * 0.5 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

/** Enquête parue la veille du brief (`date` = AAAA-MM-JJ, heure de Paris), s'il y en a une. */
export async function enqueteTeaserFor(date: string): Promise<EnqueteTeaser | null> {
  const day = new Date(`${date}T12:00:00Z`);
  const yesterday = parisDate(new Date(day.getTime() - 86_400_000));
  const recent = await prisma.specialDossier.findMany({
    where: {
      publishedAt: { gte: new Date(day.getTime() - 3 * 86_400_000), lte: new Date() },
    },
    orderBy: { publishedAt: "desc" },
    select: { publicId: true, title: true, excerpt: true, content: true, coverImageUrl: true, publishedAt: true },
  });
  const d = recent.find((r) => r.publishedAt && parisDate(r.publishedAt) === yesterday);
  if (!d) return null;
  const cover = d.coverImageUrl?.trim() || null;
  return {
    title: d.title,
    excerpt: d.excerpt,
    lead: enqueteLead(d.content),
    href: `${absoluteUrl(dossierPath(d.publicId))}?utm_source=newsletter&utm_campaign=enquete`,
    coverUrl: cover ? (cover.startsWith("/") ? absoluteUrl(cover) : cover) : null,
  };
}

/** Encart HTML (tables et styles en ligne, pour les messageries). */
export function renderEnqueteTeaserHtml(t: EnqueteTeaser, premium: boolean): string {
  const C = EMAIL_COLORS;
  const F = EMAIL_FONTS;
  const kicker = `<p style="margin:0 0 12px;font-family:${F.label};font-size:13px;font-weight:600;letter-spacing:0.16em;text-transform:uppercase;color:${C.gold};"><span style="display:inline-block;width:10px;height:10px;background:${C.accent};border-radius:2px;margin-right:8px;vertical-align:middle;"></span>${premium ? "Votre enquête Rempart+ est en ligne" : "L'enquête Rempart+ · parue hier"}</p>`;
  const cover = t.coverUrl
    ? `<a href="${escapeHtml(t.href)}" style="text-decoration:none;"><img src="${escapeHtml(t.coverUrl)}" width="590" alt="" style="display:block;width:100%;max-width:590px;height:auto;border:0;border-radius:6px;margin:0 0 16px;"></a>`
    : "";
  const title = `<p style="margin:0;font-family:${F.serif};font-size:24px;font-weight:700;line-height:1.22;"><a href="${escapeHtml(t.href)}" style="color:${C.ink};text-decoration:none;">${escapeHtml(t.title)}</a></p>`;
  const button = (label: string) =>
    `<a href="${escapeHtml(t.href)}" style="display:inline-block;background:${C.accent};color:${C.ink};border-radius:8px;padding:12px 20px;font-family:${F.label};font-size:15px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;text-decoration:none;">${label}</a>`;

  if (premium) {
    return `
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:4px 0 8px;">
    <tr>
      <td style="background:${C.paper};border:1px solid ${C.rule};border-left:3px solid ${C.accent};border-radius:8px;padding:18px 20px;">
        ${kicker}${title}
        <p style="margin:8px 0 16px;font-family:${F.sans};font-size:15px;line-height:1.5;color:${C.muted};">${escapeHtml(t.excerpt)}</p>
        ${button("Lire l'enquête")}
      </td>
    </tr>
  </table>`;
  }

  const lead = t.lead
    .split("\n\n")
    .map(
      (p) =>
        // Source Serif n'est chargée qu'en gras dans l'e-mail : Georgia pour le texte courant.
        `<p style="margin:0 0 12px;font-family:Georgia, 'Times New Roman', serif;font-size:16px;font-weight:400;line-height:1.6;color:${C.text};">${escapeHtml(p)}</p>`,
    )
    .join("");
  return `
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:4px 0 8px;">
    <tr>
      <td style="background:${C.ink};border-radius:8px;padding:22px 22px 24px;">
        <p style="margin:0 0 14px;font-family:${F.label};font-size:13px;font-weight:600;letter-spacing:0.16em;text-transform:uppercase;color:${C.accent};"><span style="display:inline-block;width:10px;height:10px;background:${C.accent};border-radius:2px;margin-right:8px;vertical-align:middle;"></span>L'enquête Rempart+ · parue hier</p>
        ${cover}
        <p style="margin:0;font-family:${F.serif};font-size:25px;font-weight:700;line-height:1.22;"><a href="${escapeHtml(t.href)}" style="color:#ffffff;text-decoration:none;">${escapeHtml(t.title)}</a></p>
        <p style="margin:10px 0 0;font-family:${F.sans};font-size:15px;line-height:1.5;color:rgba(255,255,255,0.72);">${escapeHtml(t.excerpt)}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 4px 0;">
        ${lead}
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:6px 0 0;">
          <tr><td style="border-top:1px dashed ${C.rule};font-size:0;line-height:0;">&nbsp;</td></tr>
        </table>
        <p style="margin:16px 0 4px;font-family:${F.serif};font-size:18px;font-weight:700;line-height:1.3;color:${C.ink};">La suite est réservée aux abonnés Rempart+</p>
        <p style="margin:0 0 16px;font-family:${F.sans};font-size:14px;line-height:1.5;color:${C.muted};">Deux enquêtes exclusives par semaine et le brief approfondi chaque matin, pour 4,90&nbsp;€ par mois.</p>
        ${button("Lire la suite")}
      </td>
    </tr>
    <tr><td style="padding-top:22px;border-bottom:1px solid ${C.rule};font-size:0;line-height:0;">&nbsp;</td></tr>
  </table>`;
}
