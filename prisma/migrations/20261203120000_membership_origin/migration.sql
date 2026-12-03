-- Origine des abonnements Rempart+ : page d'où part l'abonnement, provenance de la visite
-- et page d'arrivée sur le site. Ajout pur : colonnes facultatives, aucune donnée modifiée.
ALTER TABLE "Membership" ADD COLUMN "originPage" TEXT;
ALTER TABLE "Membership" ADD COLUMN "originSource" TEXT;
ALTER TABLE "Membership" ADD COLUMN "originLanding" TEXT;
