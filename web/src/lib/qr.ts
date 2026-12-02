// Local QR decoding. The image never leaves the browser; the decoded text is only
// inserted into the message box as data (the link is NOT opened).
export const QR_MAX_BYTES = 5_000_000;

export async function decodeQrFromFile(file) {
  if (file.size > QR_MAX_BYTES) throw new Error("too_large");
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("type");
  const { default: jsQR } = await import("jsqr");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const res = jsQR(img.data, w, h);
  return res?.data ? res.data.slice(0, 2000) : null;
}
