import type { ArticleCategory } from "@/lib/categories";
import type { TagWithCount } from "@/lib/tags";

/** Accroche du bandeau d'inscription, liée à l'article lu ; `variant` sert à compter ce qui marche. */
export type NudgePitch = { headline: string; variant: "affaire" | "personne" | "rubrique" };

/** À partir de ce nombre d'articles, une personne revient assez souvent pour promettre une suite. */
const RECURRING_MIN_ARTICLES = 3;

const BY_CATEGORY: Record<ArticleCategory, string> = {
  immigration: "L'immigration sans tabou, chaque matin",
  justice: "La justice sans filtre, chaque matin",
  economie: "Où passe votre argent, chaque matin",
  politique: "La politique sans langue de bois, chaque matin",
  insolite: "L'actu qu'on ne vous montre pas, chaque matin",
};

export function nudgePitch(input: {
  title: string;
  category: ArticleCategory;
  tags: TagWithCount[];
  affaire?: { name: string; closed?: boolean } | null;
}): NudgePitch {
  if (input.affaire && !input.affaire.closed) {
    return { headline: `Ne ratez pas la suite de l'affaire ${input.affaire.name}`, variant: "affaire" };
  }
  const title = input.title.toLowerCase();
  // La personne dont parle le titre, pas une mention en passant dans le texte.
  const person = input.tags.find(
    (t) =>
      t.kind === "personne" &&
      t.count >= RECURRING_MIN_ARTICLES &&
      title.includes(t.name.toLowerCase().split(" ").slice(1).join(" ") || t.name.toLowerCase()),
  );
  if (person) return { headline: `Ne ratez pas la suite sur ${person.name}`, variant: "personne" };
  return { headline: BY_CATEGORY[input.category], variant: "rubrique" };
}
