import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTableIdFromRequest } from "@/lib/table/auth";

/**
 * GET /api/tables/[id] — infos de la table, protégé par session table.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tableId = await getTableIdFromRequest(request);
  if (!tableId || tableId !== id) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("showroom_tables")
    .select("id, name, type, status, member_id, owner_label, claimed_at")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Table introuvable" }, { status: 404 });
  return NextResponse.json({ table: data });
}
