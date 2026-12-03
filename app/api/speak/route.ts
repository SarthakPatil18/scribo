export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Fast natural speech. Studio-grade, not the browser's robotic voice.
const MODEL = "gemini-3.8-flash-lite-tts";
const VOICE = "Sulafat";
const MAX_CHARS = 400;
const cache = new Map<string, Uint8Array>();

function wavFromPcm(pcm: Uint8Array, sampleRate = 24000): Uint8Array {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + pcm.length, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, pcm.length, true);
  const wav = new Uint8Array(44 + pcm.length);
  wav.set(new Uint8Array(header), 0);
  wav.set(pcm, 44);
  return wav;
}

function asWav(bytes: Uint8Array, mime: string | undefined): Uint8Array {
  const isWav =
    mime?.includes("wav") ||
    (bytes.length > 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46);
  return isWav ? bytes : wavFromPcm(bytes);
}

export async function POST(request: Request) {
  if (!process.env.GEMINI_API_KEY) {
    return new Response(null, { status: 503 });
  }

  let text = "";
  try {
    const body = (await request.json()) as { text?: unknown };
    text = typeof body.text === "string" ? body.text.trim().slice(0, MAX_CHARS) : "";
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!text) return new Response(null, { status: 400 });

  const cached = cache.get(text);
  if (cached) {
    return new Response(Buffer.from(cached), {
      headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
    });
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: VOICE },
              },
            },
          },
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    const payload = (await response.json()) as {
      error?: { message?: string };
      candidates?: {
        content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] };
      }[];
    };
    if (!response.ok) {
      console.error("speak route failed", response.status, payload.error?.message ?? "");
      return new Response(null, { status: 502 });
    }

    const inline = payload.candidates?.[0]?.content?.parts?.find((item) => item.inlineData?.data)
      ?.inlineData;
    if (!inline?.data) return new Response(null, { status: 502 });

    const raw = Uint8Array.from(Buffer.from(inline.data, "base64"));
    const wav = asWav(raw, inline.mimeType);
    if (cache.size > 40) cache.clear();
    cache.set(text, wav);
    return new Response(Buffer.from(wav), {
      headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("speak route failed", error instanceof Error ? error.message : "error");
    return new Response(null, { status: 502 });
  }
}
