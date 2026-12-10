import crypto from "crypto";
import { readSheet } from "read-excel-file/node";
import { prisma } from "../../config/database";
import { decrypt } from "../../utils/encryption";
import { WhatsAppServiceError } from "./whatsapp.errors";
import {
  createEventSource,
  handleExternalEvent,
  signEventPayload,
} from "./whatsapp.events";
import { normalizeWhatsAppPhone } from "./whatsapp.service";
import { toCountryCode, type CountryCode } from "../../utils/regions";

/**
 * CSV / Excel event import.
 *
 * This is the no-connector path for the same signed event pipeline. A business
 * uploads a spreadsheet, each row becomes one event, and the normal mapping,
 * consent, idempotency and delivery checks still apply. The importer never
 * grants consent and never bypasses the 24-hour service window.
 */

export const MAX_EVENT_IMPORT_ROWS = 200;
export const MAX_EVENT_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
export const CSV_IMPORT_SOURCE_NAME = "CSV / Excel import";

const EVENT_TYPE_HEADERS = new Set(["event_type", "event", "event_name"]);
const PHONE_HEADERS = new Set([
  "phone",
  "phone_number",
  "whatsapp",
  "whatsapp_number",
  "mobile",
  "mobile_number",
  "contact_phone",
]);
const EVENT_ID_HEADERS = new Set(["event_id", "idempotency_key", "idempotency"]);

export interface ParsedEventImportRow {
  rowNumber: number;
  eventType: string;
  phone: string;
  normalizedPhone: string;
  eventId: string;
  data: Record<string, string>;
}

export interface EventImportRowError {
  rowNumber: number;
  message: string;
}

export interface EventImportParseResult {
  records: ParsedEventImportRow[];
  errors: EventImportRowError[];
  skippedEmptyRows: number;
}

function fail(message: string, code: string, status = 400): never {
  throw new WhatsAppServiceError(message, status, code);
}

export function headerKey(value: string): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

/**
 * Extra spreadsheet columns become `data.<column>` values. Keep the key
 * predictable so the mapping path shown in the UI matches the uploaded file.
 */
export function dataKeyFromHeader(value: string): string {
  let key = String(value ?? "").trim().replace(/^data[._\s-]+/i, "");
  key = key
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!key) return "";
  if (!/^[A-Za-z]/.test(key)) key = `field_${key}`;
  return key.slice(0, 60);
}

/**
 * A small CSV parser rather than a naive split(","). Handles quoted commas,
 * escaped quotes, CRLF and a UTF-8 BOM, which are common in Excel exports.
 */
