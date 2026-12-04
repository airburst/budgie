import {
  Progress,
  ProgressIndicator,
  ProgressTrack,
} from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { getSyncApi } from "@/platform/sync-api";
import type {
  SyncOperation,
  SyncProgressEvent,
} from "@/services/sync/api-types";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { describeSyncProgress } from "./sync-messages";

/**
 * Shown while Start, Join or "Sync now" runs: a spinner, a bar and how many
 * items have gone each way. The bar fills while uploading and slides while the
 * end is not known (preparing, downloading). Mount it only while busy.
 */
export function SyncProgressPanel({
  operation,
}: {
  operation: SyncOperation;
}) {
  const [event, setEvent] = useState<SyncProgressEvent | null>(null);

  useEffect(
    () =>
      getSyncApi().onSyncProgress((next) => {
        if (next && next.operation === operation) setEvent(next);
      }),
    [operation],
  );

  const { title, detail, value } = describeSyncProgress(operation, event);
  const long = operation !== "sync";

  return (
    <div
      className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4"
      data-testid="sync-progress"
    >
      <div className="flex items-center gap-3">
        <Loader2
          aria-hidden
          className="size-6 shrink-0 animate-spin text-primary motion-reduce:animate-none"
        />
        <div className="min-w-0" role="status" aria-live="polite">
          <p className="text-sm font-semibold">{title}</p>
          <p
            className="text-sm text-muted-foreground tabular-nums"
            data-testid="sync-progress-detail"
          >
            {detail}
          </p>
        </div>
      </div>
      <Progress value={value} aria-label={title}>
        <ProgressTrack className="h-2">
          <ProgressIndicator
            className={cn(
              value === null &&
                "w-1/3 animate-progress-slide rounded-full motion-reduce:w-full motion-reduce:animate-none motion-reduce:opacity-50",
            )}
          />
        </ProgressTrack>
      </Progress>
      {long && (
        <p className="text-xs text-muted-foreground">
          This can take a few minutes. Keep Budgie open until it finishes.
        </p>
      )}
    </div>
  );
}
