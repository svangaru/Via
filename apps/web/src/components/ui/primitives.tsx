import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/** Wordmark. `tone` picks the colors for light or dark backgrounds. */
export function Logo({ tone = "dark", className = "" }: { tone?: "dark" | "light"; className?: string }) {
  return (
    <span
      className={`text-[26px] font-medium tracking-tighter ${tone === "light" ? "text-white" : "text-ink"} ${className}`}
    >
      Via<span className={tone === "light" ? "text-sand" : "text-emerald"}>.</span>
    </span>
  );
}

export function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={`h-4 w-4 transition-transform duration-[400ms] ease-via group-hover:translate-x-0.5 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M2 8h11M9 4l4 4-4 4" />
    </svg>
  );
}

type Variant = "primary" | "ink" | "outline" | "outline-light" | "light" | "text";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-emerald text-white hover:bg-emerald-600",
  ink: "bg-ink text-white hover:bg-graphite-600",
  outline: "border border-ink text-ink hover:bg-ink hover:text-white",
  "outline-light": "border border-graphite-400 text-white hover:border-white",
  light: "bg-white text-ink hover:bg-sand",
  text: "border-b border-current px-0 pb-0.5 text-ink hover:text-graphite-500",
};

export function buttonClass(variant: Variant = "primary", size: "md" | "sm" = "md") {
  const shape =
    variant === "text"
      ? "h-auto"
      : size === "sm"
        ? "h-10 px-4 text-[15px] rounded"
        : "h-12 px-[22px] text-base rounded";
  return `group inline-flex items-center justify-center gap-2 font-medium transition-colors duration-200 ease-via disabled:cursor-not-allowed disabled:opacity-40 ${shape} ${VARIANTS[variant]}`;
}

export function Button({
  variant = "primary",
  size = "md",
  arrow = false,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: "md" | "sm";
  arrow?: boolean;
}) {
  return (
    <button {...rest} className={`${buttonClass(variant, size)} ${className}`}>
      {children}
      {arrow && <Arrow />}
    </button>
  );
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  arrow = false,
  className = "",
  children,
}: {
  href: string;
  variant?: Variant;
  size?: "md" | "sm";
  arrow?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={`${buttonClass(variant, size)} ${className}`}>
      {children}
      {arrow && <Arrow />}
    </Link>
  );
}

/** Numbered section heading: `001  Title`. */
export function SectionHead({
  index,
  title,
  aside,
  tone = "dark",
}: {
  index: string;
  title: string;
  aside?: ReactNode;
  tone?: "dark" | "light";
}) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
      <span className={`font-mono text-[13px] ${tone === "light" ? "text-graphite-400" : "text-graphite-500"}`}>
        {index}
      </span>
      <h2
        className={`text-[clamp(32px,4vw,44px)] font-normal leading-[1.1] tracking-tighter ${tone === "light" ? "text-white" : "text-ink"}`}
      >
        {title}
      </h2>
      {aside}
    </div>
  );
}

export function Chip({
  children,
  tone = "outline",
}: {
  children: ReactNode;
  tone?: "outline" | "emerald" | "ink" | "sand";
}) {
  const styles = {
    outline: "border border-graphite-200 text-ink",
    emerald: "bg-emerald text-white",
    ink: "bg-ink text-white",
    sand: "bg-sand text-ink",
  }[tone];
  return <span className={`inline-flex items-center rounded px-2.5 py-1 text-[13px] ${styles}`}>{children}</span>;
}
