// A tick that draws itself (saves, copies, a successful submit). Reduced motion: drawn.
export function DrawnTick({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" focusable="false" className={`fb-tick shrink-0 ${className}`}>
      <path d="M4 10.5 8.2 14.5 16 5.5" pathLength={1} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
