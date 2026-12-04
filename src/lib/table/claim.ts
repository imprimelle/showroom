import { createHash, randomBytes } from "crypto";

/**
 * Logique de claim par QR (pivot produit, D1-D5).
 * Le jeton (128 bits) n'est JAMAIS stocké en clair : seul son hash sha256 l'est.
 * Il est consommé au premier scan réussi (mis à null + claimed_at).
 */

/** Génère un jeton de claim de 128 bits, encodé base64url (sans caractères à échapper). */
export function generateClaimToken(): string {
  return randomBytes(16).toString("base64url");
}

export function hashClaimToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Durée de validité d'un jeton de claim (15 minutes). */
export const CLAIM_TTL_MS = 15 * 60 * 1000;

/**
 * URL de claim complète — c'est ELLE que le QR encode (pas le jeton seul).
 * `table` = id de la table, `c` = jeton de claim en clair (consommé au scan).
 */
export function claimUrl(tableId: string, token: string): string {
  return `/t/claim?table=${encodeURIComponent(tableId)}&c=${encodeURIComponent(token)}`;
}
