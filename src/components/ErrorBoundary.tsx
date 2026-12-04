import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TriangleAlert } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  /** When this changes, a caught error is cleared (for example the route). */
  resetKey?: unknown;
};

type State = { error: Error | null; resetKey: unknown };

/**
 * Catches a render or effect crash below it and shows a message instead of
 * a blank page. Without one, React unmounts the whole app on any error.
 * Works outside the router (it uses the hash directly, not router hooks), so
 * it can wrap the whole app as well as the routes.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return {
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }

  static getDerivedStateFromProps(props: Props, state: State) {
    return Object.is(props.resetKey, state.resetKey)
      ? null
      : { error: null, resetKey: props.resetKey };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("Budgie crashed while showing this page", error, info);
  }

  private goHome = () => {
    this.setState({ error: null });
    window.location.hash = "#/";
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <main className="grid min-h-svh place-items-center p-6">
        <Alert variant="destructive" className="max-w-md" role="alert">
          <TriangleAlert />
          <AlertTitle>Something went wrong</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>
              Budgie could not show this page. Your data has not been changed.
            </p>
            <p className="break-words font-mono text-xs">{error.message}</p>
            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <Button className="min-h-11 md:min-h-0" onClick={this.goHome}>
                Go to Dashboard
              </Button>
              <Button
                variant="outline"
                className="min-h-11 md:min-h-0"
                onClick={() => window.location.reload()}
              >
                Reload
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </main>
    );
  }
}
