import { createRoot } from "react-dom/client";
import { applyLocale } from "./i18n";
import Play from "./play/Play";

applyLocale();

if (location.pathname === "/labs/room" || location.pathname === "/labs/travel") {
  history.replaceState(history.state, "", "/labs/");
}

createRoot(document.getElementById("root")!).render(<Play />);
