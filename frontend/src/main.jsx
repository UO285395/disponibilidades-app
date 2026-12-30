import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import './global.css';
import { theme } from "./theme.js";

// Tras un despliegue los archivos antiguos dejan de existir: recargar para pasar a la versión nueva
window.addEventListener("vite:preloadError", () => {
  const last = Number(sessionStorage.getItem("recarga-version") || 0);
  if (Date.now() - last < 60000) return;
  sessionStorage.setItem("recarga-version", String(Date.now()));
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
    <MantineProvider theme={theme} defaultColorScheme="light">
      <Notifications position="top-center" />
      <App />
    </MantineProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
