"use client"

export function CookiePrefsButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new CustomEvent("beyondvyu:open-cookie-preferences"))}
    >
      Cookie preferences
    </button>
  )
}
