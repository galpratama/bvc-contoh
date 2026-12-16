"use client";

import { useActionState } from "react";
import { sendMessage, type ContactState } from "@/app/actions";

const initialState: ContactState = { status: "idle" };

const inputClass =
  "mt-2 w-full rounded-xl border border-line bg-bg px-4 py-3 text-fg placeholder:text-muted/60 transition-colors outline-none focus:border-accent focus:ring-2 focus:ring-accent/30 aria-invalid:border-red-500";

export function ContactForm() {
  const [state, formAction, pending] = useActionState(sendMessage, initialState);
  // Setelah sukses, form dirender ulang dengan key baru supaya kosong.
  const values = state.status === "success" ? {} : (state.values ?? {});
  const formKey = state.status === "success" ? "sent" : "editing";

  return (
    <form key={formKey} action={formAction} className="space-y-5" noValidate>
      {/* honeypot: disembunyikan dari manusia, diabaikan pembaca layar */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Company
          <input type="text" name="company" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <Field id="name" label="Name" error={state.errors?.name}>
        <input
          id="name"
          name="name"
          type="text"
          required
          maxLength={100}
          autoComplete="name"
          defaultValue={values.name}
          aria-invalid={!!state.errors?.name}
          aria-describedby={state.errors?.name ? "name-error" : undefined}
          className={inputClass}
          placeholder="Your name"
        />
      </Field>

      <Field id="email" label="Email" error={state.errors?.email}>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={values.email}
          aria-invalid={!!state.errors?.email}
          aria-describedby={state.errors?.email ? "email-error" : undefined}
          className={inputClass}
          placeholder="you@company.com"
        />
      </Field>

      <Field id="message" label="Message" error={state.errors?.message}>
        <textarea
          id="message"
          name="message"
          required
          rows={5}
          maxLength={5000}
          defaultValue={values.message}
          aria-invalid={!!state.errors?.message}
          aria-describedby={state.errors?.message ? "message-error" : undefined}
          className={`${inputClass} resize-y`}
          placeholder="Tell me about your project"
        />
      </Field>

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-accent px-7 py-3 font-semibold text-fg transition hover:bg-accent/90 hover:shadow-lg hover:shadow-accent/25 disabled:cursor-wait disabled:opacity-60 sm:w-auto"
      >
        {pending ? "Sending…" : "Send Message"}
      </button>

      <p
        aria-live="polite"
        className={`text-sm ${state.status === "success" ? "text-green-400" : "text-red-400"}`}
      >
        {state.message}
      </p>
    </form>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string[];
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-400">
          {error[0]}
        </p>
      )}
    </div>
  );
}