export function parseCsvRows(text: string, delimiter = ","): string[][] {
  const input = String(text ?? "").replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (inQuotes) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char === "\r") {
      // CRLF: the \n branch above finishes the row. A bare CR (old Mac or some
      // exports) is also a row terminator.
      if (input[index + 1] !== "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      }
    } else {
      field += char;
    }
  }

  if (inQuotes) {
    fail("The CSV has an unclosed quoted field.", "EVENT_IMPORT_INVALID_CSV");
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function detectDelimiter(text: string, filename: string): string {
  if (filename.toLowerCase().endsWith(".tsv")) return "\t";
  const firstLine = String(text).split(/\r?\n/, 1)[0] || "";
  const tabs = (firstLine.match(/\t/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  const semicolons = (firstLine.match(/;/g) || []).length;
  if (tabs > commas && tabs > semicolons) return "\t";
  if (semicolons > commas) return ";";
  return ",";
}

function stringifyCell(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

async function readRowsFromFile(input: {
  buffer: Buffer;
  filename: string;
}): Promise<string[][]> {
  if (!input.buffer || input.buffer.length === 0) {
    fail("The uploaded file is empty.", "EVENT_IMPORT_EMPTY_FILE");
  }
  if (input.buffer.length > MAX_EVENT_IMPORT_FILE_BYTES) {
    fail(
      `The file is larger than ${Math.floor(MAX_EVENT_IMPORT_FILE_BYTES / (1024 * 1024))} MB.`,
      "EVENT_IMPORT_FILE_TOO_LARGE",
      413,
    );
  }
  const filename = String(input.filename || "").toLowerCase();
  if (filename.endsWith(".csv") || filename.endsWith(".tsv")) {
    const text = input.buffer.toString("utf8").replace(/^\uFEFF/, "");
    if (!text.trim()) fail("The uploaded file is empty.", "EVENT_IMPORT_EMPTY_FILE");
    return parseCsvRows(text, detectDelimiter(text, filename));
  }
  if (filename.endsWith(".xlsx")) {
    try {
      const rows = await readSheet(input.buffer);
      return rows.map((row) => row.map(stringifyCell));
    } catch (error: any) {
      fail(
        "Could not read this Excel file. Save it as .xlsx or CSV and try again.",
        "EVENT_IMPORT_INVALID_XLSX",
      );
    }
  }
  if (filename.endsWith(".xls")) {
    fail(
      "Old .xls files are not supported. Save the file as .xlsx or CSV and try again.",
      "EVENT_IMPORT_UNSUPPORTED_XLS",
    );
  }
  fail(
    "Upload a .csv, .tsv, or .xlsx file.",
    "EVENT_IMPORT_UNSUPPORTED_FILE",
  );
}

function stableData(data: Record<string, string>): string {
  return Object.keys(data)
    .sort()
    .map((key) => `${key}=${data[key]}`)
    .join("\u0001");
}

/**
 * Blank spreadsheet event IDs get a deterministic key. Re-importing the same
 * row therefore does not send twice. To send a repeated reminder, include an
 * explicit event_id column with a new value.
 */
export function deterministicImportEventId(input: {
  businessId: string;
  eventType: string;
  normalizedPhone: string;
  data: Record<string, string>;
}): string {
  return `csv_${crypto
    .createHash("sha256")
    .update(
      `${input.businessId}|${input.eventType}|${input.normalizedPhone}|${stableData(input.data)}`,
    )
    .digest("hex")
    .slice(0, 40)}`;
}

export function parseEventImportRows(input: {
  rows: string[][];
  businessId: string;
  defaultCountry: CountryCode;
}): EventImportParseResult {
  const rows = Array.isArray(input.rows) ? input.rows : [];
  if (rows.length === 0) {
    fail("The file has no rows.", "EVENT_IMPORT_EMPTY_FILE");
  }

  const header = rows[0].map((cell) => stringifyCell(cell));
  const keys = header.map(headerKey);
  const eventTypeIndex = keys.findIndex((key) => EVENT_TYPE_HEADERS.has(key));
  const phoneIndex = keys.findIndex((key) => PHONE_HEADERS.has(key));
  const eventIdIndex = keys.findIndex((key) => EVENT_ID_HEADERS.has(key));

  if (eventTypeIndex < 0 || phoneIndex < 0) {
    fail(
      "The first row must include event_type and phone columns.",
      "EVENT_IMPORT_MISSING_HEADERS",
    );
  }
  const eventTypeCount = keys.filter((key) => EVENT_TYPE_HEADERS.has(key)).length;
  const phoneCount = keys.filter((key) => PHONE_HEADERS.has(key)).length;
  const eventIdCount = keys.filter((key) => EVENT_ID_HEADERS.has(key)).length;
  if (eventTypeCount > 1 || phoneCount > 1 || eventIdCount > 1) {
    fail(
      "Use one event_type, one phone, and at most one event_id column.",
      "EVENT_IMPORT_DUPLICATE_COLUMN",
    );
  }

  const dataColumns: Array<{ index: number; key: string }> = [];
  const seenDataKeys = new Set<string>();
  for (let index = 0; index < header.length; index += 1) {
    if (index === eventTypeIndex || index === phoneIndex || index === eventIdIndex) {
      continue;
    }
    if (!header[index].trim()) continue;
    const key = dataKeyFromHeader(header[index]);
    if (!key) continue;
    if (seenDataKeys.has(key)) {
      fail(
        `Two columns map to the same data field "${key}". Rename one of them.`,
        "EVENT_IMPORT_DUPLICATE_COLUMN",
      );
    }
    seenDataKeys.add(key);
    dataColumns.push({ index, key });
  }
  if (dataColumns.length > 30) {
    fail(
      "Use at most 30 extra data columns per import.",
      "EVENT_IMPORT_TOO_MANY_COLUMNS",
    );
  }

  const nonEmptyRows = rows
    .slice(1)
    .filter((row) => row.some((cell) => stringifyCell(cell).trim()));
  if (nonEmptyRows.length > MAX_EVENT_IMPORT_ROWS) {
    fail(
      `This file has ${nonEmptyRows.length} data rows. Split it into files of ${MAX_EVENT_IMPORT_ROWS} or fewer.`,
      "EVENT_IMPORT_TOO_MANY_ROWS",
    );
  }

  const records: ParsedEventImportRow[] = [];
  const errors: EventImportRowError[] = [];
  let skippedEmptyRows = 0;

  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index];
    const rowNumber = index + 1;
    if (!row.some((cell) => stringifyCell(cell).trim())) {
      skippedEmptyRows += 1;
      continue;
    }

    const eventType = stringifyCell(row[eventTypeIndex]).trim().toLowerCase();
    const phone = stringifyCell(row[phoneIndex]).trim();
    const eventIdRaw = eventIdIndex >= 0 ? stringifyCell(row[eventIdIndex]).trim() : "";

    if (!eventType) {
      errors.push({ rowNumber, message: "Event type is required." });
      continue;
    }
    if (eventType.length > 80) {
      errors.push({ rowNumber, message: "Event type is longer than 80 characters." });
      continue;
    }
    if (!phone) {
      errors.push({ rowNumber, message: "Phone is required." });
      continue;
    }
    if (eventIdRaw && !/^[A-Za-z0-9_.:-]{1,200}$/.test(eventIdRaw)) {
      errors.push({
        rowNumber,
        message:
          "Event ID can only use letters, numbers, dot, underscore, colon and hyphen (max 200).",
      });
      continue;
    }

    let normalizedPhone: string;
    try {
      normalizedPhone = normalizeWhatsAppPhone(phone, input.defaultCountry);
    } catch (error: any) {
      errors.push({
        rowNumber,
        message: `Phone is not a valid ${input.defaultCountry === "US" ? "US" : "Indian"} number: ${error?.message || "invalid number"}`,
      });
      continue;
    }

    const data: Record<string, string> = {};
    for (const column of dataColumns) {
      const value = stringifyCell(row[column.index]).trim();
      if (!value) continue;
      if (value.length > 2000) {
        errors.push({
          rowNumber,
          message: `Column "${column.key}" is longer than 2000 characters.`,
        });
        break;
      }
      data[column.key] = value;
    }
    if (errors.some((entry) => entry.rowNumber === rowNumber)) continue;

    records.push({
      rowNumber,
      eventType,
      phone,
      normalizedPhone,
      eventId:
        eventIdRaw ||
        deterministicImportEventId({
          businessId: input.businessId,
          eventType,
          normalizedPhone,
          data,
        }),
      data,
    });
  }

  return { records, errors, skippedEmptyRows };
}

async function defaultCountryForBusiness(businessId: string): Promise<CountryCode> {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { country: true },
  });
  if (!business) {
    fail("Business not found.", "BUSINESS_NOT_FOUND", 404);
  }
  return toCountryCode(business.country) ?? "IN";
}

