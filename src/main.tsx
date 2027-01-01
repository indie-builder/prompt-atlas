import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "sonner/dist/styles.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shared.css";
import "./styles/shell.css";
import "./styles/filters.css";
import "./styles/cards.css";
import "./styles/reader.css";
import "./styles/palette.css";
import "./styles/colophon.css";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { dataset } from "./lib/dataset";
import { printConsoleEasterEgg } from "./lib/easterEggs";

printConsoleEasterEgg(dataset.counts.total);

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}
