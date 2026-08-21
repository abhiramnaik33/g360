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

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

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
  const allowed = folder === "documents" ? DOCUMENT_TYPES : IMAGE_TYPES;
  const extension = allowed[mimeType];
  if (!extension) {
    throw new HttpError(
      folder === "documents"
        ? "Documents must be a PDF, JPEG, PNG or WebP file"
        : "Only JPEG, PNG and WebP images can be uploaded",
      415,
    );
  }

  const buffer = Buffer.from(base64, "base64");
  if (buffer.byteLength > MAX_BYTES) throw new HttpError("File must be 5 MB or smaller", 413);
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
