import type { DetectedImageColor } from "./imageColorDetection";

export interface DetectedColorGroup {
  key: string;
  name: string;
  images: string[];
}

export function getDetectedColorGroups(
  images: string[],
  suggestions: Record<string, DetectedImageColor | null>,
  colorNames: Record<string, string>,
): DetectedColorGroup[] {
  const groups = new Map<string, DetectedColorGroup>();
  for (const image of images) {
    const name = (colorNames[image] ?? suggestions[image]?.name ?? "").trim();
    const key = name.toLocaleLowerCase();
    if (!key) continue;
    const group = groups.get(key) || { key, name, images: [] };
    group.images.push(image);
    groups.set(key, group);
  }
  return Array.from(groups.values());
}
