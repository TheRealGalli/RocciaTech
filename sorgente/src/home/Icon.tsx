const paths = {
  out: 'M6 18 18 6 M6 6h12v12',
  down: 'M12 3v18m-7-7 7 7 7-7',
  up: 'M12 21V3m-7 7 7-7 7 7',
  right: 'M3 12h18m-7-7 7 7-7 7',
  next: 'm9 5 7 7-7 7',
  prev: 'm15 5-7 7 7 7',
  copy: 'M9 9h12v12H9zM15 5V3H3v12h2',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  check: 'm4 12 5 5L20 6',
  menu: 'M2 8h20M2 16h20',
  close: 'M5 5l14 14M5 19 19 5',
  github:
    'M12 .7a11.5 11.5 0 0 0-3.63 22.42c.58.1.78-.25.78-.56v-2.2c-3.2.7-3.88-1.36-3.88-1.36-.52-1.34-1.28-1.7-1.28-1.7-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.97.1-.75.4-1.26.73-1.55-2.56-.29-5.24-1.28-5.24-5.7 0-1.25.44-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.16 1.18a11 11 0 0 1 5.76 0c2.19-1.49 3.16-1.18 3.16-1.18.63 1.58.23 2.75.11 3.04.74.8 1.19 1.83 1.19 3.08 0 4.43-2.7 5.4-5.27 5.69.42.36.79 1.06.79 2.14v3.22c0 .31.2.67.79.56A11.5 11.5 0 0 0 12 .7Z',
  play: 'M6 4Q6 2 8 3L21 11Q22.5 12 21 13L8 21Q6 22 6 20Z',
  pause: 'M5 4h5v16H5zM14 4h5v16h-5z',
}
export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  const full = name === 'github' || name === 'play' || name === 'pause'
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={full ? 'currentColor' : 'none'}
      stroke={full ? 'none' : 'currentColor'}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}
