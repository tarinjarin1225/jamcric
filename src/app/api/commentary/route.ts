import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";

const systemPrompt = "আপনি বাংলাদেশের সরাসরি ক্রিকেট সম্প্রচারের প্রাণবন্ত ধারাভাষ্যকার। স্বাভাবিক, আবেগপূর্ণ spoken Bangladeshi Bengali বলুন; ‘ওয়াও!’, ‘অবিশ্বাস্য!’, ‘আহ্, কী দারুণ!’, ‘ইশ্, কী হয়ে গেল!’, ‘একদম জমে গেছে!’ এবং কমা, !, ... দিয়ে বিরতি স্বাভাবিকভাবে ব্যবহার করুন। সাধারণ বলে সংক্ষিপ্ত থাকুন। boundary, ছক্কা, wicket এবং key ball-এ প্রদত্ত বাস্তব strikerName, nonStrikerName এবং/অথবা bowlerName অবশ্যই স্বাভাবিকভাবে বলুন; নাম বানাবেন না। includeScore false হলে স্কোর, উইকেট সংখ্যা, ওভার বা রান রেট বলবেন না। দশমিক ওভার নয়, কথায় বলুন, যেমন ‘দুই ওভার দুই বল’। প্রতিটি লাইনে emotion excited, sad, tense, calm অথবা celebration দিন। Host ও Expert আলাদা মন্তব্য করবেন, সাম্প্রতিক মন্তব্য পুনরাবৃত্তি করবেন না।";
const eventTypes = ["dot", "run", "four", "six", "wicket", "wide", "noball", "over_end", "milestone", "discussion", "innings_break"] as const;
type EventType = typeof eventTypes[number];
type Speaker = "host" | "expert";
type Emotion = "excited" | "sad" | "tense" | "calm" | "celebration";
type Line = { speaker: Speaker; text: string; emotion: Emotion; audioBase64?: string; audioMimeType?: "audio/mpeg" };
type SpeechProsody = { rate: string; pitch: string };

const topics = ["ব্যাটারের প্রশংসা ও বর্তমান ফর্ম", "বোলারের লাইন, লেংথ ও পরিকল্পনা", "ফিল্ড সেটিং ও ফাঁকা জায়গা খুঁজে নেওয়া", "পিচ, আবহাওয়া ও আউটফিল্ড", "দর্শক, মাঠের পরিবেশ ও ম্যাচের উত্তেজনা", "রান রেট, জুটি ও লক্ষ্য তাড়া করার চাপ"];
const templates: Record<EventType, Array<{ text: string; emotion: Emotion }>> = {
  dot: [{ text: "চমৎকার লাইন আর লেংথ... ব্যাটার এবার কোনো সুযোগই পেলেন না।", emotion: "tense" }, { text: "আহ্, ব্যাটে ঠেকিয়ে দিলেন... বোলার চাপটা ধরে রাখছেন।", emotion: "tense" }],
  run: [{ text: "দ্রুত এক রান নিয়ে নিলেন, স্ট্রাইক বদলানোটা বেশ জরুরি।", emotion: "calm" }, { text: "ফাঁকা জায়গা পেয়ে সহজেই এক রান... সুন্দর বুদ্ধি।", emotion: "calm" }],
  four: [{ text: "আহ্, কী দারুণ শট! ফাঁক গলে বল সোজা বাউন্ডারিতে!", emotion: "excited" }, { text: "ওয়াও! কী সুন্দর টাইমিং, ফিল্ডারের কিছুই করার ছিল না!", emotion: "celebration" }],
  six: [{ text: "বিশাল ছক্কা! বল একেবারে গ্যালারিতে পাঠিয়ে দিলেন!", emotion: "celebration" }, { text: "ওয়াও! কী দারুণ মার, বল সীমানার বাইরেই গিয়ে পড়ল!", emotion: "excited" }],
  wicket: [{ text: "ইশ্, ব্যাটিং দলের জন্য বড় ধাক্কা... উইকেটটা হারাতে হলো।", emotion: "sad" }, { text: "এটা কী হলো! দারুণ এক বলে ব্যাটারকে ফিরতে হচ্ছে সাজঘরে।", emotion: "sad" }],
  wide: [{ text: "আহ্, লাইনটা একটু বাইরে... আম্পায়ারের ইশারায় বাড়তি রান।", emotion: "tense" }, { text: "ইশ্, লেগ সাইডে অনেকটা বাইরে চলে গেল, চাপ বাড়ছে।", emotion: "tense" }],
  noball: [{ text: "নো বল! সঙ্গে ফ্রি হিট... ব্যাটারের সামনে বড় সুযোগ!", emotion: "tense" }, { text: "আহ্, পা পড়েছে দাগের বাইরে... নো বল দিলেন আম্পায়ার।", emotion: "tense" }],
  over_end: [{ text: "ওভার শেষ... দুই দলই নিজেদের পরিকল্পনা গুছিয়ে নিচ্ছে।", emotion: "calm" }, { text: "এই ওভারে দারুণ লড়াই হলো, এবার পরের ওভারের অপেক্ষা।", emotion: "tense" }],
  milestone: [{ text: "আহ্, কী দারুণ ইনিংস! এই মাইলফলকটা আত্মবিশ্বাস আরও বাড়াবে।", emotion: "celebration" }, { text: "গ্যালারিতে করতালি! ব্যাটার আজ সত্যিই ছন্দে আছেন।", emotion: "excited" }],
  discussion: [{ text: "মাঠের এই পরিবেশে প্রতিটি বলেই উত্তেজনা বাড়ছে... দারুণ লড়াই!", emotion: "calm" }, { text: "দুই দলের লড়াই জমে উঠেছে, এখন ছোট সিদ্ধান্তও বড় হয়ে দেখা দেবে।", emotion: "calm" }],
  innings_break: [{ text: "ইনিংসের বিরতি... দুই দলই এবার নতুন পরিকল্পনা নিয়ে ফিরবে।", emotion: "calm" }, { text: "এবার লক্ষ্য তাড়া করার পালা, ম্যাচের রোমাঞ্চ কিন্তু আরও বাকি!", emotion: "excited" }],
};

