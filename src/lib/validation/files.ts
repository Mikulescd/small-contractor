import { z } from "zod";

import { MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD } from "@/lib/files/rules";

export const uploadedFileSchema = z.object({
  storagePath: z.string().min(1).max(300),
  thumbPath: z.string().max(300).nullable(),
  fileName: z.string().trim().min(1).max(255),
  contentType: z.string().min(1).max(150),
  sizeBytes: z.number().int().min(1).max(MAX_FILE_BYTES),
});
export type UploadedFile = z.infer<typeof uploadedFileSchema>;

export const recordFilesSchema = z.array(uploadedFileSchema).min(1).max(MAX_FILES_PER_UPLOAD);
