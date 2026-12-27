import type { ButtonHTMLAttributes, ReactNode } from "react";

/** Small shared pieces for the committee floor, so chair and delegate screens look like one product. */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "destructive" | "live";

const VARIANT: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink hover:bg-accent/90",
  secondary:
    "border border-neutral-300 bg-white text-neutral-900 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-white/5 dark:text-neutral-100 dark:hover:bg-white/10",
  ghost: "text-neutral-700 hover:bg-neutral-200/60 dark:text-neutral-300 dark:hover:bg-white/10",
  danger: "text-danger hover:bg-danger/10",
  destructive: "bg-danger text-white hover:bg-danger/90 dark:text-neutral-950",
  live: "bg-live text-white hover:bg-live/90 dark:text-neutral-950",
};

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg" }) {
  const sizing =
    size === "sm" ? "min-h-9 px-2.5 text-sm" : size === "lg" ? "min-h-12 px-4 text-base" : "min-h-11 px-3 text-sm";
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${sizing} ${VARIANT[variant]} ${className}`}
    />
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
  id,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={id && title ? `${id}-title` : undefined}
      className={`rounded-xl border border-neutral-200 bg-white/80 p-4 dark:border-neutral-800 dark:bg-white/[0.03] ${className}`}
    >
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && (
            <h2 id={id ? `${id}-title` : undefined} className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

type Tone = "neutral" | "accent" | "live" | "warn" | "danger";
const TONE: Record<Tone, string> = {
  neutral: "bg-neutral-200/70 text-neutral-700 dark:bg-white/10 dark:text-neutral-300",
  accent: "bg-accent/15 text-accent",
  live: "bg-live/15 text-live",
  warn: "bg-warn/15 text-warn",
  danger: "bg-danger/15 text-danger",
};

export function Chip({ tone = "neutral", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${TONE[tone]} ${className}`}>
      {children}
    </span>
  );
}

/** Keyboard hint shown next to a chair action. Hidden on touch screens. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="ml-1 hidden rounded border border-current/30 px-1 font-mono text-[10px] leading-4 opacity-70 [@media(hover:hover)]:inline">
      {children}
    </kbd>
  );
}

export const inputClass =
  "min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 dark:border-neutral-700 dark:bg-white/5 dark:text-neutral-100";
