"use client"

import { useRef, type ReactNode } from "react"
import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { SplitText } from "gsap/SplitText"
import { useGSAP } from "@gsap/react"

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP)

/**
 * Hero entrance: the headline rises word by word out of a mask, the
 * underline draws itself, copy and CTAs follow, the product card settles in,
 * then drifts with scroll. Reduced-motion users get the final state at once.
 */
export function HeroMotion({ children, className }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const el = root.current
      if (!el) return
      const title = el.querySelector<HTMLElement>("[data-hero-title]")
      const mm = gsap.matchMedia()

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const split = title ? SplitText.create(title, { type: "words", mask: "words" }) : null
        if (title) gsap.set(title, { visibility: "visible" })
        const tl = gsap.timeline({ defaults: { ease: "expo.out" } })
        if (split) tl.from(split.words, { yPercent: 115, duration: 1.15, stagger: 0.05 })
        tl.fromTo(
          "[data-hero-underline] path",
          { strokeDashoffset: 1 },
          { strokeDashoffset: 0, duration: 0.9, ease: "power2.inOut" },
          "-=0.55",
        )
          .from("[data-hero-fade]", { y: 18, autoAlpha: 0, duration: 0.9, stagger: 0.08 }, "-=0.9")
          .from("[data-hero-visual]", { y: 48, autoAlpha: 0, rotate: 1.5, duration: 1.3 }, "-=1.0")
          .from(
            "[data-float-in]",
            { y: 16, scale: 0.94, autoAlpha: 0, duration: 0.9, stagger: 0.18, ease: "back.out(1.6)" },
            "-=0.7",
          )

        // Notes drift gently, out of phase, so the scene never sits dead still.
        gsap.utils.toArray<HTMLElement>("[data-float]").forEach((node, i) => {
          gsap.to(node, { y: i % 2 ? 7 : -7, duration: 3.2 + i * 0.6, ease: "sine.inOut", yoyo: true, repeat: -1 })
        })

        gsap.to("[data-hero-visual]", {
          yPercent: -6,
          ease: "none",
          scrollTrigger: { trigger: el, start: "top top", end: "bottom top", scrub: 0.6 },
        })
        return () => split?.revert()
      })

      mm.add("(prefers-reduced-motion: reduce)", () => {
        if (title) gsap.set(title, { visibility: "visible" })
        gsap.set("[data-hero-underline] path", { strokeDashoffset: 0 })
      })
    },
    { scope: root },
  )

  return (
    <div ref={root} className={className}>
      {children}
    </div>
  )
}

/**
 * Scroll reveals for any section: children marked [data-rise] fade up in
 * batches as they enter; [data-count] numbers count up once.
 */
export function SectionMotion({ children, className }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const items = gsap.utils.toArray<HTMLElement>("[data-rise]")
        gsap.set(items, { y: 28, autoAlpha: 0 })
        ScrollTrigger.batch(items, {
          start: "top 88%",
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, { y: 0, autoAlpha: 1, duration: 0.9, ease: "expo.out", stagger: 0.07, overwrite: true }),
        })
        gsap.utils.toArray<HTMLElement>("[data-count]").forEach((node) => {
          const target = Number(node.dataset.count || 0)
          const obj = { v: 0 }
          gsap.to(obj, {
            v: target,
            duration: 1.4,
            ease: "power3.out",
            scrollTrigger: { trigger: node, start: "top 90%", once: true },
            onUpdate: () => {
              node.textContent = Math.round(obj.v).toLocaleString("en-US")
            },
          })
        })
      })
    },
    { scope: root },
  )

  return (
    <div ref={root} className={className}>
      {children}
    </div>
  )
}

/**
 * How-it-works rail: as each step crosses the middle of the screen it becomes
 * the active one and the progress line grows to it.
 */
export function StepsMotion({ children, className }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const el = root.current
      if (!el) return
      const steps = gsap.utils.toArray<HTMLElement>("[data-step]")
      const bar = el.querySelector<HTMLElement>("[data-step-bar]")
      const mm = gsap.matchMedia()
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        el.classList.add("steps-ready")
        if (bar) {
          gsap.fromTo(
            bar,
            { scaleY: 0 },
            {
              scaleY: 1,
              ease: "none",
              scrollTrigger: { trigger: el, start: "top 60%", end: "bottom 60%", scrub: 0.5 },
            },
          )
        }
        steps.forEach((step) => {
          ScrollTrigger.create({
            trigger: step,
            start: "top 62%",
            end: "bottom 62%",
            toggleClass: { targets: step, className: "is-active" },
          })
        })
        return () => el.classList.remove("steps-ready")
      })
      mm.add("(prefers-reduced-motion: reduce)", () => {
        if (bar) gsap.set(bar, { scaleY: 1 })
        steps.forEach((s) => s.classList.add("is-active"))
      })
    },
    { scope: root },
  )

  return (
    <div ref={root} className={className}>
      {children}
    </div>
  )
}
