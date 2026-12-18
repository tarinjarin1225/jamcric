import Link from "next/link";

const destinations = [
  { title: "Profile", description: "Manage your JamCric account and player identity.", href: "/profile" },
  { title: "Teams", description: "Update team details, generated crests, and squad lists.", href: "/teams" },
  { title: "Tournaments", description: "Create and manage tournament seasons and standings.", href: "/tournaments" },
  { title: "Broadcast overlays", description: "Choose overlay themes and graphics in a match scoring studio.", href: "/matches" },
];

export default function SettingsPage() {
  return <section className="mx-auto max-w-3xl">
    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#10B981]">Preferences</p>
    <h1 className="mt-2 text-3xl font-black tracking-tight text-white">Settings</h1>
    <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Manage your account, teams, tournaments, and live broadcast setup.</p>
    <div className="mt-6 grid gap-3 sm:grid-cols-2">{destinations.map((item) => <Link key={item.href} href={item.href} className="rounded-2xl border border-white/10 bg-[#111a2b] p-5 transition hover:border-emerald-400/30 hover:bg-[#131f32]"><h2 className="font-bold text-white">{item.title}</h2><p className="mt-2 text-sm leading-5 text-slate-400">{item.description}</p><span className="mt-4 inline-block text-xs font-bold text-emerald-300">Open →</span></Link>)}</div>
  </section>;
}
