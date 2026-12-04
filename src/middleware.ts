import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { JWT_SECRET } from "@/lib/admin/secret";
import { MEMBER_JWT_SECRET, MEMBER_COOKIE } from "@/lib/member/secret";
import { TABLE_JWT_SECRET, TABLE_COOKIE } from "@/lib/table/secret";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Inject the canonical path so the root layout can emit a correct
  // <link rel="canonical" href="https://imprimelle.com{pathname}" /> for every page.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-canonical-path", pathname);

  // Protect admin pages
  if (pathname.startsWith("/admin") && !pathname.startsWith("/admin/login")) {
    const token = request.cookies.get("admin_token")?.value;
    if (!token) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }

    try {
      await jwtVerify(token, JWT_SECRET);
      return NextResponse.next({ request: { headers: requestHeaders } });
    } catch {
      const response = NextResponse.redirect(new URL("/admin/login", request.url));
      response.cookies.delete("admin_token");
      return response;
    }
  }

  // Protect admin API routes (exclude login/logout)
  if (pathname.startsWith("/api/admin/") && !pathname.startsWith("/api/admin/login") && !pathname.startsWith("/api/admin/logout")) {
    const token = request.cookies.get("admin_token")?.value;
    if (!token) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    try {
      await jwtVerify(token, JWT_SECRET);
      return NextResponse.next({ request: { headers: requestHeaders } });
    } catch {
      return NextResponse.json({ error: "Session expirée" }, { status: 401 });
    }
  }

  // Protect member space (compte) — exclude login page.
  if (pathname.startsWith("/compte") && !pathname.startsWith("/compte/connexion")) {
    const token = request.cookies.get(MEMBER_COOKIE)?.value;
    if (!token) {
      return NextResponse.redirect(new URL("/compte/connexion", request.url));
    }
    try {
      const { payload } = await jwtVerify(token, MEMBER_JWT_SECRET);
      if (payload.role !== "member") throw new Error("bad role");
      return NextResponse.next({ request: { headers: requestHeaders } });
    } catch {
      const response = NextResponse.redirect(new URL("/compte/connexion", request.url));
      response.cookies.delete(MEMBER_COOKIE);
      return response;
    }
  }

  // Protect member API routes (exclude auth endpoints).
  const memberAuthOpen =
    pathname.startsWith("/api/member/request-otp") ||
    pathname.startsWith("/api/member/verify-otp") ||
    pathname.startsWith("/api/member/logout") ||
    pathname.startsWith("/api/member/oauth/");
  if (pathname.startsWith("/api/member/") && !memberAuthOpen) {
    const token = request.cookies.get(MEMBER_COOKIE)?.value;
    if (!token) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }
    try {
      const { payload } = await jwtVerify(token, MEMBER_JWT_SECRET);
      if (payload.role !== "member") throw new Error("bad role");
      return NextResponse.next({ request: { headers: requestHeaders } });
    } catch {
      return NextResponse.json({ error: "Session expirée" }, { status: 401 });
    }
  }

  // Protect table space (/t/*) — exclude the claim page.
  if (pathname.startsWith("/t/") && !pathname.startsWith("/t/claim")) {
    const token = request.cookies.get(TABLE_COOKIE)?.value;
    if (!token) {
      return NextResponse.redirect(new URL("/t/claim?error=expired", request.url));
    }
    try {
      const { payload } = await jwtVerify(token, TABLE_JWT_SECRET);
      if (payload.role !== "table_owner") throw new Error("bad role");
      return NextResponse.next({ request: { headers: requestHeaders } });
    } catch {
      const response = NextResponse.redirect(new URL("/t/claim?error=expired", request.url));
      response.cookies.delete(TABLE_COOKIE);
      return response;
    }
  }

  // Protect table API routes — exclude the claim endpoint.
  if (pathname.startsWith("/api/tables/") && !pathname.startsWith("/api/tables/claim")) {
    const token = request.cookies.get(TABLE_COOKIE)?.value;
    if (!token) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }
    try {
      const { payload } = await jwtVerify(token, TABLE_JWT_SECRET);
      if (payload.role !== "table_owner") throw new Error("bad role");
      return NextResponse.next({ request: { headers: requestHeaders } });
    } catch {
      return NextResponse.json({ error: "Session expirée" }, { status: 401 });
    }
  }

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
