import { Loading } from '../ui'
import { useNewFrame } from './frame'

/** The empty page, in the shape it will have, while the first files arrive. */
export function Opening() {
  const { isEngineerOpen, part } = useNewFrame()
  return (
    <div className="page" data-part={part} data-engineer={isEngineerOpen ? 'open' : 'closed'}>
      <header>
        <span className="brand">RacePace</span>
      </header>
      <div className="status" />
      <main>
        <div className="standings" />
        <div className="stage">
          <Loading what="Opening RacePace" />
        </div>
        <div className="engineer" />
        <div className="timeline timeline-empty" />
      </main>
    </div>
  )
}
