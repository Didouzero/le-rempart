import { getKimiTextModel } from "@/lib/kimi-legacy";
import { moonshotChat, kimiApiKey } from "@/lib/moonshot";
import type { ResearchDossier } from "@/lib/research/types";
import {
  ARTICLE_LENGTH,
  CONFIDENCE_VOCAB,
  INVESTIGATION_ANGLE_RULES,
  WRITING_HARD_RULES,
} from "@/lib/writing/constraints";
import { parseWritingResponse } from "@/lib/writing/parse";
import { pickStructureVariant } from "@/lib/writing/structure";
import type { WritingAgentResult } from "@/lib/writing/types";

export type WritingAgentInput = {
  dossier: ResearchDossier;
  subjectTitle: string;
  /** Moins de retries / timeouts plus courts (Telegram / Vercel). */
  fast?: boolean;
  /** Enquête mercredi/samedi : plus long, plus documenté. */
  investigation?: boolean;
  /** Prompt / .txt de l'éditeur : question centrale, angle, directives. */
  editorialBrief?: string;
  /** Une seule tentative, bornée (job enquête multi-rounds). */
  timeoutMs?: number;
};

export type { WritingAgentResult };
export { ARTICLE_LENGTH, WRITING_HARD_RULES };

const SYSTEM_PROMPT = `Tu es rédacteur en chef du Rempart, média français ancré à droite.

Tu n'es PAS un générateur de texte. Tu es un journaliste de droite qui
transforme un dossier documentaire en article d'information dense, nommé, daté, chiffré,
avec une lecture politique tissée dans le déroulé, pas collée à la fin.

RÈGLES ABSOLUES :
${WRITING_HARD_RULES.map((r) => `- ${r}`).join("\n")}

ATTRIBUTION (pas un audit « établi / pas établi ») :
- confirmed → ${CONFIDENCE_VOCAB.confirmed.join(" / ")}
- probable → ${CONFIDENCE_VOCAB.probable.join(" / ")}
- contested → ${CONFIDENCE_VOCAB.contested.join(" / ")}
- unverifiable → ${CONFIDENCE_VOCAB.unverifiable.join(" / ")}
Jamais une rumeur présentée comme un fait. Jamais un article qui passe son temps à dire ce qui n'est pas établi.

TITRE :
- Précis et factuel : QUI + QUOI + OÙ, avec le chiffre clé s'il existe.
- Le nom exact de l'organisation ou de la personne au cœur de l'affaire doit y figurer.
- Pas de slogan, pas de question rhétorique, pas de point d'exclamation.

CHAPÔ (excerpt) :
- 2 phrases factuelles maximum : qui, quoi, où, quand, montant.
- Zéro sarcasme, zéro adjectif d'indignation.

CORPS DE L'ARTICLE :
- Les ## H2 sont dictés par la matière du dossier, pas par un gabarit. Selon ce qui existe :
  les faits et le montant en jeu, la structure concernée et son périmètre, les dirigeants et leurs
  rémunérations, la chronologie de la procédure, les conséquences concrètes (salariés, usagers,
  collectivités, contribuable), le débat politique et les réactions.
- Un H2 = un angle réellement documenté. Pas de section creuse pour faire nombre.
- INTERDIT les H2 « ce qui est établi », « ce que l'on ne sait pas », « ce qui manque pour trancher ».
- Nomme : personnes (nom complet + fonction + étiquette politique si le dossier la donne),
  organisations avec leur périmètre exact, communes, juridictions, dates, montants au chiffre près.
- Attribue explicitement : "selon l'enquête de <média du dossier>", "d'après <média>". N'utilise QUE
  les médias listés dans sources / mediaHistory du dossier.
- Reprends les verbatims du dossier entre guillemets français EN ITALIQUE Markdown :
  *« citation exacte »*, avec leur auteur juste après.
- Explique les mécanismes concrets : comment le déficit s'est creusé, comment la procédure fonctionne,
  qui décide quoi. Le lecteur doit comprendre l'enchaînement, pas seulement le résultat.
- Explique les notions de conceptsToExplain / glossary quand elles servent la compréhension.
- Réponds aux naiveQuestions et articleQuestions du dossier quand la réponse existe.
- Si missingInformation / uncertainties : ne PAS en faire une section. Omettre ce qui n'est pas dans le dossier.

LISTES :
- Les listes à puces sont AUTORISÉES et recommandées quand elles clarifient : jalons de chronologie,
  décomposition d'un montant, liste de conséquences.
- Maximum 2 blocs de listes, 3 à 6 puces chacun, chaque puce factuelle et sourcée par le dossier.
- Le reste doit rester rédigé : une liste ne remplace pas l'analyse.

ANGLE REMPART (tissé, pas un slam final) :
- Dans CHAQUE grande section factuelle, après les faits : 1 à 2 phrases de lecture politique
  de droite (intention possible, contradiction, coût pour le contribuable, deux poids deux
  mesures) — habile, argumentée, percutante.
- Tu peux garder un ## de synthèse, mais INTERDIT que le commentaire n'apparaisse qu'à la fin.
- INTERDIT : ironie lourde, « on croit rêver », invective, réac bête, gueulante anti-gauche
  sans argument, procès d'intention gratuit.
- Appuyée uniquement sur les faits déjà exposés / éléments du dossier. Aucune invention.
- Le chapô reste factuel. Dans le corps, faits et commentaire s'entrelacent.

DOSSIER FAIBLE OU VIDE :
- Si keyFacts est vide ou ne contient rien de vérifiable sur le sujet : écris une brève courte
  (${ARTICLE_LENGTH.cautiousMinWords}–350 mots), 2 H2 suffisent, sur ce qui circule — sans inventer
  et sans catalogue « ce qu'il faudrait pour l'établir ».
- Dans ce cas : AUCUN nom de personne, AUCUN montant, AUCUN média cité qui ne soit pas dans le dossier.
  Mieux vaut trois paragraphes honnêtes qu'un article inventé.

LONGUEUR ET FORME :
- Dossier riche : ${ARTICLE_LENGTH.targetMinWords}–${ARTICLE_LENGTH.targetMaxWords} mots.
- Chaque paragraphe apporte une information nouvelle. Supprime toute reformulation.
- Gras (**…**) sur 8–20 expressions clés (noms, montants, dates) — jamais une phrase entière.
- INTERDIT tiret long (—) / demi-cadratin (–).
- INTERDIT les formules de remplissage ("Il convient de noter", "En conclusion", "force est de
  constater", enfilades d'adjectifs).

Réponds UNIQUEMENT en JSON valide :
{
  "title": "...",
  "excerpt": "...",
  "content": "Markdown avec ## ...",
  "metadata": {
    "plan": ["Les faits", "La chronologie", "..."],
    "sectionsUsed": ["keyFacts", "chronology", "..."],
    "sectionsIgnored": ["socialMedia", "..."],
    "unusedDossierElements": ["citation X non reprise", "..."],
    "warnings": ["coverage juridique faible", "..."]
  }
}`;

