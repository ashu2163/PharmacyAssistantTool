const MAX_IMAGE_CHARS = 9_000_000;

export type ChatPayload =
  | {
      text: string;
      imageUrl?: string;
      imageBase64?: string;
      imageMimeType?: string;
      /** Simulator default sim:default; WhatsApp: wa:+... from `from`. */
      customerRef: string;
    }
  | { error: string; status: number };

const DEFAULT_CUSTOMER_REF = "sim:default";

export function normalizeCustomerRef(body: Record<string, unknown>): string {
  const from =
    typeof body.from === "string"
      ? body.from.trim()
      : typeof body.customerRef === "string"
        ? body.customerRef.trim()
        : "";
  if (from) return from.slice(0, 120);
  return DEFAULT_CUSTOMER_REF;
}

export function parseChatPayload(body: unknown): ChatPayload {
  if (!body || typeof body !== "object") {
    return { error: "JSON body required", status: 400 };
  }
  const o = body as Record<string, unknown>;
  const text = typeof o.text === "string" ? o.text : "";
  const imageUrl = typeof o.imageUrl === "string" ? o.imageUrl.trim() : "";
  const imageBase64 = typeof o.imageBase64 === "string" ? o.imageBase64.trim() : "";
  const imageMimeType =
    typeof o.imageMimeType === "string" ? o.imageMimeType.trim() : "";

  if (!text.trim() && !imageUrl && !imageBase64) {
    return {
      error: "Send text and/or imageUrl or imageBase64 (prescription photo).",
      status: 400,
    };
  }

  if (imageBase64.length > MAX_IMAGE_CHARS) {
    return { error: "Image payload too large", status: 413 };
  }

  return {
    text,
    customerRef: normalizeCustomerRef(o),
    ...(imageUrl ? { imageUrl } : {}),
    ...(imageBase64 ? { imageBase64, ...(imageMimeType ? { imageMimeType } : {}) } : {}),
  };
}
