import { createHash, randomUUID } from "crypto";
import fs from "fs/promises";
import path from "path";
import { prisma } from "../../config/database";
import { getEnv } from "../../config/env";
import { WhatsAppServiceError } from "./whatsapp.errors";

/**
 * Durable media for WhatsApp sends.
 *
 * Meta media IDs expire after 30 days, so we keep the original bytes and ask
 * Meta for a fresh ID at send time. The default local directory is fine for
 * development; production should mount a persistent disk and set
 * WHATSAPP_MEDIA_DIR so uploads survive a redeploy. The app deliberately does
 * not pretend a container-local upload is durable.
 */

export type WhatsAppMediaKind = "IMAGE" | "DOCUMENT";

const IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png"]);
const DOCUMENT_MIME_TYPES = new Set(["application/pdf"]);

export function getMediaRoot(): string {
  const configured = String(getEnv().WHATSAPP_MEDIA_DIR || "").trim();
  return configured
    ? path.resolve(configured)
    : path.join(process.cwd(), "uploads", "whatsapp");
}

export function getMediaStorageInfo(): {
  root: string;
  persistent: boolean;
  note: string;
} {
  const configured = Boolean(String(getEnv().WHATSAPP_MEDIA_DIR || "").trim());
  return {
    root: getMediaRoot(),
    persistent: configured,
    note: configured
      ? "Stored in WHATSAPP_MEDIA_DIR. Meta receives a fresh media ID at send time."
      : "Stored on the local disk. Set WHATSAPP_MEDIA_DIR to a persistent disk in production so uploads survive redeploys.",
  };
}

export function normalizeMediaMime(mimeType: unknown): string {
  return String(mimeType || "").toLowerCase().split(";")[0].trim();
}

export function mediaKindForMime(mimeType: unknown): WhatsAppMediaKind | null {
  const normalized = normalizeMediaMime(mimeType);
  if (IMAGE_MIME_TYPES.has(normalized)) return "IMAGE";
  if (DOCUMENT_MIME_TYPES.has(normalized)) return "DOCUMENT";
  return null;
}

export function mediaSizeLimit(kind: WhatsAppMediaKind): number {
  return kind === "IMAGE" ? 5 * 1024 * 1024 : 100 * 1024 * 1024;
}

