"use client";

import { useState, useSyncExternalStore } from "react";
import { trackMetaLead } from "@/lib/meta-browser";

const FAILED = "Something went wrong. Please try again.";
const KEY = "woolen-joined";
// The server answers within about 8 seconds; a weak signal can add 7 while the films load.
const TIMEOUT_MS = 20_000;

/** Whether this visitor has joined, shared by every form and button and remembered between visits. */
let joined: boolean | undefined;
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
const read = () => {
  if (joined === undefined)
    try {
      joined = localStorage.getItem(KEY) === "1";
    } catch {
      joined = false;
    }
  return joined;
};
const remember = () => {
  joined = true;
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // Private browsing: it lasts for this visit only.
  }
  listeners.forEach((f) => f());
};

export const useJoined = () => useSyncExternalStore(subscribe, read, () => false);

let woken = false;

/**
 * The signup function sleeps when nobody has used it for a few minutes and takes most of a second to
 * start. It is started, once, while the address is still being entered.
 */
export function wakeWaitlist() {
  if (woken || read()) return;
  woken = true;
  // It only saves time: if it fails, joining starts the function itself.
  fetch("/api/waitlist", { method: "HEAD" }).catch(() => {});
}

/** Sends an email address to the waitlist API and reports the lead once it is accepted. */
export function useWaitlist() {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function join(email: string) {
    setStatus("loading");

    const eventId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, eventId }),
        // Safari before 16 has no timeout, and must still be able to join.
        signal: AbortSignal.timeout?.(TIMEOUT_MS),
      });
      const data = await res.json();

      if (res.ok) {
        trackMetaLead(eventId);
        setStatus("success");
        remember();
      } else {
        setStatus("error");
        setMessage(data.error || FAILED);
      }
    } catch {
      setStatus("error");
      setMessage(FAILED);
    }
  }

  function reject(reason: string) {
    setStatus("error");
    setMessage(reason);
  }

  /** An error has been read once the address is being changed. */
  const clear = () => setStatus("idle");

  return { status, message, join, reject, clear };
}
