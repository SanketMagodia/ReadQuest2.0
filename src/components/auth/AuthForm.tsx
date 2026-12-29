"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { trackLogin, trackSignUp } from "@/lib/analytics-events";
import { BRAND_NAME } from "@/lib/brand";
import { safeNext } from "@/lib/safe-next";
import { cn } from "@/lib/utils";

type Mode = "login" | "register";
type FieldName = "username" | "email" | "password";
type Errors = Partial<Record<FieldName | "form", string>>;

const COPY = {
  login: {
    title: "Welcome back",
    lead: "Pick up where you left off.",
    submit: "Sign in",
    busy: "Signing in…",
    swap: "New here?",
    swapLink: "Create an account",
    swapHref: "/register",
    agree: "By signing in, you agree to our",
  },
  register: {
    title: `Join ${BRAND_NAME}`,
    lead: "Good books, a few minutes at a time. It's free.",
    submit: "Create account",
    busy: "Creating your account…",
    swap: "Already a member?",
    swapLink: "Sign in",
    swapHref: "/login",
    agree: "By joining, you agree to our",
  },
} as const;

const OFFLINE = "Couldn't connect. Please try again.";

/** Usernames as they are stored, so what you type is what you get. */
const asUsername = (raw: string) =>
  raw.toLowerCase().replace(/[^a-z0-9_]+/g, "_").slice(0, 24);

function check(mode: Mode, v: Record<FieldName, string>): Errors {
  const errors: Errors = {};
  if (mode === "login") {
    if (!v.username.trim() || !v.password) {
      errors.form = "Enter your username and password.";
    }
    return errors;
  }
  if (v.username.replace(/^_+|_+$/g, "").length < 3) {
    errors.username = "At least 3 letters or numbers";
  }
  if (v.email && !/^\S+@\S+\.\S+$/.test(v.email.trim())) {
    errors.email = "Check this email address";
  }
  if (v.password.length < 8) errors.password = "At least 8 characters";
  return errors;
}

/** Turns the server's answer into something to put beside the right field. */
async function registerErrors(res: Response): Promise<Errors> {
  const body = (await res.json().catch(() => null)) as {
    error?: string | Partial<Record<FieldName, string[]>>;
  } | null;
  const error = body?.error;
  if (error === "Username taken") {
    return { username: "That username is taken" };
  }
  if (error === "Email already registered") {
    return { email: "This email has an account" };
  }
  if (error === "Unreadable username") {
    return { username: "Pick a name people can read" };
  }
  if (error === "Too many dots in email") {
    return { email: "Leave out the extra dots" };
  }
  if (error && typeof error === "object") {
    const found: Errors = {};
    if (error.username) found.username = "3 to 24 letters or numbers";
    if (error.email) found.email = "Check this email address";
    if (error.password) found.password = "8 to 128 characters";
    if (Object.keys(found).length) return found;
  }
  return { form: "Something went wrong. Please try again." };
}

/**
 * Sign in and sign up. Nothing in here may change the page's height: progress
 * shows inside the button, and every message has a line already kept for it.
 */