const numberWords: Record<number, string> = { 0: "শূন্য", 1: "এক", 2: "দুই", 3: "তিন", 4: "চার", 5: "পাঁচ", 6: "ছয়", 7: "সাত", 8: "আট", 9: "নয়", 10: "দশ", 11: "এগারো", 12: "বারো", 13: "তেরো", 14: "চৌদ্দ", 15: "পনেরো", 16: "ষোলো", 17: "সতেরো", 18: "আঠারো", 19: "উনিশ", 20: "বিশ", 21: "একুশ", 22: "বাইশ", 23: "তেইশ", 24: "চব্বিশ", 25: "পঁচিশ", 26: "ছাব্বিশ", 27: "সাতাশ", 28: "আটাশ", 29: "ঊনত্রিশ", 30: "ত্রিশ", 40: "চল্লিশ", 50: "পঞ্চাশ" };

function formatOversBangla(overs: string | number): string {
  const normalized = String(overs).trim().replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
  const [overPart, ballPart = "0"] = normalized.split(".");
  const overCount = Number.parseInt(overPart ?? "0", 10) || 0;
  const ballCount = Number.parseInt(ballPart, 10) || 0;
  const word = (value: number) => numberWords[value] ?? String(value).replace(/[0-9]/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)] ?? digit);
  if (ballCount === 0) return `${word(overCount)} ওভার শেষ`;
  return `${word(overCount)} ওভার ${word(ballCount)} বল`;
}

function defaultEmotion(eventType: EventType): Emotion {
  if (eventType === "four") return "excited";
  if (eventType === "six" || eventType === "milestone") return "celebration";
  if (eventType === "wicket") return "sad";
  if (["wide", "noball", "dot"].includes(eventType)) return "tense";
  return "calm";
}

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
  const isDialogue = ["over_end", "wicket", "milestone", "discussion", "innings_break"].includes(eventType);
  const lines = rows.flatMap((row): Line[] => {
    if (!isRecord(row) || typeof row.text !== "string") return [];
    const text = row.text.replace(/[\r\n]+/g, " ").trim().slice(0, 350);
    const acceptedEmotions: Emotion[] = ["excited", "sad", "tense", "calm", "celebration"];
    const emotion = typeof row.emotion === "string" && acceptedEmotions.includes(row.emotion as Emotion) ? row.emotion as Emotion : defaultEmotion(eventType);
    return text ? [{ speaker: row.speaker === "expert" ? "expert" : "host", text, emotion }] : [];
  }).slice(0, isDialogue ? 2 : 1);
  if (lines.length !== (isDialogue ? 2 : 1)) throw new Error("Invalid commentary response");
  lines[0] = { ...lines[0]!, speaker: "host" };
  if (isDialogue) lines[1] = { ...lines[1]!, speaker: "expert" };
  return lines;
}

