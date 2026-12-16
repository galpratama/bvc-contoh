import { z } from "zod";
import { budgetOptions, subjectOptions } from "@/content";

// Skema form kontak, dipakai route /api/contact untuk validasi di server.
export const contactSchema = z.object({
  name: z.string().trim().min(1, "Please enter your name.").max(100, "Name is too long (max 100 characters)."),
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .pipe(z.email("Please enter a valid email address, e.g. you@company.com.").max(200)),
  subject: z.enum(subjectOptions, "Please choose a subject from the list."),
  // Opsional: string kosong = tidak memilih.
  budget: z.union([z.enum(budgetOptions), z.literal("")], "Please choose a budget range from the list."),
  message: z
    .string()
    .trim()
    .min(1, "Please write a message.")
    .min(10, "Your message is a bit short. Please write at least 10 characters.")
    .max(5000, "Your message is too long (max 5000 characters)."),
});

export type ContactField = keyof z.infer<typeof contactSchema>;

// Bentuk respons JSON dari /api/contact, sekaligus state form di client.
export type ContactState = {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: Partial<Record<ContactField, string[]>>;
  values?: Partial<Record<ContactField, string>>;
};