async function ensureImportSource(businessId: string, createdBy?: string | null) {
  const existing = await prisma.whatsAppEventSource.findFirst({
    where: { businessId, name: CSV_IMPORT_SOURCE_NAME },
  });
  if (existing) {
    if (existing.active) return existing;
    return prisma.whatsAppEventSource.update({
      where: { id: existing.id },
      data: { active: true },
    });
  }
  const created = await createEventSource({
    businessId,
    name: CSV_IMPORT_SOURCE_NAME,
    createdBy: createdBy || null,
    system: true,
  });
  const source = await prisma.whatsAppEventSource.findUnique({
    where: { id: created.source.id },
  });
  if (!source) fail("Could not create the CSV import source.", "EVENT_IMPORT_SOURCE_FAILED", 500);
  return source;
}

export async function previewEventImport(input: {
  businessId: string;
  buffer: Buffer;
  filename: string;
}) {
  const rows = await readRowsFromFile(input);
  const defaultCountry = await defaultCountryForBusiness(input.businessId);
  const parsed = parseEventImportRows({
    rows,
    businessId: input.businessId,
    defaultCountry,
  });

  const [mappings, contacts, connection] = await Promise.all([
    prisma.whatsAppEventMapping.findMany({
      where: { businessId: input.businessId, active: true },
      select: { eventType: true },
    }),
    (() => {
      const phones = Array.from(new Set(parsed.records.map((record) => record.normalizedPhone)));
      if (phones.length === 0) return Promise.resolve([]);
      return prisma.whatsAppContact.findMany({
        where: { businessId: input.businessId, phone: { in: phones } },
        select: {
          phone: true,
          name: true,
          consentStatus: true,
          marketingOptIn: true,
          marketingOptOut: true,
        },
      });
    })(),
    prisma.whatsAppConnection.findUnique({
      where: { businessId: input.businessId },
      select: { status: true },
    }),
  ]);

  const mappedEventTypes = new Set(mappings.map((mapping) => mapping.eventType.toLowerCase()));
  const contactByPhone = new Map(contacts.map((contact) => [contact.phone, contact]));
  const eventTypes = Array.from(new Set(parsed.records.map((record) => record.eventType)));
  const missingMappings = eventTypes.filter((eventType) => !mappedEventTypes.has(eventType));

  return {
    dryRun: true as const,
    fileName: input.filename,
    summary: {
      totalRows: rows.length - 1,
      validRows: parsed.records.length,
      invalidRows: parsed.errors.length,
      skippedEmptyRows: parsed.skippedEmptyRows,
      eventTypes,
      missingMappings,
      contactsFound: new Set(
        parsed.records
          .filter((record) => contactByPhone.has(record.normalizedPhone))
          .map((record) => record.normalizedPhone),
      ).size,
      whatsappConnectionStatus: connection?.status || "NOT_CONNECTED",
    },
    preview: parsed.records.slice(0, 20).map((record) => {
      const contact = contactByPhone.get(record.normalizedPhone);
      return {
        rowNumber: record.rowNumber,
        eventType: record.eventType,
        phone: record.phone,
        eventId: record.eventId,
        dataKeys: Object.keys(record.data),
        mapping: mappedEventTypes.has(record.eventType),
        contact: contact
          ? {
              name: contact.name,
              consentStatus: contact.consentStatus,
              marketingOptIn: contact.marketingOptIn,
              marketingOptOut: contact.marketingOptOut,
            }
          : null,
      };
    }),
    errors: parsed.errors.slice(0, 50),
  };
}

