/**
 * Last-resort mobile error screen. Depends on React only.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  failed: boolean;
}

/**
 * Catches a crash anywhere below it and shows a calm full-screen card instead of a blank page.
 *
 * @remarks Must be a class: React has no hook for render-error boundaries. The message avoids
 * technical words; "Start again" reloads the page, which also fetches a fresh app version
 * through the service worker. The error itself is logged to the console for debugging.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  /** Starts healthy. */
  override state: State = { failed: false };

  /**
   * Switches to the fallback screen.
   *
   * @returns The new state.
   */
  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  /**
   * Records the crash.
   *
   * @param error - What was thrown.
   * @param info - Where in the component tree it happened.
   */
  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Kapaat crashed', error, info.componentStack);
  }

  /**
   * Renders the app, or the fallback after a crash.
   *
   * @returns The children or the calm fallback card.
   */
  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="grid min-h-dvh place-items-center bg-canvas px-6 text-center text-ink">
        <section role="alert" className="max-w-sm">
          <p className="text-xs font-medium tracking-[0.2em] text-muted uppercase">Kapaat</p>
          <h1 className="mt-3 font-serif text-4xl font-medium tracking-wide">A thread came loose</h1>
          <p className="mt-4 text-sm text-muted">Nothing is lost. Your closet is safe. Please start again and we will pick up from the top.</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-8 min-h-12 rounded-full bg-ink px-8 text-sm font-medium tracking-wide text-canvas">
            Start again
          </button>
        </section>
      </main>
    );
  }
}
