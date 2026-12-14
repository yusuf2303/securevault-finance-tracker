// A tiny path router (no dependency): /privacy is a public page, everything
// else is the app. vercel.json rewrites all paths to index.html.
import { useEffect, useState } from "react"

export function navigate(path) {
  if (window.location.pathname + window.location.search !== path) {
    window.history.pushState({}, "", path)
    window.dispatchEvent(new PopStateEvent("popstate"))
  }
  window.scrollTo(0, 0)
}

export function usePath() {
  const [path, setPath] = useState(window.location.pathname)
  useEffect(() => {
    const onChange = () => setPath(window.location.pathname)
    window.addEventListener("popstate", onChange)
    return () => window.removeEventListener("popstate", onChange)
  }, [])
  return path
}

// Plain links that use the router instead of a full page load
export function onLinkClick(event, path) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
    return
  }
  event.preventDefault()
  navigate(path)
}
