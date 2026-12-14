// 공용 UI 컴포넌트 — docs/redesign-2026-12.md §4.
// 화면에서는 `import { Button, Card } from "@/components/ui";` 로 가져다 쓴다.

export { Button } from "./Button";
export type {
  ButtonProps,
  ButtonAsButtonProps,
  ButtonAsLinkProps,
  ButtonVariant,
  ButtonSize,
} from "./Button";

export { IconButton } from "./IconButton";
export type {
  IconButtonProps,
  IconButtonAsButtonProps,
  IconButtonAsLinkProps,
  IconButtonSize,
  IconButtonVariant,
} from "./IconButton";

export { Segmented } from "./Segmented";
export type {
  SegmentedProps,
  SegmentedOption,
  SegmentedValue,
  SegmentedSize,
} from "./Segmented";

export { Chip } from "./Chip";
export type { ChipProps, ChipSize } from "./Chip";

export { Card } from "./Card";
export type { CardProps, CardElement, CardPadding } from "./Card";

export { PageHeader } from "./PageHeader";
export type { PageHeaderProps } from "./PageHeader";

export { Amount, formatAmount, MINUS_SIGN } from "./Amount";
export type {
  AmountProps,
  AmountType,
  AmountSize,
  FormatAmountOptions,
} from "./Amount";

export { Badge } from "./Badge";
export type { BadgeProps, BadgeTone } from "./Badge";

export { Field } from "./Field";
export type { FieldProps, FieldControlProps } from "./Field";

export { EmptyState } from "./EmptyState";
export type { EmptyStateProps } from "./EmptyState";
