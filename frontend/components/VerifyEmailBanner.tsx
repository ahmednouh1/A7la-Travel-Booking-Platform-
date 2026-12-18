"use client";

import { useState } from "react";
import { apiClient } from "@/lib/api.client";
import { ApiError } from "@/lib/api-error";

/** ACC-02 (bonus): shown to logged-in users whose email address is not verified yet. */
export function VerifyEmailBanner({ email }: { email: string }) {
  const [state, setState] = useState<{
    kind: "idle" | "sending" | "ok" | "error";
    text?: string;
  }>({ kind: "idle" });

  async function resend() {
    setState({ kind: "sending" });
    try {
      const res = await apiClient<{ message: string }>(
        "/auth/resend-verification",
        { method: "POST" },
      );
      setState({ kind: "ok", text: res.message });
    } catch (error) {
      setState({
        kind: "error",
        text:
          error instanceof ApiError
            ? error.message
            : "Could not send the email.",
      });
    }
  }

  return (
    <div
      role="status"
      className="border-t border-amber-200 bg-amber-50 text-sm text-amber-900"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2">
        <span>
          Please verify your email address. We sent a link to{" "}
          <strong>{email}</strong>.
          {state.text && (
            <span
              className={
                state.kind === "error"
                  ? "ml-2 text-red-700"
                  : "ml-2 text-green-700"
              }
            >
              {state.text}
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={resend}
          disabled={state.kind === "sending" || state.kind === "ok"}
          className="rounded-md border border-amber-300 bg-white px-3 py-1 hover:bg-amber-100 disabled:opacity-50"
        >
          {state.kind === "sending" ? "Sending..." : "Resend email"}
        </button>
      </div>
    </div>
  );
}
