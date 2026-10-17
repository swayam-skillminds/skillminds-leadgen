// Button and link styles (docs/ui-design-direction.md §5): one filled primary in navy (the
// interaction colour), an outlined secondary, a quiet tertiary. Every one presses with a
// spring (`press`) and keeps a stable size while its label changes.
export type ButtonVariant = "primary" | "secondary" | "quiet";
export type ButtonSize = "md" | "lg";

const base =
  "press inline-flex items-center justify-center gap-2 rounded-pill font-semibold whitespace-nowrap select-none disabled:cursor-not-allowed data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-navy text-on-navy shadow-md hover:shadow-lift data-[hovered]:shadow-lift hover:-translate-y-px data-[hovered]:-translate-y-px",
  secondary:
    "border-2 border-ink bg-surface text-ink hover:bg-paper-2 data-[hovered]:bg-paper-2",
  quiet: "text-ink underline decoration-rule-strong decoration-2 underline-offset-4 hover:decoration-ink data-[hovered]:decoration-ink",
};

const sizes: Record<ButtonSize, string> = {
  md: "min-h-11 px-5 text-[0.9375rem]",
  lg: "min-h-14 px-7 text-lg",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra = "") {
  return [base, variants[variant], variant === "quiet" ? "min-h-11 px-1" : sizes[size], extra].join(" ");
}
