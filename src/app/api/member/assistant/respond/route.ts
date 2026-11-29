import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMemberIdFromRequest } from "@/lib/member/auth";
import { respond } from "@/lib/assistant/llm";

const bodySchema = z.object({
  tableId: z.string().uuid(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(4000),
      }),
    )
    .min(1)
    .max(20),
});

export async function POST(request: NextRequest) {
  const memberId = await getMemberIdFromRequest(request);
  if (!memberId) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Données invalides" }, { status: 400 });

  const { tableId, messages } = parsed.data;

  // La table doit appartenir au membre connecté.
  const admin = createAdminClient();
  const { data: table } = await admin
    .from("showroom_tables")
    .select("id")
    .eq("id", tableId)
    .eq("member_id", memberId)
    .maybeSingle();
  if (!table) return NextResponse.json({ error: "Table introuvable" }, { status: 404 });

  try {
    const { reply, toolCalls } = await respond(messages);
    return NextResponse.json({ reply, toolCalls });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Échec de l'assistant" },
      { status: 502 },
    );
  }
}
