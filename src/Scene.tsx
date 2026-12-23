import { useEffect, useState, type ReactNode } from 'react'
import { Petals } from './shared'

/* The garden at sunset. Each of them has a vine that grows with what they get done, and a flower
   for every thing. What they do together opens gold on top of the arch. */
export interface Growth {
  done: number
  all: number
}
interface Props {
  percent?: number
  word?: string // under the sun
  sprig?: Growth
  luna?: Growth
  both?: Growth
  pours?: number // goes up with every glass of water
  lines?: string[]
  children?: ReactNode // in place of the arch
}

const random = (
  (seed) => () =>
    (seed = (seed * 16807) % 2147483647) / 2147483647
)(11)
const stars = Array.from({ length: 150 }, () => ({
  x: random() * 100,
  y: random() ** 1.3 * 70,
  r: 0.5 + random() ** 3 * 1.5,
})).filter(({ x, y }) => !(y > 10 && x > 3 && x < 38))
const peaks = (() => {
  let d = 'M0 300V150'
  for (let x = 0; x <= 1100; x += 10) {
    const y = [
      [4, 62, 0.1],
      [7, 38, 0.4],
      [23, 10, 0],
      [61, 4, 0.3],
    ].reduce((sum, [waves, height, shift]) => {
      const t = (waves * x) / 1100 + shift
      return sum - height * (1 - Math.abs((t - Math.floor(t)) * 2 - 1))
    }, 150)
    d += `L${x} ${y.toFixed(1)}`
  }
  return d + 'V300Z'
})()
const motes = [
  [12, 60],
  [28, 74],
  [52, 66],
  [66, 40],
  [90, 58],
  [96, 30],
]

/* A vine winds up its own post, then follows the arch to the middle. "s" runs from 0 to 1. */
const [CX, TOP, R, UP] = [350, 190, 112, 262]
const LENGTH = UP + (R * Math.PI) / 2
function along(s: number, side: number): [number, number] {
  const d = s * LENGTH
  const w = Math.sin(d / 19) * 13 * Math.min(1, (LENGTH - d) / 40, d / 20)
  if (d < UP) return [CX + side * (w - R), TOP + UP - d]
  const a = (d - UP) / R
  return [CX - side * (R + w) * Math.cos(a), TOP - (R + w) * Math.sin(a)]
}
const vine = (side: number) =>
  'M' +
  Array.from({ length: 121 }, (_, i) =>
    along(i / 120, side)
      .map((n) => n.toFixed(1))
      .join(' '),
  ).join('L')
const arch = (r: number) => `M${CX - r} 458V${TOP}A${r} ${r} 0 0 1 ${CX + r} ${TOP}V458`
const slats = (() => {
  const list: string[] = []
  for (const s of [-1, 1])
    for (let y = TOP; y < 412; y += 37) {
      const [a, b] = [CX + s * (R - 21), CX + s * (R + 21)]
      list.push(`M${a} ${y}L${b} ${y + 37}M${b} ${y}L${a} ${y + 37}`)
    }
  const point = (r: number, degrees: number) => {
    const a = (degrees * Math.PI) / 180
    return `${(CX - r * Math.cos(a)).toFixed(1)} ${(TOP - r * Math.sin(a)).toFixed(1)}`
  }
  for (let a = 0; a < 180; a += 18)
    for (const [p, q] of [
      [a, a + 18],
      [a + 18, a],
    ])
      list.push(`M${point(R - 21, p)}L${point(R + 21, q)}`)
  return list.join('')
})()

