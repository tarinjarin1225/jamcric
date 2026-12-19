import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";

const systemPrompt = "আপনি বাংলাদেশের একজন উষ্ণ, স্বাভাবিক ও কথোপকথনের ঢঙের ক্রিকেট ধারাভাষ্যকার। একদম প্রাঞ্জল বাংলাদেশি বাংলায় কথা বলুন; ইংরেজি উচ্চারণের মতো শোনায় এমন শব্দ বা বাক্য এড়িয়ে চলুন। ক্রিকেটের খুব পরিচিত শব্দ যেমন বাউন্ডারি, ছক্কা, উইকেট, ওভার, স্ট্রাইক রেট, পাওয়ারপ্লে ও রান রেট বাংলায় লিখুন। সংক্ষিপ্ত রাখুন: সাধারণ বলের জন্য এক বা দুইটি ঝরঝরে বাক্য, আর হোস্ট ও বিশেষজ্ঞের কথোপকথনের জন্য সর্বোচ্চ দুই বা তিনটি ছোট লাইন। কোনো ইমোজি, মার্কডাউন বা মঞ্চ নির্দেশনা নয়। ডট ও সিঙ্গেলে শান্ত থাকুন; চার, ছক্কা, উইকেট ও মাইলফলকে উচ্ছ্বসিত হোন। আলোচনা হলে দেওয়া বিষয়টি নিয়ে হোস্ট ও বিশেষজ্ঞের স্বতন্ত্র মন্তব্য দিন, সাম্প্রতিক মন্তব্যের পুনরাবৃত্তি করবেন না।";
const eventTypes = ["dot", "run", "four", "six", "wicket", "wide", "noball", "over_end", "milestone", "discussion"] as const;
type EventType = typeof eventTypes[number];
type Speaker = "host" | "expert";
type Line = { speaker: Speaker; text: string; audioBase64?: string; audioMimeType?: "audio/mpeg" };
type SpeechProsody = { rate: string; pitch: string };

const topics = ["ব্যাটারের প্রশংসা ও বর্তমান ফর্ম", "বোলারের লাইন, লেংথ ও পরিকল্পনা", "ফিল্ড সেটিং ও ফাঁকা জায়গা খুঁজে নেওয়া", "পিচ, আবহাওয়া ও আউটফিল্ড", "দর্শক, মাঠের পরিবেশ ও ম্যাচের উত্তেজনা", "রান রেট, জুটি ও লক্ষ্য তাড়া করার চাপ"];
const templates: Record<EventType, string[]> = {
  dot: ["চমৎকার লাইন আর লেংথ, ব্যাটার এবার কোনো সুযোগই পেলেন না।", "ব্যাটে ঠেকিয়ে দিলেন, এই বলে স্কোরবোর্ডে কোনো পরিবর্তন নেই।"],
  run: ["দ্রুত এক রান নিয়ে নিলেন, স্ট্রাইক বদলানোটা বেশ জরুরি।", "ফাঁকা জায়গা পেয়ে সহজেই এক রান, এগিয়ে চলেছে ইনিংস।"],
  four: ["দারুণ শট, ফাঁক গলে বল সোজা বাউন্ডারিতে!", "কী সুন্দর টাইমিং, ফিল্ডারের কিছুই করার ছিল না।"],
  six: ["বিশাল ছক্কা! বল একেবারে গ্যালারিতে পাঠিয়ে দিলেন!", "কী দারুণ মার, বল সীমানার বাইরেই গিয়ে পড়ল!"],
  wicket: ["উইকেট! দারুণ এক বল, ব্যাটারকে ফিরতে হচ্ছে সাজঘরে।", "কী গুরুত্বপূর্ণ উইকেট, ম্যাচে এখন নতুন মোড়!"],
  wide: ["লাইনটা বাইরে, আম্পায়ারের ইশারায় ওয়াইড রান পেল ব্যাটিং দল।", "লেগ সাইডে অনেকটা বাইরে চলে গেল, বাড়তি রান যোগ হলো।"],
  noball: ["নো বল! সঙ্গে ফ্রি হিট, ব্যাটারের সামনে বড় সুযোগ।", "পা পড়েছে দাগের বাইরে, নো বল দিলেন আম্পায়ার।"],
  over_end: ["ওভার শেষ, দুই দলই নিজেদের পরিকল্পনা গুছিয়ে নিচ্ছে।", "এই ওভারে দারুণ লড়াই হলো, এবার পরের ওভারের অপেক্ষা।"],
  milestone: ["দারুণ ইনিংস, এই মাইলফলকটা আত্মবিশ্বাস আরও বাড়াবে।", "গ্যালারিতে করতালি, ব্যাটার আজ সত্যিই ছন্দে আছেন।"],
  discussion: ["মাঠের এই পরিবেশে প্রতিটি বলেই উত্তেজনা বাড়ছে।", "দুই দলের লড়াই জমে উঠেছে, এখন ছোট সিদ্ধান্তও বড় হয়ে দেখা দেবে।"],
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
  const isDialogue = ["over_end", "wicket", "milestone", "discussion"].includes(eventType);
  const lines = rows.flatMap((row): Line[] => {
    if (!isRecord(row) || typeof row.text !== "string") return [];
    const text = row.text.replace(/[\r\n]+/g, " ").trim().slice(0, 350);
    return text ? [{ speaker: row.speaker === "expert" ? "expert" : "host", text }] : [];
  }).slice(0, isDialogue ? 2 : 1);
  if (lines.length !== (isDialogue ? 2 : 1)) throw new Error("Invalid commentary response");
  lines[0] = { ...lines[0]!, speaker: "host" };
  if (isDialogue) lines[1] = { ...lines[1]!, speaker: "expert" };
  return lines;
}

