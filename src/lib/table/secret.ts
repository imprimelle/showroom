/**
 * Source unique de vérité pour le secret JWT de session table (QR claim).
 * ⚠️ Distinct du secret membre ET du secret admin : un token table ne doit
 * jamais passer pour un membre ni pour un admin.
 * En production, définir TABLE_SESSION_SECRET dans l'environnement VPS.
 */
export const TABLE_JWT_SECRET = new TextEncoder().encode(
  process.env.TABLE_SESSION_SECRET || "showroom-table-session-change-me"
);

export const TABLE_COOKIE = "table_token";
