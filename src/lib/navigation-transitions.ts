/**
 * Helpers for tagging App Router navigations with view-transition types.
 * See node_modules/next/dist/docs/app/guides/view-transitions.md — types are
 * passed to React.addTransitionType inside the navigation transition and are
 * matched by <ViewTransition enter/exit> class maps on the destination page.
 */

export const NAV_TRANSITION_TYPES = {
  forward: "nav-forward",
  back: "nav-back",
} as const;

export type NavDirection = keyof typeof NAV_TRANSITION_TYPES;

export function getNavTransitionTypes(direction: NavDirection): string[] {
  return [NAV_TRANSITION_TYPES[direction]];
}

/** Options matching Next.js `router.push`/`router.replace` NavigateOptions. */
export function getNavPushOptions(direction: NavDirection): {
  scroll: boolean;
  transitionTypes: string[];
} {
  return {
    scroll: direction === "forward",
    transitionTypes: getNavTransitionTypes(direction),
  };
}
