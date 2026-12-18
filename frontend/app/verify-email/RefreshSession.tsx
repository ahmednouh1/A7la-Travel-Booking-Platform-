"use client";

import { useEffect } from "react";

/**
 * ACC-02: the navbar (with the "please verify" banner) lives in the root layout, which Next.js
 * keeps between navigations. After a successful verification we reload once, on a URL without
 * the used token, so the navbar reads the verified session and the banner disappears.
 */
export function RefreshSession() {
  useEffect(() => {
    window.location.replace("/verify-email?status=verified");
  }, []);
  return null;
}