function Flowers({
  of: { done, all },
  className,
  size,
  at,
}: {
  of: Growth
  className: string
  size: number
  at: (i: number) => [number, number]
}) {
  // Buds first, so that the flowers are seen to open.
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setOpen(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  return Array.from({ length: all }, (_, i) => {
    const [x, y] = at(i)
    return (
      <g
        key={i}
        className={'fl ' + (open && i < done ? 'done' : '')}
        transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${size})`}
      >
        <circle className="bud" r="4" />
        <g className="petals">
          {className === 'p-both' && <circle className="glow" r="26" />}
          <g className={className}>
            <Petals middle={className === 'p-both' ? '#d9762b' : '#ff9d5c'} />
          </g>
        </g>
      </g>
    )
  })
}
function Vine({ who, side, of }: { who: 'sprig' | 'luna'; side: number; of: Growth }) {
  const grown = of.all ? Math.max(0.1, 0.06 + (0.88 * of.done) / of.all) : 0.1
  return (
    <>
      <path
        className={'vine v-' + who}
        d={vine(side)}
        pathLength="1"
        strokeDasharray="1 1"
        style={{ strokeDashoffset: 1 - grown }}
      />
      {Array.from({ length: 22 }, (_, i) => {
        const s = (i + 1) / 23
        const [x, y] = along(s, side)
        const turn = (i % 2 ? -28 : 208) + ((i * 37) % 30)
        return (
          <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn})`}>
            <path
              className={`lf lf-${who} ${s > grown ? 'off' : ''}`}
              d="M0 0C5-8 16-8 21 0 16 7 5 7 0 0Z"
            />
          </g>
        )
      })}
      <g data-flowers={who}>
        <Flowers
          of={of}
          className={'p-' + who}
          size={1.05}
          at={(i) => along(0.06 + (0.88 * (i + 0.7)) / of.all, side)}
        />
      </g>
      <path className="pot" d={`M${CX - side * R - 25} 438h50l-6 30h-38Z`} />
      <path className="pot2" d={`M${CX - side * R - 29} 431h58v10h-58Z`} />
    </>
  )
}

export function Critter({ who, x, arm }: { who: 'sprig' | 'luna'; x: number; arm?: boolean }) {
  const sprig = who === 'sprig'
  const limb = <path className="limb" d="M10-20Q18-14 24-17" />
  return (
    <g transform={`translate(${x} 452) scale(${sprig ? 1.2 : -1.2} 1.2)`}>
      <g className={'critter ' + who}>
        <path className="limb" d="M-9-13V-3h4M8-13V-3h4" />
        <g className="breath" transform="translate(0 -11)">
          {sprig ? (
            <g className="sway">
              <path className="stem" d="M0-53q-2-9 2-15" />
              <path className="leaf" d="M2-67c2-10 14-13 20-8-3 9-13 13-20 8Z" />
              <path className="leaf" d="M1-65c-4-9-14-10-19-5 4 8 13 10 19 5Z" />
            </g>
          ) : (
            <>
              <g className="sway">
                <path className="skin" d="M-1-48C-14-58-20-82-12-87S4-66 6-51Z" />
                <path className="skin" d="M4-50C0-64 2-88 11-89S17-66 13-49Z" />
                <path className="inner" d="M7-58C6-70 8-82 11-82S13-68 11-57Z" />
              </g>
              <circle className="belly" cx="-22" cy="-7" r="7" />
            </>
          )}
          <path
            className="skin"
            d="M0-56C17-56 23-38 23-20 23-4 14 2 0 2S-23-4-23-20C-23-38-17-56 0-56Z"
          />
          <ellipse className="belly" cx="5" cy="-12" rx="13" ry="11" />
          {sprig ? (
            <>
              <path className="scarf" d="M-15-25q-12-1-19 6l5 1-2 6q9-2 18-8Z" />
              <path className="scarf" d="M-21-27q21 9 43 0l1 6q-22 9-45 0Z" />
            </>
          ) : (
            <path
              className="starry"
              d="m2-54 2.4 4 4.7.8-3.4 3.3.8 4.7L2-43.4l-4.5 2.2.9-4.7-3.4-3.3 4.7-.8Z"
            />
          )}
          <g className="eyes">
            <ellipse cx="4" cy="-36" rx="3.2" ry="4.2" />
            <ellipse cx="15.5" cy="-36" rx="3.2" ry="4.2" />
            <g fill="#fff">
              <circle cx="5.2" cy="-37.6" r="1.2" />
              <circle cx="16.7" cy="-37.6" r="1.2" />
            </g>
          </g>
          <path className="smile" d="M7-31q3 3.5 6 0" />
          <circle className="cheek" cx="-1" cy="-30" r="3" />
          <circle className="cheek" cx="19.5" cy="-30" r="2.6" />
          {arm ? <g className="arm">{limb}</g> : limb}
        </g>
      </g>
    </g>
  )
}

