import { SignJWT, jwtVerify } from "jose";
import type { NextRequest } from "next/server";
import { TABLE_JWT_SECRET, TABLE_COOKIE } from "./secret";

const TOKEN_DURATION = "30d"; // possession durable (la table reste appairée)

/** Signe un jeton de possession de table (role = table_owner). */
export async function signTableToken(tableId: string): Promise<string> {
  return new SignJWT({ role: "table_owner", table_id: tableId })
    .setSubject(tableId)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(TOKEN_DURATION)
    .sign(TABLE_JWT_SECRET);
}

/** Renvoie l'id de la table si le token est valide, sinon null. */
export async function verifyTableToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, TABLE_JWT_SECRET);
    if (payload.role !== "table_owner" || !payload.sub) return null;
    return payload.sub as string;
  } catch {
    return null;
  }
}

/** Extrait l'id de table depuis la requête (route handler). */
export async function getTableIdFromRequest(request: NextRequest): Promise<string | null> {
  const token = request.cookies.get(TABLE_COOKIE)?.value;
  if (!token) return null;
  return verifyTableToken(token);
}

export const TABLE_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  maxAge: 30 * 24 * 60 * 60,
  path: "/",
};
