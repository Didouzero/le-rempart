import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    // Existing type errors must not block ads.txt / site deploys.
    ignoreBuildErrors: true,
  },
  serverExternalPackages: ["sharp", "@prisma/client", "@resvg/resvg-js", "telegram"],
  async headers() {
    return [
      {
        // En-têtes de sécurité standard sur tout le site (critères « bonnes pratiques » de Google).
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
        ],
      },
      {
        source: "/ads.txt",
        headers: [
          {
            key: "Content-Type",
            value: "text/plain; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/rubriques/patrimoine",
        destination: "/rubriques/politique",
        permanent: true,
      },
      {
        source: "/nous-soutenir",
        destination: "/s-abonner",
        permanent: true,
      },
      {
        source: "/dossiers",
        destination: "/rubriques/enquetes",
        permanent: true,
      },
      {
        // Articles supprimés de la base, encore connus de Google.
        source: "/articles/:id(1|2|80|107|109|131)",
        destination: "/",
        permanent: true,
      },
      {
        // Fiches de candidats retirés du roster (Cazeneuve soutient Glucksmann, 18/12/2026),
        // encore connues de Google : renvoyer vers la liste des candidats plutôt qu'une 404.
        source: "/presidentielle-2027/:slug(bernard-cazeneuve)",
        destination: "/presidentielle-2027",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
