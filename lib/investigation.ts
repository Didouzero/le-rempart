import { allocateNextAuthorName } from "@/lib/authors";
import {
  commentArticleLinkOnPost,
  formatFacebookError,
  isFacebookConfigured,
  publishFacebookFeedPost,
  publishFacebookStory,
} from "@/lib/facebook";
import { fetchSourceText } from "@/lib/fetch-source";
import { publishXForPost } from "@/lib/x-post";
import { buildFlashInfoText } from "@/lib/flash-info";
import {
  extractAllHttpUrls,
  extractInvestigationFocus,
  saveDossierBrief,
  saveDossierCover,
} from "@/lib/investigation-draft";
import { prepareSiteIllustration } from "@/lib/illustration";
import { resolveRelevantCoverUrl } from "@/lib/openverse";
import { runEditorialPipeline } from "@/lib/pipeline/run-editorial-pipeline";
import { requestGratuit } from "@/lib/gratuit";
import { prisma } from "@/lib/prisma";
import { finishReadyInvestigation, type ReadyArticle } from "@/lib/ready-article";
import { absoluteUrl, dossierPath } from "@/lib/seo";
import { notifyIndexNow } from "@/lib/indexnow";
import { setDossierTags } from "@/lib/tags";
import { slugify } from "@/lib/slug";
import { telegramDownloadFile } from "@/lib/telegram";
import { utf8Text, utf8TextOrNull } from "@/lib/utf8";
import { withTimeout } from "@/lib/with-timeout";

export const INVESTIGATION_COMMENT_PREFIX =
  "Notre enquête complète est disponible pour nos abonnés Rempart+ juste ici : 👉";

async function uniqueDossierSlug(title: string): Promise<string> {
  const base = slugify(title);
  let candidate = base;
  let i = 2;
  while (true) {
    const existing = await prisma.specialDossier.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
    candidate = `${base}-${i}`;
    i += 1;
  }
}

export async function scrapeInvestigationSources(
  urls: string[],
  onProgress?: (msg: string) => void | Promise<void>,
): Promise<{ primaryUrl: string; sourceText: string }> {
  const unique = [...new Set(urls.map((u) => u.trim()).filter(Boolean))];
  if (unique.length === 0) {
    return { primaryUrl: "", sourceText: "" };
  }
  const chunks: string[] = [];
  for (const url of unique.slice(0, 10)) {
    await onProgress?.(`Lecture source : ${url.slice(0, 80)}`);
    try {
      const text = await fetchSourceText(url);
      if ((text?.trim().length || 0) >= 80) {
        chunks.push(`### SOURCE ${url}\n${text.slice(0, 8000)}`);
      }
    } catch (err) {
      console.error("investigation scrape", url, err);
    }
  }
  return {
    primaryUrl: unique[0] || "",
    sourceText: chunks.join("\n\n").slice(0, 28000),
  };
}

