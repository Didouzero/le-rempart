import { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { matchAiBot } from "@/lib/ai-bots";
import { authCookie, verifySessionToken } from "@/lib/auth";

export async function middleware(request: NextRequest, event: NextFetchEvent) {
  const { pathname, searchParams } = request.nextUrl;

  // Robots des moteurs et des IA : un total par jour, compté en tâche de fond (la page n'attend pas).
  const bot = matchAiBot(request.headers.get("user-agent"));
  const botKey = process.env.REVALIDATE_SECRET?.trim();
  if (bot && botKey) {
    event.waitUntil(
      fetch(new URL("/api/bots", request.url), {
        method: "POST",
        headers: { "content-type": "application/json", "x-bot-key": botKey },
        // Robots « -User » (lecture pour répondre à quelqu'un) : on transmet aussi le chemin, réduit
        // côté serveur à une clé de contenu courte (article, dossier, présidentielle).
        body: JSON.stringify(bot.endsWith("-User") ? { b: bot, p: pathname } : { b: bot }),
      }).catch(() => undefined),
    );
  }

  // L'accueil (page 1) est en cache CDN ; pagination et recherche passent par /accueil.
  if (pathname === "/") {
    if (searchParams.has("page") || searchParams.has("q")) {
      const target = request.nextUrl.clone();
      target.pathname = "/accueil";
      return NextResponse.rewrite(target);
    }
    return NextResponse.next();
  }

  // Idem pour les rubriques : la première page est en cache, le reste passe par /rubriques-liste.
  const rubrique = pathname.match(/^\/rubriques\/([a-z-]+)\/?$/);
  if (rubrique && rubrique[1] !== "enquetes") {
    if (searchParams.has("page") || searchParams.has("q")) {
      const target = request.nextUrl.clone();
      target.pathname = `/rubriques-liste/${rubrique[1]}`;
      return NextResponse.rewrite(target);
    }
    return NextResponse.next();
  }

  // Page auteur : la page 1 est en cache, « Ses articles » page 2 et suivantes passent par /auteurs-liste.
  if (pathname === "/auteurs/dimitri-scudo") {
    if (searchParams.has("page")) {
      const target = request.nextUrl.clone();
      target.pathname = "/auteurs-liste/dimitri-scudo";
      return NextResponse.rewrite(target);
    }
    return NextResponse.next();
  }

  if (pathname === "/admin/login" || pathname === "/api/admin/login") {
    return NextResponse.next();
  }

  const needsAuth =
    pathname.startsWith("/admin") || pathname.startsWith("/api/admin");

  if (!needsAuth) {
    return NextResponse.next();
  }

  const token = request.cookies.get(authCookie.name)?.value;
  let valid = false;
  try {
    valid = await verifySessionToken(token);
  } catch {
    valid = false;
  }

  if (!valid) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }
    const loginUrl = new URL("/admin/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

// Le dernier motif n'appelle le middleware que pour les robots listés dans lib/ai-bots.ts
// (filtre sur l'agent utilisateur évalué par Vercel avant toute exécution) : aucun coût pour les lecteurs.
export const config = {
  matcher: [
    "/",
    "/rubriques/:slug",
    "/auteurs/dimitri-scudo",
    "/admin/:path*",
    "/api/admin/:path*",
    {
      source: "/((?!_next|api|favicon).*)",
      has: [
        {
          type: "header",
          key: "user-agent",
          value:
            ".*(GPTBot|OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|ClaudeBot|Claude-SearchBot|Claude-User|bingbot|Applebot|meta-externalagent|MistralAI-User).*",
        },
      ],
    },
  ],
};
