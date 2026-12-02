import ReactDOM from "react-dom/client";
import App from "@/App";
import "@/index.css";
import { initDisplay } from "@/lib/display";

initDisplay(); // theme + text size, applied before first paint
ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
