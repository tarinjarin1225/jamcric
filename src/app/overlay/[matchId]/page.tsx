import Script from "next/script";
import BroadcastOverlay from "@/components/overlay/BroadcastOverlay";

export default function MatchOverlayPage({ params }: { params: { matchId: string } }) {
  return <><Script src="/broadcast-controller.js" strategy="afterInteractive" /><BroadcastOverlay matchId={params.matchId} /></>;
}
