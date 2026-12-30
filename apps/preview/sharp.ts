import { Buffer } from 'buffer';
export default function raster(bytes) {
  let width,
    format = 'image/webp';
  return {
    rotate() {
      return this;
    },
    resize(o) {
      width = o.width;
      return this;
    },
    webp() {
      return this;
    },
    flatten() {
      return this;
    },
    png() {
      format = 'image/png';
      return this;
    },
    async toBuffer() {
      const src = URL.createObjectURL(
        new Blob([bytes], { type: format === 'image/png' ? 'image/svg+xml' : '' }),
      );
      try {
        const image = new Image();
        image.src = src;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(width || Infinity, image.width);
        canvas.height = Math.round((image.height * canvas.width) / image.width);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, format));
        return Buffer.from(await blob.arrayBuffer());
      } finally {
        URL.revokeObjectURL(src);
      }
    },
  };
}
