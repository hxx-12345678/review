"use client"

import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ChevronDown, ChevronUp, FileText, Image as ImageIcon, Search, Sparkles } from "lucide-react"

export interface LibraryTemplate {
  id: string
  title: string
  description: string
  category: "MARKETING" | "UTILITY"
  useCase: string
  group: string
  groupEmoji: string
  sector: "HEALTHCARE" | "DINING" | "RETAIL" | "SALON" | "EDUCATION" | "REAL_ESTATE" | "B2B" | "FESTIVALS" | "GENERAL"
  name: string // snake_case template name for Meta
  headerFormat?: "TEXT" | "IMAGE" | "DOCUMENT"
  header: string
  body: string
  footer: string
  examples: string // comma-separated example values for {{1}}, {{2}} …
}

const TEMPLATE_LIBRARY: LibraryTemplate[] = [
  // ── 🏥 Healthcare & Clinics ─────────────────────────────────────────────────
  {
    id: "clinic_prescription_pdf",
    sector: "HEALTHCARE",
    group: "Healthcare & Clinics",
    groupEmoji: "🏥",
    title: "Prescription Ready (PDF Notification)",
    description: "Utility notification with an attached prescription PDF. Use only with the patient's consent and your own clinical/privacy review.",
    category: "UTILITY",
    useCase: "CUSTOM",
    name: "prescription_ready_notice",
    headerFormat: "DOCUMENT",
    header: "Digital Prescription 📄",
    body: "Hello {{1}}, your digital prescription from Dr. {{2}} at {{3}} has been prepared. Please download and view the attached PDF for your consultation record and medicine details.\n\nFor follow-up questions, reply to this message or call {{4}}.",
    footer: "Confidential medical record · BeyondVyu Care",
    examples: "Alex Morgan, Dr. A. Sharma, Apex Health Clinic, +1 555-0100",
  },
  {
    id: "clinic_appointment_reminder",
    sector: "HEALTHCARE",
    group: "Healthcare & Clinics",
    groupEmoji: "🏥",
    title: "Doctor Appointment Reminder",
    description: "Consultation slot reminder with clinic address and prep notes.",
    category: "UTILITY",
    useCase: "CUSTOM",
    name: "doctor_appointment_reminder",
    headerFormat: "TEXT",
    header: "Appointment Reminder ⏰",
    body: "Dear {{1}}, this is a friendly reminder of your appointment with Dr. {{2}} at {{3}} on {{4}}.\n\nPlease arrive 10 minutes prior with any previous reports. If you need to reschedule, reply to this chat.",
    footer: "BeyondVyu Health Services",
    examples: "Ananya, Dr. Patel, City Ortho Center, Tomorrow at 11:30 AM",
  },
  {
    id: "clinic_lab_report_pdf",
    sector: "HEALTHCARE",
    group: "Healthcare & Clinics",
    groupEmoji: "🏥",
    title: "Diagnostic / Lab Report Ready (PDF)",
    description: "Secure pathology or radiology test report delivery.",
    category: "UTILITY",
    useCase: "CUSTOM",
    name: "lab_report_ready",
    headerFormat: "DOCUMENT",
    header: "Lab Report Ready 🧪",
    body: "Dear {{1}}, your diagnostic test results (Ref: {{2}}) from {{3}} are ready. Please find your verified medical report attached as a PDF.\n\nPlease consult your physician for clinical interpretation.",
    footer: "Your diagnostic center",
    examples: "Rohan, LAB-9402, Metro Diagnostics Center",
  },
  {
    id: "clinic_post_consult_review",
    sector: "HEALTHCARE",
    group: "Healthcare & Clinics",
    groupEmoji: "🏥",
    title: "Post-Consultation Care & Review",
    description: "Patient experience feedback request. Do not imply clinical endorsement or guaranteed outcomes.",
    category: "UTILITY",
    useCase: "REVIEW_REQUEST",
    name: "clinic_experience_feedback",
    headerFormat: "TEXT",
    header: "How was your visit? 🩺",
    body: "Hello {{1}}, thank you for visiting Dr. {{2}} at {{3}} today. We hope you are on the road to recovery.\n\nCould you take 30 seconds to share your experience with our clinic? Your feedback helps us serve you better: {{4}}",
    footer: "Your review supports our medical community.",
    examples: "Pooja, Dr. Gupta, LifeLine Clinic, https://beyondvyu.com/r/lifeline",
  },

  // ── 🍽️ Food & Dining ───────────────────────────────────────────────────────
  {
    id: "restaurant_bill_pdf",
    sector: "DINING",
    group: "Food & Dining",
    groupEmoji: "🍽️",
    title: "Digital Dining Bill & Google Review (PDF)",
    description: "Send an itemized dining bill PDF and invite an honest Google review.",
    category: "UTILITY",
    useCase: "REVIEW_REQUEST",
    name: "restaurant_bill_and_review",
    headerFormat: "DOCUMENT",
    header: "Your Dining Bill 🧾",
    body: "Thank you for dining with us at {{1}}, {{2}}! Your bill for Table #{{3}} is attached as a PDF.\n\nIf you would like to share your honest experience, you can leave a Google review here: {{4}}",
    footer: "We look forward to serving you again soon!",
    examples: "The Olive Garden, Amit, 12, https://beyondvyu.com/r/olive-garden",
  },
  {
    id: "restaurant_table_booking",
    sector: "DINING",
    group: "Food & Dining",
    groupEmoji: "🍽️",
    title: "Table Reservation Confirmed",
    description: "Confirm dining table reservation with time and party size.",
    category: "UTILITY",
    useCase: "CUSTOM",
    name: "table_reservation_confirmed",
    headerFormat: "TEXT",
    header: "Reservation Confirmed 🍽️",
    body: "Hi {{1}}, your table reservation for {{2}} guests at {{3}} is confirmed for {{4}}.\n\nWe look forward to hosting you! Need special seating or directions? Simply reply to this chat.",
    footer: "BeyondVyu Hospitality",
    examples: "Vikram, 4, Spice Symphony, Today at 8:00 PM",
  },
  {
    id: "restaurant_chef_special",
    sector: "DINING",
    group: "Food & Dining",
    groupEmoji: "🍽️",
    title: "Weekend Chef's Tasting Special (Image)",
    description: "Showcase mouth-watering photos and limited-time dishes.",
    category: "MARKETING",
    useCase: "OFFER",
    name: "chef_weekend_special",
    headerFormat: "IMAGE",
    header: "Chef's Special This Weekend! 🍕",
    body: "Hi {{1}}! Chef {{2}} has created a special menu this weekend at {{3}}: {{4}}.\n\nReserve your table today before slots fill up!",
    footer: "Reply STOP to opt out of promotional messages.",
    examples: "Kavita, Marco, Trattoria Bella, Wood-fired Truffle Pizzas & Handmade Tiramisu",
  },

  // ── 🛍️ Retail & E-Commerce ─────────────────────────────────────────────────
  {
    id: "retail_tax_invoice_pdf",
    sector: "RETAIL",
    group: "Retail & E-Commerce",
    groupEmoji: "🛍️",
    title: "Tax Invoice & Order Dispatch (PDF)",
    description: "Attach a tax invoice or receipt PDF with a delivery tracking link.",
    category: "UTILITY",
    useCase: "CUSTOM",
    name: "order_invoice_and_dispatch",
    headerFormat: "DOCUMENT",
    header: "Order Dispatched & Invoice 📦",
    body: "Hi {{1}}, your order {{2}} from {{3}} has been packed and handed to the delivery carrier. Your tax invoice or receipt is attached as a PDF.\n\nTracking link: {{4}}",
    footer: "Thank you for shopping with us!",
    examples: "Priyanka, ORD-8921, Urban Threads, https://track.example.com/8921",
  },
  {
    id: "retail_order_delivered",
    sector: "RETAIL",
    group: "Retail & E-Commerce",
    groupEmoji: "🛍️",
    title: "Order Delivered & Rating Request",
    description: "Confirm package delivery and request an authentic store review.",
    category: "UTILITY",
    useCase: "REVIEW_REQUEST",
    name: "order_delivered_feedback",
    headerFormat: "TEXT",
    header: "Package Delivered! 🎁",
    body: "Hi {{1}}, your package for order {{2}} has been delivered! We hope you love your new items from {{3}}.\n\nCould you share your experience and rate our store on Google? {{4}}",
    footer: "Need returns or exchange? Reply to this message.",
    examples: "Priyanka, ORD-8921, Urban Threads, https://beyondvyu.com/r/urban-threads",
  },
  {
    id: "retail_flash_sale",
    sector: "RETAIL",
    group: "Retail & E-Commerce",
    groupEmoji: "🛍️",
    title: "Flash Sale & VIP Restock (Image)",
    description: "Broadcast limited-time deals with eye-catching product banner.",
    category: "MARKETING",
    useCase: "OFFER",
    name: "flash_sale_announcement",
    headerFormat: "IMAGE",
    header: "Flash Sale Alert! ⚡",
    body: "Hi {{1}}, our biggest sale of the season is LIVE at {{2}}!\n\n🏷️ Enjoy {{3}} on all collections till {{4}}. Grab your favorites before stocks run out!",
    footer: "Reply STOP to opt out of promotional messages.",
    examples: "Sneha, Urban Threads, Flat 40% OFF, Sunday Midnight",
  },

  // ── ✂️ Salons & Wellness ───────────────────────────────────────────────────
  {
    id: "salon_appointment_booked",
    sector: "SALON",
    group: "Salons & Wellness",
    groupEmoji: "✂️",
    title: "Salon Appointment Confirmed",
    description: "Confirm styling, hair spa, or beauty appointments.",
    category: "UTILITY",
    useCase: "CUSTOM",
    name: "salon_appointment_booked",
    headerFormat: "TEXT",
    header: "Appointment Confirmed 💇",
    body: "Hi {{1}}, your appointment with stylist {{2}} at {{3}} is confirmed for {{4}}.\n\nWe have reserved your slot. If you need to make changes, please let us know in this chat.",
    footer: "Relax & rejuvenate with BeyondVyu Wellness",
    examples: "Meera, Rahul, Glow Luxury Salon, Friday at 3:00 PM",
  },
  {
    id: "salon_aftercare_guide_pdf",
    sector: "SALON",
    group: "Salons & Wellness",
    groupEmoji: "✂️",
    title: "Service Receipt & Aftercare Guide (PDF)",
    description: "Send service bill with personalized post-treatment care PDF.",
    category: "UTILITY",
    useCase: "REVIEW_REQUEST",
    name: "salon_service_aftercare",
    headerFormat: "DOCUMENT",
    header: "Aftercare Guide & Receipt ✨",
    body: "Hi {{1}}, thank you for pampering yourself at {{2}} today! Attached is your service invoice along with personalized post-treatment care tips.\n\nHow was your experience? Rate us on Google: {{3}}",
    footer: "Glow & shine every day!",
    examples: "Meera, Glow Luxury Salon, https://beyondvyu.com/r/glow-salon",
  },

  // ── 🎓 Education & Coaching ────────────────────────────────────────────────
  {
    id: "education_fee_receipt_pdf",
    sector: "EDUCATION",
    group: "Education & Coaching",
    groupEmoji: "🎓",
    title: "Tuition Fee Receipt & Schedule (PDF)",
    description: "Deliver a fee receipt and class schedule PDF to parents or students.",
    category: "UTILITY",
    useCase: "CUSTOM",
    name: "tuition_fee_receipt_notice",
    headerFormat: "DOCUMENT",
    header: "Fee Receipt & Timetable 📚",
    body: "Dear {{1}}, payment of {{2}} for student {{3}} has been received at {{4}}. Please find your official stamped fee receipt and class schedule attached as a PDF.\n\nFor queries, contact administration.",
    footer: "Excellence in Learning",
    examples: "Mrs. Sharma, 12,500, Aarav, Apex Coaching Institute",
  },
  {
    id: "education_test_alert",
    sector: "EDUCATION",
    group: "Education & Coaching",
    groupEmoji: "🎓",
    title: "Class Test & PTM Notification",
    description: "Alert students and parents of mock tests or parent-teacher meets.",
    category: "UTILITY",
    useCase: "CUSTOM",
    name: "class_schedule_alert",
    headerFormat: "TEXT",
    header: "Academic Notice 📝",
    body: "Dear {{1}}, please note that the upcoming {{2}} session for batch {{3}} at {{4}} will take place on {{5}}. Attendance is mandatory.",
    footer: "BeyondVyu Education Portal",
    examples: "Student, Physics Mock Test, Batch A, Apex Coaching, Saturday at 10 AM",
  },

  // ── 🏢 Real Estate & Tours ─────────────────────────────────────────────────
  {
    id: "real_estate_brochure_pdf",
    sector: "REAL_ESTATE",
    group: "Real Estate & Tours",
    groupEmoji: "🏢",
    title: "Site Visit Confirmed & Brochure (PDF)",
    description: "Confirm site tour and attach complete project floor plans PDF.",
    category: "UTILITY",
    useCase: "CUSTOM",
    name: "site_visit_brochure_notice",
    headerFormat: "DOCUMENT",
    header: "Site Visit Confirmed 🏡",
    body: "Hi {{1}}, your site tour of {{2}} at {{3}} has been scheduled for {{4}}.\n\nAttached is the complete floor plan and pricing brochure. Our property advisor {{5}} will meet you at the site.",
    footer: "Direct Developer Sales",
    examples: "Kunal, Emerald Heights, Whitefield, Saturday at 11:00 AM, Suresh",
  },

  // ── 💼 Professional Services & B2B ─────────────────────────────────────────
  {
    id: "b2b_proposal_pdf",
    sector: "B2B",
    group: "Professional Services & B2B",
    groupEmoji: "💼",
    title: "Project Proposal & Quotation (PDF)",
    description: "Send formal project estimate and commercial proposal PDF.",
    category: "UTILITY",
    useCase: "CUSTOM",
    name: "project_proposal_notice",
    headerFormat: "DOCUMENT",
    header: "Commercial Quotation 📊",
    body: "Hi {{1}}, please find attached our formal quotation and project scope (Ref: {{2}}) from {{3}}.\n\nPlease review and let us know if you would like to proceed or schedule a call.",
    footer: "Confidential Commercial Proposal",
    examples: "Karan, EST-402, Apex Digital Solutions",
  },
  {
    id: "b2b_payment_reminder_pdf",
    sector: "B2B",
    group: "Professional Services & B2B",
    groupEmoji: "💼",
    title: "Invoice Due Reminder (PDF)",
    description: "Polite payment reminder with attached invoice PDF.",
    category: "UTILITY",
    useCase: "PAYMENT_REMINDER",
    name: "invoice_due_reminder",
    headerFormat: "DOCUMENT",
    header: "Invoice Due Reminder 💳",
    body: "Dear {{1}}, this is a friendly reminder that invoice {{2}} for {{3}} from {{4}} is due on {{5}}.\n\nThe PDF invoice is attached for your reference. For payment details, reply to this chat.",
    footer: "Accounts Dept · Thank you for your prompt payment",
    examples: "Accounts Team, INV-2026-90, 45,000, Horizon Consulting, 30 Nov 2026",
  },

  // ── 🎉 Festivals & Occasions ────────────────────────────────────────────────
  {
    id: "diwali",
    sector: "FESTIVALS",
    group: "Festivals & Occasions",
    groupEmoji: "🎉",
    title: "Diwali Wishes",
    description: "Warm Diwali greetings to all your customers",
    category: "MARKETING",
    useCase: "CUSTOM",
    name: "diwali_wishes",
    headerFormat: "TEXT",
    header: "Happy Diwali! 🪔",
    body: "Happy Diwali {{1}}! May this festival bring joy, prosperity, and good health to you and your family. Warm wishes from all of us at {{2}}.\n\nWe are grateful for your trust and support. 🙏",
    footer: "Reply STOP to opt out of promotional messages.",
    examples: "Riya, Sunrise Cafe",
  },
  {
    id: "new_year",
    sector: "FESTIVALS",
    group: "Festivals & Occasions",
    groupEmoji: "🎉",
    title: "New Year Wishes",
    description: "Ring in the New Year with your customers",
    category: "MARKETING",
    useCase: "CUSTOM",
    name: "new_year_wishes",
    headerFormat: "TEXT",
    header: "Happy New Year! 🎊",
    body: "Wishing you a joyful and prosperous New Year {{1}}! 🎆 Thank you for being a valued customer of {{2}} this year. We look forward to serving you even better in the year ahead.",
    footer: "Reply STOP to opt out of promotional messages.",
    examples: "Riya, Sunrise Cafe",
  },
  {
    id: "eid",
    sector: "FESTIVALS",
    group: "Festivals & Occasions",
    groupEmoji: "🎉",
    title: "Eid Mubarak",
    description: "Warm Eid greetings for your customers",
    category: "MARKETING",
    useCase: "CUSTOM",
    name: "eid_mubarak",
    headerFormat: "TEXT",
    header: "Eid Mubarak! 🌙",
    body: "Eid Mubarak {{1}}! 🌙 May this Eid bring happiness, blessings, and peace to you and your loved ones. Warm wishes from all of us at {{2}}.",
    footer: "Reply STOP to opt out of promotional messages.",
    examples: "Riya, Sunrise Cafe",
  },
  {
    id: "holi",
    sector: "FESTIVALS",
    group: "Festivals & Occasions",
    groupEmoji: "🎉",
    title: "Holi Wishes",
    description: "Colourful Holi greetings for your customers",
    category: "MARKETING",
    useCase: "CUSTOM",
    name: "holi_wishes",
    headerFormat: "TEXT",
    header: "Happy Holi! 🎨",
    body: "Happy Holi {{1}}! 🎨 Wishing you a colourful and joyful celebration. May this Holi fill your life with vibrant colours and happiness. With love from {{2}}.",
    footer: "Reply STOP to opt out of promotional messages.",
    examples: "Riya, Sunrise Cafe",
  },
  {
    id: "christmas",
    sector: "FESTIVALS",
    group: "Festivals & Occasions",
    groupEmoji: "🎉",
    title: "Christmas Wishes",
    description: "Season's greetings for your customers",
    category: "MARKETING",
    useCase: "CUSTOM",
    name: "christmas_wishes",
    headerFormat: "TEXT",
    header: "Merry Christmas! 🎄",
    body: "Merry Christmas {{1}}! 🎄 Wishing you and your family a season full of warmth, joy, and togetherness. Season's greetings from all of us at {{2}}.",
    footer: "Reply STOP to opt out of promotional messages.",
    examples: "Riya, Sunrise Cafe",
  },
  {
    id: "birthday",
    sector: "FESTIVALS",
    group: "Festivals & Occasions",
    groupEmoji: "🎉",
    title: "Birthday Wishes",
    description: "Make customers feel special on their birthday",
    category: "MARKETING",
    useCase: "CUSTOM",
    name: "birthday_wishes",
    headerFormat: "TEXT",
    header: "Happy Birthday! 🎂",
    body: "Happy Birthday {{1}}! 🎂 The team at {{2}} wishes you a wonderful birthday and an amazing year ahead. Thank you for being a valued customer — we are glad to have you with us!",
    footer: "Reply STOP to opt out of promotional messages.",
    examples: "Riya, Sunrise Cafe",
  },

  // ── ⭐ Reviews & Feedback ──────────────────────────────────────────────────
  {
    id: "google_review_simple",
    sector: "GENERAL",
    group: "Reviews & Feedback",
    groupEmoji: "⭐",
    title: "Google Review Request",
    description: "Polite review ask for satisfied customers",
    category: "UTILITY",
    useCase: "REVIEW_REQUEST",
    name: "post_visit_review_invite",
    headerFormat: "TEXT",
    header: "Thank you for visiting! ✨",
    body: "Hi {{1}}, thank you for choosing {{2}}! Could you take a moment to leave us a quick review? It helps others discover us: {{3}}",
    footer: "BeyondVyu Reviews",
    examples: "Riya, Sunrise Cafe, https://beyondvyu.com/r/sunrise-cafe",
  },
  {
    id: "feedback_invite",
    sector: "GENERAL",
    group: "Reviews & Feedback",
    groupEmoji: "⭐",
    title: "Customer Feedback Form",
    description: "Private feedback request before public review",
    category: "UTILITY",
    useCase: "FEEDBACK",
    name: "private_feedback_invite",
    headerFormat: "TEXT",
    header: "How was your experience?",
    body: "Hi {{1}}, thanks for visiting {{2}} today. We would love to know how we did! Please take 30 seconds to share your feedback: {{3}}",
    footer: "Your feedback helps us improve.",
    examples: "Riya, Sunrise Cafe, https://beyondvyu.com/f/sunrise-cafe",
  },
]

