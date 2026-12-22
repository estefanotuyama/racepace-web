import type { RaceSession } from '@racepace/core/session'
import { useWidth } from '../ui'
import { GapChart } from './GapChart'
import { lapScale } from './scale'

type Props = {
  session: RaceSession
  pair: readonly [string, string]
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
  atLap: number
}

const HEIGHT = 230

/** The gap chart to look at, without anything to press. */
export function GapPicture({ session, pair, colourOf, nameOf, atLap }: Props) {
  const [box, width] = useWidth<HTMLDivElement>()
  const isSmall = width < 500
  const scale = lapScale(width, session.lapsPlanned, isSmall)
  const x = scale.x(atLap)
  return (
    <div className="chart gap-picture" ref={box}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Gap between ${nameOf(pair[0])} and ${nameOf(pair[1])}`}
        >
          <GapChart
            {...{ session, pair, scale, isSmall, colourOf, nameOf }}
            others={[]}
            laps={null}
            height={HEIGHT}
          />
          <g className="round-mark" transform={`translate(${x}, 0)`}>
            <line x1="0" x2="0" y1="18" y2={HEIGHT - 20} />
            <rect x="-27" y="0" width="54" height="19" rx="3" />
            <text x="0" y="14">
              Lap {atLap}
            </text>
          </g>
        </svg>
      )}
    </div>
  )
}
