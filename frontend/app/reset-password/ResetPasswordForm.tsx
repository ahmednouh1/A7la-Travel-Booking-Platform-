"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiClient } from "@/lib/api.client";
import { ApiError } from "@/lib/api-error";
import { passwordSchema } from "@/lib/validation";
import { ErrorState } from "@/components/ErrorState";
import {
  FormField,
  inputClass,
  primaryButtonClass,
} from "@/components/FormField";

const schema = z
  .object({ newPassword: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });
type Values = z.infer<typeof schema>;

export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return (
      <div className="space-y-3">
        <ErrorState message="This reset link is invalid. Please ask for a new one." />
        <Link
          href="/forgot-password"
          className="text-sm text-blue-600 hover:underline"
        >
          Ask for a new link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-3">
        <p
          role="status"
          className="rounded-md border border-green-300 bg-green-50 p-4 text-sm text-green-800"
        >
          {done}
        </p>
        <Link
          href="/login"
          className={`${primaryButtonClass} block text-center`}
        >
          Go to login
        </Link>
      </div>
    );
  }

  async function onSubmit({ newPassword }: Values) {
    setServerError(null);
    try {
      const res = await apiClient<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: { token, newPassword },
      });
      setDone(res.message);
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Cannot reach the server. Is the backend running?",
      );
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {serverError && (
        <div className="space-y-2">
          <ErrorState message={serverError} />
          <Link
            href="/forgot-password"
            className="text-sm text-blue-600 hover:underline"
          >
            Ask for a new link
          </Link>
        </div>
      )}
      <FormField
        label="New password"
        htmlFor="newPassword"
        error={errors.newPassword?.message}
      >
        <input
          id="newPassword"
          type="password"
          autoComplete="new-password"
          className={inputClass}
          {...register("newPassword")}
        />
      </FormField>
      <p className="-mt-2 text-xs text-gray-500">
        At least 8 characters, with at least one letter and one number.
      </p>
      <FormField
        label="Confirm new password"
        htmlFor="confirmPassword"
        error={errors.confirmPassword?.message}
      >
        <input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          className={inputClass}
          {...register("confirmPassword")}
        />
      </FormField>
      <button
        type="submit"
        disabled={isSubmitting}
        className={primaryButtonClass}
      >
        {isSubmitting ? "Saving..." : "Save new password"}
      </button>
    </form>
  );
}