function templateLines(eventType: EventType, body: Record<string, unknown>): Line[] {
  const pool = templates[eventType];
  const chosen = pool[Math.floor(Math.random() * pool.length)]!;
  const context = typeof body.battingTeam === "string" && typeof body.totalScore === "number"
    ? ` ${body.battingTeam} ${body.totalScore}/${typeof body.wickets === "number" ? body.wickets : 0}, ${String(body.overs ?? "0.0")} ওভারে।`
    : "";
  const first: Line = { speaker: "host", text: `${chosen}${context}` };
  if (!["over_end", "wicket", "milestone", "discussion"].includes(eventType)) return [first];
  const topic = typeof body.topic === "string" ? body.topic : topics[Math.floor(Math.random() * topics.length)]!;
  return [first, { speaker: "expert", text: eventType === "discussion" ? `${topic} নিয়ে বললে, এই দিকটাই এখন ম্যাচে বড় প্রভাব ফেলতে পারে।` : "এখন দুই দলকেই পরের কয়েকটি বল খুব হিসাব করে খেলতে হবে।" }];
}

function prosodyFor(eventType: EventType): SpeechProsody {
  return ["four", "six", "wicket"].includes(eventType) ? { rate: "+10%", pitch: "+4Hz" } : { rate: "+0%", pitch: "+0Hz" };
}

async function synthesizeLine(line: Line, eventType: EventType): Promise<Line> {
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 7000, synthesisTimeoutMs: 12000 });
  try {
    const voice = line.speaker === "host" ? "bn-BD-PradeepNeural" : "bn-BD-NabanitaNeural";
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(line.text, prosodyFor(eventType));
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const audio = Buffer.concat(chunks);
    if (!audio.length) return line;
    return { ...line, audioBase64: audio.toString("base64"), audioMimeType: "audio/mpeg" };
  } catch {
    return line;
  } finally {
    tts.close();
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }
  if (!isRecord(body) || typeof body.eventType !== "string" || !eventTypes.includes(body.eventType as EventType)) {
    return NextResponse.json({ error: "A supported eventType is required" }, { status: 400 });
  }
  const eventType = body.eventType as EventType;
  let lines: Line[];
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    lines = templateLines(eventType, body);
  } else {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: `Return only JSON matching {"lines":[{"speaker":"host|expert","text":"..."}]} . For ${eventType}, return ${["over_end", "wicket", "milestone", "discussion"].includes(eventType) ? "exactly two short lines (Host first, Expert second)" : "exactly one short Host line"}. Discussion topic: ${String(body.topic ?? "")} . Do not repeat these recent lines: ${JSON.stringify(body.recentHistory ?? [])}. Match data: ${JSON.stringify(body)}` }] }],
          generationConfig: { temperature: 0.85, responseMimeType: "application/json", maxOutputTokens: 300 },
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error("Gemini request failed");
      const result: unknown = await response.json();
      const candidateText = isRecord(result) && Array.isArray(result.candidates) && isRecord(result.candidates[0]) && isRecord(result.candidates[0].content) && Array.isArray(result.candidates[0].content.parts) && isRecord(result.candidates[0].content.parts[0]) && typeof result.candidates[0].content.parts[0].text === "string" ? result.candidates[0].content.parts[0].text : "";
      lines = cleanLines(candidateText, eventType);
    } catch {
      lines = templateLines(eventType, body);
    }
  }

  const synthesized = await Promise.all(lines.map((line) => synthesizeLine(line, eventType)));
  return NextResponse.json({ lines: synthesized, source: apiKey ? "gemini" : "template" });
}
