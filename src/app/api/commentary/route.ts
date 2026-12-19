import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";
export const maxDuration = 60;

const systemPrompt = "আপনি বাংলাদেশের সরাসরি ক্রিকেট সম্প্রচারের প্রাণবন্ত ধারাভাষ্যকার। স্বাভাবিক, আবেগপূর্ণ spoken Bangladeshi Bengali বলুন; ‘ওয়াও!’, ‘অবিশ্বাস্য!’, ‘আহ্, কী দারুণ!’, ‘ইশ্, কী হয়ে গেল!’, ‘একদম জমে গেছে!’ এবং কমা, !, ... দিয়ে বিরতি স্বাভাবিকভাবে ব্যবহার করুন। সাধারণ বলে সংক্ষিপ্ত থাকুন। boundary, ছক্কা, wicket এবং key ball-এ প্রদত্ত বাস্তব strikerName, nonStrikerName এবং/অথবা bowlerName অবশ্যই স্বাভাবিকভাবে বলুন; নাম বানাবেন না। includeScore false হলে স্কোর, উইকেট সংখ্যা, ওভার বা রান রেট বলবেন না। দশমিক ওভার নয়, কথায় বলুন, যেমন ‘দুই ওভার দুই বল’। প্রতিটি লাইনে emotion excited, sad, tense, calm অথবা celebration দিন। Host ও Expert আলাদা মন্তব্য করবেন, সাম্প্রতিক মন্তব্য পুনরাবৃত্তি করবেন না।";
const eventTypes = ["dot", "run", "four", "six", "wicket", "wide", "noball", "over_end", "milestone", "discussion", "innings_break"] as const;
type EventType = typeof eventTypes[number];
type Speaker = "host" | "expert";
type Emotion = "excited" | "sad" | "tense" | "frustrated" | "calm" | "celebration";
type Line = { speaker: Speaker; text: string; emotion: Emotion; audioBase64?: string; audioMimeType?: "audio/mpeg" | "audio/wav"; ttsEngine?: "gemini" | "edge" | "browser"; debugError?: string };
type SpeechProsody = { rate: string; pitch: string };
type EdgeProsody = SpeechProsody & { volume: string };

function transliterateLatinToBangla(text: string): string {
  const known: Record<string, string> = { rubel: "রুবেল", talha: "তালহা", mahfuz: "মাহফুজ", jamil: "জামিল", adnan: "আদনান", manik: "মানিক", kamrul: "কামরুল", junayed: "জুনায়েদ", shakil: "শাকিল", boundary: "বাউন্ডারি", six: "ছক্কা", wicket: "উইকেট", yorker: "ইয়র্কার", host: "হোস্ট", expert: "বিশেষজ্ঞ" };
  return text.replace(/[A-Za-z]+/g, (word) => {
    const lower = word.toLowerCase(); if (known[lower]) return known[lower]!;
    const digraphs: Record<string, string> = { kh: "খ", gh: "ঘ", ch: "ছ", sh: "শ", th: "থ", ph: "ফ", bh: "ভ", dh: "ধ", jh: "ঝ", ng: "ং" };
    let value = lower.replace(/kh|gh|ch|sh|th|ph|bh|dh|jh|ng/g, (part) => digraphs[part]!);
    const chars: Record<string, string> = { a: "আ", b: "ব", c: "ক", d: "ড", e: "ে", f: "ফ", g: "গ", h: "হ", i: "ি", j: "জ", k: "ক", l: "ল", m: "ম", n: "ন", o: "ো", p: "প", q: "ক", r: "র", s: "স", t: "ট", u: "ু", v: "ভ", w: "ও", x: "ক্স", y: "য়", z: "জ" };
    value = value.replace(/[a-z]/g, (char) => chars[char] ?? "");
    return value;
  });
}

function pcmToWav(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVE", 8);
  header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22); header.writeUInt32LE(24000, 24); header.writeUInt32LE(48000, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function synthesizeGeminiTts(text: string, speaker: "Host" | "Expert", emotion: string): Promise<{ audioBase64: string; audioMimeType: "audio/wav" }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");
  const acting = emotion === "excited" || emotion === "celebration"
    ? "Speak with joyful excitement as a live Bangladeshi Bengali cricket commentator"
    : emotion === "sad" ? "Speak with heartfelt disappointment as a Bangladeshi Bengali cricket commentator"
      : emotion === "tense" ? "Speak with restrained tension as a Bangladeshi Bengali cricket commentator"
        : "Speak warmly and calmly in natural Bangladeshi Bengali";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${acting}; pronounce Bengali naturally and clearly, especially the ড় sound in বড়: ${text}` }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: speaker === "Host" ? "Puck" : "Kore" } } } },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Gemini TTS HTTP ${response.status}: ${(await response.text()).slice(0, 240)}`);
  const result: unknown = await response.json();
  const parts = isRecord(result) && Array.isArray(result.candidates) && isRecord(result.candidates[0]) && isRecord(result.candidates[0].content) && Array.isArray(result.candidates[0].content.parts) ? result.candidates[0].content.parts : [];
  const audioPart = parts.find((part) => isRecord(part) && isRecord(part.inlineData) && typeof part.inlineData.data === "string");
  if (!isRecord(audioPart) || !isRecord(audioPart.inlineData) || typeof audioPart.inlineData.data !== "string") throw new Error("Gemini TTS returned no audio");
    return { audioBase64: pcmToWav(Buffer.from(audioPart.inlineData.data, "base64")).toString("base64"), audioMimeType: "audio/wav" as const };
}

