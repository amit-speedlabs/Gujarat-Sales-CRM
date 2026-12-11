import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const userId = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  const isLogin = req.nextUrl.pathname === "/login";
  if (!userId && !isLogin) {
    const url = new URL("/login", req.url);
    return NextResponse.redirect(url);
  }
  if (userId && isLogin) return NextResponse.redirect(new URL("/", req.url));
  // Let server layouts know the current path (used for the forced password change).
  const headers = new Headers(req.headers);
  headers.set("x-pathname", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|icon.png|apple-icon.png|brand/|pwa/|manifest.webmanifest|sw.js|offline.html).*)"],
};
