import Script from "next/script";
import BroadcastOverlay from "@/components/overlay/BroadcastOverlay";

/** Public alias for overlay URLs shared from the match area. */
export default function MatchOverlayAliasPage({ params }: { params: { matchId: string } }) {
  return <><Script src="/broadcast-controller.js" strategy="afterInteractive" /><BroadcastOverlay matchId={params.matchId} /></>;
}
