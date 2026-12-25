import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(() => "toast-id"),
    error: vi.fn(() => "toast-id"),
    warning: vi.fn(() => "toast-id"),
    info: vi.fn(() => "toast-id"),
    dismiss: vi.fn(),
  },
}));

import { toast as sonnerToast } from "sonner";
import { toast } from "@/lib/toast";

const mocked = vi.mocked(sonnerToast);

describe("toast wrapper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("applies default durations per severity", () => {
    toast.success("ok");
    expect(mocked.success).toHaveBeenCalledWith("ok", { duration: 3500 });

    toast.error("bad");
    expect(mocked.error).toHaveBeenCalledWith("bad", { duration: 5000 });

    toast.warning("careful");
    expect(mocked.warning).toHaveBeenCalledWith("careful", { duration: 4500 });

    toast.info("fyi");
    expect(mocked.info).toHaveBeenCalledWith("fyi", { duration: 3500 });
  });

  it("extends success duration to 5000 when an action is provided", () => {
    const action = { label: "Undo", onClick: vi.fn() };
    toast.success("Outing marked as settled", { action });
    expect(mocked.success).toHaveBeenCalledWith("Outing marked as settled", {
      duration: 5000,
      action,
    });
  });

  it("preserves custom duration overrides", () => {
    toast.error("bad", { duration: 9000 });
    expect(mocked.error).toHaveBeenCalledWith("bad", { duration: 9000 });
  });

  it("preserves description and id options", () => {
    toast.info("fyi", { description: "details", id: "t1" });
    expect(mocked.info).toHaveBeenCalledWith("fyi", {
      duration: 3500,
      description: "details",
      id: "t1",
    });
  });

  it("delegates dismiss", () => {
    toast.dismiss("t1");
    expect(mocked.dismiss).toHaveBeenCalledWith("t1");
    toast.dismiss();
    expect(mocked.dismiss).toHaveBeenCalledWith(undefined);
  });
});
