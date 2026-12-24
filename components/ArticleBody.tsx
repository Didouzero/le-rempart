import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ReactNode } from "react";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { keepNumbers } from "@/lib/nbsp";

type ArticleBodyProps = {
  content: string;
  /** Insère le CTA newsletter juste avant le dernier paragraphe. */
  showNewsletterCta?: boolean;
};

/**
 * Rend cliquables les URLs collées en brut.
 * Ne touche PAS aux liens Markdown déjà écrits : [texte](https://…).
 */
function autolinkBareUrls(markdown: string): string {
  return markdown.replace(
    /(^|[\s])(?<!]\()(https?:\/\/[^\s<>\[\]"']+)/gm,
    (_m, pre: string, url: string) => {
      const trimmed = url.replace(/[),.;:!?]+$/u, "");
      const trail = url.slice(trimmed.length);
      return `${pre}[${trimmed}](${trimmed})${trail}`;
    },
  );
}

/** Mot censuré (« p*te », « M*R*H ») : une étoile entre deux lettres n'est pas de l'italique. */
function escapeCensoredWords(markdown: string): string {
  return markdown.replace(/(?<=\p{L})\*(?=\p{L})/gu, "\\*");
}

/** URL YouTube/Vimeo/X seule sur une ligne → marqueur [video](url) pour embed. */
function markStandaloneVideos(markdown: string): string {
  return markdown.replace(
    /^(https?:\/\/(?:www\.|m(?:obile)?\.)?(?:youtube\.com\/(?:watch\?[^\s]*v=[\w-]+|embed\/[\w-]+|shorts\/[\w-]+)|youtu\.be\/[\w-]+|vimeo\.com\/\d+|x\.com\/[^\s]+\/status(?:es)?\/\d+|twitter\.com\/[^\s]+\/status(?:es)?\/\d+)[^\s]*)\s*$/gim,
    (_m, url: string) => `[video](${url.trim()})`,
  );
}

function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      return u.pathname.split("/").filter(Boolean)[0] || null;
    }
    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com"
    ) {
      if (u.pathname.startsWith("/embed/")) return u.pathname.split("/")[2] || null;
      if (u.pathname.startsWith("/shorts/")) return u.pathname.split("/")[2] || null;
      return u.searchParams.get("v");
    }
  } catch {
    return null;
  }
  return null;
}

function vimeoId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host !== "vimeo.com" && host !== "player.vimeo.com") return null;
    return u.pathname.split("/").filter((p) => /^\d+$/.test(p))[0] || null;
  } catch {
    return null;
  }
}

function xStatusId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (
      host !== "x.com" &&
      host !== "twitter.com" &&
      host !== "mobile.twitter.com" &&
      host !== "mobile.x.com"
    ) {
      return null;
    }
    const match = u.pathname.match(/\/(?:[^/]+\/)?status(?:es)?\/(\d+)/);
    return match?.[1] || null;
  } catch {
    return null;
  }
}

type EmbedInfo = {
  src: string;
  title: string;
  provider: "youtube" | "vimeo" | "x";
};

function embedFromHref(href?: string): EmbedInfo | null {
  if (!href) return null;
  const yt = youtubeId(href);
  if (yt) {
    return {
      src: `https://www.youtube-nocookie.com/embed/${yt}`,
      title: "Vidéo YouTube",
      provider: "youtube",
    };
  }
  const vim = vimeoId(href);
  if (vim) {
    return {
      src: `https://player.vimeo.com/video/${vim}`,
      title: "Vidéo Vimeo",
      provider: "vimeo",
    };
  }
  const xid = xStatusId(href);
  if (xid) {
    return {
      src: `https://platform.twitter.com/embed/Tweet.html?id=${xid}&dnt=true`,
      title: "Post X",
      provider: "x",
    };
  }
  return null;
}

function textOf(children: ReactNode): string {
  if (typeof children === "string" || typeof children === "number") {
    return String(children);
  }
  if (Array.isArray(children)) {
    return children.map(textOf).join("");
  }
  return "";
}

function VideoEmbed({
  src,
  title,
  provider,
}: {
  src: string;
  title: string;
  provider: EmbedInfo["provider"];
}) {
  // <span> et non <div> : le lecteur est rendu dans un <p>, où un <div> casse l'hydratation.
  return (
    <span
      className={
        provider === "x" ? "video-embed video-embed--x" : "video-embed"
      }
    >
      <iframe
        src={src}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </span>
  );
}

