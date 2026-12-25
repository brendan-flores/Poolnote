/** Tiny split-ticket vector mark — crisp at masthead scale. */
export function TicketMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 14" fill="none" aria-hidden="true" className={className}>
      <rect x="1" y="1" width="10" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
      <rect x="5" y="6" width="10" height="7" rx="1.5" fill="#112233" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="10" cy="6" r="1" fill="currentColor" />
    </svg>
  );
}
