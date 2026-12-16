import { Field } from "@/components/ui";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

type AuthFieldProps = Omit<ComponentPropsWithoutRef<"input">, "size"> & {
  label: string;
  rightSlot?: ReactNode;
  error?: string | null;
  hint?: string | null;
};

export function AuthField({ label, error, hint, rightSlot, ...input }: AuthFieldProps) {
  return (
    <Field label={label} error={error} hint={hint} trailing={rightSlot}>
      <input {...input} />
    </Field>
  );
}
