"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import BottomNav from "./BottomNav";
import Navbar from "./Navbar";

export default function LayoutWrapper({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  if (pathname.startsWith("/overlay")) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-[#0B1120] text-white">
      <Navbar />
      <main className="mx-auto min-h-[calc(100vh-4rem)] max-w-7xl px-4 pb-24 pt-6 sm:px-6 md:pb-10 lg:px-8">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
