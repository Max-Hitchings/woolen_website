"use client";

import { useState } from "react";
import { trackMetaLead } from "@/lib/meta-browser";

const FAILED = "Something went wrong. Please try again.";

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
      });
      const data = await res.json();

      if (res.ok) {
        trackMetaLead(eventId);
        setStatus("success");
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

  return { status, message, join, reject };
}
