// Boucle LLM (DeepSeek, OpenAI-compatible) + function calling sur les 6 outils.
import { TOOLS, executeTool, type ToolCall } from "./tools";
import { SYSTEM_PROMPT } from "./prompt";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const MAX_LOOPS = 4;

export async function respond(
  messages: ChatMessage[],
): Promise<{ reply: string; toolCalls: ToolCall[] }> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("DEEPSEEK_API_KEY manquante");

  const history: any[] = [{ role: "system", content: SYSTEM_PROMPT }, ...messages];
  const toolCalls: ToolCall[] = [];

  for (let i = 0; i < MAX_LOOPS; i++) {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: history,
        tools: TOOLS,
        temperature: 0.7,
        max_tokens: 600,
      }),
    });
    if (!res.ok) {
      throw new Error(`LLM HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    if (!msg) throw new Error("LLM réponse vide");

    history.push(msg);

    if (msg.tool_calls?.length) {
      for (const tc of msg.tool_calls) {
        const name = tc.function?.name;
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(tc.function?.arguments || "{}");
        } catch {
          args = {};
        }
        const result = await executeTool(name, args);
        toolCalls.push({ name, args, result });
        history.push({ role: "tool", tool_call_id: tc.id, content: result });
      }
      continue; // re-call avec les résultats d'outils
    }

    return { reply: msg.content || "", toolCalls };
  }

  return { reply: "Désolé, je n'ai pas réussi à répondre cette fois-ci.", toolCalls };
}
