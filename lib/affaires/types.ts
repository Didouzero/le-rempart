/** Affaire suivie : une page de référence (/affaires/<slug>) tenue à jour par l'agent SEO. */
export type Affaire = {
  slug: string;
  /** Nom court, repris dans l'encadré des articles : « l'affaire Valentin Rey ». */
  name: string;
  /** Balise title et H1 : l'affaire dans son ensemble, jamais le fait du jour d'un article. */
  title: string;
  description: string;
  publishedOn: string;
  /** Ne bouge que pour un fait nouveau. */
  updatedOn: string;
  closed?: boolean;
  /** Article dont la page reprend la photo et le crédit, déjà choisis par l'éditeur. */
  photoArticle?: number;
  /** Nos articles, du plus ancien au plus récent. */
  articles: Array<{ id: number; label: string }>;
  /** Paragraphes en Markdown (liens permis). */
  essential: string[];
  status: string[];
  timeline: Array<{ date: string; text: string }>;
  people: Array<{ name: string; role: string }>;
  next: string[];
};
