import { Component, type ReactNode } from 'react'

/** Shown instead of a blank page if the app breaks. Scores already saved are not touched. */
export class Crash extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  render() {
    if (!this.state.broken) return this.props.children
    return (
      <main className="crash">
        <h1>Vgrade stopped working</h1>
        <p>Your saved scores are safe. Reload the page to carry on.</p>
        <button type="button" className="solid" onClick={() => location.reload()}>Reload</button>
      </main>
    )
  }
}
