import type { ReactNode } from 'react'

/* Our own trees. Each stands on 0,0 and is about 110 high when it is fully grown. */
const Trunk = ({ color = '#7d5a48', d = 'M-7 0Q-3-22-5-50H5Q3-22 7 0Z' }) => (
  <path fill={color} d={d} />
)
const Crown = ({ of }: { of: [string, number, number, number][] }) =>
  of.map(([fill, cx, cy, r], i) => <circle key={i} fill={fill} cx={cx} cy={cy} r={r} />)

export const TREES: Record<string, { name: string; draw: ReactNode }> = {
  oak: {
    name: 'Oak',
    draw: (
      <>
        <Trunk />
        <Crown
          of={[
            ['#3f8f5c', -21, -56, 21],
            ['#3f8f5c', 21, -56, 21],
            ['#4aa66f', 0, -76, 28],
            ['#4aa66f', 0, -52, 21],
            ['#66c069', -9, -84, 13],
            ['#66c069', 17, -64, 8],
          ]}
        />
      </>
    ),
  },
  pine: {
    name: 'Pine',
    draw: (
      <>
        <Trunk d="M-5 0V-24H5V0Z" />
        <path fill="#2a6e58" d="M-35-14Q0-24 35-14L0-62Z" />
        <path fill="#338467" d="M-28-41Q0-50 28-41L0-86Z" />
        <path fill="#46a27c" d="M-20-67Q0-75 20-67L0-111Z" />
      </>
    ),
  },
  cherry: {
    name: 'Cherry',
    draw: (
      <>
        <Trunk d="M-6 0Q-2-20-4-34L-20-54l4-3L0-42 15-58l4 4L5-34Q3-20 7 0Z" />
        <Crown
          of={[
            ['#e88fb0', -24, -62, 20],
            ['#e88fb0', 24, -62, 20],
            ['#f3a9c4', 0, -80, 26],
            ['#f3a9c4', 0, -60, 18],
            ['#ffd3e1', -10, -88, 9],
            ['#ffd3e1', 24, -68, 7],
            ['#ffd3e1', -26, -58, 6],
            ['#fff3df', 9, -72, 4],
          ]}
        />
      </>
    ),
  },
  maple: {
    name: 'Maple',
    draw: (
      <>
        <Trunk />
        <Crown
          of={[
            ['#cf5f3d', 0, -62, 16],
            ['#cf5f3d', -22, -54, 19],
            ['#cf5f3d', 22, -54, 19],
            ['#ef8a4c', -11, -76, 22],
            ['#ef8a4c', 13, -74, 21],
            ['#ff9d5c', 0, -92, 16],
            ['#ffc27a', -15, -82, 8],
            ['#ffc27a', 12, -62, 6],
          ]}
        />
      </>
    ),
  },
  birch: {
    name: 'Birch',
    draw: (
      <>
        <Trunk color="#f4ead6" d="M-5 0L-3-80H3L5 0Z" />
        <path stroke="#7d5a48" strokeWidth="2.5" d="M-4-12H0M1-24H4M-4-36H-1" />
        <ellipse fill="#c9b84a" cy="-74" rx="24" ry="35" />
        <ellipse fill="#e3d267" cx="-6" cy="-84" rx="13" ry="20" />
      </>
    ),
  },
  willow: {
    name: 'Willow',
    draw: (
      <>
        <Trunk d="M-8 0Q-2-24-6-62H6Q2-24 8 0Z" />
        <path fill="#5f9f97" d="M-38-56C-38-94-18-106 0-106S38-94 38-56Q0-72-38-56Z" />
        <path
          fill="none"
          stroke="#7fd6ae"
          strokeWidth="7"
          strokeLinecap="round"
          d="M-34-60V-24M-21-68V-34M-8-70V-44M8-70V-40M21-68V-30M34-60V-22"
        />
        <ellipse fill="#7fc9ae" cx="-9" cy="-90" rx="15" ry="8" />
      </>
    ),
  },
}
export const treeOf = (kind: string) => TREES[kind] ?? TREES.oak

/* From a seed, through a sprout, to the whole tree. "grown" runs from 0 to 1. */
export function Growing({ kind, grown }: { kind: string; grown: number }) {
  const shadow = <ellipse className="shade" rx={8 + 30 * grown} ry={2 + 3 * grown} />
  if (grown < 0.12)
    return (
      <>
        {shadow}
        <path fill="#8a6450" d="M-15 0Q0-11 15 0Z" />
        {grown > 0 && (
          <g className="sway" transform={`translate(0 -4) scale(${0.3 + grown * 5})`}>
            <path fill="none" stroke="#3f9c69" strokeWidth="3" d="M0 0V-14" />
            <path fill="#66c069" d="M0-13C-3-22-13-23-18-18c4 8 12 10 18 5Z" />
            <path fill="#4aa66f" d="M0-13C3-23 13-24 19-19c-4 8-13 10-19 6Z" />
          </g>
        )}
      </>
    )
  return (
    <>
      {shadow}
      <g className="grow" style={{ transform: `scale(${0.22 + 0.78 * grown})` }}>
        <g className="sway">{treeOf(kind).draw}</g>
      </g>
    </>
  )
}
export const TreePicture = ({ kind, title }: { kind: string; title?: string }) => (
  <svg className="tree" viewBox="-42 -114 84 120" aria-hidden>
    {title && <title>{title}</title>}
    <ellipse className="shade" rx="30" ry="5" />
    {treeOf(kind).draw}
  </svg>
)
