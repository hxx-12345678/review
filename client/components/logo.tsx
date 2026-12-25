import { cn } from "@/lib/utils"

export function Logo({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <img
        src="/logo-mark.png"
        alt="BEYONDVYU logo"
        width={32}
        height={32}
        className="size-8 rounded-[9px] shadow-xs"
      />
      <span
        className={cn(
          "flex items-baseline font-heading text-[1.0625rem] font-bold tracking-[-0.02em]",
          dark ? "text-white" : "text-foreground",
        )}
      >
        <span>BEYOND</span>
        <span className={dark ? "text-mint" : "text-primary"}>VYU</span>
      </span>
    </div>
  )
}
