import { Segmented, type SegmentedSize } from "@/components/ui";
import type { TxnType } from "@/types";

const options = [
  { value: "out", label: "지출" },
  { value: "in", label: "수입" },
] as const;

interface TxnTypeSelectorProps {
  value: TxnType;
  onChange: (type: TxnType) => void;
  size?: SegmentedSize;
  disabled?: boolean;
}

export function TxnTypeSelector(props: TxnTypeSelectorProps) {
  return <Segmented aria-label="유형" block options={options} {...props} />;
}
