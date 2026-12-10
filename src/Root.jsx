import App from "./App"
import PrivacyPage from "./components/PrivacyPage"
import { usePath } from "./lib/router"

export default function Root() {
  const path = usePath()
  if (path === "/privacy") {
    return <PrivacyPage />
  }
  return <App />
}