export async function publishInvestigationFacebook(input: {
  title: string;
  excerpt: string;
  content: string;
  articleUrl: string;
  sourceText?: string;
  creative?: { buffer: Buffer; mime: string };
  /** Flash déjà rédigé par Claude : pas de passage par Kimi. */
  flash?: string;
  notify: (text: string) => Promise<void>;
}): Promise<void> {
  const notify = input.notify;
  if (!isFacebookConfigured()) {
    await notify("Facebook : non configuré (FACEBOOK_PAGE_ID + TOKEN).");
    return;
  }
  if (!input.creative) {
    await notify("Facebook : pas de créative à envoyer.");
    return;
  }

  const articleWww = input.articleUrl.replace(
    "://le-rempart.org",
    "://www.le-rempart.org",
  );

  if (!input.flash) await notify("Facebook : rédaction du flash…");
  const flash = input.flash || await buildFlashInfoText({
    title: input.title,
    excerpt: input.excerpt,
    sourceText: [input.sourceText, input.content].filter(Boolean).join("\n\n"),
    articleUrl: articleWww,
    onRetry: (n, reason) =>
      notify(`Facebook : Kimi n’a pas fini (${reason}) — essai ${n}…`),
  });

  await notify("Facebook : publication du post…");
  try {
    const feed = await Promise.race([
      publishFacebookFeedPost({
        imageUrl: "https://www.le-rempart.org/favicon.png",
        caption: flash,
        commentLink: articleWww,
        image: input.creative,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error("Timeout post Facebook (150s)")),
          150_000,
        ),
      ),
    ]);

    await notify(
      `✅ Post Facebook publié.\nID : ${feed.postId}${
        feed.recovered === "found"
          ? "\n(Coupure réseau : réponse perdue, post retrouvé sur la Page.)"
          : feed.recovered === "retry"
            ? "\n(Coupure réseau : absent de la Page, publié au 2e envoi.)"
            : ""
      }`,
    );

    const commentBody = `${INVESTIGATION_COMMENT_PREFIX} ${articleWww}`;
    try {
      const commented = await commentArticleLinkOnPost({
        postId: feed.postId,
        articleUrl: articleWww,
        token: feed.token,
        message: commentBody,
        pin: true,
      });
      await notify(
        commented.pinned
          ? `✅ Lien enquête en commentaire (épinglé).\n${commentBody}\n${commented.preview}`
          : `✅ Lien enquête en commentaire.\n${commentBody}\n${commented.preview}`,
      );
    } catch (commentErr) {
      console.error("investigation fb comment", commentErr);
      await notify(
        `❌ Commentaire lien : échec\n${
          formatFacebookError(commentErr)
        }`,
      );
    }

    await notify("Facebook : publication de la story…");
    try {
      const storyId = await Promise.race([
        publishFacebookStory({
          imageUrl: "https://www.le-rempart.org/favicon.png",
          image: input.creative,
          pageId: feed.pageId,
          token: feed.token,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error("Timeout story Facebook (40s)")),
            40_000,
          ),
        ),
      ]);
      await notify(`✅ Story Facebook publiée.\nID : ${storyId}`);
    } catch (storyErr) {
      console.error("investigation fb story", storyErr);
      await notify(
        `❌ Story Facebook : échec\n${
          formatFacebookError(storyErr)
        }`,
      );
    }
  } catch (err) {
    console.error("investigation fb post", err);
    await notify(`❌ Post Facebook : échec\n${formatFacebookError(err)}`);
  }

  await publishXForPost({ text: flash, image: input.creative, notify });
}

export async function draftInvestigationArticle(input: {
  prompt: string;
  headline?: string;
  notify?: (text: string) => Promise<void>;
}): Promise<{
  title: string;
  excerpt: string;
  content: string;
  sourceText: string;
}> {
  const notify = input.notify || (async () => {});
  const prompt = input.prompt.trim();
  if (prompt.length < 40) {
    throw new Error(
      "Prompt trop court. Donne un brief complet : infos, liens, angle, directives de recherche.",
    );
  }

  const { subject, queries } = extractInvestigationFocus(prompt, input.headline);
  const urls = extractAllHttpUrls(prompt);

  await notify(
    `Sujet retenu : ${subject}\nEnquête Rempart+ (dossier payant, 2 000 à 2 500 mots, lisible en 10 minutes) : recherche solide, récit resserré.`,
  );

  const scraped = await scrapeInvestigationSources(urls.slice(0, 4), notify);
  const briefSlice = prompt.slice(0, 60000);
  const scrapeBudget = Math.max(0, 80000 - briefSlice.length);
  const sourceText = [briefSlice, scraped.sourceText.slice(0, scrapeBudget)]
    .filter(Boolean)
    .join("\n\n");

  const pipeline = await runEditorialPipeline(
    {
      title: subject,
      caption: prompt.slice(0, 4000),
      sourceUrl: scraped.primaryUrl || urls[0] || undefined,
      extraSourceUrls: urls.slice(scraped.primaryUrl ? 1 : 0, 4),
      sourceText,
    },
    {
      maxResearchPasses: 1,
      fast: true,
      sourceFirst: false,
      investigation: true,
      extraQueries: queries.slice(0, 6),
      editorialBrief: briefSlice,
      researchTimeoutMs: 70_000,
      writingTimeoutMs: 190_000,
      onProgress: notify,
    },
  );

  const article = pipeline.artifacts.article;
  if (!article?.title || !article.content) {
    throw new Error("La rédaction de l’enquête n’a rien produit.");
  }

  return {
    title: article.title,
    excerpt: article.excerpt,
    content: article.content,
    sourceText,
  };
}

