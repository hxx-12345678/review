"use client"

import { useRef, useState } from "react"
import { Star } from "lucide-react"
import { cn } from "@/lib/utils"

const STARS = [1, 2, 3, 4, 5]

interface StarRatingProps {
  value: number
  onChange?: (value: number) => void
  size?: number
  className?: string
  readOnly?: boolean
}

/**
 * Accessible 1–5 star control. Implements the WAI-ARIA radio group pattern:
 * one tab stop (the selected star, or the first star when nothing is selected),
 * Arrow keys move and select, Home/End jump to the first/last star.
 */
export function StarRating({ value, onChange, size = 24, className, readOnly }: StarRatingProps) {
  const interactive = !readOnly && typeof onChange === "function"
  const refs = useRef<Array<HTMLButtonElement | null>>([])

  function select(next: number) {
    const clamped = Math.min(5, Math.max(1, next))
    onChange?.(clamped)
    refs.current[clamped - 1]?.focus()
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, star: number) {
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        event.preventDefault()
        select(star + 1)
        break
      case "ArrowLeft":
      case "ArrowDown":
        event.preventDefault()
        select(star - 1)
        break
      case "Home":
        event.preventDefault()
        select(1)
        break
      case "End":
        event.preventDefault()
        select(5)
        break
    }
  }

  const tabStop = value >= 1 && value <= 5 ? value : 1

  return (
    <div
      className={cn("flex items-center gap-1", className)}
      role={interactive ? "radiogroup" : undefined}
      aria-label={interactive ? "Rating" : undefined}
    >
      {STARS.map((star) => {
        const filled = star <= value
        const StarEl = (
          <Star
            style={{ width: size, height: size }}
            className={cn(
              "transition-colors",
              filled ? "fill-accent text-accent" : "fill-transparent text-muted-foreground/40",
            )}
            strokeWidth={1.5}
            aria-hidden="true"
          />
        )
        if (!interactive) {
          return <span key={star}>{StarEl}</span>
        }
        return (
          <button
            key={star}
            ref={(el) => {
              refs.current[star - 1] = el
            }}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} star${star > 1 ? "s" : ""}`}
            tabIndex={value === star || (value < 1 && star === tabStop) ? 0 : -1}
            onClick={() => onChange?.(star)}
            onKeyDown={(event) => handleKeyDown(event, star)}
            className="rounded-full p-0.5 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {StarEl}
          </button>
        )
      })}
    </div>
  )
}

// Large, interactive star input with hover feedback for the public feedback flow.
export function StarRatingInput({ onRate }: { onRate: (value: number) => void }) {
  const [hover, setHover] = useState(0)
  const [selected, setSelected] = useState(0)
  const refs = useRef<Array<HTMLButtonElement | null>>([])

  function choose(star: number) {
    const clamped = Math.min(5, Math.max(1, star))
    setSelected(clamped)
    refs.current[clamped - 1]?.focus()
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, star: number) {
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        event.preventDefault()
        choose(star + 1)
        break
      case "ArrowLeft":
      case "ArrowDown":
        event.preventDefault()
        choose(star - 1)
        break
      case "Home":
        event.preventDefault()
        choose(1)
        break
      case "End":
        event.preventDefault()
        choose(5)
        break
      case "Enter":
      case " ":
        event.preventDefault()
        onRate(star)
        break
    }
  }

  const activeUpTo = hover || selected

  return (
    <div className="flex items-center gap-2" role="radiogroup" aria-label="Rate your visit">
      {STARS.map((star) => {
        const active = star <= activeUpTo
        return (
          <button
            key={star}
            ref={(el) => {
              refs.current[star - 1] = el
            }}
            type="button"
            role="radio"
            aria-checked={selected === star}
            aria-label={`${star} star${star > 1 ? "s" : ""}`}
            tabIndex={selected === star || (selected === 0 && star === 1) ? 0 : -1}
            onMouseEnter={() => setHover(star)}
            onMouseLeave={() => setHover(0)}
            onFocus={() => setHover(star)}
            onBlur={() => setHover(0)}
            onClick={() => onRate(star)}
            onKeyDown={(event) => handleKeyDown(event, star)}
            className="rounded-full p-1 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Star
              className={cn(
                "size-10 transition-colors",
                active ? "fill-accent text-accent" : "fill-transparent text-muted-foreground/40",
              )}
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </button>
        )
      })}
    </div>
  )
}
