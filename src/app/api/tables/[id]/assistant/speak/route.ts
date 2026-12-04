import { NextRequest, NextResponse } from "next/server";
import { getTableIdFromRequest } from "@/lib/table/auth";
import { synthesize } from "@/lib/assistant/elevenlabs";

export async function POST(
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
  const text =
    typeof body === "object" && body !== null ? (body as { text?: unknown }).text : undefined;
  if (typeof text !== "string" || !text.trim()) {
    return NextResponse.json({ error: "Texte manquant" }, { status: 400 });
  }

  try {
    const audio = await synthesize(text.trim().slice(0, 500));
    return new NextResponse(new Uint8Array(audio), {
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Échec de la synthèse vocale" },
      { status: 502 },
    );
  }
}
