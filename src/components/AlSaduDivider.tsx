import { useId } from "react";
/** Geometric diamonds and chevrons inspired by Emirati Al Sadu weaving. */
export function AlSaduDivider({ className = "" }: { className?: string }) {
  const id = useId();
  return (
    <div className={`sadu-divider ${className}`} aria-hidden="true">
      <svg width="100%" height="14">
        <defs>
          <pattern id={id} width="48" height="14" patternUnits="userSpaceOnUse">
            <path
              d="M0 7 7 0 14 7 7 14Z M24 7 31 0 38 7 31 14Z"
              fill="currentColor"
            />
            <path
              d="m3 7 4-4 4 4-4 4Z m24 0 4-4 4 4-4 4Z"
              fill="var(--paper)"
            />
            <path
              d="m17 0 7 7-7 7m24-14 7 7-7 7"
              fill="none"
              stroke="var(--gold)"
              strokeWidth="2"
            />
          </pattern>
        </defs>
        <rect width="100%" height="14" fill={`url(#${id})`} />
      </svg>
    </div>
  );
}
