"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

const links = [
  { label: "Home", href: "/" },
  { label: "Matches", href: "/matches" },
  { label: "Teams", href: "/teams" },
  { label: "Rankings", href: "/rankings" },
  { label: "Tournaments", href: "/tournaments" },
  { label: "Profile", href: "/profile" },
  { label: "Settings", href: "/settings" },
];

function CricketMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="h-8 w-8 shrink-0">
      <circle cx="16" cy="16" r="14" fill="#10B981" />
      <path d="M10 6.5c4 5 4 14 0 19M14 5.2c4 5.8 4 15.8 0 21.6" fill="none" stroke="#0B1120" strokeWidth="1.5" />
      <path d="m21 7 5 2-10 16-5-2L21 7Z" fill="#F8FAFC" />
      <path d="m20 9 3 1" stroke="#10B981" strokeWidth="1.2" />
    </svg>
  );
}

function displayName(user: User) {
  const fullName = user.user_metadata?.full_name;
  return typeof fullName === "string" && fullName.trim()
    ? fullName
    : user.email ?? "Your account";
}

export default function Navbar() {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => setDrawerOpen(false), [pathname]);

  useEffect(() => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) return;

    const supabase = createClient();
    void supabase.auth.getUser().then(async ({ data }) => {
      setUser(data.user);
      if (data.user) {
        const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", data.user.id).maybeSingle();
        setIsAdmin(profile?.is_admin === true);
      } else setIsAdmin(false);
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setIsAdmin(false);
      if (session?.user) {
        const activeUser = session.user;
        setTimeout(() => {
          void supabase.from("profiles").select("is_admin").eq("id", activeUser.id).maybeSingle()
            .then(({ data: profile }) => setIsAdmin(profile?.is_admin === true));
        }, 0);
      }
    });

    return () => authListener.subscription.unsubscribe();
  }, []);

  async function signOut() {
    await createClient().auth.signOut();
    setUser(null);
  }

  const name = user ? displayName(user) : "";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B1120]/95 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <button type="button" aria-label="Open navigation menu" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 text-slate-200 md:hidden"><span className="text-xl">☰</span></button>
        <Link href="/" aria-label="JamCric home" className="flex shrink-0 items-center gap-2.5">
          <CricketMark />
          <span className="text-xl font-black tracking-tight text-white">Jam<span className="text-[#10B981]">Cric</span></span>
        </Link>

        <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-slate-300 xl:inline-flex">
          Your Cricket. Your Score. Your Game.
        </span>

        <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white">
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {user ? (
            <>
              {isAdmin && <Link href="/admin" className="rounded-lg border border-amber-300/20 px-3 py-2 text-sm font-bold text-amber-200 transition hover:border-amber-300/50 hover:bg-amber-300/10">Admin</Link>}
              <Link href="/profile" className="hidden items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-200 transition hover:bg-white/5 sm:flex" title={user.email ?? undefined}>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-400/15 text-xs font-bold text-emerald-300">{initials}</span>
                <span className="max-w-32 truncate">{name}</span>
              </Link>
              <button type="button" onClick={signOut} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-white/15 px-3 text-sm font-semibold text-slate-200 transition hover:border-white/30 hover:bg-white/5">
                Sign Out
              </button>
            </>
          ) : (
            <Link href="/login" className="inline-flex min-h-10 items-center justify-center rounded-lg border border-white/15 px-4 text-sm font-semibold text-slate-100 transition hover:border-emerald-400/50 hover:bg-white/5">
              Sign In
            </Link>
          )}
          <Link href="/matches" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#10B981] px-3 text-xs font-bold text-[#052016] transition hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 sm:px-4 sm:text-sm">
            Start Match
          </Link>
        </div>
      </div>
      {drawerOpen && <div className="fixed inset-0 z-[70] md:hidden">
        <button type="button" aria-label="Close navigation menu" onClick={() => setDrawerOpen(false)} className="absolute inset-0 bg-black/70" />
        <nav aria-label="Side menu" className="relative flex h-full w-[min(20rem,86vw)] flex-col border-r border-white/10 bg-[#0B1120] p-5 shadow-2xl">
          <div className="mb-7 flex items-center justify-between"><span className="text-lg font-black">Jam<span className="text-[#10B981]">Cric</span></span><button type="button" onClick={() => setDrawerOpen(false)} className="h-10 w-10 rounded-lg border border-white/10 text-xl">×</button></div>
          <div className="space-y-1">{links.map((link) => <Link key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined} className={`flex min-h-12 items-center rounded-xl px-4 text-sm font-semibold ${pathname === link.href ? "bg-emerald-400/10 text-emerald-300" : "text-slate-300 hover:bg-white/5"}`}>{link.label}</Link>)}</div>
          <div className="mt-auto border-t border-white/10 pt-4"><Link href="/matches/new" className="flex min-h-12 items-center justify-center rounded-xl bg-[#10B981] font-black text-[#052016]">Start Match</Link>{isAdmin && <Link href="/admin" className="mt-2 block rounded-xl px-4 py-3 text-sm text-amber-200">Admin dashboard</Link>}</div>
        </nav>
      </div>}
    </header>
  );
}
