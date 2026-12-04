import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";

function Boom({ message }: { message: string }): never {
  throw new Error(message);
}

describe("ErrorBoundary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.location.hash = "";
  });

  it("shows its children when nothing fails", () => {
    render(
      <ErrorBoundary>
        <p>All good</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText("All good")).toBeTruthy();
  });

  it("shows a message instead of a blank page when a child crashes", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Boom message="External navigation is not allowed" />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "Something went wrong",
    );
    expect(
      screen.getByText("External navigation is not allowed"),
    ).toBeTruthy();
  });

  it("goes to the dashboard from the message", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    window.location.hash = "#/budget";
    render(
      <ErrorBoundary>
        <Boom message="broken" />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Go to Dashboard" }));
    expect(window.location.hash).toBe("#/");
  });

  it("clears the error when the reset key changes", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(
      <ErrorBoundary resetKey="/budget">
        <Boom message="broken" />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    rerender(
      <ErrorBoundary resetKey="/payees">
        <p>Payees page</p>
      </ErrorBoundary>,
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Payees page")).toBeTruthy();
  });
});
