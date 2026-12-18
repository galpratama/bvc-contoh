import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const Body = z.object({
  session_id: z.uuid(),
  membantu: z.boolean(),
  komentar: z.string().trim().max(500).optional(),
});

function balas(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status });
}

async function labelKomentar(komentar: string): Promise<string | null> {
  const ai = new Anthropic({ apiKey: process.env.AI_API_KEY });
  const res = await ai.messages.create({
    model: process.env.ANTHROPIC_MODEL ?? "",
    max_tokens: 20,
    messages: [
      {
        role: "user",
        content: `Beri satu label (pujian, keluhan, saran) untuk komentar ini:\n<komentar>${komentar}</komentar>`,
      },
    ],
  });
  const blok = res.content[0];
  return blok?.type === "text" ? blok.text.trim().toLowerCase() : null;
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return balas(401, { kode: "BELUM_LOGIN", error: "Silakan login dulu." });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return balas(400, { kode: "BODY_TIDAK_VALID", error: "Permintaan tidak valid." });

  const { session_id, membantu, komentar } = parsed.data;
  const label = komentar ? await labelKomentar(komentar).catch(() => null) : null;

  const { error } = await supabase
    .from("feedback_log")
    .insert({ user_id: userId, session_id, membantu, komentar, label });
  if (error) return balas(500, { kode: "DB", error: "Gagal menyimpan feedback." });

  return balas(200, { ok: true });
}
