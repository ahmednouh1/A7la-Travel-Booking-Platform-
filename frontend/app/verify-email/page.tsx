import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { apiPublicServer } from "@/lib/api.server";
import { ApiError } from "@/lib/api-error";
import { Loading } from "@/components/Loading";
import { ErrorState } from "@/components/ErrorState";
import { RefreshSession } from "./RefreshSession";

export const metadata: Metadata = { title: "Verify email" };

// ACC-02 (bonus): Dynamic SSR. The token from the emailed link is checked on the server once per visit.
export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; status?: string }>;
}) {
  return (
    <div className="mx-auto mt-10 max-w-md space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Email verification</h1>
      <Suspense fallback={<Loading label="Verifying your email..." />}>
        <VerifyResult searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function VerifyResult({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; status?: string }>;
}) {
  const { token = "", status } = await searchParams;
  let result:
    | { ok: true; message: string; reload: boolean }
    | { ok: false; message: string };
  if (status === "verified") {
    // reached after the reload below: the link was used, just show the result
    result = {
      ok: true,
      message: "Your email address is verified.",
      reload: false,
    };
  } else {
    try {
      const res = await apiPublicServer<{ message: string }>(
        `/auth/verify-email?token=${encodeURIComponent(token)}`,
      );
      result = { ok: true, message: res.message, reload: true };
    } catch (error) {
      result = {
        ok: false,
        message:
          error instanceof ApiError
            ? error.message
            : "Could not verify your email. Please try again.",
      };
    }
  }

  if (result.ok) {
    return (
      <div className="space-y-4">
        {result.reload && <RefreshSession />}
        <p
          role="status"
          className="rounded-md border border-green-300 bg-green-50 p-4 text-sm text-green-800"
        >
          {result.message} You will now also receive your notifications by
          email.
        </p>
        <Link href="/" className="text-sm text-blue-600 hover:underline">
          Go to the home page
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <ErrorState message={result.message} />
      <p className="text-sm text-gray-500">
        Logged in? A new link can be sent from the yellow bar at the top of the
        page.
      </p>
    </div>
  );
}
