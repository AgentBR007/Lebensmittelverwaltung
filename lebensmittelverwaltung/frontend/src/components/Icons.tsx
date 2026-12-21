// Eigene Linien-Icons (24×24, currentColor) – keine Icon-Bibliothek nötig
import type { ReactElement, SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }

function Svg({ size = 24, children, ...rest }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const FridgeIcon = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
    <path d="M5 9.5h14M8.5 5.5v1.5M8.5 12.5v3" />
  </Svg>
)

export const FreezerIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5" />
    <path d="M9.5 4l2.5 2 2.5-2M9.5 20l2.5-2 2.5 2M4.2 10.4l3-.4-1.2-2.8M19.8 13.6l-3 .4 1.2 2.8M6 16.8l1.2-2.8-3-.4M18 7.2l-1.2 2.8 3 .4" />
  </Svg>
)

export const PantryIcon = (p: P) => (
  <Svg {...p}>
    <rect x="7" y="2.5" width="10" height="3.5" rx="1" />
    <path d="M7.5 6c-1.5 1-2.5 2.4-2.5 4.2V19a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 19v-8.8C19 8.4 18 7 16.5 6" />
    <path d="M5 12.5h14M5 17h14" />
  </Svg>
)

export const DrinksIcon = (p: P) => (
  <Svg {...p}>
    <path d="M10 2.5h4M10.5 2.5v4.2c0 .8-.4 1.5-1 2-1.2 1-2 2.2-2 3.8v7a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2v-7c0-1.6-.8-2.8-2-3.8-.6-.5-1-1.2-1-2V2.5" />
    <path d="M7.5 14h9" />
  </Svg>
)

export const BarIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 4h16l-8 8.5z" />
    <path d="M12 12.5V20M8 20.5h8M6.5 6.8h11" />
  </Svg>
)

export const BoxIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 8.5 12 4l8.5 4.5v8L12 21l-8.5-4.5z" />
    <path d="M3.5 8.5 12 13l8.5-4.5M12 13v8" />
  </Svg>
)

export const BasketIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3 10h18l-2 9.5a1.5 1.5 0 0 1-1.5 1.2h-11A1.5 1.5 0 0 1 5 19.5z" />
    <path d="M7.5 10 10 4M16.5 10 14 4M9 14v3.5M12 14v3.5M15 14v3.5" />
  </Svg>
)

export const CellarIcon = (p: P) => (
  <Svg {...p}>
    <rect x="4" y="3" width="16" height="18" rx="1.5" />
    <path d="M4 9h16M4 15h16" />
    <circle cx="8" cy="6" r="1" />
    <circle cx="12" cy="12" r="1" />
    <circle cx="16" cy="18" r="1" />
  </Svg>
)

export const ArrowUpIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Svg>
)

export const ArrowDownIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 5v14M6 13l6 6 6-6" />
  </Svg>
)

export const LOCATION_ICONS: Record<string, (p: P) => ReactElement> = {
  fridge: FridgeIcon,
  freezer: FreezerIcon,
  pantry: PantryIcon,
  drinks: DrinksIcon,
  bar: BarIcon,
  box: BoxIcon,
  basket: BasketIcon,
  cellar: CellarIcon,
}

export const LOCATION_ICON_LABELS: Record<string, string> = {
  fridge: 'Kühlschrank',
  freezer: 'Gefrieren',
  pantry: 'Vorrat',
  drinks: 'Getränke',
  bar: 'Bar',
  box: 'Kiste',
  basket: 'Korb',
  cellar: 'Regal',
}

export const ScanIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3 7.5V5a2 2 0 0 1 2-2h2.5M16.5 3H19a2 2 0 0 1 2 2v2.5M21 16.5V19a2 2 0 0 1-2 2h-2.5M7.5 21H5a2 2 0 0 1-2-2v-2.5" />
    <path d="M7 8v8M10 8v8M13.5 8v8M17 8v8" />
  </Svg>
)

export const BackIcon = (p: P) => (
  <Svg {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
)

export const CloseIcon = (p: P) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
)

export const PlusIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)

export const MinusIcon = (p: P) => (
  <Svg {...p}>
    <path d="M5 12h14" />
  </Svg>
)

export const TorchIcon = (p: P) => (
  <Svg {...p}>
    <path d="M8 2.5h8v3l-2 3.5v12.5h-4V9L8 5.5z" />
    <path d="M12 13v2" />
  </Svg>
)

export const KeyboardIcon = (p: P) => (
  <Svg {...p}>
    <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
    <path d="M6 9.5h.01M9.5 9.5h.01M13 9.5h.01M16.5 9.5h.01M6 13h.01M18 13h.01M8.5 15.5h7" />
  </Svg>
)

export const PenIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
  </Svg>
)

export const SearchIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4.5 4.5" />
  </Svg>
)

export const MoveIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 12h15M14 6.5 19.5 12 14 17.5" />
  </Svg>
)

export const CalendarIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Svg>
)