export async function persistRewrittenInvestigation(input: {
  dossierId: string;
  prompt: string;
  title: string;
  excerpt: string;
  content: string;
}): Promise<{ slug: string; title: string; url: string }> {
  const existing = await prisma.specialDossier.findUnique({
    where: { id: input.dossierId },
  });
  if (!existing) {
    throw new Error("Enquête introuvable.");
  }

  const author = await allocateNextAuthorName();
  const datedContent = [
    input.content,
    "",
    `*Enquête Le Rempart — ${author}.*`,
  ].join("\n");

  await prisma.specialDossier.update({
    where: { id: existing.id },
    data: {
      title: utf8Text(input.title, 500),
      excerpt: utf8Text(input.excerpt, 1500),
      content: utf8Text(datedContent, 200_000),
      publishedAt: existing.publishedAt ?? new Date(),
    },
  });
  await saveDossierBrief(existing.id, input.prompt);

  return {
    slug: existing.slug,
    title: input.title,
    url: absoluteUrl(dossierPath(existing.publicId)),
  };
}

export async function persistNewInvestigationDossier(input: {
  prompt: string;
  title: string;
  excerpt: string;
  content: string;
  /** Illustration fournie par l'éditeur, à la place d'une recherche sur le web. */
  cover?: { image: { buffer: Buffer; mime: string }; alt: string };
}): Promise<{
  id: string;
  publicId: number;
  slug: string;
  title: string;
  url: string;
}> {
  const cover = input.cover
    ? null
    : await withTimeout(
        resolveRelevantCoverUrl({
          title: input.title,
          excerpt: input.excerpt,
        }),
        28_000,
        "Timeout illustration",
      ).catch(() => null);

  const slug = await uniqueDossierSlug(input.title);
  const author = await allocateNextAuthorName();
  const datedContent = [
    input.content,
    "",
    `*Enquête Le Rempart — ${author}.*`,
  ].join("\n");

  const created = await prisma.specialDossier.create({
    data: {
      slug,
      title: utf8Text(input.title, 500),
      excerpt: utf8Text(input.excerpt, 1500),
      content: utf8Text(datedContent, 200_000),
      coverImageUrl: utf8TextOrNull(cover, 2000),
      membersOnly: true,
      publishedAt: new Date(),
    },
  });
  await saveDossierBrief(created.id, input.prompt);
  if (input.cover) {
    await saveDossierCover(created.id, input.cover.image, input.cover.alt);
    await prisma.specialDossier.update({
      where: { id: created.id },
      data: { coverImageUrl: absoluteUrl(`/api/media/${created.id}/illustration`) },
    });
  }

  notifyIndexNow([dossierPath(created.publicId), "/rubriques/enquetes"]);
  return {
    id: created.id,
    publicId: created.publicId,
    slug,
    title: input.title,
    url: absoluteUrl(dossierPath(created.publicId)),
  };
}

