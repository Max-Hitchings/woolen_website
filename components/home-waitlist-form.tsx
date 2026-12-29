"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { useJoined, useWaitlist, wakeWaitlist } from "@/lib/use-waitlist";
import s from "./site.module.css";

type Props = {
  id: string;
  tone?: "light" | "dark";
  /** False in the join dialog, which does not count as a form on the page. */
  inline?: boolean;
};

/** The one waitlist form: in the product section, at the end of every page and in the join dialog. */
export default function HomeWaitlistForm({ id, tone = "light", inline = true }: Props) {
  const { status, message, join, reject, clear } = useWaitlist();
  const joined = useJoined();
  const input = useRef<HTMLInputElement>(null);
  const done = useRef<HTMLParagraphElement>(null);
  const failed = status === "error";

  // The field may have been tapped before React was here.
  useEffect(() => {
    if (document.activeElement?.id === id) wakeWaitlist();
  }, [id]);

  useEffect(() => {
    if (status === "success") done.current?.focus({ preventScroll: true });
  }, [status]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    send(input.current!.value);
  }

  function send(value: string) {
    const email = value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      reject("Check your email address. It should look like name@example.com.");
      input.current!.focus();
      return;
    }
    void join(email);
  }

  /** Sends an address that was submitted before React was here. */
  useLayoutEffect(() => {
    const form = input.current?.form;
    const held = form?.dataset.held;
    if (held === undefined) return;
    delete form!.dataset.held;
    send(held);
  });

  return (
    <div className={s.form} data-tone={tone} data-waitlist-form={inline ? "" : undefined}>
      {joined ? (
        <p ref={done} className={s.done} role="status" tabIndex={-1}>
          {inline && "You’re on the list. "}We’ll email you when we launch.
        </p>
      ) : (
        <form onSubmit={handleSubmit} noValidate suppressHydrationWarning>
          <label htmlFor={id}>Email address</label>
          <div className={s.row}>
            <input
              ref={input}
              id={id}
              type="email"
              autoComplete="email"
              onFocus={wakeWaitlist}
              onChange={failed ? clear : undefined}
              placeholder="name@example.com"
              aria-invalid={failed || undefined}
              aria-describedby={`${id}-note`}
            />
            <button type="submit" className={s.button} disabled={status === "loading"}>
              {status === "loading" ? "Joining…" : "Join the waitlist"}
            </button>
          </div>
          <small id={`${id}-note`} role="status" data-error={failed || undefined}>
            {failed ? message : "One email when we launch. No payment now."}
          </small>
        </form>
      )}
    </div>
  );
}
