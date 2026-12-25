"use client";

import { useEffect, useRef } from "react";
import { useWaitlist } from "@/lib/use-waitlist";
import s from "./home.module.css";

export default function HomeWaitlistForm({ id }: { id: string }) {
  const { status, message, join, reject } = useWaitlist();
  const input = useRef<HTMLInputElement>(null);
  const done = useRef<HTMLParagraphElement>(null);
  const failed = status === "error";

  useEffect(() => {
    if (status === "success") done.current?.focus({ preventScroll: true });
  }, [status]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const email = input.current!.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      reject("Check your email address. It should look like name@example.com.");
      input.current!.focus();
      return;
    }
    void join(email);
  }

  if (status === "success")
    return (
      <div className={s.form} data-joined>
        <p ref={done} className={s.done} role="status" tabIndex={-1}>
          You’re on the list. We’ll email you when we launch.
        </p>
      </div>
    );

  return (
    <form className={s.form} onSubmit={handleSubmit} noValidate>
      <label htmlFor={id}>Email address</label>
      <input
        ref={input}
        id={id}
        type="email"
        autoComplete="email"
        placeholder="name@example.com"
        aria-invalid={failed || undefined}
        aria-describedby={`${id}-note`}
      />
      <button type="submit" className={s.button} disabled={status === "loading"}>
        {status === "loading" ? "Joining…" : "Join the waitlist"}
      </button>
      <small id={`${id}-note`} role="status" data-error={failed || undefined}>
        {failed ? message : "One email when we launch. No payment now."}
      </small>
    </form>
  );
}
