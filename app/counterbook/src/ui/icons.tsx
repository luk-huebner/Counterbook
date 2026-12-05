const PATHS = {
  camera: 'M4 8h3l1.6-2.4h6.8L17 8h3v11H4zM12 16.4a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z',
  images: 'M7 4h13v12H7zM4 8v12h13M7 13l3.5-3.5 3 3L16 10l4 4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  cross: 'M6 6l12 12M18 6L6 18',
  down: 'M6 9.5l6 6 6-6',
  right: 'M9.5 6l6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  alert: 'M12 4l9 16H3zM12 10v4.5M12 17.2v.3',
  pencil: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3',
  phone: 'M8 3h8v18H8zM11 18h2',
  call: 'M6 4l3 .5 1 4-2 1.6c1 2.3 2.600 3.900 5 5l1.600-2 4 1L19.500 17c0 1.700-1.300 3-3 3C9.700 20 4 14.300 4 7.500 4 5.800 4.800 4 6 4z',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  out: 'M13 5h6v6M19 5l-8 8M10 6H5v13h13v-5',
  pin: 'M12 21c4.500-5 6.500-8.300 6.500-11a6.500 6.500 0 1 0-13 0c0 2.700 2 6 6.500 11zM12 12.300a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600z',
  target: 'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 2v4M12 18v4M2 12h4M18 12h4',
  person: 'M12 11.500a3.700 3.700 0 1 0 0-7.400 3.700 3.700 0 0 0 0 7.400zM4.500 20c.8-4 3.800-6 7.500-6s6.700 2 7.500 6',
  book: 'M4 5h7v14H4zM13 5h7v14h-7zM6.500 9h2M6.500 12h2M15.500 9h2M15.500 12h2',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5',
  back: 'M19 12H5M11 6l-6 6 6 6',
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
  help: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM9.6 9.7a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.5M12 16.6v.3',
  arrow: 'M5 12h14M13 6l6 6-6 6',
} as const
export type IconName = keyof typeof PATHS
export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
)
/** The app's mark: an open booklet with a tick. */
export const Mark = ({ size = 36 }: { size?: number }) => (
  <svg className="mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#0A1713" /><path d="M7 9.5h8v13H7zM17 9.5h8v13h-8z" fill="#fff" /><path d="M9.3 13.2h3.4M9.3 16h3.4M9.3 18.8h3.4" stroke="#0A1713" strokeWidth="1.3" /><path d="M18.9 16.4l2 2 3.2-4.3" fill="none" stroke="#29A37C" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
