import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function AdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // L'admin suit le thème du site : mode nuit par défaut, mode jour au choix (bouton lune/soleil).
  return (
    <div className="min-h-screen bg-paper text-ink">
      {children}
    </div>
  );
}
