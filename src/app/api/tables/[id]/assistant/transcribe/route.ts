import { NextRequest, NextResponse } from "next/server";
import { getTableIdFromRequest } from "@/lib/table/auth";
import { transcribe } from "@/lib/assistant/elevenlabs";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tableId = await getTableIdFromRequest(request);
  if (!tableId || tableId !== id) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  let file: File | null = null;
  try {
    const formData = await request.formData();
    const f = formData.get("audio");
    if (f instanceof File) file = f;
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  if (!file) return NextResponse.json({ error: "Fichier audio manquant" }, { status: 400 });

  const arrayBuffer = await file.arrayBuffer();
  try {
    const text = await transcribe(arrayBuffer, file.name || "audio.webm", file.type);
    return NextResponse.json({ text });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Échec de la transcription" },
      { status: 502 },
    );
  }
}
