import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  // Browser Sources do not carry a JamCric session. Keep every overlay URL
  // public and avoid touching auth cookies for these read-only requests.
  if (request.nextUrl.pathname.includes("/overlay")) {
    return NextResponse.next({ request });
  }

  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const { data: { user } } = await supabase.auth.getUser();
  const pathname = request.nextUrl.pathname;
  if (user && /^\/(?:matches\/new|matches\/[^/]+\/setup|scorer\/[^/]+|live\/[^/]+)(?:\/|$)/.test(pathname)) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin, is_active, subscription_expires_at")
      .eq("id", user.id)
      .maybeSingle();
    const expired = Boolean(profile?.subscription_expires_at && new Date(profile.subscription_expires_at).getTime() < Date.now());
    if (profile && !profile.is_admin && (!profile.is_active || expired)) {
      const destination = request.nextUrl.clone();
      destination.pathname = "/account-status";
      destination.search = "";
      return NextResponse.redirect(destination);
    }
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