export async function importEventRows(input: {
  businessId: string;
  buffer: Buffer;
  filename: string;
  createdBy?: string | null;
}) {
  const rows = await readRowsFromFile(input);
  const defaultCountry = await defaultCountryForBusiness(input.businessId);
  const parsed = parseEventImportRows({
    rows,
    businessId: input.businessId,
    defaultCountry,
  });

  if (parsed.records.length === 0) {
    return {
      dryRun: false as const,
      source: null,
      summary: {
        totalRows: rows.length - 1,
        validRows: 0,
        invalidRows: parsed.errors.length,
        skippedEmptyRows: parsed.skippedEmptyRows,
        queued: 0,
        duplicates: 0,
        skipped: 0,
        failed: 0,
      },
      results: [],
      errors: parsed.errors.slice(0, 50),
    };
  }

  const source = await ensureImportSource(input.businessId, input.createdBy);
  const secret = decrypt({
    encrypted: source.secretCiphertext,
    iv: source.secretIv,
    tag: source.secretTag,
  });

  const results: Array<{
    rowNumber: number;
    eventId: string;
    eventType: string;
    status: string;
    duplicate: boolean;
    reason: string | null;
    code?: string | null;
  }> = new Array(parsed.records.length);

  let cursor = 0;
  async function worker() {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= parsed.records.length) return;
      const record = parsed.records[index];
      const timestamp = String(Math.floor(Date.now() / 1000));
      const sortedData = Object.fromEntries(
        Object.keys(record.data)
          .sort()
          .map((key) => [key, record.data[key]]),
      );
      const body = Buffer.from(
        JSON.stringify({
          eventType: record.eventType,
          contact: { phone: record.normalizedPhone },
          data: sortedData,
          source: "csv_import",
        }),
        "utf8",
      );
      try {
        const outcome = await handleExternalEvent({
          rawBody: body,
          headers: {
            "x-beyondvyu-source": source.id,
            "x-beyondvyu-event-id": record.eventId,
            "x-beyondvyu-timestamp": timestamp,
            "x-beyondvyu-signature": signEventPayload(secret, timestamp, body),
          },
        });
        results[index] = {
          rowNumber: record.rowNumber,
          eventId: record.eventId,
          eventType: record.eventType,
          status: outcome.status,
          duplicate: Boolean(outcome.duplicate),
          reason: (outcome as any).reason || null,
        };
      } catch (error: any) {
        results[index] = {
          rowNumber: record.rowNumber,
          eventId: record.eventId,
          eventType: record.eventType,
          status: "ERROR",
          duplicate: false,
          reason: String(error?.message || "Import failed").slice(0, 300),
          code: error?.code || null,
        };
      }
    }
  }

  // Four concurrent workers keep a 200-row import inside a normal request
  // window without creating an unbounded burst against the database.
  await Promise.all(
    Array.from({ length: Math.min(4, parsed.records.length) }, () => worker()),
  );

  const summary = {
    totalRows: rows.length - 1,
    validRows: parsed.records.length,
    invalidRows: parsed.errors.length,
    skippedEmptyRows: parsed.skippedEmptyRows,
    queued: results.filter((result) => result.status === "QUEUED" && !result.duplicate).length,
    duplicates: results.filter((result) => result.status === "QUEUED" && result.duplicate).length,
    skipped: results.filter((result) => result.status === "SKIPPED").length,
    failed: results.filter((result) => result.status === "ERROR" || result.status === "FAILED").length,
  };

  return {
    dryRun: false as const,
    source: { id: source.id, name: source.name },
    summary,
    results: results.slice(0, 50),
    errors: parsed.errors.slice(0, 50),
  };
}
