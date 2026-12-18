import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { Loading } from "@/components/Loading";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Login" };

// ACC-04 / ACC-05: login page. The form is a Client Component (it needs browser interactivity).
export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to book trips and manage your itineraries."
      footer={
        <>
          No account yet?{" "}
          <Link href="/register" className="text-blue-600 hover:underline">
            Register
          </Link>
        </>
      }
    >
      {/* useSearchParams (for ?next=) must be inside Suspense */}
      <Suspense fallback={<Loading />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
