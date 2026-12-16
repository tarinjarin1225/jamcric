import BroadcastOverlay from "@/components/overlay/BroadcastOverlay";

export default function MatchOverlayPage({ params }: { params: { matchId: string } }) {
  return <BroadcastOverlay matchId={params.matchId} />;
}
