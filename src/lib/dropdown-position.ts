export interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface MenuSize {
  width: number;
  height: number;
}

export interface DropdownPositionOptions {
  align?: "start" | "end";
  sideOffset?: number;
  viewportPadding?: number;
  maxHeight?: number;
  matchAnchorWidth?: boolean;
  minWidth?: number;
  preferredSide?: "bottom" | "top";
}

export interface DropdownPosition {
  side: "top" | "bottom";
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  isAnchorOutOfView: boolean;
}

export function computeDropdownPosition(
  anchorRect: AnchorRect,
  viewport: ViewportSize,
  menuSize: MenuSize,
  options: DropdownPositionOptions = {}
): DropdownPosition {
  const {
    align = "start",
    sideOffset = 6,
    viewportPadding = 8,
    maxHeight = 280,
    matchAnchorWidth = false,
    minWidth = 0,
    preferredSide = "bottom",
  } = options;

  const spaceBelow = viewport.height - anchorRect.bottom - sideOffset - viewportPadding;
  const spaceAbove = anchorRect.top - sideOffset - viewportPadding;

  const fitsPreferred =
    preferredSide === "bottom"
      ? spaceBelow >= Math.min(menuSize.height, maxHeight) || spaceBelow >= spaceAbove
      : spaceAbove >= Math.min(menuSize.height, maxHeight) || spaceAbove >= spaceBelow;
  const side: "top" | "bottom" = fitsPreferred ? preferredSide : preferredSide === "bottom" ? "top" : "bottom";

  const available = side === "bottom" ? spaceBelow : spaceAbove;
  const resolvedMaxHeight = Math.max(96, Math.min(maxHeight, Math.floor(available)));

  const top =
    side === "bottom"
      ? Math.max(viewportPadding, Math.round(anchorRect.bottom + sideOffset))
      : undefined;
  const bottom =
    side === "top"
      ? Math.max(viewportPadding, Math.round(viewport.height - anchorRect.top + sideOffset))
      : undefined;

  const maxAllowedWidth = Math.max(120, viewport.width - viewportPadding * 2);
  const rawWidth = matchAnchorWidth
    ? Math.max(anchorRect.width, minWidth)
    : Math.max(menuSize.width, minWidth);
  const width = Math.min(rawWidth, maxAllowedWidth);

  const rawLeft = align === "end" ? anchorRect.right - width : anchorRect.left;
  const left = Math.min(
    Math.max(viewportPadding, Math.round(rawLeft)),
    Math.max(viewportPadding, Math.round(viewport.width - viewportPadding - width))
  );

  const isAnchorOutOfView =
    anchorRect.bottom < 0 ||
    anchorRect.top > viewport.height ||
    anchorRect.right < 0 ||
    anchorRect.left > viewport.width;

  return { side, top, bottom, left, width, maxHeight: resolvedMaxHeight, isAnchorOutOfView };
}