const topics = ["ব্যাটারের প্রশংসা ও বর্তমান ফর্ম", "বোলারের লাইন, লেংথ ও পরিকল্পনা", "ফিল্ড সেটিং ও ফাঁকা জায়গা খুঁজে নেওয়া", "পিচ, আবহাওয়া ও আউটফিল্ড", "দর্শক, মাঠের পরিবেশ ও ম্যাচের উত্তেজনা", "রান রেট, জুটি ও লক্ষ্য তাড়া করার চাপ"];
const templates: Record<EventType, Array<{ text: string; emotion: Emotion }>> = {
  dot: ["লাইনটা নিখুঁত, ব্যাটারকে জায়গা দিলেন না।", "ব্যাটে লাগল ঠিকই, তবে রান বেরোল না।", "বোলারের নিয়ন্ত্রণে চাপটা বাড়ল।", "ফিল্ডার সামনে ঝাঁপিয়ে, সিঙ্গেল বন্ধ।", "এই বলটা বুঝে খেললেন, ঝুঁকি নিলেন না।", "অফ স্টাম্পের বাইরে, ব্যাটার ছেড়ে দিলেন।"].map(text => ({ text, emotion: "tense" as Emotion })),
  run: ["দ্রুত দৌড়ে এক রান, দুজনের বোঝাপড়া দারুণ।", "ফাঁক দেখে নিলেন এক রান, বুদ্ধিদীপ্ত ক্রিকেট।", "কাজের রান তুলে স্ট্রাইক ঘুরিয়ে দিলেন।", "ফিল্ডারের হাত ছোঁয়ার আগেই দৌড় শেষ।", "চাপের মধ্যে সিঙ্গেলটা খুব জরুরি ছিল।", "নজর রাখলেন ফাঁকে, আরামেই এক রান।"].map(text => ({ text, emotion: "calm" as Emotion })),
  four: ["কভার দিয়ে মাটি কামড়ে বাউন্ডারি, দারুণ placement!", "পয়েন্টের ফাঁক গলে চার, ফিল্ডার শুধু তাকালেন।", "কী টাইমিং, বল ছুটল সীমানার দিকে!", "লেগ সাইডে জায়গা পেয়ে দারুণ চার।", "চাপ উল্টে দিলেন, এক শটেই বাউন্ডারি।", "ফিল্ডারের নাগালের বাইরে, চমৎকার শট!"] .map(text => ({ text, emotion: "excited" as Emotion })),
  six: ["বল উড়ল অনেক উঁচুতে, সোজা গ্যালারিতে!", "কী বিশাল ছক্কা, দর্শক উঠে দাঁড়িয়েছেন!", "মিডউইকেটের ওপর দিয়ে দুর্দান্ত ছয়!", "ব্যাটের মাঝখানে, বল মাঠের বাইরে!", "চাপের জবাব দিলেন ছক্কায়, অবিশ্বাস্য!", "একদম জমে গেছে, বল গিয়ে পড়ল গ্যালারিতে!"] .map(text => ({ text, emotion: "celebration" as Emotion })),
  wicket: ["ইশ্, বড় ধাক্কা—ব্যাটারকে ফিরতে হচ্ছে।", "দারুণ ডেলিভারি, ব্যাটের ভুলেই উইকেট!", "ক্যাচটা নিরাপদ, মাঠে আনন্দের ঢেউ।", "স্টাম্প ভেঙে গেল, বোলারের উচ্ছ্বাস দেখুন!", "ব্যাটার পরাস্ত, ম্যাচে নতুন মোড়।", "আহ্, কী হয়ে গেল—গুরুত্বপূর্ণ উইকেট পড়ল!"] .map(text => ({ text, emotion: "sad" as Emotion })),
  wide: ["লাইনটা অনেক বাইরে, আম্পায়ারের দুই হাত প্রসারিত।", "লেগ সাইডে নিয়ন্ত্রণ হারালেন, বাড়তি রান।", "ব্যাটারকে নাগালের বাইরে, ওয়াইডের সংকেত।", "চাপের বলে লাইন মিস, রান উপহার।", "বোলারের লক্ষ্যটা সরে গেল, ওয়াইড দিলেন আম্পায়ার।", "এই বলটি খেলাই গেল না, ওয়াইড হয়ে গেল।"] .map(text => ({ text, emotion: "tense" as Emotion })),
  noball: ["পা দাগ পেরিয়েছে, নো বল!", "বাড়তি সুযোগ, ফ্রি হিট আসছে এবার।", "ওভারস্টেপ করলেন বোলার, আম্পায়ারের সংকেত।", "চাপের মুহূর্তে নো বল দিয়ে বসলেন।", "ফ্রন্ট ফুট লাইন ছাড়াল, ব্যাটার পেলেন সুযোগ।", "নো বল! এবার ব্যাটার আক্রমণে যেতে পারেন।"] .map(text => ({ text, emotion: "tense" as Emotion })),
  over_end: [{ text: "ওভার শেষ... দুই দলই নিজেদের পরিকল্পনা গুছিয়ে নিচ্ছে।", emotion: "calm" }, { text: "এই ওভারে দারুণ লড়াই হলো, এবার পরের ওভারের অপেক্ষা।", emotion: "tense" }],
  milestone: [{ text: "আহ্, কী দারুণ ইনিংস! এই মাইলফলকটা আত্মবিশ্বাস আরও বাড়াবে।", emotion: "celebration" }, { text: "গ্যালারিতে করতালি! ব্যাটার আজ সত্যিই ছন্দে আছেন।", emotion: "excited" }],
  discussion: ["ফিল্ড সাজানোটা এখন বেশ কৌশলী, ফাঁক খুঁজে নেওয়াই চ্যালেঞ্জ।", "দর্শকের গর্জনে ম্যাচের উত্তাপ আরও বাড়ছে।", "বোলারের পরিকল্পনা বদলেছে, ব্যাটার কীভাবে জবাব দেন দেখি।", "জুটির বোঝাপড়া ম্যাচের গতি পাল্টে দিতে পারে।", "পিচে বল থেমে আসছে, timing সহজ নয়।", "এখন প্রতিটি সিদ্ধান্তের প্রভাব বড় হতে পারে।"].map(text => ({ text, emotion: "calm" as Emotion })),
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
  const expectedCount = eventType === "discussion" ? 4 : isDialogue ? 2 : 1;
  const lines = rows.flatMap((row): Line[] => {
    if (!isRecord(row) || typeof row.text !== "string") return [];
    const text = row.text.replace(/[\r\n]+/g, " ").trim().slice(0, 350);
    const acceptedEmotions: Emotion[] = ["excited", "sad", "tense", "calm", "celebration"];
    const emotion = typeof row.emotion === "string" && acceptedEmotions.includes(row.emotion as Emotion) ? row.emotion as Emotion : defaultEmotion(eventType);
    return text ? [{ speaker: row.speaker === "expert" ? "expert" : "host", text, emotion }] : [];
  }).slice(0, expectedCount);
  if (lines.length !== expectedCount) throw new Error("Invalid commentary response");
  lines[0] = { ...lines[0]!, speaker: "host" };
  if (isDialogue) lines.forEach((line, index) => { line.speaker = index % 2 === 0 ? "host" : "expert"; });
  return lines;
}

