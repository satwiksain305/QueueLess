import { Button } from "./ui";

type Props = {
  error: string;
  hasData: boolean;
  failure?: string;
  refresh?: () => void;
  loading?: string;
};

export function SnapshotFeedback({
  error,
  hasData,
  failure,
  refresh,
  loading = "Loading…",
}: Props) {
  const message = failure || (error && (hasData ? "Updates may be stale. " : "") + error);
  return (
    <>
      {message && <p role="alert">{message}</p>}
      {!hasData && !error && <p role="status">{loading}</p>}
      {error && refresh && (
        <Button variant="secondary" onClick={refresh}>
          Retry
        </Button>
      )}
    </>
  );
}
