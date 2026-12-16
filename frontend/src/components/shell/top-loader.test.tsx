import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { TopLoader, triggerTopLoader } from "./top-loader";

let mockPathname = "/login";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  vi.useRealTimers();
  mockPathname = "/login";
});

describe("TopLoader", () => {
  it("stays visible after triggerTopLoader until the route pathname changes", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<TopLoader />);
    expect(container.firstChild).toBeNull();

    act(() => {
      triggerTopLoader();
    });
    expect(container.firstChild).not.toBeNull();

    // Advance 600ms before route changes: loader must remain visible (regression for premature 200ms hide).
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(container.firstChild).not.toBeNull();

    // Now the destination route mounts:
    mockPathname = "/o/demo/dashboard";
    rerender(<TopLoader />);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(container.firstChild).toBeNull();
  });

  it("resets after the safety timeout if navigation stays on the same path", () => {
    vi.useFakeTimers();
    const { container } = render(<TopLoader />);
    act(() => {
      triggerTopLoader();
    });
    expect(container.firstChild).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(container.firstChild).toBeNull();
  });
});