export function safeStorageFilename(filename: string, kind: WhatsAppMediaKind): string {
  let safe = String(filename || (kind === "IMAGE" ? "image" : "document.pdf"))
    .replace(/[\\/:*?"<>|\r\n]/g, "_")
    .replace(/\.{2,}/g, ".")
    .trim()
    .slice(0, 120);
  if (!safe) safe = kind === "IMAGE" ? "image" : "document.pdf";
  if (kind === "DOCUMENT" && !/\.pdf$/i.test(safe)) safe = `${safe}.pdf`;
  return safe;
}

export function resolveStoragePath(storageKey: string): string {
  const root = getMediaRoot();
  const resolved = path.resolve(root, storageKey);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new WhatsAppServiceError("Invalid media storage path.", 400, "INVALID_MEDIA_PATH");
  }
  return resolved;
}

export interface SavedMediaAsset {
  id: string;
  businessId: string;
  contactId: string | null;
  kind: WhatsAppMediaKind;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: Date;
}

/**
 * Validate and persist an uploaded file, then record it. The caller is
 * responsible for checking that the business belongs to the authenticated user.
 */
export async function saveWhatsAppMediaAsset(input: {
  businessId: string;
  contactId?: string | null;
  fileBuffer: Buffer;
  mimeType: string;
  filename: string;
  createdBy?: string | null;
}): Promise<SavedMediaAsset> {
  const kind = mediaKindForMime(input.mimeType);
  if (!kind) {
    throw new WhatsAppServiceError(
      "Attach a JPG, PNG, or PDF file. Other file types are not supported.",
      400,
      "UNSUPPORTED_MEDIA_TYPE",
    );
  }

  const maxBytes = mediaSizeLimit(kind);
  if (!input.fileBuffer?.length) {
    throw new WhatsAppServiceError("The uploaded file is empty.", 400, "EMPTY_FILE");
  }
  if (input.fileBuffer.length > maxBytes) {
    throw new WhatsAppServiceError(
      kind === "IMAGE"
        ? "Images must be 5 MB or smaller (Meta limit)."
        : "PDF documents must be 100 MB or smaller (Meta limit).",
      400,
      "MEDIA_TOO_LARGE",
    );
  }

  const contactId = String(input.contactId || "").trim() || null;
  if (contactId) {
    const contact = await prisma.whatsAppContact.findFirst({
      where: { id: contactId, businessId: input.businessId },
      select: { id: true },
    });
    if (!contact) {
      throw new WhatsAppServiceError("Contact not found for this business.", 404, "CONTACT_NOT_FOUND");
    }
  }

  const sha256 = createHash("sha256").update(input.fileBuffer).digest("hex");
  const filename = safeStorageFilename(input.filename, kind);
  const storageKey = `${input.businessId}/${randomUUID()}-${filename}`;
  const storagePath = resolveStoragePath(storageKey);

  await fs.mkdir(path.dirname(storagePath), { recursive: true });
  await fs.writeFile(storagePath, input.fileBuffer, { flag: "wx" });

  try {
    const asset = await prisma.whatsAppMediaAsset.create({
      data: {
        businessId: input.businessId,
        contactId,
        kind,
        filename,
        mimeType: normalizeMediaMime(input.mimeType),
        sizeBytes: input.fileBuffer.length,
        storageKey,
        sha256,
        createdBy: input.createdBy || null,
      },
    });
    return asset as SavedMediaAsset;
  } catch (error) {
    // Do not leave an orphan file if the database insert fails.
    await fs.unlink(storagePath).catch(() => undefined);
    throw error;
  }
}

export async function listWhatsAppMediaAssets(input: {
  businessId: string;
  contactId?: string | null;
  limit?: number;
}) {
  const contactId = String(input.contactId || "").trim() || null;
  return prisma.whatsAppMediaAsset.findMany({
    where: {
      businessId: input.businessId,
      ...(contactId ? { OR: [{ contactId }, { contactId: null }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: Math.max(1, Math.min(200, input.limit || 50)),
    select: {
      id: true,
      businessId: true,
      contactId: true,
      kind: true,
      filename: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
  });
}

export async function getWhatsAppMediaAsset(businessId: string, assetId: string) {
  const asset = await prisma.whatsAppMediaAsset.findFirst({
    where: { id: assetId, businessId },
  });
  if (!asset) {
    throw new WhatsAppServiceError("Media file not found.", 404, "MEDIA_NOT_FOUND");
  }
  return asset;
}

/**
 * Load the stored bytes for a send. The caller uploads them to Meta for a fresh
 * media ID; never cache Meta IDs on the asset because they expire in 30 days.
 */
export async function readWhatsAppMediaAsset(input: {
  businessId: string;
  assetId: string;
  expectedKind?: WhatsAppMediaKind;
}): Promise<{
  asset: Awaited<ReturnType<typeof getWhatsAppMediaAsset>>;
  buffer: Buffer;
}> {
  const asset = await getWhatsAppMediaAsset(input.businessId, input.assetId);
  if (input.expectedKind && asset.kind !== input.expectedKind) {
    throw new WhatsAppServiceError(
      `This template needs a ${input.expectedKind.toLowerCase()} file, but the selected media is a ${asset.kind.toLowerCase()}.`,
      400,
      "MEDIA_TYPE_MISMATCH",
    );
  }
  const storagePath = resolveStoragePath(asset.storageKey);
  try {
    const buffer = await fs.readFile(storagePath);
    return { asset, buffer };
  } catch (error: any) {
    if (error?.code === "ENOENT") {
      throw new WhatsAppServiceError(
        "This media file is no longer on disk. Upload it again before sending.",
        410,
        "MEDIA_FILE_MISSING",
      );
    }
    throw error;
  }
}

export async function deleteWhatsAppMediaAsset(businessId: string, assetId: string) {
  const asset = await getWhatsAppMediaAsset(businessId, assetId);
  await prisma.whatsAppMediaAsset.delete({ where: { id: asset.id } });
  await fs.unlink(resolveStoragePath(asset.storageKey)).catch(() => undefined);
  return { deleted: true };
}

/**
 * Resolve a stored asset to a fresh Meta media ID. Used by the send path for
 * document/image headers and by carousel sends for each card.
 */
export async function uploadStoredAssetToMeta(input: {
  businessId: string;
  assetId: string;
  expectedKind?: WhatsAppMediaKind;
  upload: (
    businessId: string,
    buffer: Buffer,
    mimeType: string,
    filename: string,
  ) => Promise<{ mediaId: string; filename: string; mimeType: string; mediaType: WhatsAppMediaKind }>;
}): Promise<{ mediaId: string; mediaType: WhatsAppMediaKind; filename: string }> {
  const { asset, buffer } = await readWhatsAppMediaAsset(input);
  const uploaded = await input.upload(
    input.businessId,
    buffer,
    asset.mimeType,
    asset.filename,
  );
  return {
    mediaId: uploaded.mediaId,
    mediaType: uploaded.mediaType,
    filename: uploaded.filename,
  };
}
