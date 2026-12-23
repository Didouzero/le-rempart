import { buildFlashInfoText } from "@/lib/flash-info";
import {
  commentArticleLinkOnPost,
  formatFacebookError,
  isFacebookActionBlocked,
  isFacebookConfigured,
  publishFacebookFeedPost,
  publishFacebookStory,
  FacebookGraphError,
} from "@/lib/facebook";
import {
  saveGeneratedArticle,
  type SavedArticle,
} from "@/lib/publish-from-creative";
import type { ArticleCategory } from "@/lib/categories";
import { purgeOldCreatives } from "@/lib/creatives-retention";
import { insertReadAlso, linkedArticleIds } from "@/lib/article-links";
import { prisma } from "@/lib/prisma";
import { revalidateArticle } from "@/lib/revalidate-article";
import { setArticleTags } from "@/lib/tags";
import {
  finishReadyArticle,
  finishReadyFlash,
  type ReadyArticle,
} from "@/lib/ready-article";
import { chooseReadAlso } from "@/lib/read-also";
import { findReadAlso } from "@/lib/related-articles";
import { telegramSendMessage } from "@/lib/telegram";
import { publishXForPost } from "@/lib/x-post";

export type PipelineNotify = (text: string) => Promise<void>;

export type CreativePipelineResult = {
  article: SavedArticle;
  facebook: {
    postId?: string;
    storyId?: string | null;
    commentOk?: boolean;
    error?: string;
  };
};

