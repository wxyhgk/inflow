// base.css 要排在各视图的样式之前。
import "./styles/base.css";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "./themes/index.jsx";
import App from "./App.jsx";
import { FEATURES } from "./features.js";
import { AppProvider } from "./lib/app.jsx";
import { keepFresh } from "./lib/fresh.js";
import { FeaturesProvider } from "./lib/parts.jsx";

const arriving = FEATURES.find(({ arrive }) => arrive?.test(window.location))?.arrive;

function Root() {
  const [first, setFirst] = useState(Boolean(arriving));
  if (first) return <arriving.view onDone={() => setFirst(false)} />;
  return (
    <AppProvider>
      <App />
    </AppProvider>
  );
}

keepFresh();

createRoot(document.getElementById("root")).render(
  <ThemeProvider>
    <FeaturesProvider value={FEATURES}>
      <Root />
    </FeaturesProvider>
  </ThemeProvider>,
);
