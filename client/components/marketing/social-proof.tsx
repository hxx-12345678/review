const VERTICALS = [
  { name: "Restaurants and cafes", detail: "QR on the table or check presenter" },
  { name: "Dental and clinics", detail: "Text after the appointment" },
  { name: "Salons and spas", detail: "QR at the chair or front desk" },
  { name: "Gyms and studios", detail: "Prompt at check-in" },
  { name: "Hotels and B&Bs", detail: "QR at checkout" },
  { name: "Auto repair", detail: "Text when the car is ready" },
  { name: "Retail", detail: "QR at the counter" },
  { name: "Home services", detail: "Link when the job is done" },
]

/** Quiet strip under the hero: who it's for, said plainly. */
export function SocialProof() {
  return (
    <section aria-label="Who BeyondVyu is for" className="border-b border-border bg-background">
      <div className="mx-auto grid w-full max-w-7xl gap-6 px-5 py-10 sm:px-6 lg:grid-cols-[16rem_1fr] lg:items-center lg:gap-12">
        <p className="text-[0.9375rem] leading-snug text-muted-foreground">
          <span className="font-semibold text-foreground">Built for restaurants first.</span> The same loop works for
          any place people walk into.
        </p>
        <ul className="-mx-5 flex snap-x gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
          {VERTICALS.map((v) => (
            <li
              key={v.name}
              title={v.detail}
              className="shrink-0 snap-start rounded-full bg-card px-4 py-2 text-sm ring-1 ring-border transition-colors duration-200 hover:ring-foreground/25"
            >
              <span className="font-medium text-foreground">{v.name}</span>
              <span className="hidden text-muted-foreground xl:inline"> · {v.detail}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
