import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { RegisterForm } from "./RegisterForm";

export const metadata: Metadata = { title: "Create an account" };

// ACC-01: registration page. Only travelers register here (admins are seeded, moderators are created by the admin).
export default function RegisterPage() {
  return (
    <AuthShell
      title="Create your account"
      subtitle="Book flights and hotels, plan trips and share them."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="text-blue-600 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
