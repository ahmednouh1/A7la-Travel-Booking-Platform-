import type { ReactNode } from "react";
import { HeroArt } from "@/components/home/HeroArt";

/** Login / register / password pages: illustrated panel on the left, the form on the right. */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-xl shadow-gray-900/5 md:grid-cols-2">
      <div className="relative hidden min-h-[560px] overflow-hidden md:block">
        <HeroArt fade={false} />
        <div className="relative flex h-full flex-col justify-between p-10 text-white">
          <p className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-amber-200 backdrop-blur">
            A7la Travel
          </p>
          <div className="mb-48">
            <p className="text-3xl font-extrabold leading-tight tracking-tight">
              Plan it. Book it.{" "}
              <span className="text-amber-300">Share it.</span>
            </p>
            <p className="mt-3 max-w-xs text-sm text-blue-100">
              Flights, hotels and day-by-day itineraries, all in one place.
            </p>
          </div>
        </div>
      </div>
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm space-y-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
            <p className="mt-2 text-sm text-gray-500">{subtitle}</p>
          </div>
          {children}
          {footer ? (
            <div className="text-center text-sm text-gray-500">{footer}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
