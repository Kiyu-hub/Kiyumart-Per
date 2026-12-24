import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getCloudinaryMediaRotation,
  isCloudinaryMediaUrl,
  rotateCloudinaryMediaUrl,
} from "@/lib/cloudinaryMedia";

export default function MediaRotationButton({
  value,
  onChange,
  disabled = false,
  compact = false,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  if (!value) return null;

  const supported = isCloudinaryMediaUrl(value);
  const nextAngle = (getCloudinaryMediaRotation(value) + 90) % 360 || 90;

  return (
    <Button
      type="button"
      variant="outline"
      size={compact ? "icon" : "sm"}
      disabled={disabled || !supported}
      title={supported ? `Rotate media ${nextAngle} degrees clockwise` : "Rotation is available for Cloudinary-hosted media"}
      aria-label={supported ? `Rotate media ${nextAngle} degrees clockwise` : "Rotation is available for Cloudinary-hosted media"}
      className={compact ? "h-7 w-7 bg-background/90 p-0" : undefined}
      onClick={() => {
        const rotatedUrl = rotateCloudinaryMediaUrl(value, nextAngle);
        if (rotatedUrl) onChange(rotatedUrl);
      }}
    >
      <RotateCw className={compact ? "h-3.5 w-3.5" : "mr-1.5 h-4 w-4"} />
      {compact ? null : "Rotate"}
    </Button>
  );
}