const none = { done: 0, all: 0 }
export default function Scene({
  percent = 0,
  word = percent + '% done',
  sprig = none,
  luna = none,
  both = none,
  pours = 0,
  lines = [],
  children,
}: Props) {
  const [said, setSaid] = useState(0)
  useEffect(() => setSaid(0), [lines[0]])
  return (
    <div className="scene">
      <div className="sky" />
      <svg className="stars" aria-hidden>
        {stars.map(({ x, y, r }, i) => (
          <circle
            key={i}
            cx={x + '%'}
            cy={y + '%'}
            r={r}
            className={i % 7 ? undefined : 'twinkle'}
          />
        ))}
      </svg>
      <i className="meteor" />
      <i className="meteor two" />
      <svg className="orb" viewBox="-75 -75 150 175" role="img" aria-label={word}>
        <circle className="halo" r="62" />
        <circle className="sunny" r="27" />
        <circle className="track" r="62" />
        <circle
          className="ring"
          r="62"
          pathLength="100"
          strokeDasharray="100 100"
          style={{ strokeDashoffset: 100 - percent }}
        />
        <text y="90">{word}</text>
      </svg>
      <svg className="peaks" aria-hidden>
        <pattern id="peaks" width="1100" height="300" patternUnits="userSpaceOnUse">
          <path d={peaks} />
        </pattern>
        <rect width="100%" height="100%" fill="url(#peaks)" />
      </svg>
      <svg className="giant" viewBox="0 0 300 150" aria-hidden>
        <g className="snore">
          <path className="hill" d="M0 150C30 60 80 14 146 14s122 50 154 136V260H0Z" />
          <path className="pine" d="M118 18l9-26 9 25 8-34 11 34 8-22 8 26Z" />
          <path className="doze" d="M92 66q13 10 26 0M172 66q13 10 26 0M134 92q11 7 22 0" />
          <path className="nose" d="M138 64q-10 18 7 18t7-18" />
        </g>
      </svg>
      <svg className="ground g2" viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden>
        <path d="M0 46C120 4 300 60 470 34S820 0 1000 40V120H0Z" />
      </svg>
      <svg className="ground g1" viewBox="0 0 1000 96" preserveAspectRatio="none" aria-hidden>
        <path d="M0 30C200 52 360 6 600 16S900 34 1000 14V96H0Z" />
      </svg>
      {motes.map(([left, top], i) => (
        <i
          key={i}
          className="mote"
          style={{ left: left + '%', top: top + '%', animationDelay: -i * 1.7 + 's' }}
        />
      ))}
      <div className="fade" />
      <div className="lane">
        <svg className="isle" viewBox="60 40 580 440" aria-hidden>
          {children ?? (
            <>
              <path className="slat" d={slats} />
              <path className="post" d={arch(R - 21) + arch(R + 21)} />
              <Critter who="sprig" x={314} arm />
              <Critter who="luna" x={388} />
              <g key={pours} className={'water ' + (pours ? 'pour' : '')}>
                <g className="arm">
                  <path className="can" d="M546 420h34l4 34h-42Z" />
                  <path className="canl" d="M545 440L520 416M580 424q22 2 6 24" />
                  <path className="can" d="M510 412l12-9 5 8-12 9Z" />
                </g>
                <g className="drops">
                  <circle cx="512" cy="424" r="3" />
                  <circle cx="504" cy="430" r="3" />
                  <circle cx="516" cy="434" r="2.5" />
                </g>
              </g>
              <Vine who="sprig" side={1} of={sprig} />
              <Vine who="luna" side={-1} of={luna} />
              <g data-flowers="both">
                <Flowers
                  of={both}
                  className="p-both"
                  size={1.5}
                  at={(i) => {
                    const a = ((90 + (i - (both.all - 1) / 2) * 17) * Math.PI) / 180
                    return [CX - (R + 20) * Math.cos(a), TOP - (R + 20) * Math.sin(a)]
                  }}
                />
              </g>
            </>
          )}
        </svg>
        {lines.length > 0 && (
          <button className="tale" aria-label="Hear more" onClick={() => setSaid(said + 1)}>
            <span>{lines[said % lines.length]}</span>
          </button>
        )}
      </div>
    </div>
  )
}