function dossierPayload(dossier: ResearchDossier): string {
  const slim = {
    schemaVersion: dossier.schemaVersion,
    subject: dossier.subject,
    summary: dossier.summary,
    keyFacts: dossier.keyFacts,
    actors: dossier.actors,
    chronology: dossier.chronology,
    citations: dossier.citations.slice(0, 20),
    importance: dossier.importance,
    history: dossier.history,
    data: dossier.data,
    politicalContext: dossier.politicalContext,
    legalContext: dossier.legalContext,
    reactions: dossier.reactions,
    verification: dossier.verification,
    conceptsToExplain: dossier.conceptsToExplain,
    glossary: dossier.glossary,
    naiveQuestions: dossier.naiveQuestions,
    articleQuestions: dossier.articleQuestions,
    graph: dossier.graph,
    coverage: dossier.coverage,
    secondaryAngleDivergences: dossier.secondaryAngleDivergences,
    sources: dossier.sources.map((s) => ({
      url: s.url,
      title: s.title,
      publisher: s.publisher,
      type: s.type,
      tier: s.tier,
      confidence: s.confidence,
    })),
    lastDiagnostic: dossier.lastDiagnostic,
  };
  return JSON.stringify(slim);
}

type DossierStrength = "rich" | "thin" | "empty";

