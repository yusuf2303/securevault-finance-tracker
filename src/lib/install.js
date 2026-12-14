// Remembers the browser's "install this app" offer, which fires once on page
// load, so the More tab can show an Install button later.
let deferredPrompt = null
const listeners = new Set()

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault()
    deferredPrompt = event
    listeners.forEach((listener) => listener())
  })
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null
    listeners.forEach((listener) => listener())
  })
}

export function canPromptInstall() {
  return deferredPrompt !== null
}

export async function promptInstall() {
  if (!deferredPrompt) {
    return false
  }
  const event = deferredPrompt
  deferredPrompt = null
  event.prompt()
  const { outcome } = await event.userChoice
  listeners.forEach((listener) => listener())
  return outcome === "accepted"
}

export function onInstallChange(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function isStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true
  )
}

export function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
}
