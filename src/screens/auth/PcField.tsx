import { Field } from "@/components/ui";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

type PcFieldProps = Omit<ComponentPropsWithoutRef<"input">, "size"> & {
  label: string;
  rightSlot?: ReactNode;
  error?: string | null;
  hint?: string | null;
};

export function PCField({ label, error, hint, rightSlot, ...input }: PcFieldProps) {
  return (
    <Field label={label} error={error} hint={hint} trailing={rightSlot}>
      <input {...input} />
    </Field>
  );
}
