import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import { ProjectTeamPreview } from "./ProjectTeamPreview.jsx";
import { M17M18PreviewHost } from "./M17M18PreviewHost.jsx";
import "./styles.css";
import "./reference.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {["m17","m18"].includes(new URLSearchParams(location.search).get("preview")) ? (new URLSearchParams(location.search).has("legacy") ? <M17M18PreviewHost initial={new URLSearchParams(location.search).get("preview")} /> : <ProjectTeamPreview initial={new URLSearchParams(location.search).get("preview")} />) : <App />}
  </React.StrictMode>,
);
