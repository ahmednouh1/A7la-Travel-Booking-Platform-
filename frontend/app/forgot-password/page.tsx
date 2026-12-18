import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "./ForgotPasswordForm";

export const metadata: Metadata = { title: "Forgot password" };

// ACC-07 (bonus): static page; the form is a Client Component because it is interactive.
export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto mt-10 max-w-sm space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Forgot your password?</h1>
        <p className="text-sm text-gray-500">
          Enter your email and we will send you a link to choose a new password.
        </p>
      </div>
      <ForgotPasswordForm />
      <p className="text-center text-sm text-gray-500">
        Remembered it?{" "}
        <Link href="/login" className="text-blue-600 hover:underline">
          Back to login
        </Link>
      </p>
    </div>
  );
}
