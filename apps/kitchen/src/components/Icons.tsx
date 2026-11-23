import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Base({ size = 18, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    >
      {children}
    </svg>
  );
}

export const Icon = {
  Scooter: (p: P) => (
    <Base {...p}>
      <circle cx="5" cy="17" r="3" />
      <circle cx="19" cy="17" r="3" />
      <path d="M8 17h8l-2-7h-3M14 6h3l2 8" />
    </Base>
  ),
  Store: (p: P) => (
    <Base {...p}>
      <path d="M3 9l2-5h14l2 5M4 9v11h16V9M9 20v-6h6v6M3 9h18" />
    </Base>
  ),
  Clock: (p: P) => (
    <Base {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Base>
  ),
  Timer: (p: P) => (
    <Base {...p}>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2 2M9 2h6" />
    </Base>
  ),
  Inbox: (p: P) => (
    <Base {...p}>
      <path d="M22 12h-6l-2 3h-4l-2-3H2" />
      <path d="M5.5 5h13L22 12v7H2v-7z" />
    </Base>
  ),
  Scale: (p: P) => (
    <Base {...p}>
      <path d="M12 3v18M5 21h14M6 7h12M6 7l-3 7a3 3 0 006 0zM18 7l-3 7a3 3 0 006 0z" />
    </Base>
  ),
  Box: (p: P) => (
    <Base {...p}>
      <path d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8" />
    </Base>
  ),
  Arrow: (p: P) => (
    <Base {...p}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </Base>
  ),
  Exit: (p: P) => (
    <Base {...p}>
      <path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l5-5-5-5M15 12H3" />
    </Base>
  ),
  Check: (p: P) => (
    <Base {...p}>
      <path d="M5 12l5 5L20 7" />
    </Base>
  ),
  CheckCircle: (p: P) => (
    <Base {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12l3 3 5-6" />
    </Base>
  ),
  Alert: (p: P) => (
    <Base {...p}>
      <path d="M12 3l10 18H2L12 3zM12 10v4M12 17.5v.5" />
    </Base>
  ),
  Bell: (p: P) => (
    <Base {...p}>
      <path d="M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4" />
    </Base>
  ),
  Volume: (p: P) => (
    <Base {...p}>
      <path d="M11 5L6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14" />
    </Base>
  ),
  Mute: (p: P) => (
    <Base {...p}>
      <path d="M11 5L6 9H2v6h4l5 4V5zM22 9l-6 6M16 9l6 6" />
    </Base>
  ),
  Receipt: (p: P) => (
    <Base {...p}>
      <path d="M5 3v18l2-1.5L9 21l2-1.5L13 21l2-1.5L17 21l2-1.5V3l-2 1.5L15 3l-2 1.5L11 3 9 4.5 7 3z" />
      <path d="M9 9h6M9 13h6" />
    </Base>
  ),
  Printer: (p: P) => (
    <Base {...p}>
      <path d="M6 9V3h12v6M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2" />
      <rect x="6" y="14" width="12" height="7" />
    </Base>
  ),
  Search: (p: P) => (
    <Base {...p}>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </Base>
  ),
  Refresh: (p: P) => (
    <Base {...p}>
      <path d="M21 12a9 9 0 11-3-6.7L21 8M21 3v5h-5" />
    </Base>
  ),
  X: (p: P) => (
    <Base {...p}>
      <path d="M18 6L6 18M6 6l12 12" />
    </Base>
  ),
  Note: (p: P) => (
    <Base {...p}>
      <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
    </Base>
  ),
  Logout: (p: P) => (
    <Base {...p}>
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
    </Base>
  ),
  Pot: (p: P) => (
    <Base {...p}>
      <path d="M3 10h18M5 10v7a3 3 0 003 3h8a3 3 0 003-3v-7M8 6c0-1 1-1 1-2M12 6c0-1 1-1 1-2M16 6c0-1 1-1 1-2" />
    </Base>
  ),
  Pin: (p: P) => (
    <Base {...p}>
      <path d="M12 21s-7-6.5-7-12a7 7 0 0114 0c0 5.5-7 12-7 12z" />
      <circle cx="12" cy="9" r="2.5" />
    </Base>
  ),
};
