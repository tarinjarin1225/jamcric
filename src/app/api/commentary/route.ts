import { NextResponse } from "next/server";

export const runtime = "nodejs";

const systemPrompt = "You are a live cricket TV commentator speaking natural conversational Bangladeshi Bengali mixed with natural English cricket terms written in English script (like: boundary, six, wicket, over, cover drive, yorker, strike rate, partnership, powerplay, run rate, bowler, batter, pressure). Keep it short (1–2 punchy sentences max). Do NOT use emojis, markdown, or stage directions. Match the emotion: calm for dot/singles, high energy & exciting for four/six/wicket/milestone.";
const eventTypes = ["dot", "run", "four", "six", "wicket", "wide", "noball", "over_end", "milestone"] as const;
type EventType = typeof eventTypes[number];
type Line = { speaker: "host" | "expert"; text: string; audioBase64?: string };

const templates: Record<EventType, string[]> = {
  dot: ["Bhalo line and length, batter kono room-i pelona. Scoreboard-e kono change nei.", "Defence-e khelen, bowler-er jonno ekta shundor dot ball."],
  run: ["Quick single niye nilen, strike rotate korata ekhane khub important.", "Midwicket diye comfortable single, score egiye jacche."],
  four: ["Darun shot! Gap khuje boundary, fielders-er kichui korar chilo na.", "What a cover drive! Ball ta boundary line periye gelo, crowd ekhon puro gorom!"],
  six: ["Huge hit! Ball soja gallery-te, ekta massive six!", "Ki darun strike! Ball ta onek upore, chhoy hoye gelo!"],
  wicket: ["Wicket! Batsman-ke pavilion-e phirte hocche, match-e notun twist.", "Ki important breakthrough! Bowler-er celebration-e puro team shamil."],
  wide: ["Line miss kore wide, batting side extra run peye gelo.", "Leg side-e onekta wide, bowler-er jonno pressure barbe."],
  noball: ["No ball! Extra run-er sathe free hit-o asche, batter-er boro chance.", "Bowler-er foot crease-er baire, no ball deya holo."],
  over_end: ["Ei over-e bhalo contest dekhlam. Ekhon fielding side notun plan korbe.", "Over shesh, scoreboard-e pressure barche. Porer over-e ki strategy hoy dekhi."],
  milestone: ["Darun innings! Ei milestone-ta puro confidence diye gelo.", "Crowd-er applause prappo, batter aj darun rhythm-e achen."],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanLines(value: unknown, eventType: EventType): Line[] {
  let candidate = value;
  if (typeof candidate === "string") {
    const trimmed = candidate.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
    try { candidate = JSON.parse(trimmed); } catch { candidate = null; }
  }
  const rows = isRecord(candidate) && Array.isArray(candidate.lines) ? candidate.lines : [];
  const isDialogue = ["over_end", "wicket", "milestone"].includes(eventType);
  const lines = rows.flatMap((row): Line[] => {
    if (!isRecord(row) || typeof row.text !== "string") return [];
    const text = row.text.replace(/[\r\n]+/g, " ").trim().slice(0, 350);
    return text ? [{ speaker: row.speaker === "expert" ? "expert" : "host", text }] : [];
  }).slice(0, isDialogue ? 2 : 1);
  if (lines.length !== (isDialogue ? 2 : 1)) throw new Error("Invalid commentary response");
  if (!isDialogue && lines[0]?.speaker !== "host") lines[0] = { ...lines[0]!, speaker: "host" };
  if (isDialogue) {
    lines[0] = { ...lines[0]!, speaker: "host" };
    lines[1] = { ...lines[1]!, speaker: "expert" };
  }
  return lines;
}

function templateLines(eventType: EventType, body: Record<string, unknown>): Line[] {
  const pool = templates[eventType];
  const chosen = pool[Math.floor(Math.random() * pool.length)]!;
  const context = typeof body.battingTeam === "string" && typeof body.totalScore === "number"
    ? ` ${body.battingTeam} ${body.totalScore}/${typeof body.wickets === "number" ? body.wickets : 0} at ${String(body.overs ?? "0.0")} overs.`
    : "";
  const first = { speaker: "host" as const, text: `${chosen}${context}` };
  if (!["over_end", "wicket", "milestone"].includes(eventType)) return [first];
  const expert: Record<string, string> = {
    over_end: "Ekhon bowler change ba field placement-e match-er momentum bodlate pare.",
    wicket: "Ei wicket-ta khub valuable, batting side-ke partnership abar notun kore gorte hobe.",
    milestone: "Consistency-ta darun, innings-er pace ekhon match-er control dicche.",
  };
  return [first, { speaker: "expert", text: expert[eventType]! }];
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }
  if (!isRecord(body) || typeof body.eventType !== "string" || !eventTypes.includes(body.eventType as EventType)) {
    return NextResponse.json({ error: "A supported eventType is required" }, { status: 400 });
  }
  const eventType = body.eventType as EventType;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ lines: templateLines(eventType, body), source: "template" });

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: `Return only JSON matching {"lines":[{"speaker":"host|expert","text":"..."}]} . For ${eventType}, return ${["over_end", "wicket", "milestone"].includes(eventType) ? "exactly two lines (Host first, Expert second)" : "exactly one Host line"}. Use this match data: ${JSON.stringify(body)}` }] }],
        generationConfig: { temperature: 0.85, responseMimeType: "application/json", maxOutputTokens: 220 },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Gemini request failed");
    const result: unknown = await response.json();
    const candidateText = isRecord(result) && Array.isArray(result.candidates) && isRecord(result.candidates[0]) && isRecord(result.candidates[0].content) && Array.isArray(result.candidates[0].content.parts) && isRecord(result.candidates[0].content.parts[0]) && typeof result.candidates[0].content.parts[0].text === "string" ? result.candidates[0].content.parts[0].text : "";
    const lines = cleanLines(candidateText, eventType);
    return NextResponse.json({ lines, source: "gemini" });
  } catch {
    return NextResponse.json({ lines: templateLines(eventType, body), source: "template" });
  }
}
