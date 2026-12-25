import { describe, it, expect } from "vitest";
import { computeDropdownPosition } from "@/lib/dropdown-position";

const anchor = { top: 100, bottom: 140, left: 50, right: 250, width: 200, height: 40 };
const viewport = { width: 800, height: 600 };
const menu = { width: 180, height: 200 };

describe("computeDropdownPosition", () => {
  it("opens downward when space below is sufficient", () => {
    const pos = computeDropdownPosition(anchor, viewport, menu);
    expect(pos.side).toBe("bottom");
    expect(pos.top).toBe(146); // 140 + 6
    expect(pos.bottom).toBeUndefined();
    expect(pos.left).toBe(50);
    expect(pos.isAnchorOutOfView).toBe(false);
  });

  it("flips upward when space below is insufficient and space above is larger", () => {
    const lowAnchor = { ...anchor, top: 480, bottom: 520 };
    const pos = computeDropdownPosition(lowAnchor, viewport, menu);
    expect(pos.side).toBe("top");
    expect(pos.bottom).toBe(600 - 480 + 6); // 126
    expect(pos.top).toBeUndefined();
  });

  it("prefers top when preferredSide is top and space above fits", () => {
    const lowAnchor = { ...anchor, top: 480, bottom: 520 };
    const pos = computeDropdownPosition(lowAnchor, viewport, menu, { preferredSide: "top" });
    expect(pos.side).toBe("top");
    expect(pos.bottom).toBe(600 - 480 + 6);
  });

  it("clamps maxHeight to available space on short viewports", () => {
    const tiny = { width: 400, height: 200 };
    const lowAnchor = { ...anchor, top: 150, bottom: 180 };
    const pos = computeDropdownPosition(lowAnchor, tiny, menu, { maxHeight: 280 });
    // spaceBelow = 200 - 180 - 6 - 8 = 6 -> flips top; spaceAbove = 150 - 6 - 8 = 136
    expect(pos.side).toBe("top");
    expect(pos.maxHeight).toBe(136);
  });

  it("never returns a negative maxHeight", () => {
    const pos = computeDropdownPosition(
      { top: 190, bottom: 199, left: 0, right: 10, width: 10, height: 9 },
      { width: 200, height: 200 },
      menu
    );
    expect(pos.maxHeight).toBeGreaterThanOrEqual(96);
  });

  it("clamps left within viewportPadding for align=start near the left edge", () => {
    const pos = computeDropdownPosition(
      { ...anchor, left: 2, right: 100 },
      viewport,
      menu,
      { align: "start" }
    );
    expect(pos.left).toBe(8);
  });

  it("clamps left within viewportPadding for align=end near the right edge", () => {
    const pos = computeDropdownPosition(
      { ...anchor, left: 700, right: 798 },
      viewport,
      menu,
      { align: "end" }
    );
    // align=end anchors the menu's right edge to the anchor's right edge,
    // then clamps so the menu stays inside viewportPadding.
    expect(pos.left).toBe(612); // min(798-180, 800-8-180)
    const narrow = computeDropdownPosition(
      { ...anchor, left: 700, right: 798 },
      { width: 400, height: 600 },
      { width: 300, height: 100 },
      { align: "end" }
    );
    expect(narrow.left).toBe(400 - 8 - narrow.width);
    expect(narrow.left).toBeGreaterThanOrEqual(8);
  });

  it("caps menu width to viewport width minus horizontal padding", () => {
    const pos = computeDropdownPosition(
      anchor,
      { width: 300, height: 600 },
      { width: 500, height: 100 }
    );
    expect(pos.width).toBe(300 - 16);
    expect(pos.width).toBeGreaterThanOrEqual(120);
  });

  it("uses anchor width when matchAnchorWidth is true", () => {
    const pos = computeDropdownPosition(anchor, viewport, menu, {
      matchAnchorWidth: true,
      minWidth: 120,
    });
    expect(pos.width).toBe(200);
  });

  it("detects isAnchorOutOfView", () => {
    expect(
      computeDropdownPosition({ ...anchor, bottom: -5, top: -20 }, viewport, menu).isAnchorOutOfView
    ).toBe(true);
    expect(
      computeDropdownPosition({ ...anchor, top: 700, bottom: 740 }, viewport, menu).isAnchorOutOfView
    ).toBe(true);
    expect(
      computeDropdownPosition({ ...anchor, right: -1, left: -50 }, viewport, menu).isAnchorOutOfView
    ).toBe(true);
    expect(
      computeDropdownPosition({ ...anchor, left: 900, right: 950 }, viewport, menu).isAnchorOutOfView
    ).toBe(true);
  });
});
