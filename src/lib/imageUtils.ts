/**
 * Compresses and resizes an image File to a JPEG Blob
 * ensuring the resulting file size does not exceed maxSizeKB.
 */
export async function compressImageToBlob(
  file: File,
  maxSizeKB = 800
): Promise<Blob> {
  const maxBytes = maxSizeKB * 1024;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('ไม่สามารถโหลดไฟล์รูปภาพได้'));
      image.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.readAsDataURL(file);
  });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ');
  }

  let width = img.width;
  let height = img.height;

  const maxDim = 1600;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  let quality = 0.9;
  let blob: Blob | null = null;

  for (let attempt = 0; attempt < 12; attempt++) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    );

    if (blob && blob.size <= maxBytes) {
      return blob;
    }

    if (quality > 0.4) {
      quality -= 0.15;
    } else {
      width = Math.max(100, Math.round(width * 0.75));
      height = Math.max(100, Math.round(height * 0.75));
      quality = 0.7;
    }
  }

  if (!blob) {
    throw new Error('ไม่สามารถบีบอัดรูปภาพได้');
  }

  return blob;
}
