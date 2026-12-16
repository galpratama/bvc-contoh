import { z } from "zod";
import { contactSection } from "@/content";
import { contactSchema, type ContactState } from "@/lib/contact";

// POST /api/contact: validasi isian form, lalu teruskan ke Formspree.
// Endpoint Formspree dibaca dari env FORMSPREE_ENDPOINT (.env.local / Vercel), tidak ditulis di kode.

const json = (body: ContactState, status: number) => Response.json(body, { status });

const UNAVAILABLE = "Sorry, the form is not available right now. Please email me directly.";
const FAILED = "Sorry, your message could not be sent. Please try again in a moment or email me directly.";

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ status: "error", message: "Invalid form submission." }, 400);
  }

  // Honeypot: field tersembunyi yang hanya diisi bot. Pura-pura sukses supaya bot tidak mencoba lagi.
  if (formData.get("company")) {
    return json({ status: "success", message: contactSection.success }, 200);
  }

  const raw = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    subject: String(formData.get("subject") ?? ""),
    budget: String(formData.get("budget") ?? ""),
    message: String(formData.get("message") ?? ""),
  };

  const parsed = contactSchema.safeParse(raw);
  if (!parsed.success) {
    return json(
      {
        status: "error",
        message: "Please fix the highlighted fields and try again.",
        errors: z.flattenError(parsed.error).fieldErrors,
        values: raw,
      },
      400,
    );
  }

  const endpoint = process.env.FORMSPREE_ENDPOINT;
  if (!endpoint || !isFormspreeUrl(endpoint)) {
    console.error("Contact form: FORMSPREE_ENDPOINT is missing or is not a https://formspree.io URL.");
    return json({ status: "error", message: UNAVAILABLE, values: raw }, 500);
  }

  const { name, email, subject, budget, message } = parsed.data;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      // Accept JSON: Formspree membalas JSON, bukan redirect ke halaman terima kasih.
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        name,
        email, // Formspree memakai field "email" sebagai reply-to
        subject,
        budget: budget || "Not specified",
        message,
        _subject: `[Portfolio] ${subject} from ${name}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      console.error("Contact form: Formspree responded", res.status, await res.text().catch(() => ""));
      return json({ status: "error", message: FAILED, values: raw }, 502);
    }
  } catch (err) {
    console.error("Contact form: request to Formspree failed", err);
    return json({ status: "error", message: FAILED, values: raw }, 502);
  }

  return json({ status: "success", message: contactSection.success }, 200);
}

function isFormspreeUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "formspree.io";
  } catch {
    return false;
  }
}