const SECTORS = [
  { id: "ALL", label: "🌟 All Domains" },
  { id: "HEALTHCARE", label: "🏥 Healthcare & Clinics" },
  { id: "DINING", label: "🍽️ Food & Dining" },
  { id: "RETAIL", label: "🛍️ Retail & E-Commerce" },
  { id: "SALON", label: "✂️ Salons & Beauty" },
  { id: "EDUCATION", label: "🎓 Education & Tutors" },
  { id: "REAL_ESTATE", label: "🏢 Real Estate" },
  { id: "B2B", label: "💼 B2B & Legal" },
  { id: "FESTIVALS", label: "🎉 Festivals & Occasions" },
] as const

const GROUPS = Array.from(new Set(TEMPLATE_LIBRARY.map((t) => t.group)))

const USE_CASES = [
  { id: "ALL", label: "All use cases" },
  { id: "REVIEW_REQUEST", label: "Review request" },
  { id: "FEEDBACK", label: "Feedback" },
  { id: "PAYMENT_REMINDER", label: "Payment reminder" },
  { id: "OFFER", label: "Offer / promotion" },
  { id: "OWNER_REPORT", label: "Owner report" },
  { id: "CUSTOM", label: "Operational / other" },
] as const

function categoryColor(category: "MARKETING" | "UTILITY") {
  return category === "MARKETING"
    ? "bg-purple-100 text-purple-800 border-purple-200"
    : "bg-blue-100 text-blue-800 border-blue-200"
}

