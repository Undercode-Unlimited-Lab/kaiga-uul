import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Providers } from "./components/providers";
import { TaigaApp } from "./components/taiga/taiga-app";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Providers>
      <TaigaApp />
    </Providers>
  </StrictMode>
);
