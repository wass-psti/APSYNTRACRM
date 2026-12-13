// Native shadcn-style controls. React 19 forwards ref with the other input props.
import type { ComponentProps } from "react";

const field =
  "tw:min-w-0 tw:max-w-full tw:disabled:cursor-not-allowed tw:disabled:opacity-60 tw:focus-visible:outline-offset-2";

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return (
    <input data-slot="input" className={field + " " + className} {...props} />
  );
}

export function Textarea({
  className = "",
  ...props
}: ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={field + " tw:resize-y " + className}
      {...props}
    />
  );
}

export function NativeSelect({
  className = "",
  ...props
}: ComponentProps<"select">) {
  return (
    <select data-slot="select" className={field + " " + className} {...props} />
  );
}
