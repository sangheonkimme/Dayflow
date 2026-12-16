import { Button, EmptyState, type EmptyStateProps } from "@/components/ui";
import type { Status } from "@/data/store";

type StateContent = Pick<EmptyStateProps, "title" | "description" | "action">;

interface MobileScreenStateProps extends StateContent {
  tone?: "status" | "error";
  compact?: boolean;
  onRetry?: () => void;
  retryLabel?: string;
}

export function MobileScreenState({
  tone,
  title,
  description,
  action,
  compact,
  onRetry,
  retryLabel = "다시 시도",
}: MobileScreenStateProps) {
  const role = tone === "error" ? "alert" : tone;
  return (
    <EmptyState
      compact={compact}
      title={role ? <span role={role}>{title}</span> : title}
      description={description}
      action={
        onRetry ? (
          <Button variant="primary" size="md" onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : action
      }
    />
  );
}

interface MobileListStateProps {
  status: Status;
  loading: string;
  error: string;
  empty: StateContent;
  compact?: boolean;
}

/** 데이터가 비어 보일 때도 조회 중과 조회 실패를 구분한다. */
export function MobileListState({ status, loading, error, empty, compact }: MobileListStateProps) {
  if (status === "error") {
    return (
      <MobileScreenState
        tone="error"
        title={error}
        description="연결을 확인하고 새로고침해 주세요."
        compact={compact}
      />
    );
  }
  if (status === "idle" || status === "loading") {
    return <MobileScreenState tone="status" title={loading} compact={compact} />;
  }
  return <MobileScreenState {...empty} compact={compact} />;
}