function TemplatePreview({
  body,
  header,
  footer,
  headerFormat,
}: {
  body: string
  header?: string
  footer?: string
  headerFormat?: "TEXT" | "IMAGE" | "DOCUMENT"
}) {
  return (
    <div className="rounded-xl bg-[#e1fec6] p-3 text-[12px] leading-relaxed text-[#111] shadow-sm w-full font-sans">
      {headerFormat === "DOCUMENT" && (
        <div className="mb-2 p-2 bg-white/80 rounded-lg border border-black/10 flex items-center gap-2">
          <div className="size-6 bg-red-600 rounded text-white text-[8px] font-bold flex items-center justify-center">
            PDF
          </div>
          <span className="text-[11px] font-semibold text-slate-800 truncate">
            {header || "Attached_Document.pdf"}
          </span>
        </div>
      )}
      {headerFormat === "IMAGE" && (
        <div className="mb-2 h-16 bg-gradient-to-r from-teal-500 to-emerald-600 rounded-lg flex items-center justify-center text-white text-[11px] font-semibold">
          🖼️ {header || "Banner Image"}
        </div>
      )}
      {headerFormat !== "DOCUMENT" && headerFormat !== "IMAGE" && header && (
        <p className="font-semibold mb-1">{header}</p>
      )}
      <p className="whitespace-pre-wrap">{body}</p>
      {footer && <p className="mt-2 text-[10px] text-gray-500 italic">{footer}</p>}
      <div className="mt-1.5 text-right text-[9px] text-gray-400">12:00 ✓✓</div>
    </div>
  )
}

