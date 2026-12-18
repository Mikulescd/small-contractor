/**
 * Browser-only: shrink a phone photo before upload (a 4–8 MB camera shot becomes ~300–600 KB),
 * which matters on job-site cellular. Returns null if the browser can't decode the image
 * (e.g. HEIC outside Safari); the caller then uploads the original.
 */
export async function resizeImage(file: Blob, maxSide: number, quality: number, type: "image/jpeg" | "image/png" = "image/jpeg"): Promise<Blob | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    if (type === "image/jpeg") {
      ctx.fillStyle = "#fff"; // transparent PNGs become white, not black, as JPEG
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  } finally {
    bitmap.close();
  }
}
