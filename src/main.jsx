import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@fontsource-variable/plus-jakarta-sans"
import "@fontsource/baloo-2/latin-700.css"
import "@fontsource/baloo-2/latin-800.css"
import "./index.css"
import Root from "./Root.jsx"
import "./lib/install"

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Root />
  </StrictMode>
)
