import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMemberIdFromRequest } from "@/lib/member/auth";
import { generateClaimToken, hashClaimToken, claimUrl, CLAIM_TTL_MS } from "@/lib/table/claim";
import { siteUrl } from "@/lib/member/oauth";

/**
 * POST /api/member/tables/[id]/qr
 * Provisionne un jeton de claim (hash + expiration) et renvoie l'URL de claim
 * complète à encoder dans le QR. Réservé au propriétaire membre de la table.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const memberId = await getMemberIdFromRequest(request);
  if (!memberId) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  const { id } = await params;

  const admin = createAdminClient();
  const { data: table } = await admin
    .from("showroom_tables")
    .select("id")
    .eq("id", id)
    .eq("member_id", memberId)
    .maybeSingle();
  if (!table) return NextResponse.json({ error: "Table introuvable" }, { status: 404 });

  const token = generateClaimToken();
  const hash = hashClaimToken(token);
  const expiresAt = new Date(Date.now() + CLAIM_TTL_MS).toISOString();

  const { error } = await admin
    .from("showroom_tables")
    .update({ claim_token_hash: hash, claim_token_expires_at: expiresAt, claimed_at: null })
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    claimUrl: `${siteUrl()}${claimUrl(id, token)}`,
    expiresAt,
  });
}
