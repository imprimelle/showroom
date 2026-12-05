import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTableIdFromRequest } from "@/lib/table/auth";

/**
 * État du cockpit — source de vérité projetée.
 * V1 (table virtuelle) : stocké en base uniquement.
 * V2 (table physique) : ce même état sera relayé vers l'ESP32.
 */
export const SCENES = ["DEFAULT", "AMBIANT", "LECTURE", "FETE", "DETENTE"] as const;

const stateSchema = z.object({
  power: z.boolean().optional(),
  brightness: z.number().int().min(0).max(100).optional(),
  scene: z.enum(SCENES).optional(),
  volume: z.number().int().min(0).max(100).optional(),
});

const DEFAULT_STATE = {
  power: true,
  brightness: 70,
  scene: "DEFAULT",
  volume: 70,
};

/**
 * GET /api/tables/[id]/state — lit l'état du cockpit (protégé par session table).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tableId = await getTableIdFromRequest(_request);
  if (!tableId || tableId !== id) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("showroom_tables")
    .select("state")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Table introuvable" }, { status: 404 });

  return NextResponse.json({ state: data.state ?? DEFAULT_STATE });
}

/**
 * PUT /api/tables/[id]/state — met à jour (fusion partielle) l'état.
 * Le corps est un sous-ensemble de { power, brightness, scene, volume }.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tableId = await getTableIdFromRequest(request);
  if (!tableId || tableId !== id) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const parsed = stateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });

  const admin = createAdminClient();

  // Lecture de l'état actuel puis fusion (pas de upsert json partiel natif simple).
  const { data: current } = await admin
    .from("showroom_tables")
    .select("state")
    .eq("id", id)
    .maybeSingle();
  const base = (current?.state as Record<string, unknown>) ?? DEFAULT_STATE;
  const merged = { ...base, ...parsed.data };

  const { data, error } = await admin
    .from("showroom_tables")
    .update({ state: merged })
    .eq("id", id)
    .select("state")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ state: data.state });
}
