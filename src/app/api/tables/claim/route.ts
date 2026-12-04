import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { signTableToken, TABLE_COOKIE_OPTS } from "@/lib/table/auth";
import { TABLE_COOKIE } from "@/lib/table/secret";
import { siteUrl } from "@/lib/member/oauth";

/**
 * GET /api/tables/claim?table=<id>&c=<jeton>
 * Consomme le jeton de claim (hash exact + non expiré + jamais claimé),
 * pose la session table (cookie table_token) et redirige vers /t/[id].
 */
export async function GET(request: NextRequest) {
  const fail = NextResponse.redirect(new URL("/t/claim?error=expired", siteUrl()));
  const { searchParams } = new URL(request.url);
  const tableId = searchParams.get("table");
  const claim = searchParams.get("c");
  if (!tableId || !claim) return fail;

  const hash = createHash("sha256").update(claim).digest("hex");
  const now = new Date().toISOString();
  const admin = createAdminClient();

  // Consommation atomique du jeton.
  const { data, error } = await admin
    .from("showroom_tables")
    .update({ claim_token_hash: null, claim_token_expires_at: null, claimed_at: now })
    .eq("id", tableId)
    .eq("claim_token_hash", hash)
    .gt("claim_token_expires_at", now)
    .is("claimed_at", null)
    .select("id")
    .maybeSingle();

  if (error || !data) return fail;

  const tableToken = await signTableToken(tableId);
  const response = NextResponse.redirect(new URL(`/t/${tableId}`, siteUrl()));
  response.cookies.set(TABLE_COOKIE, tableToken, TABLE_COOKIE_OPTS);
  return response;
}