export async function rewriteInvestigation(input: {
  dossierId: string;
  prompt: string;
  headline?: string;
  notify?: (text: string) => Promise<void>;
}): Promise<{ slug: string; title: string; url: string }> {
  const notify = input.notify || (async () => {});
  const existing = await prisma.specialDossier.findUnique({
    where: { id: input.dossierId },
  });
  if (!existing) {
    throw new Error("Enquête introuvable.");
  }

  const drafted = await draftInvestigationArticle({
    prompt: input.prompt,
    headline: input.headline || existing.title,
    notify,
  });

  const saved = await persistRewrittenInvestigation({
    dossierId: existing.id,
    prompt: input.prompt,
    title: drafted.title,
    excerpt: drafted.excerpt,
    content: drafted.content,
  });
  await notify(`Enquête réécrite (même lien).\n${saved.title}\n${saved.url}`);
  return saved;
}

/**
 * Enquête rédigée par Claude et validée par l'éditeur : même enregistrement et même
 * envoi Facebook que le circuit Kimi, sans recherche ni rédaction sur Vercel.
 */
export async function publishReadyInvestigation(input: {
  ready: ReadyArticle;
  prompt: string;
  dossierId?: string;
  fileId?: string;
  coverFileId?: string;
  coverAlt?: string;
  notify: (text: string) => Promise<void>;
}): Promise<void> {
  const { ready, prompt, notify } = input;
  const { finished, flash, issues } = finishReadyInvestigation(ready);
  if (issues.length) {
    throw new Error(`Enquête à corriger : ${issues.join(" ; ")}`);
  }

  if (input.dossierId) {
    const saved = await persistRewrittenInvestigation({
      dossierId: input.dossierId,
      prompt,
      ...finished,
    });
    if (ready.tags.length) {
      await setDossierTags(input.dossierId, ready.tags, { replace: true }).catch((err) =>
        console.error("sujets enquête", err),
      );
    }
    await notify(`Enquête réécrite (même lien).\n${saved.title}\n${saved.url}`);
    return;
  }

  if (!input.fileId || !input.coverFileId || !input.coverAlt) {
    throw new Error("Il manque la créative, l'illustration ou sa légende.");
  }
  const creative = await telegramDownloadFile(input.fileId);
  const image = await prepareSiteIllustration(await telegramDownloadFile(input.coverFileId));
  const saved = await persistNewInvestigationDossier({
    prompt,
    ...finished,
    cover: { image, alt: input.coverAlt },
  });
  // Sujets donnés par Claude dans la ligne « SUJETS : » de l'enquête.
  if (ready.tags.length) {
    await setDossierTags(saved.id, ready.tags).catch((err) => console.error("sujets enquête", err));
  }
  await notify(`Enquête publiée (Rempart+).\n${saved.title}\n${saved.url}`);
  // Article gratuit tiré de l'enquête : Claude le rédige, l'éditeur décide (lib/gratuit.ts).
  await requestGratuit(saved.publicId).catch((err) => console.error("article gratuit", err));
  await publishInvestigationFacebook({
    ...finished,
    articleUrl: saved.url,
    creative,
    flash,
    notify,
  });
}

export async function publishInvestigation(input: {
  prompt: string;
  headline?: string;
  creative?: { buffer: Buffer; mime: string };
  notify?: (text: string) => Promise<void>;
}): Promise<{ slug: string; title: string; url: string }> {
  const notify = input.notify || (async () => {});
  const drafted = await draftInvestigationArticle({
    prompt: input.prompt,
    headline: input.headline,
    notify,
  });

  await notify("Illustration site…");
  const saved = await persistNewInvestigationDossier({
    prompt: input.prompt,
    title: drafted.title,
    excerpt: drafted.excerpt,
    content: drafted.content,
  });
  await notify(`Enquête publiée (Rempart+).\n${saved.title}\n${saved.url}`);

  await publishInvestigationFacebook({
    title: drafted.title,
    excerpt: drafted.excerpt,
    content: drafted.content,
    articleUrl: saved.url,
    sourceText: drafted.sourceText,
    creative: input.creative,
    notify,
  });

  return saved;
}