function templateLines(eventType: EventType, body: Record<string, unknown>): Line[] {
  const pool = templates[eventType];
  const recent = Array.isArray(body.recentLines) ? body.recentLines.filter((line): line is string => typeof line === "string") : [];
  const available = pool.filter((item) => !recent.some((line) => line.includes(item.text)));
  const chosen = (available.length ? available : pool)[Math.floor(Math.random() * (available.length || pool.length))]!;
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

function prosodyFor(emotion: Emotion): EdgeProsody {
  if (emotion === "celebration") return { rate: "+16%", pitch: "+9Hz", volume: "+10%" };
  if (emotion === "excited") return { rate: "+12%", pitch: "+6Hz", volume: "+6%" };
  if (emotion === "sad") return { rate: "-12%", pitch: "-6Hz", volume: "-4%" };
  if (emotion === "tense" || emotion === "frustrated") return { rate: "+5%", pitch: "-3Hz", volume: "+2%" };
  return { rate: "-2%", pitch: "+0Hz", volume: "+0%" };
}

function cleanBengaliForTts(text: string): string {
  return text.replace(/```[\s\S]*?```/g, " ").replace(/[*_~`#>]/g, "").replace(/[\u2600-\u27BF\uD83C-\uDBFF\uDC00-\uDFFF]/g, "").replace(/…|\.{2,}/g, ", ").replace(/!+/g, ".").replace(/\s+([,.?])/g, "$1").replace(/\s+/g, " ").trim();
}

async function synthesizeLine(line: Line): Promise<Line> {
  if (process.env.ENABLE_GEMINI_TTS === "true") try {
    const audio = await synthesizeGeminiTts(line.text, line.speaker === "host" ? "Host" : "Expert", line.emotion);
    return { ...line, ...audio, ttsEngine: "gemini" };
  } catch (error) {
    // Gemini TTS is primary; retain Edge TTS only as its failure fallback.
    const debugError = error instanceof Error ? error.message : "Gemini TTS failed";
    console.error("[commentary] Gemini TTS failed:", debugError);
    line = { ...line, debugError };
  }
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 7000, synthesisTimeoutMs: 12000 });
  try {
    const voice = line.speaker === "host" ? "bn-BD-PradeepNeural" : "bn-BD-NabanitaNeural";
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(cleanBengaliForTts(line.text), prosodyFor(line.emotion));
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const audio = Buffer.concat(chunks);
    if (!audio.length) return { ...line, ttsEngine: "browser" };
    return { ...line, audioBase64: audio.toString("base64"), audioMimeType: "audio/mpeg", ttsEngine: "edge" };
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
  let scriptEngine: "gemini" | "fallback" = "fallback";
  const debugErrors: string[] = [];
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    lines = templateLines(eventType, body);
  } else {
    try {
      const scriptModel = process.env.GEMINI_SCRIPT_MODEL || "gemini-3.5-flash-lite";
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(scriptModel)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: `Return JSON lines with speaker, text, emotion. NEVER output Latin letters; transliterate all names and cricket terms into Bangla script. Expressive conversational Bangladeshi Bengali: Host energetic play-by-play, Expert warm emotional analysis. For ${eventType}, return ${eventType === "discussion" ? "exactly four short alternating Host, Expert, Host, Expert lines" : ["over_end", "wicket", "milestone", "innings_break"].includes(eventType) ? "exactly two short Host then Expert lines" : "one short Host line"}. Mention strikerName and/or bowlerName naturally on boundaries, sixes, wickets, key runs. Never repeat starters, phrases, structures from recentLines ${JSON.stringify(body.recentLines ?? [])}. Vary placement, hard running, fielder chase, bowling line, pitch/weather, crowd. Spoken cues: ওয়াও!, অবিশ্বাস্য!, আহ্ কী দারুণ!, ইশ্ একটুর জন্য!, চমৎকার!, এটা কী হলো! Include total score only if includeScore=${includeScore}. No decimal overs; spell them in words. Match: ${JSON.stringify(promptBody)}` }] }],
          generationConfig: { temperature: 1.0, responseMimeType: "application/json", maxOutputTokens: 240 },
        }),
        signal: AbortSignal.timeout(2200),
      });
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 240);
        throw new Error(`Gemini script HTTP ${response.status}: ${detail}`);
      }
      const result: unknown = await response.json();
      const candidateText = isRecord(result) && Array.isArray(result.candidates) && isRecord(result.candidates[0]) && isRecord(result.candidates[0].content) && Array.isArray(result.candidates[0].content.parts) && isRecord(result.candidates[0].content.parts[0]) && typeof result.candidates[0].content.parts[0].text === "string" ? result.candidates[0].content.parts[0].text : "";
      lines = cleanLines(candidateText, eventType);
      scriptEngine = "gemini";
    } catch (error) {
      const message = error instanceof Error ? error.message : "Gemini script generation failed";
      debugErrors.push(message);
      console.error("[commentary] Gemini script generation failed:", message);
      lines = templateLines(eventType, body);
    }
  }

  const names = [body.strikerName, body.nonStrikerName, body.bowlerName].filter((name): name is string => typeof name === "string" && !!name.trim());
  if (names.length && ["four", "six", "wicket", "dot", "wide", "noball", "milestone"].includes(eventType)) {
    lines = lines.map((line) => names.some((name) => line.text.includes(name)) ? line : { ...line, text: `${names[0]}—${line.text}` });
  }
  lines = lines.map((line) => ({ ...line, text: transliterateLatinToBangla(line.text) }));
  const synthesized = await Promise.all(lines.map((line) => synthesizeLine(line)));
  for (const line of synthesized) if (line.debugError) debugErrors.push(line.debugError);
  const ttsEngine = synthesized.some((line) => line.ttsEngine === "edge") ? "edge" : synthesized.some((line) => line.ttsEngine === "gemini") ? "gemini" : "browser";
  return NextResponse.json({ lines: synthesized, scriptEngine, ttsEngine, ...(debugErrors.length ? { debugError: Array.from(new Set(debugErrors)).join("; ").slice(0, 500) } : {}) });
}
