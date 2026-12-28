export interface DetectedImageColor {
  name: string;
  hex: string;
}

export function nameColorFromRgb(red: number, green: number, blue: number): string {
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const delta = maximum - minimum;

  if (maximum < 38) return "Black";
  if (minimum > 232) return "White";
  if (delta < 18) return maximum > 185 ? "Light gray" : "Gray";

  let hue = 0;
  if (maximum === red) hue = ((green - blue) / delta) % 6;
  else if (maximum === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  hue = (hue * 60 + 360) % 360;

  if (hue < 15 || hue >= 345) return maximum < 145 ? "Brown" : "Red";
  if (hue < 40) return maximum < 145 ? "Brown" : "Orange";
  if (hue < 65) return "Yellow";
  if (hue < 160) return "Green";
  if (hue < 195) return "Teal";
  if (hue < 255) return "Blue";
  if (hue < 290) return "Purple";
  return "Pink";
}

export async function detectDominantImageColor(file: File): Promise<DetectedImageColor> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 40;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Color detection is unavailable in this browser.");

    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const allColors = new Map<number, { count: number; red: number; green: number; blue: number }>();
    const foregroundColors = new Map<number, { count: number; red: number; green: number; blue: number }>();

    for (let index = 0; index < pixels.length; index += 4) {
      const red = pixels[index];
      const green = pixels[index + 1];
      const blue = pixels[index + 2];
      if (pixels[index + 3] < 100) continue;

      const key = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4);
      const bucket = allColors.get(key) || { count: 0, red: 0, green: 0, blue: 0 };
      bucket.count += 1;
      bucket.red += red;
      bucket.green += green;
      bucket.blue += blue;
      allColors.set(key, bucket);

      const maximum = Math.max(red, green, blue);
      const minimum = Math.min(red, green, blue);
      const likelyNeutralBackground = maximum > 135 && maximum - minimum < 24;
      if (likelyNeutralBackground) continue;

      const foregroundBucket = foregroundColors.get(key) || { count: 0, red: 0, green: 0, blue: 0 };
      foregroundBucket.count += 1;
      foregroundBucket.red += red;
      foregroundBucket.green += green;
      foregroundBucket.blue += blue;
      foregroundColors.set(key, foregroundBucket);
    }

    const buckets = foregroundColors.size > 0 ? foregroundColors : allColors;
    const dominant = Array.from(buckets.values()).sort((left, right) => right.count - left.count)[0];
    if (!dominant) throw new Error("No visible image color was detected.");

    const red = Math.round(dominant.red / dominant.count);
    const green = Math.round(dominant.green / dominant.count);
    const blue = Math.round(dominant.blue / dominant.count);
    const hex = `#${[red, green, blue].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
    return { name: nameColorFromRgb(red, green, blue), hex };
  } finally {
    bitmap.close();
  }
}