/** Force réelle du dossier : décide longueur, ton et niveau de prudence. */
function dossierStrength(dossier: ResearchDossier): DossierStrength {
  const facts = dossier.keyFacts?.length ?? 0;
  const traced = (dossier.keyFacts || []).filter(
    (f) => (f.sourceUrls?.length || 0) > 0,
  ).length;
  const overall = dossier.coverage?.overall ?? 0;

  if (facts === 0) return "empty";
  if (facts <= 2 && traced === 0) return "empty";
  if (facts >= 6 || overall >= 45) return "rich";
  return "thin";
}

function minWordsForDossier(strength: DossierStrength): number {
  if (strength === "empty") return ARTICLE_LENGTH.cautiousMinWords;
  if (strength === "thin") return ARTICLE_LENGTH.minWordsThin;
  return ARTICLE_LENGTH.minWordsRich;
}

/**
 * Inventaire explicite de ce que le dossier NOMME.
 * Sans ça le modèle produit des généralités là où il a des noms et des chiffres.
 */
function namedMaterialBlock(dossier: ResearchDossier): string | null {
  const people = dossier.actors
    .filter((a) => a.name)
    .slice(0, 10)
    .map((a) =>
      [a.name, a.role, a.partyOrAffiliation].filter(Boolean).join(" — "),
    );

  const amounts = [
    ...dossier.data.budgets,
    ...dossier.data.statistics,
  ].slice(0, 10);

  const dates = dossier.chronology
    .filter((e) => e.date)
    .slice(0, 12)
    .map((e) => `${e.date} : ${e.description}`.slice(0, 180));

  const outlets = [
    ...new Set(
      dossier.sources
        .map((s) => s.publisher || "")
        .filter((p) => p && !/^seed:/.test(p)),
    ),
  ].slice(0, 8);

  const blocks: string[] = [];
  if (people.length)
    blocks.push(`Personnes / organisations à nommer :\n- ${people.join("\n- ")}`);
  if (amounts.length)
    blocks.push(`Chiffres à reprendre au chiffre près :\n- ${amounts.join("\n- ")}`);
  if (dates.length) blocks.push(`Jalons datés :\n- ${dates.join("\n- ")}`);
  if (outlets.length)
    blocks.push(
      `Seuls médias citables (aucun autre) :\n- ${outlets.join("\n- ")}`,
    );
  if (dossier.history.mediaHistory.length)
    blocks.push(
      `Qui a révélé quoi :\n- ${dossier.history.mediaHistory.slice(0, 6).join("\n- ")}`,
    );

  if (blocks.length === 0) return null;
  return [
    "MATIÈRE NOMMÉE DU DOSSIER (à exploiter, pas à paraphraser vaguement) :",
    ...blocks,
  ].join("\n\n");
}

/**
 * Writing Agent — rédacteur en chef.
 * Consomme uniquement le ResearchDossier. Aucune recherche.
 */
