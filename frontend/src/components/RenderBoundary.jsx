import { Component } from 'react';
export class RenderBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="main">
        <section className="card padded" role="alert">
          <h1>Unable to display this page</h1>
          <p>Return to the workspace to load a fresh view.</p>
          <a href="/">Return to overview</a>
        </section>
      </main>
    ) : (
      this.props.children
    );
  }
}