export async function publishFacebookForArticle(input: {
  articleId: string;
  title: string;
  /** Accroche Canva = thèse du flash (prioritaire sur le titre site). */
  accroche?: string;
  excerpt: string;
  articleUrl: string;
  creative: { buffer: Buffer; mime: string };
  /** Matière pour le flash Rempart (scrape / contenu article). */
  sourceText?: string | null;
  sourceUrl?: string | null;
  researchNotes?: string | null;
  /** Flash déjà rédigé (moteur brief) : on saute la rédaction. */
  flash?: string;
  /** false pour /fb_retry : le post X est déjà parti. */
  x?: boolean;
  notify: PipelineNotify;
}): Promise<CreativePipelineResult["facebook"]> {
  const facebook: CreativePipelineResult["facebook"] = {};
  const { siteUrl } = await import("@/lib/publish-from-creative");
  const base = siteUrl().replace(
    "://le-rempart.org",
    "://www.le-rempart.org",
  );
  const imageUrl = `${base}/api/media/${input.articleId}`;
  const articleWww = input.articleUrl.replace(
    "://le-rempart.org",
    "://www.le-rempart.org",
  );

  if (!input.flash) await input.notify("Facebook : recherche web + flash…");
  const flash = input.flash || await buildFlashInfoText({
    title: (input.accroche || input.title).trim(),
    excerpt: input.excerpt,
    sourceText: input.sourceText || undefined,
    sourceUrl: input.sourceUrl || undefined,
    articleUrl: articleWww,
    researchNotes: input.researchNotes || undefined,
    onRetry: (n, reason) =>
      input.notify(`Facebook : Kimi n’a pas fini (${reason}) — essai ${n}…`),
  });

  await input.notify("Facebook : publication du post…");

  try {
    const feed = await Promise.race([
      publishFacebookFeedPost({
        imageUrl,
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

    facebook.postId = feed.postId;
    await input.notify(
      `✅ Post Facebook publié.\nID : ${feed.postId}${
        feed.recovered === "found"
          ? "\n(Coupure réseau : réponse perdue, post retrouvé sur la Page.)"
          : feed.recovered === "retry"
            ? "\n(Coupure réseau : absent de la Page, publié au 2e envoi.)"
            : ""
      }`,
    );

    try {
      const commented = await commentArticleLinkOnPost({
        postId: feed.postId,
        articleUrl: articleWww,
        token: feed.token,
      });
      facebook.commentOk = true;
      await input.notify(
        commented.pinned
          ? `✅ Lien article en commentaire (épinglé).\n${articleWww}\n${commented.preview}`
          : `✅ Lien article en commentaire.\n${articleWww}\n${commented.preview}`,
      );
    } catch (commentErr) {
      console.error(commentErr);
      facebook.commentOk = false;
      await input.notify(
        `❌ Commentaire lien : échec\n${
          formatFacebookError(commentErr)
        }`,
      );
    }

    await input.notify("Facebook : publication de la story…");

    try {
      const storyId = await Promise.race([
        publishFacebookStory({
          imageUrl,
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
      facebook.storyId = storyId;
      await input.notify(`✅ Story Facebook publiée.\nID : ${storyId}`);
    } catch (storyErr) {
      console.error(storyErr);
      facebook.storyId = null;
      await input.notify(
        `❌ Story Facebook : échec\n${
          formatFacebookError(storyErr)
        }`,
      );
    }
  } catch (err) {
    console.error(err);
    facebook.error = formatFacebookError(err);
    const blocked = isFacebookActionBlocked(err);
    const code =
      err instanceof FacebookGraphError ? err.code : undefined;
    const sub =
      err instanceof FacebookGraphError ? err.subcode : undefined;
    await input.notify(
      blocked
        ? [
            "❌ Post Facebook : blocage API Meta (code 368 / anti-spam token).",
            "Ce n'est PAS un quota mensuel, et PAS un lock de ta Page.",
            "Le post manuel marche parce qu'il utilise ton compte humain ;",
            "le bot utilise le token Graph (System User) — c'est LUI qui est freiné.",
            "",
            "À faire :",
            "1) Arrête /fb_retry (chaque essai rallonge le blocage).",
            "2) Attends 24–48h SANS aucun appel publish API,",
            "   OU régénère un Page Access Token (nouveau System User) dans Meta Business → mets à jour FACEBOOK_PAGE_ACCESS_TOKEN sur Vercel.",
            "",
            `Détail : ${formatFacebookError(err)}`,
            code != null ? `(code=${code}${sub != null ? ` subcode=${sub}` : ""})` : "",
          ]
            .filter(Boolean)
            .join("\n")
        : `❌ Post Facebook : échec\n${formatFacebookError(err)}`,
    );
  }

  if (input.x !== false) {
    await publishXForPost({ text: flash, image: input.creative, notify: input.notify });
  }

  return facebook;
}

/**
 * Article déjà rédigé par l'éditeur : mêmes vérifications de forme, même enregistrement
 * et même envoi Facebook, sans recherche ni rédaction sur Vercel.
 */
export async function publishReadyArticlePipeline(input: {
  ready: ReadyArticle;
  headline: string;
  image: { buffer: Buffer; mime: string };
  coverImageUrl?: string;
  coverImage?: { buffer: Buffer; mime: string };
  coverCaption?: string;
  category?: ArticleCategory;
  notify?: PipelineNotify;
}): Promise<CreativePipelineResult> {
  const notify = input.notify || (async () => {});
  const { ready } = input;
  const { finished, flash, issues } = finishReadyArticle(ready);
  if (issues.length) {
    throw new Error(`Texte prêt à corriger : ${issues.join(" ; ")}`);
  }
  await purgeOldCreatives().catch((err) => console.error("purge créatives", err));

  // Encadré « À lire aussi » : choix du rédacteur, sinon même choix automatique
  // (présélection par noms propres, tri final par Opus).
  const readAlso = ready.readAlsoIds.length
    ? await prisma.article.findMany({
        where: { publicId: { in: ready.readAlsoIds }, status: "published" },
        select: { publicId: true, title: true },
      })
    : await findReadAlso({
        title: finished.title,
        excerpt: finished.excerpt,
        excludePublicIds: linkedArticleIds(finished.content),
        take: 8,
      })
        .then((candidates) => chooseReadAlso(finished, candidates))
        .catch((err) => {
          console.error("à lire aussi ignoré", err);
          return [];
        });

  const article = await saveGeneratedArticle({
    generated: { ...finished, content: insertReadAlso(finished.content, readAlso) },
    sourceText: `Article rédigé en séance par l'éditeur.\n\n${ready.content}`,
    coverImageUrl: input.coverImageUrl,
    coverImage: input.coverImage,
    coverCaption: input.coverCaption,
    category: input.category,
    image: input.image,
    notify,
  });
  // Sujets choisis par le rédacteur : enregistrés tout de suite, la page est rafraîchie.
  if (ready.tags.length) {
    await setArticleTags(article.id, ready.tags)
      .then(() => revalidateArticle(article.publicId))
      .catch((err) => console.error("sujets", err));
  }
  await notify(["Article publié.", "", article.title, article.url].join("\n"));

  if (!input.image.buffer.length) {
    await notify("Site seul : rien n’est envoyé sur Facebook.");
    return { article, facebook: {} };
  }
  if (!isFacebookConfigured()) {
    await notify("Facebook : non configuré (FACEBOOK_PAGE_ID + TOKEN).");
    return { article, facebook: { error: "non configuré" } };
  }
  if (!article.creative) {
    await notify("Facebook : pas de créative à envoyer (image manquante).");
    return { article, facebook: { error: "pas de créative" } };
  }
  const facebook = await publishFacebookForArticle({
    articleId: article.id,
    title: article.title,
    excerpt: article.excerpt,
    articleUrl: article.url,
    creative: article.creative,
    flash,
    notify,
  });
  return { article, facebook };
}

/** Post Facebook seul (/facebook) : flash, créative et story, sans article ni lien. */
export async function publishFacebookOnlyPipeline(input: {
  text: string;
  image: { buffer: Buffer; mime: string };
  notify: PipelineNotify;
}): Promise<void> {
  const { flash, issues } = finishReadyFlash(input.text);
  if (issues.length) throw new Error(`Flash à corriger : ${issues.join(" ; ")}`);
  if (!isFacebookConfigured()) {
    throw new Error("Facebook : non configuré (FACEBOOK_PAGE_ID + TOKEN).");
  }
  await publishXForPost({ text: flash, image: input.image, notify: input.notify });
  const feed = await publishFacebookFeedPost({
    imageUrl: "",
    caption: flash,
    commentLink: "",
    image: input.image,
  });
  await input.notify(
      `✅ Post Facebook publié.\nID : ${feed.postId}${
        feed.recovered === "found"
          ? "\n(Coupure réseau : réponse perdue, post retrouvé sur la Page.)"
          : feed.recovered === "retry"
            ? "\n(Coupure réseau : absent de la Page, publié au 2e envoi.)"
            : ""
      }`,
    );
  try {
    const storyId = await publishFacebookStory({
      imageUrl: "",
      image: input.image,
      pageId: feed.pageId,
      token: feed.token,
    });
    await input.notify(`✅ Story Facebook publiée.\nID : ${storyId}`);
  } catch (err) {
    console.error(err);
    await input.notify(`❌ Story Facebook : échec\n${formatFacebookError(err)}`);
  }
}

/** Notifier un chat Telegram (helper pour pipeline). */
export function telegramNotifier(chatId: number): PipelineNotify {
  return async (text) => {
    await telegramSendMessage(chatId, text);
  };
}
