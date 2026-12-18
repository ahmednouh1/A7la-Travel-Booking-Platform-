import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata: Metadata = { title: "Choose a new password" };

// ACC-07 (bonus): opened from the emailed link (?token=...). The form reads the token in the browser.
export default function ResetPasswordPage() {
  return (
    <div className="mx-auto mt-10 max-w-sm space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Choose a new password</h1>
        <p className="text-sm text-gray-500">
          After this you will be logged out on all devices.
        </p>
      </div>
      {/* useSearchParams (for ?token=) must be inside Suspense */}
      <Suspense fallback={<Loading />}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