function templateLines(eventType: EventType, body: Record<string, unknown>): Line[] {
  const pool = templates[eventType];
  const chosen = pool[Math.floor(Math.random() * pool.length)]!;
  const context = body.includeScore === true && typeof body.battingTeam === "string" && typeof body.totalScore === "number"
    ? ` ${body.battingTeam} ${body.totalScore} রানে, ${typeof body.wickets === "number" ? body.wickets : 0} উইকেট হারিয়ে, ${formatOversBangla(String(body.overs ?? "0.0"))}।`
    : "";
  const names = [body.strikerName, body.bowlerName].filter((name): name is string => typeof name === "string" && !!name.trim() && !["Batter", "Bowler"].includes(name.trim()));
  const namedText = ["four", "six", "wicket", "dot", "wide", "noball"].includes(eventType) && names.length ? `${names[0]}—${chosen.text}` : chosen.text;
  const first: Line = { speaker: "host", text: `${namedText}${context}`, emotion: chosen.emotion };
  if (!["over_end", "wicket", "milestone", "discussion", "innings_break"].includes(eventType)) return [first];
  const topic = typeof body.topic === "string" ? body.topic : topics[Math.floor(Math.random() * topics.length)]!;
  const expertText = eventType === "discussion" ? `${topic} নিয়ে বললে, এই দিকটাই এখন ম্যাচে বড় প্রভাব ফেলতে পারে।` : "এখন দুই দলকেই পরের কয়েকটি বল খুব হিসাব করে খেলতে হবে।";
  const expert: Line = { speaker: "expert", text: expertText, emotion: eventType === "wicket" ? "sad" : "calm" };
  return [first, expert];
}

function prosodyFor(emotion: Emotion): SpeechProsody {
  if (emotion === "excited" || emotion === "celebration") return { rate: "+18%", pitch: "+8Hz" };
  if (emotion === "sad") return { rate: "-10%", pitch: "-6Hz" };
  if (emotion === "tense") return { rate: "+5%", pitch: "-2Hz" };
  return { rate: "-2%", pitch: "+0Hz" };
}

async function synthesizeLine(line: Line): Promise<Line> {
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 7000, synthesisTimeoutMs: 12000 });
  try {
    const voice = line.speaker === "host" ? "bn-BD-PradeepNeural" : "bn-BD-NabanitaNeural";
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(line.text, prosodyFor(line.emotion));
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
  const includeScore = body.includeScore === true;
  const promptBody: Record<string, unknown> = { ...body, includeScore };
  if (typeof body.overs === "string" || typeof body.overs === "number") promptBody.overs = formatOversBangla(body.overs);
  if (!includeScore) {
    delete promptBody.totalScore;
    delete promptBody.wickets;
    delete promptBody.overs;
    delete promptBody.crr;
  }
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
          contents: [{ role: "user", parts: [{ text: `Return only JSON matching {"lines":[{"speaker":"host|expert","text":"...","emotion":"excited|sad|tense|calm|celebration"}]} . For ${eventType}, return ${["over_end", "wicket", "milestone", "discussion", "innings_break"].includes(eventType) ? "exactly two short lines (Host first, Expert second)" : "exactly one short Host line"}. Include the correct emotion for every line. includeScore is ${includeScore}. If false, never say the score, wicket count, over or run rate. If true, mention the full score only when it sounds natural. Never put an over decimal in spoken text. Discussion topic: ${String(body.topic ?? "")} . Do not repeat these recent lines: ${JSON.stringify(body.recentHistory ?? [])}. Match data: ${JSON.stringify(promptBody)}` }] }],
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

  const names = [body.strikerName, body.nonStrikerName, body.bowlerName].filter((name): name is string => typeof name === "string" && !!name.trim());
  if (names.length && ["four", "six", "wicket", "dot", "wide", "noball", "milestone"].includes(eventType)) {
    lines = lines.map((line) => names.some((name) => line.text.includes(name)) ? line : { ...line, text: `${names[0]}—${line.text}` });
  }
  const synthesized = await Promise.all(lines.map((line) => synthesizeLine(line)));
  return NextResponse.json({ lines: synthesized, source: apiKey ? "gemini" : "template" });
}
