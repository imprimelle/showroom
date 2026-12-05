// Les 6 outils de l'assistant.
// V2 : get_weather (Open-Meteo) et get_route (OSRM + Nominatim) sont RÉELS.
//     play_music, control_device, order_ride, order_groceries restent simulés (V3+).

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
      description: "Donne la météo d'une ville (température, humidité, vent, ciel).",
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
      description: "Propose un itinéraire routier entre deux points (distance et temps).",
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

// ---------------------------------------------------------------------------
// Helpers réseau
// ---------------------------------------------------------------------------
const NET_TIMEOUT_MS = 8000;

async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(NET_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// ---------------------------------------------------------------------------
// Météo — Open-Meteo (gratuit, sans clé)
// ---------------------------------------------------------------------------
// Code météo WMO → description française courte.
const WMO: Record<number, string> = {
  0: "ciel dégagé",
  1: "plutôt clair",
  2: "partiellement nuageux",
  3: "couvert",
  45: "brouillard",
  48: "brouillard givrant",
  51: "bruine légère",
  53: "bruine",
  55: "bruine dense",
  61: "pluie légère",
  63: "pluie",
  65: "forte pluie",
  66: "pluie verglaçante",
  67: "forte pluie verglaçante",
  71: "neige légère",
  73: "neige",
  75: "forte neige",
  80: "averses légères",
  81: "averses",
  82: "fortes averses",
  95: "orage",
  96: "orage avec grêle",
  99: "fort orage avec grêle",
};

async function getWeather(args: Record<string, unknown>): Promise<string> {
  const city = String(args.city || "Abidjan");
  const geo = (await fetchJson(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fr`
  )) as { results?: { latitude: number; longitude: number; name: string }[] };
  const hit = geo.results?.[0];
  if (!hit) return `Je n'ai pas trouvé la ville « ${city} ».`;

  const w = (await fetchJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}` +
      `&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m` +
      `&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`
  )) as {
    current: {
      temperature_2m: number;
      relative_humidity_2m: number;
      weather_code: number;
      wind_speed_10m: number;
    };
    daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[] };
  };
  const cur = w.current;
  const desc = WMO[cur.weather_code] ?? "temps variable";
  const max = w.daily?.temperature_2m_max?.[0];
  const min = w.daily?.temperature_2m_min?.[0];

  let out = `À ${hit.name} : ${Math.round(cur.temperature_2m)} °C, ${desc}.`;
  if (max !== undefined && min !== undefined) {
    out += ` Aujourd'hui entre ${Math.round(min)} et ${Math.round(max)} °C.`;
  }
  out += ` Humidité ${Math.round(cur.relative_humidity_2m)} %, vent ${Math.round(cur.wind_speed_10m)} km/h.`;
  return out;
}

// ---------------------------------------------------------------------------
// Itinéraire — Nominatim (géocodage) + OSRM (routage), gratuits sans clé
// ---------------------------------------------------------------------------
interface GeocodeHit {
  lat: number;
  lon: number;
  name: string;
}

async function geocode(query: string): Promise<GeocodeHit | null> {
  const data = (await fetchJson(
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,
    { headers: { "User-Agent": "imprimelle-showroom/0.1 (contact@imprimelle.com)" } }
  )) as { lat: string; lon: string; display_name: string }[];
  const hit = Array.isArray(data) ? data[0] : null;
  if (!hit) return null;
  return { lat: parseFloat(hit.lat), lon: parseFloat(hit.lon), name: hit.display_name };
}

async function getRoute(args: Record<string, unknown>): Promise<string> {
  const origin = String(args.origin || "").trim();
  const destination = String(args.destination || "").trim();
  if (!origin || !destination) return "Il me faut un point de départ et une destination.";

  const [a, b] = await Promise.all([geocode(origin), geocode(destination)]);
  if (!a || !b) return `Je n'ai pas pu localiser « ${!a ? origin : destination} ».`;

  const data = (await fetchJson(
    `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`
  )) as { routes?: { distance: number; duration: number }[] };
  const route = data.routes?.[0];
  if (!route) return "Impossible de calculer un itinéraire entre ces deux points.";

  const km = (route.distance / 1000).toFixed(1);
  const min = Math.round(route.duration / 60);
  return `De ${origin} à ${destination} : ${km} km, environ ${min} min en voiture.`;
}

// ---------------------------------------------------------------------------
// Exécution — réelle (météo/itinéraire) + mocks (le reste)
// ---------------------------------------------------------------------------
export async function executeTool(name: string, args: Record<string, unknown>): Promise<string> {
  try {
    switch (name) {
      case "get_weather":
        return await getWeather(args);
      case "get_route":
        return await getRoute(args);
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
  } catch {
    // Erreur réseau / timeout : message doux, pas d'exception qui casse la boucle.
    return `Désolé, le service « ${name} » est momentanément indisponible.`;
  }
}
