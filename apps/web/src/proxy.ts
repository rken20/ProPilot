import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// /privacy and the data deletion callback must be reachable without signing in (Meta checks them).
// /l/<id> is a listing's public page, for anyone with the link.
// /manifest.webmanifest lets a phone install the app; browsers fetch it without the session cookie.
// /get-app explains how to install it; /plans is the next step, choosing a plan before signing up.
// /robots.txt and /sitemap.xml tell search engines which pages to list.
const PUBLIC_PATHS = ["/", "/l", "/properties", "/robots.txt", "/sitemap.xml", "/manifest.webmanifest", "/get-app", "/plans", "/alerts", "/login", "/signup", "/forgot-password", "/auth", "/privacy", "/api/meta/data-deletion", "/api/meta/webhook", "/api/cron"];

/**
 * Refreshes the Supabase session cookie on every request and sends signed-out
 * users to /login for protected pages. Authorization (which business, which
 * role) is enforced again on the server and by row-level security.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next(); // Not configured yet: the home page explains setup.

  // Safety net: if Supabase falls back to the Site URL, the sign-in code lands on
  // the home page. Hand it to the callback instead of ignoring it.
  if (request.nextUrl.pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const callback = request.nextUrl.clone();
    callback.pathname = "/auth/callback";
    return NextResponse.redirect(callback);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });

  // Checks the session's signed token locally (and refreshes it when it has expired),
  // so a click doesn't wait on a call to Supabase. Pages still verify the user server-side.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ? data.claims : null;

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || (p !== "/" && path.startsWith(`${p}/`)));
  if (!user && !isPublic) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
