import { Field, type AuthFieldProps } from "@/screens/auth/Field";

// PC 인증 화면 입력칸 — 모바일 Field 와 동작은 같고 크기만 작다.
export const PCField = (props: Omit<AuthFieldProps, "size">) => (
  <Field {...props} size="md" />
);
