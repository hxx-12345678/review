/**
 * Shared error type for the WhatsApp feature. Kept in its own module so the
 * media, event, and auto-reply services can throw it without importing the
 * large service module (which would create a circular dependency).
 */
export class WhatsAppServiceError extends Error {
  status: number;
  code: string;
  /** Meta's numeric error code, when the failure came from the Graph API. */
  metaCode: string | null;

  constructor(
    message: string,
    status = 400,
    code = "WHATSAPP_ERROR",
    metaCode?: string | number | null,
  ) {
    super(message);
    this.name = "WhatsAppServiceError";
    this.status = status;
    this.code = code;
    this.metaCode = metaCode == null ? null : String(metaCode);
  }
}
