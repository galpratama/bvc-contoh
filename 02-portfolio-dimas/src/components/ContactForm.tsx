"use client";

import { useActionState, type ReactNode } from "react";
import { FiCheckCircle, FiChevronDown } from "react-icons/fi";
import { budgetOptions, subjectOptions } from "@/content";
import type { ContactState } from "@/lib/contact";

const initialState: ContactState = { status: "idle" };

// Kirim isian ke /api/contact; route itu memvalidasi lalu meneruskan ke Formspree.
async function sendMessage(_prev: ContactState, formData: FormData): Promise<ContactState> {
  const values = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    subject: String(formData.get("subject") ?? ""),
    budget: String(formData.get("budget") ?? ""),
    message: String(formData.get("message") ?? ""),
  };
  try {
    const res = await fetch("/api/contact", { method: "POST", body: formData });
    return (await res.json()) as ContactState;
  } catch {
    return {
      status: "error",
      message: "Could not reach the server. Please check your connection and try again.",
      values,
    };
  }
}

const inputClass =
  "input-glow mt-2 w-full rounded-xl border border-line bg-bg px-4 py-3 text-fg placeholder:text-muted/60 outline-none aria-invalid:border-red-500";

type FieldName = keyof NonNullable<ContactState["errors"]>;

export function ContactForm() {
  const [state, formAction, pending] = useActionState(sendMessage, initialState);
  // Setelah sukses, form dirender ulang dengan key baru supaya kosong.
  const values = state.status === "success" ? {} : (state.values ?? {});
  const formKey = state.status === "success" ? "sent" : "editing";

  const a11y = (name: FieldName) => ({
    id: name,
    name,
    "aria-invalid": !!state.errors?.[name],
    "aria-describedby": state.errors?.[name] ? `${name}-error` : undefined,
  });

  return (
    <form key={formKey} action={formAction} className="space-y-5" noValidate>
      {/* honeypot: disembunyikan dari manusia, diabaikan pembaca layar */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Company
          <input type="text" name="company" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="name" label="Name" required error={state.errors?.name}>
          <input
            {...a11y("name")}
            type="text"
            required
            maxLength={100}
            autoComplete="name"
            defaultValue={values.name}
            className={inputClass}
            placeholder="Your name"
          />
        </Field>

        <Field name="email" label="Email" required error={state.errors?.email}>
          <input
            {...a11y("email")}
            type="email"
            required
            autoComplete="email"
            defaultValue={values.email}
            className={inputClass}
            placeholder="you@company.com"
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="subject" label="Subject" error={state.errors?.subject}>
          <Select {...a11y("subject")} defaultValue={values.subject ?? subjectOptions[0]}>
            {subjectOptions.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </Select>
        </Field>

        <Field name="budget" label="Budget Range" error={state.errors?.budget}>
          <Select {...a11y("budget")} defaultValue={values.budget ?? ""}>
            <option value="">Select a range</option>
            {budgetOptions.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field name="message" label="Message" required error={state.errors?.message}>
        <textarea
          {...a11y("message")}
          required
          rows={5}
          maxLength={5000}
          defaultValue={values.message}
          className={`${inputClass} resize-y`}
          placeholder="Tell me about your project"
        />
      </Field>

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="btn-pop inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-7 py-3 font-semibold text-fg hover:bg-accent/90 hover:shadow-lg hover:shadow-accent/25 disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100 sm:w-auto"
      >
        {pending && <Spinner />}
        {pending ? "Sending…" : "Send Message"}
      </button>

      <div aria-live="polite">
        {state.status === "success" && (
          <p className="flex items-center gap-2 rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-300">
            <FiCheckCircle aria-hidden className="h-4 w-4 shrink-0" />
            {state.message}
          </p>
        )}
        {state.status === "error" && <p className="text-sm text-red-400">{state.message}</p>}
      </div>
    </form>
  );
}

// Dengan reduced motion, spinner disembunyikan; teks "Sending…" tetap memberi tahu status.
function Spinner() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" className="h-4 w-4 animate-spin motion-reduce:hidden">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function Select({ children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select {...props} className={`${inputClass} cursor-pointer appearance-none pr-10`}>
        {children}
      </select>
      <FiChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-4 mt-1 h-4 w-4 -translate-y-1/2 text-muted"
      />
    </div>
  );
}

function Field({
  name,
  label,
  required,
  error,
  children,
}: {
  name: FieldName;
  label: string;
  required?: boolean;
  error?: string[];
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={name} className="text-sm font-medium">
        {label}
        {required ? (
          <span aria-hidden className="ml-0.5 text-accent">*</span>
        ) : (
          <span className="ml-1.5 text-xs font-normal text-muted">(optional)</span>
        )}
      </label>
      {children}
      {error && (
        <p id={`${name}-error`} className="mt-1 text-sm text-red-400">
          {error[0]}
        </p>
      )}
    </div>
  );
}
