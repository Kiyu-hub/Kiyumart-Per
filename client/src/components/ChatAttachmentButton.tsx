import { useRef } from "react";
import { Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ChatAttachmentButtonProps {
  onSelect: (file: File) => void | Promise<void>;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}

export default function ChatAttachmentButton({
  onSelect,
  disabled = false,
  className,
  "aria-label": ariaLabel = "Attach a file",
}: ChatAttachmentButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.txt,.csv,.rtf"
        className="hidden"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void onSelect(file);
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={className}
        aria-label={ariaLabel}
        title={ariaLabel}
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        <Paperclip className="h-4 w-4" />
      </Button>
    </>
  );
}
