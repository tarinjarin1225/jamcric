"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function SignOutButton() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState("");

  async function signOut() {
    const { error } = await createClient().auth.signOut();
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <div>
      <button type="button" onClick={signOut} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/15 px-4 text-sm font-semibold text-slate-200 transition hover:border-white/30 hover:bg-white/5">
        Sign Out
      </button>
      {errorMessage && <p role="alert" className="mt-2 text-sm text-rose-300">{errorMessage}</p>}
    </div>
  );
}