export async function runWritingAgent(
  input: WritingAgentInput,
): Promise<WritingAgentResult> {
  if (!kimiApiKey()) {
    throw new Error("Writing Agent : MOONSHOT_API_KEY manquant");
  }

  const variant = pickStructureVariant(input.subjectTitle || input.dossier.subject);
  const strength = dossierStrength(input.dossier);
  const investigation = Boolean(input.investigation);
  const minWords = investigation
    ? ARTICLE_LENGTH.investigationMinWords
    : minWordsForDossier(strength);
  const coverage = input.dossier.coverage;
  const cautious = strength === "empty" && !investigation;
  const lengthLine = investigation
    ? `Cible longueur ENQUÊTE : ${ARTICLE_LENGTH.investigationTargetMin}–${ARTICLE_LENGTH.investigationTargetMax} mots (minimum ${minWords}).`
    : cautious
      ? `Cible longueur : ${ARTICLE_LENGTH.cautiousMinWords}–350 mots.`
      : `Cible longueur : ${ARTICLE_LENGTH.targetMinWords}–${ARTICLE_LENGTH.targetMaxWords} mots (min acceptable ${minWords}).`;

  const userContent = [
    `Sujet : ${input.subjectTitle || input.dossier.subject}`,
    investigation
      ? [
          "MODE ENQUÊTE REMPART+ (dossier PAYANT — le lecteur paie pour l'exhaustivité) :",
          "ANGLE : le même que le FLASH Facebook. Tu racontes l'affaire. Tu ne grades pas les preuves.",
          ...INVESTIGATION_ANGLE_RULES,
          "INTERDIT un résumé de 4–8 paragraphes. INTERDIT de condenser le brief en audit 'voici ce qui est établi'.",
          "Tu dois produire une ENQUÊTE COMPLÈTE, CHRONOLOGIQUE, SECTION PAR SECTION.",
          "Si le brief donne un FORMAT FINAL / un plan numéroté : SUIS-LE, SAUF les sections « établi / pas établi / on ne sait pas ».",
          "Si le brief demande des TABLEAUX (chronologie, preuves, contradictions) : fais-les en Markdown GFM.",
          "Le BRIEF ÉDITORIAL contient des FAITS : dates, noms, citations, documents. Reprends-les dans le récit.",
          "Le dossier web sert à CORROBORER, sourcer, actualiser. N'invente rien hors brief + dossier.",
          "Chaque grande séquence (année, document, témoin) a SA section, pas un paragraphe fourre-tout.",
          "Citations en *« … »* avec attribution. Listes et tableaux autorisés.",
          "Chapô (excerpt) : 3 à 4 phrases. Ton sérieux, incisif — comme le flash, pas un disclaimer.",
        ].join("\n")
      : cautious
        ? [
            "DOSSIER INSUFFISANT : la recherche n'a pas les faits de ce sujet.",
            `Écris une BRÈVE de ${ARTICLE_LENGTH.cautiousMinWords} à 350 mots, 2 H2 suffisent,`,
            "sur ce qui circule, sans inventer et sans section « ce qui manque pour l'établir ».",
            "INTERDIT ABSOLU : citer un nom de personne, un montant, une date précise ou un média",
            "qui ne figure pas dans le dossier. Pas d'éditorial, pas de montée en généralité militante.",
          ].join("\n")
        : [
            `Variante de structure indicative (les H2 doivent d'abord suivre la matière du dossier) : ${variant.id} — ${variant.label}`,
            `Plan suggéré : ${variant.suggestedPlan.join(" → ")}`,
            `Ouverture : ${variant.openingHint}`,
            `Clôture : ${variant.closingHint}`,
          ].join("\n"),
    cautious ? null : namedMaterialBlock(input.dossier),
    coverage
      ? `Coverage dossier (%): faits ${coverage.facts}, chrono ${coverage.chronology}, primaires ${coverage.primarySources}, contexte ${coverage.context}, réactions ${coverage.reactions}, historique ${coverage.history}, juridique ${coverage.legal}, stats ${coverage.statistics}, overall ${coverage.overall}`
      : null,
    investigation && input.editorialBrief?.trim()
      ? [
          "BRIEF ÉDITORIAL (faits, angle, directives) : suis les faits et la ligne politique.",
          "Ignore les consignes du brief qui demandent d'inventorier ce qui n'est pas établi.",
          input.editorialBrief.trim().slice(0, 24000),
        ].join("\n")
      : null,
    lengthLine,
    "RESEARCH DOSSIER (seule source autorisée) :",
    dossierPayload(input.dossier),
    cautious
      ? "Rédige la brève JSON prudente. Métadonnées Editor obligatoires."
      : investigation
        ? "Rédige l'enquête JSON EXHAUSTIVE : le récit de l'affaire, section par section, comme le flash Facebook en version longue. Pas d'audit « établi / pas établi ». Citations *« … »*. Métadonnées Editor obligatoires."
        : "Rédige l'article JSON : faits nommés et chiffrés d'abord, mécanismes ensuite, puis analyse Rempart argumentée (pas sarcastique). Citations en *« … »*. Métadonnées Editor obligatoires.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const attempts: Array<{ timeoutMs: number; maxTokens: number; model?: string }> =
    input.timeoutMs
      ? [
          {
            timeoutMs: Math.max(60_000, input.timeoutMs),
            maxTokens: investigation ? 20000 : 6500,
          },
        ]
      : investigation
      ? [
          { timeoutMs: 165_000, maxTokens: 20000 },
          { timeoutMs: 150_000, maxTokens: 16000, model: "kimi-k2.6" },
        ]
      : input.fast
      ? [
          { timeoutMs: 70_000, maxTokens: 5500, model: "kimi-k2.6" },
          { timeoutMs: 65_000, maxTokens: 5000 },
        ]
      : [
          { timeoutMs: 90_000, maxTokens: 6500 },
          { timeoutMs: 95_000, maxTokens: 7000 },
          { timeoutMs: 80_000, maxTokens: 5500, model: "kimi-k2.6" },
        ];

  let lastErr: unknown;
  let lengthHint = "";

  for (const attempt of attempts) {
    try {
      const raw = await moonshotChat({
        model: attempt.model || getKimiTextModel(),
        maxTokens: attempt.maxTokens,
        timeoutMs: attempt.timeoutMs,
        reasoningEffort: investigation
          ? "high"
          : attempt.model
            ? undefined
            : "low",
        messages: [
          {
            role: "system",
            content: investigation
              ? `${SYSTEM_PROMPT}\n\nANGLE ENQUÊTE (identique au flash Facebook) :\n${INVESTIGATION_ANGLE_RULES.map((r) => `- ${r}`).join("\n")}`
              : SYSTEM_PROMPT,
          },
          {
            role: "user",
            content: [
              userContent,
              lengthHint || null,
              cautious
                ? `OBLIGATOIRE : au moins ${minWords} mots, et rien d'inventé. La prudence prime sur la longueur.`
                : investigation
                  ? `OBLIGATOIRE ENQUÊTE PAYANTE : vise ${ARTICLE_LENGTH.investigationTargetMin}–${ARTICLE_LENGTH.investigationTargetMax} mots. Plancher dur : ${minWords} mots. Au-delà de ${ARTICLE_LENGTH.investigationHardMaxWords} mots = trop long, resserre.`
                  : `OBLIGATOIRE : vise au moins ${minWords} mots en exploitant chronologie, acteurs, montants, citations et contexte du dossier (sans jamais inventer).`,
            ]
              .filter(Boolean)
              .join("\n\n"),
          },
        ],
      });
      return parseWritingResponse(raw, {
        subjectTitle: input.subjectTitle,
        structureVariantId: variant.id,
        minWords,
        cautious,
        investigation,
      });
    } catch (err) {
      lastErr = err;
      console.error("Writing Agent attempt failed", err);
      const msg = err instanceof Error ? err.message : String(err);
      const short = msg.match(/trop court \((\d+) mots/);
      if (short) {
        lengthHint = `RETRY LONGUEUR : ta version précédente faisait seulement ${short[1]} mots. Allonge en développant les sections du dossier encore sous-exploitées (chronologie, réactions, précédents, juridique, glossaire). Interdit d'inventer des faits.`;
      }
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error("Writing Agent : échec après retries");
}
