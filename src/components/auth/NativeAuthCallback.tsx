"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { App, type URLOpenListenerEvent } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { createClient } from "@/lib/supabase/client";

const CALLBACK_URL_PREFIX = "com.jamcric.app://auth/callback";

function isJamCricCallback(rawUrl: string) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === "com.jamcric.app:" && url.hostname === "auth" && url.pathname.startsWith("/callback");
  } catch {
    return rawUrl.startsWith(CALLBACK_URL_PREFIX);
  }
}

export default function NativeAuthCallback() {
  const router = useRouter();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let handledUrl = "";
    const processCallback = async (rawUrl: string) => {
      if (!isJamCricCallback(rawUrl) || handledUrl === rawUrl) return;
      handledUrl = rawUrl;

      try {
        await Browser.close();
      } catch {
        // Browser may already be closed when Android launches a cold app.
      }

      const callback = new URL(rawUrl);
      const code = callback.searchParams.get("code");
      const accessToken = callback.searchParams.get("access_token");
      const refreshToken = callback.searchParams.get("refresh_token");
      const supabase = createClient();
      let authError: Error | null = null;

      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        authError = error;
      } else if (accessToken && refreshToken) {
        const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        authError = error;
      } else {
        authError = new Error(callback.searchParams.get("error_description") ?? "Google sign in did not return a session.");
      }

      if (authError) {
        router.replace("/login?error=oauth");
        return;
      }
      router.replace("/matches");
      router.refresh();
    };

    let removeListener: (() => void) | undefined;
    void App.addListener("appUrlOpen", (event: URLOpenListenerEvent) => {
      void processCallback(event.url);
    }).then((listener) => {
      removeListener = () => { void listener.remove(); };
    });
    void App.getLaunchUrl().then((launch) => {
      if (launch?.url) void processCallback(launch.url);
    });

    return () => removeListener?.();
  }, [router]);

  return null;
}
