/**
 * imageProcessor.js: de archivo a píxeles. El dibujo se hace en lineArt.js.
 */

/**
 * Load an image from a File object
 * @param {File} file - Image file
 * @returns {Promise<HTMLImageElement>} Loaded image
 */
export function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Failed to load image"));
      img.src = event.target.result;
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

// Píxeles de la imagen con el lado mayor en 800 px: a tamaño carta da ~4 px/mm,
// de sobra para contornos vectoriales, y el trazado tarda 1–3 s.
export function imagePixels(image, side = 800) {
  const w0 = image.naturalWidth || image.width, h0 = image.naturalHeight || image.height, k = side / Math.max(w0, h0);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(8, Math.round(w0 * k));
  canvas.height = Math.max(8, Math.round(h0 * k));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = canvas.height = 0;
  return { data, width, height };
}
