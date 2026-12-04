import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTableIdFromRequest } from "@/lib/table/auth";
import { getMemberIdFromRequest } from "@/lib/member/auth";

/**
 * POST /api/tables/[id]/link-google
 * Lie la table (session table) au compte membre connecté (session membre).
 * Requiert les DEUX sessions (table_token + member_token).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tableId = await getTableIdFromRequest(request);
  if (!tableId || tableId !== id) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const memberId = await getMemberIdFromRequest(request);
  if (!memberId) return NextResponse.json({ error: "Compte non connecté" }, { status: 401 });

  const admin = createAdminClient();
  const { error } = await admin
    .from("showroom_tables")
    .update({ member_id: memberId })
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
