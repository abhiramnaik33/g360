import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { HttpError } from "../lib/errors.js";

/**
 * Local file storage for evidence and documents.
 *
 * The extension comes from a MIME whitelist, never from the client-supplied
 * filename, so a caller cannot write an executable extension or traverse out of
 * the upload directory. Swap this one file for object storage in production.
 */

const MAX_BYTES = 5 * 1024 * 1024;

/** Video runs larger than a photo by its nature, so it gets its own ceiling. */
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * Section 6 accepts a photo or a short video as citizen evidence. Only
 * container formats a browser can both record and play back are allowed, so a
 * clip captured on a phone plays for the officer who receives it.
 */
const VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

const EVIDENCE_TYPES: Record<string, string> = { ...IMAGE_TYPES, ...VIDEO_TYPES };

const DOCUMENT_TYPES: Record<string, string> = { ...IMAGE_TYPES, "application/pdf": "pdf" };

const UPLOAD_ROOT = path.join(process.cwd(), "uploads");

export type StoredFile = {
  filePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

export async function saveDataUrl(
  dataUrl: string,
  folder: "complaints" | "inspections" | "documents",
): Promise<StoredFile> {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,([\s\S]+)$/.exec(dataUrl);
  if (!match) throw new HttpError("Malformed file upload", 400);

  const [, mimeType, base64] = match;
  const allowed =
    folder === "documents"
      ? DOCUMENT_TYPES
      : folder === "complaints"
        ? EVIDENCE_TYPES
        : IMAGE_TYPES;
  const extension = allowed[mimeType];
  if (!extension) {
    throw new HttpError(
      folder === "documents"
        ? "Documents must be a PDF, JPEG, PNG or WebP file"
        : folder === "complaints"
          ? "Evidence must be a JPEG, PNG or WebP image, or an MP4, WebM or MOV video"
          : "Only JPEG, PNG and WebP images can be uploaded",
      415,
    );
  }

  const buffer = Buffer.from(base64, "base64");
  const isVideo = mimeType.startsWith("video/");
  const ceiling = isVideo ? MAX_VIDEO_BYTES : MAX_BYTES;
  if (buffer.byteLength > ceiling) {
    throw new HttpError(
      isVideo ? "Video must be 20 MB or smaller" : "File must be 5 MB or smaller",
      413,
    );
  }
  if (buffer.byteLength === 0) throw new HttpError("Uploaded file is empty", 400);

  const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${extension}`;
  const directory = path.join(UPLOAD_ROOT, folder);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, name), buffer);

  return {
    filePath: `/uploads/${folder}/${name}`,
    fileName: name,
    mimeType,
    sizeBytes: buffer.byteLength,
  };
}
