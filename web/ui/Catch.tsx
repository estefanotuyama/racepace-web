import { Component, type ReactNode } from 'react'

type Props = { children: ReactNode; instead: (error: Error) => ReactNode }

/** Draws something else when what is inside it fails. */
export class Catch extends Component<Props, { error: Error | null }> {
  override state = { error: null as Error | null }
  static getDerivedStateFromError = (error: Error) => ({ error })
  override render() {
    const { error } = this.state
    return error ? this.props.instead(error) : this.props.children
  }
}
