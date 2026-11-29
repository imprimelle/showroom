// Les 6 outils de l'assistant (V1 : déclarés, exécutés en mock).
// V2 : les handlers réels (Open-Meteo, Spotify, MQTT/ESP32, deep-link Yango/Glovo).

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
  result: string;
}

export const TOOLS = [
  {
    type: "function",
    function: {
      name: "get_weather",
      description: "Donne la météo d'une ville (température, pluie, humidité).",
      parameters: {
        type: "object",
        properties: { city: { type: "string", description: "Ville, ex. Abidjan" } },
        required: ["city"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_route",
      description: "Propose un itinéraire entre deux points, en évitant les embouteillages.",
      parameters: {
        type: "object",
        properties: {
          origin: { type: "string" },
          destination: { type: "string" },
        },
        required: ["origin", "destination"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "play_music",
      description: "Lance de la musique (coupé-décalé, etc.) sur la table.",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "morceau, artiste ou genre" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "control_device",
      description: "Pilote un appareil domotique (lumière, etc.).",
      parameters: {
        type: "object",
        properties: {
          device: { type: "string" },
          action: { type: "string", description: "on / off / dim" },
        },
        required: ["device", "action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "order_ride",
      description: "Commande un covoiturage (Yango) — V1 : deep-link simulé.",
      parameters: {
        type: "object",
        properties: {
          origin: { type: "string" },
          destination: { type: "string" },
        },
        required: ["origin", "destination"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "order_groceries",
      description: "Fait des courses (Glovo) — V1 : deep-link simulé.",
      parameters: {
        type: "object",
        properties: {
          items: { type: "array", items: { type: "string" } },
          store: { type: "string" },
        },
        required: ["items"],
      },
    },
  },
];

// Handlers mock V1 — l'assistant « déclare » ce qu'il ferait, sans exécuter.
export function executeTool(name: string, args: Record<string, unknown>): string {
  switch (name) {
    case "get_weather":
      return `[simulé] Météo ${args.city ?? "Abidjan"} : ~28 °C, ciel dégagé, pas de pluie prévue.`;
    case "get_route":
      return `[simulé] Itinéraire ${args.origin} → ${args.destination} calculé en évitant les bouchons (estimation ~25 min).`;
    case "play_music":
      return `[simulé] Lecture de « ${args.query} » lancée sur la table.`;
    case "control_device":
      return `[simulé] Appareil « ${args.device} » → ${args.action}.`;
    case "order_ride":
      return `[simulé] Course ${args.origin} → ${args.destination} : ouverture de Yango (deep-link).`;
    case "order_groceries":
      return `[simulé] Courses ${Array.isArray(args.items) ? args.items.join(", ") : ""} : ouverture de Glovo (deep-link).`;
    default:
      return "[simulé] action inconnue.";
  }
}
