// Brique voix ElevenLabs : TTS (Flash v2.5) + STT (Scribe v1).

const TTS_MODEL = "eleven_flash_v2_5";
const STT_MODEL = "scribe_v1";

// Voix par défaut (placeholder premade, gratuite). Passer en plan payant pour
// les voix FR à accent africain (Alimata 4SFJvuIUvxaPLgk8FoK3 / Fatou Vza9yt3uSx3RXnRx6YfI).
const DEFAULT_VOICE_ID = "cgSgspJ2msm6clMCkdW9"; // Jessica (premade, chaleureuse)

function key(): string {
  const k = process.env.ELEVENLABS_API_KEY;
  if (!k) throw new Error("ELEVENLABS_API_KEY manquante");
  return k;
}

export async function synthesize(text: string): Promise<Buffer> {
  const voiceId = process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID;
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: { "xi-api-key": key(), "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: TTS_MODEL,
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    }),
  });
  if (!res.ok) throw new Error(`TTS HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function transcribe(audio: ArrayBuffer, filename: string, mime: string): Promise<string> {
  const fd = new FormData();
  fd.append("model_id", STT_MODEL);
  fd.append("file", new Blob([audio], { type: mime || "audio/webm" }), filename);
  const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": key() },
    body: fd,
  });
  if (!res.ok) throw new Error(`STT HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return (data.text || "").trim();
}
