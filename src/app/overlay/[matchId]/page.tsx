import Script from "next/script";
import BroadcastOverlay from "@/components/overlay/BroadcastOverlay";

export default function MatchOverlayPage({ params, searchParams }: { params: { matchId: string }; searchParams?: { theme?: string } }) {
  return <><Script src="/broadcast-controller.js" strategy="afterInteractive" /><BroadcastOverlay matchId={params.matchId} themeOverride={searchParams?.theme} /></>;
}
