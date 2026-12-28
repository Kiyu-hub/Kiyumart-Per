import type { DetectedImageColor } from "@/lib/imageColorDetection";
import { getDetectedColorGroups } from "@/lib/productColorInventory";

export function DetectedColorInventory({
  images,
  suggestions,
  colorNames,
  stockByColor,
  onColorChange,
  onStockChange,
}: {
  images: string[];
  suggestions: Record<string, DetectedImageColor | null>;
  colorNames: Record<string, string>;
  stockByColor: Record<string, string>;
  onColorChange: (image: string, value: string) => void;
  onStockChange: (colorKey: string, value: string) => void;
}) {
  const groups = getDetectedColorGroups(images, suggestions, colorNames);
  if (images.length === 0) return null;

  return (
    <section className="space-y-4 rounded-xl border border-border p-4" aria-label="Color options and stock">
      <div>
        <h3 className="text-sm font-semibold">Review colors and set stock</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Check or edit the suggested color for each photo. Photos with the same color share one stock quantity.
        </p>
      </div>
      <div className="space-y-3">
        {images.map((image, index) => {
          const suggestion = suggestions[image];
          const value = colorNames[image] ?? suggestion?.name ?? "";
          return (
            <div key={`${image}-${index}`} className="flex items-center gap-3">
              <img src={image} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-border object-cover" />
              <div className="min-w-0 flex-1">
                <label htmlFor={`product-photo-color-${index}`} className="text-xs text-muted-foreground">
                  {suggestion?.name ? `Suggested: ${suggestion.name}` : "No color detected — enter a color"}
                </label>
                <input
                  id={`product-photo-color-${index}`}
                  aria-label={`Color for photo ${index + 1}`}
                  value={value}
                  onChange={(event) => onColorChange(image, event.target.value)}
                  placeholder="Enter color"
                  className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>
          );
        })}
      </div>
      {groups.length > 0 && (
        <div className="space-y-3 border-t border-border pt-4">
          {groups.map((group) => (
            <div key={group.key} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{group.name}</div>
                <div className="text-xs text-muted-foreground">
                  {group.images.length} photo{group.images.length === 1 ? "" : "s"}
                </div>
              </div>
              <label className="w-32 shrink-0">
                <span className="sr-only">Stock quantity for {group.name}</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  aria-label={`Stock quantity for ${group.name}`}
                  value={stockByColor[group.key] ?? ""}
                  onChange={(event) => onStockChange(group.key, event.target.value)}
                  placeholder="Quantity"
                  className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
