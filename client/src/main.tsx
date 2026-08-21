import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { SessionProvider } from "@/lib/session";
import { TranslateBar } from "@/components/translate";
import { App } from "@/App";
import "@/styles/globals.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <TranslateBar />
        <App />
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