/** Ancre d'un intertitre (« Ce que dit la loi » → « ce-que-dit-la-loi »), partagée avec le sommaire. */
export function headingId(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[*_`«»"“”]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const mdComponents = {
  h1: ({ children }: { children?: ReactNode }) => <h2 id={headingId(textOf(children))}>{children}</h2>,
  h2: ({ children }: { children?: ReactNode }) => <h2 id={headingId(textOf(children))}>{children}</h2>,
  // Tableau : défile horizontalement sur téléphone plutôt que de déborder.
  table: ({ children }: { children?: ReactNode }) => (
    <div className="table-wrap">
      <table>{children}</table>
    </div>
  ),
  // Photo dans le texte : ![description](url "Crédit") devient une figure légendée.
  img: ({ src, alt, title }: { src?: string | Blob; alt?: string; title?: string }) => {
    if (typeof src !== "string" || !src) return null;
    const caption = [alt, title].filter(Boolean).join(" · ");
    return (
      <span className="prose-figure">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt || ""} loading="lazy" decoding="async" />
        {caption ? <span className="prose-figcaption">{caption}</span> : null}
      </span>
    );
  },
  a: ({ href, children }: { href?: string; children?: ReactNode }) => {
    const label = textOf(children).trim().toLowerCase();
    const embed =
      (label === "video" || label === "vidéo") && href
        ? embedFromHref(href)
        : null;
    if (embed) {
      return (
        <VideoEmbed
          src={embed.src}
          title={embed.title}
          provider={embed.provider}
        />
      );
    }

    const external = Boolean(href && /^https?:\/\//i.test(href));
    return (
      <a
        href={href}
        {...(external
          ? { target: "_blank", rel: "noopener noreferrer" }
          : {})}
      >
        {children}
      </a>
    );
  },
};

function MarkdownChunk({ source }: { source: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
      {escapeCensoredWords(keepNumbers(source))}
    </ReactMarkdown>
  );
}

/**
 * Sépare la fin de l'article (section « Sources », crédit d'illustration) du texte :
 * la newsletter se place juste après le texte, avant ces annexes.
 */
function splitTrailingNotes(markdown: string): [string, string] {
  const m = markdown.match(/\n(## Sources\n|\*Illustration :)/);
  if (!m || m.index === undefined) return [markdown, ""];
  return [markdown.slice(0, m.index), markdown.slice(m.index)];
}

/** Encadré : « > [!encadre] Titre » puis des lignes « > texte » (sans ligne vide). */
// Tolère « [ ! encadre] » : la typographie française ajoute parfois des espaces.
const BOX_BLOCK = /^>\s*\[\s*!\s*encadre\s*\]\s*(.*)$/i;

function BoxAside({ block }: { block: string }) {
  const lines = block.split("\n");
  const title = lines[0]!.match(BOX_BLOCK)?.[1]?.trim() || "";
  const rows = lines.slice(1).map((l) => l.replace(/^>\s?/, "").trim());
  // Une ligne = un fait : plusieurs lignes simples deviennent une liste à puces.
  const asList = rows.filter(Boolean).length > 1 && rows.every((r) => r && !/^([-*+]|\d+\.)\s/.test(r));
  const body = asList ? rows.map((r) => `- ${r}`).join("\n") : rows.join("\n");
  return (
    <aside className="prose-box" aria-label={title || "Encadré"}>
      {title ? <p className="prose-box-label">{title}</p> : null}
      <MarkdownChunk source={body} />
    </aside>
  );
}

/**
 * Graphique en barres : « > [!graphique] Titre » puis une ligne « > Repère | valeur » par barre,
 * et pour finir, éventuellement, « > Source : … ». La valeur s'affiche telle qu'écrite
 * (« 67,9 », « 15,6 M€ ») ; seul son nombre sert à la longueur de la barre.
 */
const CHART_BLOCK = /^>\s*\[\s*!\s*graphique\s*\]\s*(.*)$/i;

function parseChartNumber(v: string): number {
  const n = Number(v.replace(/\s|\u202f|\u00a0/g, "").replace(",", ".").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function ChartFigure({ block }: { block: string }) {
  const lines = block.split("\n");
  const title = lines[0]!.match(CHART_BLOCK)?.[1]?.trim() || "";
  const rows = lines.slice(1).map((l) => l.replace(/^>\s?/, "").trim()).filter(Boolean);
  const source = rows.find((r) => /^source\s*:/i.test(r));
  const bars = rows
    .filter((r) => r !== source && r.includes("|"))
    .map((r) => {
      const [label, value] = r.split("|").map((x) => x.trim());
      return { label: label || "", value: value || "", n: parseChartNumber(value || "") };
    });
  if (!bars.length) return <BoxAside block={block.replace(CHART_BLOCK, "> [!encadre] $1")} />;
  const max = Math.max(...bars.map((b) => Math.abs(b.n)), 1);
  return (
    <figure className="prose-chart" aria-label={title || "Graphique"}>
      {title ? <figcaption className="prose-chart-title">{title}</figcaption> : null}
      <ul className="prose-chart-bars">
        {bars.map((b, i) => (
          <li key={i}>
            <span className="prose-chart-label">{b.label}</span>
            <span className="prose-chart-track">
              <span className="prose-chart-bar" style={{ width: `${Math.max(2, (Math.abs(b.n) / max) * 100)}%` }} />
            </span>
            <span className="prose-chart-value">{b.value}</span>
          </li>
        ))}
      </ul>
      {source ? <p className="prose-chart-source">{source}</p> : null}
    </figure>
  );
}

/**
 * Chiffre choc : « > [!chiffre] 67,9 M€ » puis « > ce qu'il représente ». Dans une enquête,
 * il défile jusqu'à sa valeur (DossierMotion) ; les lecteurs d'écran lisent la valeur finale.
 */
const FIGURE_BLOCK = /^>\s*\[\s*!\s*chiffre\s*\]\s*(.*)$/i;

function KeyFigure({ block }: { block: string }) {
  const lines = block.split("\n");
  const value = lines[0]!.match(FIGURE_BLOCK)?.[1]?.trim() || "";
  const text = lines.slice(1).map((l) => l.replace(/^>\s?/, "").trim()).filter(Boolean).join(" ");
  return (
    <aside className="prose-figure-key" aria-label="Chiffre clé">
      <p className="prose-figure-value">
        <span className="sr-only">{value}</span>
        <span aria-hidden data-figure={value}>{value}</span>
      </p>
      {text ? <MarkdownChunk source={text} /> : null}
    </aside>
  );
}

/** Paragraphe « **À lire aussi :** [titre](/articles/12) · [titre](/articles/34) ». */
const READ_ALSO_BLOCK = /^\*\*À lire aussi\s*:\*\*(.+)$/;

function ReadAlsoBox({ line }: { line: string }) {
  const items = [...line.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)].map((m) => ({
    title: m[1]!,
    href: m[2]!,
  }));
  if (!items.length) return <MarkdownChunk source={line} />;
  return (
    <aside className="read-also" aria-label="À lire aussi">
      <p className="read-also-label">À lire aussi</p>
      <ul>
        {items.map((item) => (
          <li key={item.href}>
            <a href={item.href}>{item.title}</a>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function ProseBlock({ source }: { source: string }) {
  if (!source.trim()) return null;
  // Le paragraphe « À lire aussi » devient un encadré ; le reste est du Markdown.
  const blocks = source.split(/\n{2,}/);
  const parts: Array<{ md?: string; readAlso?: string; box?: string; chart?: string; figure?: string }> = [];
  for (const block of blocks) {
    const m = block.trim().match(READ_ALSO_BLOCK);
    if (m) parts.push({ readAlso: m[1]! });
    else if (CHART_BLOCK.test(block.trim().split("\n")[0]!)) parts.push({ chart: block.trim() });
    else if (FIGURE_BLOCK.test(block.trim().split("\n")[0]!)) parts.push({ figure: block.trim() });
    else if (BOX_BLOCK.test(block.trim().split("\n")[0]!)) parts.push({ box: block.trim() });
    else if (parts.length && parts[parts.length - 1]!.md !== undefined)
      parts[parts.length - 1]!.md += `\n\n${block}`;
    else parts.push({ md: block });
  }
  return (
    <div className="prose-article">
      {parts.map((part, i) =>
        part.readAlso !== undefined ? (
          <ReadAlsoBox key={i} line={part.readAlso} />
        ) : part.chart !== undefined ? (
          <ChartFigure key={i} block={part.chart} />
        ) : part.figure !== undefined ? (
          <KeyFigure key={i} block={part.figure} />
        ) : part.box !== undefined ? (
          <BoxAside key={i} block={part.box} />
        ) : (
          <MarkdownChunk key={i} source={part.md!} />
        ),
      )}
    </div>
  );
}

export function ArticleBody({
  content,
  showNewsletterCta = true,
}: ArticleBodyProps) {
  const [md, notes] = splitTrailingNotes(
    autolinkBareUrls(markStandaloneVideos(content)),
  );


  // La newsletter vient après le texte : elle ne coupe plus la fin de l'article.
  return (
    <>
      <ProseBlock source={md} />
      {showNewsletterCta ? <NewsletterSignup source="article-end" /> : null}
      {notes ? <ProseBlock source={notes} /> : null}
    </>
  );
}
