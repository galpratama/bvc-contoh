"use server";

import { Resend } from "resend";
import { z } from "zod";
import { budgetOptions, contactSection, subjectOptions } from "@/content";

const schema = z.object({
  name: z.string().trim().min(1, "Please enter your name.").max(100, "Name is too long."),
  email: z.email("Please enter a valid email address.").max(200),
  subject: z.enum(subjectOptions, "Please choose a subject."),
  // Opsional: string kosong = tidak memilih.
  budget: z.union([z.enum(budgetOptions), z.literal("")], "Please choose a budget range."),
  message: z
    .string()
    .trim()
    .min(10, "Message should be at least 10 characters.")
    .max(5000, "Message is too long (max 5000 characters)."),
});

type Field = keyof z.infer<typeof schema>;

export type ContactState = {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: Partial<Record<Field, string[]>>;
  values?: Partial<Record<Field, string>>;
};

export async function sendMessage(_prev: ContactState, formData: FormData): Promise<ContactState> {
  // Honeypot: field tersembunyi yang hanya diisi bot. Pura-pura sukses supaya bot tidak mencoba lagi.
  if (formData.get("company")) {
    return { status: "success", message: contactSection.success };
  }

  const raw = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? "").trim(),
    subject: String(formData.get("subject") ?? ""),
    budget: String(formData.get("budget") ?? ""),
    message: String(formData.get("message") ?? ""),
  };

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      errors: z.flattenError(parsed.error).fieldErrors,
      values: raw,
    };
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.CONTACT_FROM_EMAIL;
  const to = process.env.CONTACT_TO_EMAIL || "dimas@dimasarya.test";
  if (!apiKey || !from) {
    console.error("Contact form: RESEND_API_KEY or CONTACT_FROM_EMAIL is not set.");
    return {
      status: "error",
      message: "Sorry, the form is not available right now. Please email me directly.",
      values: raw,
    };
  }

  const { name, email, subject, budget, message } = parsed.data;
  const { error } = await new Resend(apiKey).emails.send({
    from,
    to,
    replyTo: email,
    subject: `[Portfolio] ${subject} from ${name}`,
    text: [
      `Name: ${name}`,
      `Email: ${email}`,
      `Subject: ${subject}`,
      `Budget: ${budget || "Not specified"}`,
      "",
      message,
    ].join("\n"),
  });

  if (error) {
    console.error("Contact form: Resend error", error);
    return {
      status: "error",
      message: "Sorry, something went wrong. Please try again or email me directly.",
      values: raw,
    };
  }

  return { status: "success", message: contactSection.success };
}