interface TemplateLibraryProps {
  onUse: (template: LibraryTemplate) => void
  businessName?: string
}

export function WhatsAppTemplateLibrary({ onUse, businessName }: TemplateLibraryProps) {
  const [expanded, setExpanded] = useState(false)
  const [search, setSearch] = useState("")
  const [preview, setPreview] = useState<string | null>(null)
  const [selectedSector, setSelectedSector] = useState<string>("ALL")
  const [filterCategory, setFilterCategory] = useState<"ALL" | "MARKETING" | "UTILITY">("ALL")
  const [filterUseCase, setFilterUseCase] = useState<string>("ALL")

  const filtered = TEMPLATE_LIBRARY.filter((t) => {
    const q = search.toLowerCase()
    const matchSearch =
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.group.toLowerCase().includes(q) ||
      t.useCase.toLowerCase().includes(q) ||
      t.body.toLowerCase().includes(q)
    const matchCategory = filterCategory === "ALL" || t.category === filterCategory
    const matchSector = selectedSector === "ALL" || t.sector === selectedSector
    const matchUseCase = filterUseCase === "ALL" || t.useCase === filterUseCase
    return matchSearch && matchCategory && matchSector && matchUseCase
  })

  const visibleGroups = GROUPS.filter((g) => filtered.some((t) => t.group === g))

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="flex w-full items-center gap-2 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-4 py-3 text-left text-sm font-medium text-primary transition hover:bg-primary/10 shadow-xs"
      >
        <Sparkles className="size-4 shrink-0" />
        <span>
          Browse {TEMPLATE_LIBRARY.length}+ Starter Templates (Clinics, Restaurants, Retail, Festivals, PDF Invoices & Bills)
        </span>
        <ChevronDown className="ml-auto size-4 shrink-0 opacity-60" />
      </button>
    )
  }

  return (
    <div className="rounded-2xl border border-primary/20 bg-muted/30 p-4 space-y-4 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          <p className="text-sm font-bold">WhatsApp Enterprise Template Library</p>
          <span className="text-[11px] text-muted-foreground bg-primary/10 px-2 py-0.5 rounded-full font-medium">
            {TEMPLATE_LIBRARY.length} production templates
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground font-medium"
        >
          <ChevronUp className="size-3.5" /> Collapse Library
        </button>
      </div>

      {/* Sector filter tabs */}
      <div className="flex flex-wrap gap-1.5 border-b pb-3">
        {SECTORS.map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => setSelectedSector(sec.id)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              selectedSector === sec.id
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground hover:bg-background"
            }`}
          >
            {sec.label}
          </button>
        ))}
      </div>

      {/* Search & Category Filter */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by keywords (e.g. prescription, invoice, bill, diwali, appointment)…"
            className="pl-8 h-8 text-xs rounded-xl"
          />
        </div>
        {(["ALL", "MARKETING", "UTILITY"] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCategory(cat)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              filterCategory === cat
                ? "bg-primary text-primary-foreground border-primary shadow-xs"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            {cat === "ALL" ? "All Types" : cat === "MARKETING" ? "Marketing 📢" : "Utility / Service ⚙️"}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5 items-center">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Use case
        </span>
        {USE_CASES.map((useCase) => (
          <button
            key={useCase.id}
            type="button"
            onClick={() => setFilterUseCase(useCase.id)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
              filterUseCase === useCase.id
                ? "bg-foreground text-background border-foreground"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            {useCase.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-blue-200/70 bg-blue-50/70 px-3 py-2 text-[10px] text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/20 dark:text-blue-200">
        Templates are send-ready, but only <strong>feedback received</strong> and{" "}
        <strong>opt-in received</strong> can start an automation today. Appointment, order and
        payment templates must be sent manually or through an integration you build.
      </div>

      {/* Template groups */}
      {visibleGroups.length === 0 ? (
        <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">No templates match your filters.</p>
          <p className="mt-1">Try switching to "All Domains" or clearing your search keywords.</p>
        </div>
      ) : (
        <div className="space-y-6 max-h-[620px] overflow-y-auto pr-1">
          {visibleGroups.map((group) => {
            const templates = filtered.filter((t) => t.group === group)
            const emoji = templates[0]?.groupEmoji || "📁"
            return (
              <div key={group} className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wide text-foreground flex items-center gap-1.5">
                  <span>{emoji}</span>
                  <span>{group}</span>
                  <span className="text-[10px] text-muted-foreground font-normal">({templates.length})</span>
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {templates.map((tpl) => {
                    const isPreview = preview === tpl.id
                    // Personalise preview: replace {{1}} → customer name, {{2}} → business name
                    const previewBody = tpl.body
                      .replace(/\{\{1\}\}/g, "Rajesh")
                      .replace(/\{\{2\}\}/g, businessName || "Your Business")
                      .replace(/\{\{3\}\}/g, tpl.examples.split(",")[2]?.trim() || "...")
                      .replace(/\{\{4\}\}/g, tpl.examples.split(",")[3]?.trim() || "...")
                    const previewHeader = tpl.header
                      .replace(/\{\{1\}\}/g, "Rajesh")
                      .replace(/\{\{2\}\}/g, businessName || "Your Business")
                    return (
                      <div
                        key={tpl.id}
                        className="rounded-xl border bg-card p-3 flex flex-col gap-2 hover:border-primary/50 transition shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-xs font-bold leading-tight">{tpl.title}</p>
                              {tpl.headerFormat === "DOCUMENT" && (
                                <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 text-[9px] font-bold">
                                  <FileText className="size-2.5" /> PDF
                                </span>
                              )}
                              {tpl.headerFormat === "IMAGE" && (
                                <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[9px] font-bold">
                                  <ImageIcon className="size-2.5" /> Image
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5">{tpl.description}</p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-tight ${categoryColor(
                              tpl.category,
                            )}`}
                          >
                            {tpl.category === "MARKETING" ? "Marketing" : "Utility"}
                          </span>
                        </div>

                        {isPreview && (
                          <div className="mt-1">
                            <TemplatePreview
                              body={previewBody}
                              header={previewHeader || undefined}
                              footer={tpl.footer || undefined}
                              headerFormat={tpl.headerFormat}
                            />
                          </div>
                        )}

                        <div className="flex items-center gap-2 mt-auto pt-1">
                          <button
                            type="button"
                            onClick={() => setPreview(isPreview ? null : tpl.id)}
                            className="text-[11px] text-primary underline underline-offset-2 font-medium"
                          >
                            {isPreview ? "Hide sample" : "Quick preview"}
                          </button>
                          <Button
                            size="sm"
                            className="ml-auto h-7 text-xs font-semibold rounded-lg"
                            onClick={() => {
                              onUse(tpl)
                              setExpanded(false)
                              setPreview(null)
                            }}
                          >
                            Use Template
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <p className="text-[10px] text-muted-foreground">
        Templates are customizable before submitting to Meta. Document templates support direct local PDF upload
        without external cloud hosting.
      </p>
    </div>
  )
}
