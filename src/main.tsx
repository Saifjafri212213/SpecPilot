import { createRoot } from "react-dom/client";
import Workspace from "../components/workspace";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing React root element.");
createRoot(root).render(<Workspace />);
