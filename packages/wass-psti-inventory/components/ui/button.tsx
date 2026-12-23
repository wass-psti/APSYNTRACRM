import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const variants = cva(
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50",
  { variants: { variant: {
    default: "bg-primary text-primary-foreground hover:bg-primary/90",
    outline: "border border-border bg-card hover:bg-muted",
    ghost: "hover:bg-muted",
  } }, defaultVariants: { variant: "default" } },
);
export function Button({ className, variant, type = "button", ...props }: ComponentProps<"button"> & VariantProps<typeof variants>) {
  return <button type={type} className={cn(variants({variant}), className)} {...props} />;
}
