"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiClient } from "@/lib/api.client";
import { ApiError } from "@/lib/api-error";
import { emailSchema } from "@/lib/validation";
import { ErrorState } from "@/components/ErrorState";
import {
  FormField,
  inputClass,
  primaryButtonClass,
} from "@/components/FormField";

const schema = z.object({ email: emailSchema });
type Values = z.infer<typeof schema>;

export function ForgotPasswordForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setServerError(null);
    try {
      // Same answer whether the email is registered or not (the backend never reveals it).
      const res = await apiClient<{ message: string }>(
        "/auth/forgot-password",
        { method: "POST", body: values },
      );
      setSent(res.message);
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Cannot reach the server. Is the backend running?",
      );
    }
  }

  if (sent) {
    return (
      <div
        role="status"
        className="space-y-2 rounded-md border border-green-300 bg-green-50 p-4 text-sm text-green-800"
      >
        <p>{sent}</p>
        <p>Check your inbox and your spam folder.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {serverError && <ErrorState message={serverError} />}
      <FormField label="Email" htmlFor="email" error={errors.email?.message}>
        <input
          id="email"
          type="email"
          autoComplete="email"
          className={inputClass}
          {...register("email")}
        />
      </FormField>
      <button
        type="submit"
        disabled={isSubmitting}
        className={primaryButtonClass}
      >
        {isSubmitting ? "Sending..." : "Send reset link"}
      </button>
    </form>
  );
}
