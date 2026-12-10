import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type ExportingFormat = "none" | "csv" | "excel" | "pdf";

interface ReportDownloadMenuProps {
  exporting: ExportingFormat;
  compact?: boolean;
  onCsv: () => void;
  onExcel: () => void;
  onPdf: () => void;
}

export function ReportDownloadMenu({
  exporting,
  compact = false,
  onCsv,
  onExcel,
  onPdf,
}: ReportDownloadMenuProps) {
  const isExporting = exporting !== "none";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={compact ? "ghost" : "outline"}
          size={compact ? "icon" : "sm"}
          className={compact ? "h-11 w-11" : "gap-2"}
          aria-label="Download analytics"
          title="Download analytics"
          disabled={isExporting}
        >
          {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          {!compact && (isExporting ? `Preparing ${exporting.toUpperCase()}…` : "Download")}
          {!compact && <ChevronDown className="h-3.5 w-3.5 opacity-70" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>Download report</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={isExporting} onSelect={onCsv}>
          <FileText />
          CSV
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isExporting} onSelect={onExcel}>
          <FileSpreadsheet />
          Excel
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isExporting} onSelect={onPdf}>
          <FileText />
          PDF
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
