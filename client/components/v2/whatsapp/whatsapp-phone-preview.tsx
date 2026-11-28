"use client"

import { CheckCheck, Download, FileText, Image as ImageIcon, MoreVertical, Phone, Video } from "lucide-react"

interface Props {
  businessName: string
  headerText?: string | null
  bodyText: string
  footerText?: string | null
  variables?: string[]
  buttonText?: string | null
  buttonUrl?: string | null
  headerType?: "TEXT" | "IMAGE" | "DOCUMENT"
  headerMediaUrl?: string | null
  headerDocumentFilename?: string | null
  buttons?: Array<{ text: string; icon?: string; url?: string }>
}

export function WhatsAppPhonePreview({
  businessName,
  headerText,
  bodyText,
  footerText,
  variables = [],
  buttonText,
  buttonUrl,
  headerType = "TEXT",
  headerMediaUrl,
  headerDocumentFilename,
  buttons,
}: Props) {
  // Render body text replacing {{1}}, {{2}} with corresponding variable or placeholder
  const renderedBody = (bodyText || "").replace(/\{\{(\d+)\}\}/g, (match, indexStr) => {
    const idx = parseInt(indexStr, 10) - 1
    const val = variables[idx]
    return val && val.trim() ? val : `[${match}]`
  })

  // Format current time for preview (e.g., 10:45 AM)
  const timeString = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })

  // Determine effective header type
  const isDocument =
    headerType === "DOCUMENT" ||
    (headerText && /document|pdf|invoice|prescription|report|receipt/i.test(headerText))
  const isImage =
    headerType === "IMAGE" ||
    (headerText && /image|photo|banner|diwali|festival|offer/i.test(headerText) && !headerText.includes("🪔") && !headerText.includes("🎊"))

  const effectiveDocName =
    headerDocumentFilename ||
    (headerText && !headerText.startsWith("[") ? `${headerText.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf` : "Document.pdf")

  return (
    <div className="w-full max-w-[340px] mx-auto rounded-[38px] border-[6px] border-slate-800 bg-slate-900 shadow-2xl overflow-hidden text-slate-800">
      {/* Phone Notch / Speaker */}
      <div className="bg-slate-800 pt-2 pb-1 flex justify-center items-center">
        <div className="w-20 h-3.5 bg-black rounded-full flex items-center justify-end px-2">
          <div className="size-2 rounded-full bg-slate-800" />
        </div>
      </div>

      {/* WhatsApp Header */}
      <div className="bg-[#075E54] text-white px-3 py-2.5 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <div className="size-8 rounded-full bg-white/20 flex items-center justify-center font-bold text-xs shrink-0 text-white border border-white/30">
            {businessName.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <p className="text-xs font-semibold truncate leading-tight text-white">{businessName}</p>
              <span className="inline-flex size-3 items-center justify-center rounded-full bg-emerald-400 text-[8px] font-bold text-slate-900 shrink-0">
                ✓
              </span>
            </div>
            <p className="text-[10px] text-emerald-200/90 leading-tight">Official Business Account</p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-white/90 shrink-0 ml-2">
          <Video className="size-3.5" />
          <Phone className="size-3.5" />
          <MoreVertical className="size-3.5" />
        </div>
      </div>

      {/* WhatsApp Chat Area */}
      <div
        className="p-3 min-h-[380px] flex flex-col justify-end bg-[#EFEAE2] dark:bg-[#0B141A] relative"
        style={{
          backgroundImage: "radial-gradient(#00000008 1px, transparent 1px)",
          backgroundSize: "12px 12px",
        }}
      >
        {/* Date pill */}
        <div className="self-center mb-3">
          <span className="bg-white/80 dark:bg-slate-800/80 text-[10px] text-slate-600 dark:text-slate-300 px-2.5 py-0.5 rounded-full shadow-xs uppercase font-medium tracking-wide">
            Today
          </span>
        </div>

        {/* Message Bubble (Outgoing from Business) */}
        <div className="self-end max-w-[90%] bg-[#D9FDD3] dark:bg-[#005C4B] rounded-2xl rounded-tr-xs p-2.5 shadow-sm border border-emerald-900/5 relative text-slate-900 dark:text-slate-50 transition-all">
          {/* Document Header Attachment */}
          {isDocument && (
            <div className="mb-2 rounded-xl bg-white/80 dark:bg-black/20 p-2.5 border border-emerald-900/10 dark:border-white/10 flex items-center gap-2.5 shadow-xs">
              <div className="size-9 rounded-lg bg-red-600 text-white flex flex-col items-center justify-center shrink-0 shadow-xs">
                <FileText className="size-4" />
                <span className="text-[7px] font-black uppercase tracking-tight -mt-0.5">PDF</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold truncate text-slate-900 dark:text-white leading-tight">
                  {effectiveDocName}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-300 mt-0.5">
                  1 page · 142 kB · PDF document
                </p>
              </div>
              <div className="size-6 rounded-full bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center shrink-0 text-emerald-800 dark:text-emerald-200">
                <Download className="size-3" />
              </div>
            </div>
          )}

          {/* Image Header Banner */}
          {isImage && (
            <div className="mb-2 rounded-xl overflow-hidden border border-emerald-900/10 dark:border-white/10 shadow-xs bg-slate-100 dark:bg-slate-800">
              {headerMediaUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={headerMediaUrl}
                  alt="WhatsApp Banner Preview"
                  className="w-full h-32 object-cover"
                />
              ) : (
                <div className="w-full h-28 bg-gradient-to-tr from-emerald-600 via-teal-500 to-amber-400 flex flex-col items-center justify-center text-white p-2 text-center">
                  <ImageIcon className="size-5 mb-1 opacity-90" />
                  <p className="text-xs font-bold leading-tight">High-Res Image Banner</p>
                  <p className="text-[9px] opacity-80 mt-0.5">Delivered atop the message</p>
                </div>
              )}
            </div>
          )}

          {/* Text Header */}
          {!isDocument && !isImage && headerText && (
            <p className="font-semibold text-xs text-slate-900 dark:text-white mb-1 leading-snug">
              {headerText}
            </p>
          )}

          {/* Body */}
          <div className="text-[12px] leading-relaxed whitespace-pre-wrap break-words text-slate-800 dark:text-slate-100">
            {renderedBody || "Your message text will appear here…"}
          </div>

          {/* Footer & Timestamp */}
          <div className="mt-1.5 flex items-end justify-between gap-2 pt-0.5 text-[10px]">
            {footerText ? (
              <p className="text-[10px] text-slate-500 dark:text-slate-400 italic truncate max-w-[170px]">
                {footerText}
              </p>
            ) : <span />}

            <div className="flex items-center gap-1 shrink-0 text-slate-500 dark:text-slate-300 text-[10px] ml-auto">
              <span>{timeString}</span>
              <CheckCheck className="size-3 text-[#53BDEB]" />
            </div>
          </div>

          {/* Action buttons (CTAs) */}
          {buttons && buttons.length > 0 ? (
            <div className="mt-2 pt-2 border-t border-emerald-900/10 dark:border-white/10 space-y-1.5">
              {buttons.map((btn, idx) => (
                <div
                  key={idx}
                  className="w-full py-1 text-center bg-white/70 dark:bg-black/20 rounded-lg text-[11px] font-semibold text-[#00A884] dark:text-[#25D366] border border-emerald-900/5 hover:bg-white transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <span>{btn.icon || "🔗"}</span>
                  <span>{btn.text}</span>
                </div>
              ))}
            </div>
          ) : (buttonText || buttonUrl) ? (
            <div className="mt-2 pt-2 border-t border-emerald-900/10 dark:border-white/10 text-center">
              <span className="inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-[#00A884] dark:text-[#25D366]">
                ⭐ {buttonText || "Open Link"}
              </span>
            </div>
          ) : null}
        </div>

        {/* Security / Encryption disclaimer */}
        <div className="mt-4 text-center">
          <span className="text-[9px] text-slate-500 dark:text-slate-400 bg-white/60 dark:bg-slate-800/60 px-2 py-0.5 rounded-md inline-block">
            🔒 End-to-end encrypted · Business Chat
          </span>
        </div>
      </div>

      {/* WhatsApp Input Bar Mockup */}
      <div className="bg-[#F0F2F5] dark:bg-[#202C33] px-3 py-2 flex items-center gap-2 border-t border-slate-200 dark:border-slate-800">
        <div className="flex-1 bg-white dark:bg-[#2A3942] rounded-full px-3 py-1 text-[11px] text-slate-400">
          Message
        </div>
        <div className="size-7 rounded-full bg-[#00A884] flex items-center justify-center text-white text-xs">
          🎙️
        </div>
      </div>
    </div>
  )
}
