/** Crops a signature canvas to the ink bounds, dropping empty canvas around the stroke. */
export function cropSignatureCanvas(canvas: HTMLCanvasElement): string {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return "";

  const { width, height } = canvas;
  const image = context.getImageData(0, 0, width, height);
  const { data } = image;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const alpha = data[offset + 3];
      const ink =
        alpha > 24 && data[offset] + data[offset + 1] + data[offset + 2] < 690;
      if (!ink) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }

  if (maxX < minX || maxY < minY) return "";

  const pad = Math.max(6, Math.round(Math.max(maxX - minX, maxY - minY) * 0.06));
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(width, maxX + pad + 1) - cropX;
  const cropH = Math.min(height, maxY + pad + 1) - cropY;

  const cropped = document.createElement("canvas");
  cropped.width = Math.max(1, cropW);
  cropped.height = Math.max(1, cropH);
  const croppedContext = cropped.getContext("2d");
  if (!croppedContext) return "";
  croppedContext.clearRect(0, 0, cropped.width, cropped.height);
  croppedContext.drawImage(
    canvas,
    cropX,
    cropY,
    cropW,
    cropH,
    0,
    0,
    cropW,
    cropH,
  );
  return cropped.toDataURL("image/png");
}
