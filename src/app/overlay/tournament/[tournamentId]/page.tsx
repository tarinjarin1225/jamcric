import Script from "next/script";
import TournamentOverlay from "@/components/overlay/TournamentOverlay";

export default function TournamentOverlayPage({ params }: { params: { tournamentId: string } }) {
  return <><Script src="/broadcast-controller.js" strategy="afterInteractive" /><TournamentOverlay tournamentId={params.tournamentId} /></>;
}
