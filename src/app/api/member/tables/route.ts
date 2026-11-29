import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMemberIdFromRequest } from "@/lib/member/auth";

const addTableSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
});

const MAX_TABLES_PER_MEMBER = 10;

export async function GET(request: NextRequest) {
  const memberId = await getMemberIdFromRequest(request);
  if (!memberId) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("showroom_tables")
    .select("id, name, type, esp32_id, status, paired_at, created_at")
    .eq("member_id", memberId)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ tables: data || [] });
}

export async function POST(request: NextRequest) {
  const memberId = await getMemberIdFromRequest(request);
  if (!memberId) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const parsed = addTableSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });

  const admin = createAdminClient();

  // Garde-fou anti-abus (V1 : tables virtuelles gratuites).
  const { count } = await admin
    .from("showroom_tables")
    .select("id", { count: "exact", head: true })
    .eq("member_id", memberId);
  if ((count ?? 0) >= MAX_TABLES_PER_MEMBER) {
    return NextResponse.json({ error: "Limite de tables atteinte" }, { status: 400 });
  }

  const name = parsed.data.name?.trim() || "Ma table";

  const { data, error } = await admin
    .from("showroom_tables")
    .insert({ member_id: memberId, name, type: "test", status: "active" })
    .select("id, name, type, status, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ table: data }, { status: 201 });
}
