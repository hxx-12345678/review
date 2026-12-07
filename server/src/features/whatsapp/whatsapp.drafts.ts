import { prisma } from "../../config/database";
import {
  generateWithFailover,
  hasAnyAiProvider,
  redactPII,
  type AiProvider,
  type TokenUsage,
} from "../../utils/ai-router";
import { WhatsAppServiceError } from "./whatsapp.errors";

/**
 * Agent-assist drafts only. The owner must review and send; this never queues a
 * message. The draft is not stored because it may contain customer text and is
 * only useful for the current reply box.
 */
export async function generateWhatsAppDraft(input: {
  businessId: string;
  contactId: string;
  intent?: string;
}): Promise<{
  draft: string;
  provider: AiProvider;
  model: string | null;
  usage: TokenUsage | null;
  redacted: true;
}> {
  const [business, contact] = await Promise.all([
    prisma.business.findUnique({
      where: { id: input.businessId },
      select: { name: true, industry: true, country: true },
    }),
    prisma.whatsAppContact.findFirst({
      where: { id: input.contactId, businessId: input.businessId },
      select: { id: true, name: true, phone: true },
    }),
  ]);
  if (!business) {
    throw new WhatsAppServiceError("Business not found.", 404, "BUSINESS_NOT_FOUND");
  }
  if (!contact) {
    throw new WhatsAppServiceError("Contact not found.", 404, "CONTACT_NOT_FOUND");
  }
  if (!hasAnyAiProvider()) {
    throw new WhatsAppServiceError(
      "AI drafting is not configured on this deployment. Configure an AI provider key to use it.",
      503,
      "AI_NOT_CONFIGURED",
    );
  }

  const recent = await prisma.whatsAppMessage.findMany({
    where: { businessId: input.businessId, contactId: contact.id },
    orderBy: { createdAt: "desc" },
    take: 12,
    select: {
      direction: true,
      messageType: true,
      bodyPreview: true,
      createdAt: true,
    },
  });
  const transcript = recent
    .slice()
    .reverse()
    .map((message) => {
      const speaker = message.direction === "INBOUND" ? "Customer" : "Business";
      const text = redactPII(String(message.bodyPreview || "").trim()) || `[${message.messageType}]`;
      return `${speaker}: ${text}`;
    })
    .join("\n");

  const ownerIntent = String(input.intent || "").trim();
  const prompt = `Business name: ${business.name}
Business type: ${business.industry}
Customer name: withheld for privacy. Do not address the customer by name.
Conversation (oldest first):
${transcript || "(no messages yet)"}
${ownerIntent ? `\nWhat the owner wants to say: ${redactPII(ownerIntent)}` : ""}

Write the next WhatsApp reply from the business to this customer. Use only facts visible above. If a fact is missing, ask one short clarifying question instead of guessing.`;

  const systemInstruction = `You draft WhatsApp replies for a local business owner. The owner will review every draft before sending.

RULES:
1. Output only the reply text. No labels, markdown, or quotation marks.
2. Keep it under 500 characters and sound like a real person, not a template.
3. Never invent order status, appointment times, refunds, prices, stock, medical advice, legal advice, or delivery dates. Use only facts in the conversation.
4. If the customer asks for a human, a refund, a complaint, a payment issue, medical, legal, or emergency help, write a brief acknowledgement that a team member will follow up. Do not promise a specific outcome.
5. If the customer writes in Hindi, Hinglish, or another language, reply in that same language.
6. Do not ask the customer to repeat sensitive data such as card numbers, passwords, or OTPs.
7. Do not address the customer by name; the name was withheld for privacy.`;

  const generated = await generateWithFailover(prompt, systemInstruction, {
    task: "reply",
    temperature: 0.4,
    maxTokens: 300,
  });
  const draft = generated.text.trim().slice(0, 2000);
  if (!draft) {
    throw new WhatsAppServiceError(
      "The AI provider returned an empty draft. Try again.",
      502,
      "EMPTY_DRAFT",
    );
  }

  return {
    draft,
    provider: generated.provider,
    model: generated.model,
    usage: generated.usage ?? null,
    redacted: true,
  };
}