export function AuthForm({
  mode,
  next,
  google,
  failed = false,
}: {
  mode: Mode;
  /** Where the reader was headed, straight from the address. */
  next: string;
  /** Whether Google sign-in is set up on this server. */
  google: boolean;
  /** Google sent them back without signing them in. */
  failed?: boolean;
}) {
  const copy = COPY[mode];
  const [values, setValues] = useState({ username: "", email: "", password: "" });
  const [errors, setErrors] = useState<Errors>(
    failed ? { form: "Google sign-in didn't work. Please try again." } : {}
  );
  const [busy, setBusy] = useState<"form" | "google" | null>(null);
  const [shown, setShown] = useState(false);

  const set = (name: FieldName, value: string) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => (e[name] || e.form ? { ...e, [name]: undefined, form: undefined } : e));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const found = check(mode, values);
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy("form");
    try {
      let username = values.username.trim().toLowerCase();
      if (mode === "register") {
        username = username.replace(/^_+|_+$/g, "");
        const res = await fetch("/api/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username,
            password: values.password,
            email: values.email.trim() || undefined,
            name: username,
          }),
        });
        if (!res.ok) {
          setErrors(await registerErrors(res));
          setBusy(null);
          return;
        }
        trackSignUp("credentials");
      }

      const res = await signIn("credentials", {
        redirect: false,
        username,
        password: values.password,
      });
      if (res?.ok) {
        if (mode === "login") trackLogin("credentials");
        // A full load, not a client navigation: pages the router and the
        // client cache kept from the signed-out visit must not be reused.
        window.location.assign(safeNext(next));
        return;
      }
      setErrors({
        form:
          mode === "login"
            ? "That username and password don't match."
            : "Your account is ready. Please sign in.",
      });
    } catch {
      setErrors({ form: OFFLINE });
    }
    setBusy(null);
  }

  async function withGoogle() {
    if (busy) return;
    setBusy("google");
    setErrors({});
    if (mode === "login") trackLogin("google");
    try {
      await signIn("google", { callbackUrl: safeNext(next) });
    } catch {
      setErrors({ form: OFFLINE });
      setBusy(null);
    }
  }

  return (
    <>
      <h1 className="font-display text-[28px] font-bold leading-tight layout-wide:text-[32px]">
        {copy.title}
      </h1>
      <p className="mt-1.5 text-[15px] text-muted">{copy.lead}</p>

      {google ? (
        <>
          <button
            type="button"
            onClick={() => void withGoogle()}
            disabled={busy !== null}
            className="mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-full border border-border bg-card text-[15px] font-semibold outline-none transition hover:bg-hover focus-visible:ring-2 focus-visible:ring-[var(--ring)] active:translate-y-px layout-short:mt-4"
          >
            {busy === "google" ? (
              <Loader2 size={18} aria-hidden className="animate-spin" />
            ) : (
              <GoogleMark />
            )}
            Continue with Google
          </button>
          <div className="mt-5 flex items-center gap-3 text-[13px] layout-short:mt-3 text-muted">
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      ) : null}

      <form
        noValidate
        aria-busy={busy === "form"}
        onSubmit={(e) => void submit(e)}
        className={google ? "mt-3" : "mt-6"}
      >
        <Field
          label="Username"
          value={values.username}
          onChange={(v) => set("username", mode === "register" ? asUsername(v) : v)}
          autoComplete="username"
          hint={mode === "register" ? "How friends find you" : ""}
          error={errors.username}
        />
        {mode === "register" ? (
          <Field
            label="Email"
            type="email"
            value={values.email}
            onChange={(v) => set("email", v)}
            autoComplete="email"
            hint="Optional"
            error={errors.email}
          />
        ) : null}
        <Field
          label="Password"
          type={shown ? "text" : "password"}
          value={values.password}
          onChange={(v) => set("password", v)}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          hint={mode === "register" ? "At least 8 characters" : ""}
          error={errors.password}
        >
          <button
            type="button"
            onClick={() => setShown((s) => !s)}
            aria-label={shown ? "Hide password" : "Show password"}
            className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-full text-muted outline-none transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            {shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </Field>

        <p
          role="alert"
          className="flex min-h-10 items-center text-[13px] leading-snug text-rose-600 dark:text-rose-300"
        >
          {errors.form}
        </p>
        <button
          type="submit"
          disabled={busy !== null}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-white outline-none transition hover:brightness-105 focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--card)] active:translate-y-px"
          style={{ background: "var(--gradient-brand)" }}
        >
          {busy === "form" ? <Loader2 size={18} aria-hidden className="animate-spin" /> : null}
          {busy === "form" ? copy.busy : copy.submit}
        </button>
      </form>

      <p className="mt-5 text-center text-[14px] layout-short:mt-3.5 text-muted">
        {copy.swap}{" "}
        <Link
          href={next ? `${copy.swapHref}?next=${encodeURIComponent(next)}` : copy.swapHref}
          className="font-semibold text-foreground underline decoration-border underline-offset-4 transition hover:decoration-current"
        >
          {copy.swapLink}
        </Link>
      </p>
      <p className="mt-auto pt-6 text-center layout-short:pt-3 text-[12px] leading-relaxed text-muted">
        {copy.agree}{" "}
        <Link href="/guidelines" className="underline underline-offset-2 hover:text-foreground">
          Guidelines
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
          Privacy Policy
        </Link>
        .
      </p>
    </>
  );
}

/** The note beside the label is the hint, and turns into the error. */
function Field({
  label,
  type = "text",
  value,
  onChange,
  autoComplete,
  hint = "",
  error,
  children,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  hint?: string;
  error?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="mt-3.5">
      <div className="flex h-5 items-center justify-between gap-3 whitespace-nowrap">
        <label htmlFor={id} className="text-[13px] font-semibold">
          {label}
        </label>
        <p
          id={`${id}-note`}
          aria-live="polite"
          className={cn("text-[12px]", error ? "text-rose-600 dark:text-rose-300" : "text-muted")}
        >
          {error ?? hint}
        </p>
      </div>
      <div className="relative mt-1.5">
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-note`}
          // 16px: anything smaller and an iPhone zooms the page in on focus.
          className={cn(
            "h-12 w-full rounded-2xl border bg-[color-mix(in_srgb,var(--fg)_3%,transparent)] px-4 text-[16px] outline-none transition focus:border-[var(--brand-1)] focus:bg-transparent focus:ring-1 focus:ring-[var(--brand-1)]",
            children ? "pr-12" : "",
            error ? "border-rose-500/70" : "border-border"
          )}
        />
        {children}
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3c-1.7 4.8-6.3 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.7 1.1 7.8 2.9l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.2-.1-2.3-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.5 16 18.9 13 24 13c3 0 5.7 1.1 7.8 2.9l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.4 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5 0-9.6-3.2-11.3-7.9l-6.5 5C9.6 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.4-2.4 4.4-4.5 5.7l6.2 5.2C40.7 36 44 30.7 44 24c0-1.2-.1-2.3-.4-3.5z"
      />
    </svg>
  );
}
