import { Component, lazy, Suspense } from "react";

// Keep the integer runtime in a separate chunk. An out-of-date WebView must
// still be able to open the rest of the app, including offline notes.
const Calculator = lazy(() => import("./V14Panel"));

export default class V14Tool extends Component {
  state = { unavailable: false };

  static getDerivedStateFromError() {
    return { unavailable: true };
  }

  render() {
    if (typeof BigInt !== "function" || typeof BigInt.asIntN !== "function") {
      return <p role="status">The V14 calculator needs BigInt. Update your browser or device WebView to open it.</p>;
    }
    if (this.state.unavailable) {
      return <p role="status">The local V14 calculator could not load. Reopen the app to try again. Other tools remain available.</p>;
    }
    return <Suspense fallback={<p role="status">Loading V14 calculator…</p>}>
      <Calculator />
    </Suspense>;
  }
}
