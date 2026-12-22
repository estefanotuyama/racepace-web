/** What the engineer looked up. While it works they are read one by one, and later they fold away. */
export function Steps({ steps, isWorking }: { steps: readonly string[]; isWorking: boolean }) {
  if (isWorking) {
    return <StepList steps={steps.length ? steps : ['Reading your question']} isWorking />
  }
  if (steps.length === 0) return null
  if (steps.length === 1) return <StepList steps={steps} />
  return (
    <details className="steps-folded">
      <summary>Worked through {steps.length} steps</summary>
      <StepList steps={steps} />
    </details>
  )
}

function StepList({ steps, isWorking = false }: { steps: readonly string[]; isWorking?: boolean }) {
  return (
    <ol className="steps">
      {steps.map((step, i) => {
        // The newest one lasts until the next, because its result still has to be read.
        const isNow = isWorking && i === steps.length - 1
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: steps are only ever added at the end
          <li key={i} data-now={isNow}>
            {isNow ? <span className="pulse" /> : <Tick />}
            <span>{step}</span>
          </li>
        )
      })}
    </ol>
  )
}

function Tick() {
  return (
    <svg width="10" height="8" viewBox="0 0 10 8" role="img" aria-label="Done">
      <path d="M1 4l3 3 5-6" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}
