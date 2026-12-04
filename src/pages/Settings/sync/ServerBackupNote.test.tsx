import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ServerBackupNote } from "./SyncDevices";

const NOW = Date.parse("2026-12-04T12:00:00.000Z");
const note = (lastSnapshotAt: string | null | undefined) => {
  const { container } = render(
    <ServerBackupNote lastSnapshotAt={lastSnapshotAt} now={NOW} />,
  );
  return container.querySelector("[data-testid=sync-backup]");
};

describe("ServerBackupNote", () => {
  it("shows nothing when the server does not report backups", () => {
    expect(note(undefined)).toBeNull();
  });

  it("says when there is no backup yet", () => {
    expect(note(null)?.textContent).toMatch(/No server backup yet/);
  });

  it("shows a recent backup quietly", () => {
    const shown = note("2026-12-04T03:00:00.000Z");
    expect(shown?.textContent).toMatch(/^Last server backup: /);
    expect(shown?.getAttribute("role")).toBeNull();
  });

  it("warns when the last backup is more than 2 days old", () => {
    const shown = note("2026-12-01T03:00:00.000Z");
    expect(shown?.textContent).toMatch(/may be failing/);
    expect(shown?.getAttribute("role")).toBe("alert");
  });
});
