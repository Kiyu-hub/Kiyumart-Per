import { useState } from "react";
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
import { useToast } from "@/hooks/use-toast";
import { downloadReportPdf } from "@/lib/reportPdf";
import { logReportActivity } from "@/lib/reporting";
import {
  buildExcelXml,
  buildExportCsv,
  downloadTextFile,
  type ExportColumn,
  type ExportRow,
} from "@/lib/dataExport";

interface DataExportButtonsProps {
  title: string;
  fileName: string;
  reportType: string;
  columns: ExportColumn[];
  rows: ExportRow[];
  summary?: Array<[string, string]>;
  disabled?: boolean;
  compact?: boolean;
}

type ExportFormat = "csv" | "excel" | "pdf";

export function DataExportButtons({
  title,
  fileName,
  reportType,
  columns,
  rows,
  summary = [],
  disabled = false,
  compact = false,
}: DataExportButtonsProps) {
  const { toast } = useToast();
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const baseName = fileName.replace(/\.(csv|xls|pdf)$/i, "");

  const exportReport = async (format: ExportFormat) => {
    if (exporting) return;
    setExporting(format);
    try {
      await logReportActivity({ action: "request", reportType, format, status: "success" });
      if (format === "csv") {
        downloadTextFile(buildExportCsv(columns, rows), `${baseName}.csv`, "text/csv;charset=utf-8");
      } else if (format === "excel") {
        downloadTextFile(
          buildExcelXml(title, columns, rows),
          `${baseName}.xls`,
          "application/vnd.ms-excel;charset=utf-8",
        );
      } else {
        await downloadReportPdf({
          title,
          summary,
          tables: [{
            title: "Records",
            columns: columns.map((column) => column.label),
            rows: rows.map((row) => columns.map((column) => String(row[column.key] ?? ""))),
            alignRight: columns.flatMap((column, index) => column.alignRight ? [index] : []),
            empty: "No records match the selected filters.",
          }],
          fileName: `${baseName}.pdf`,
        });
      }
      await logReportActivity({ action: "generate", reportType, format, status: "success" });
      await logReportActivity({ action: "download", reportType, format, status: "success" });
      toast({ title: `${format === "excel" ? "Excel" : format.toUpperCase()} export downloaded` });
    } catch (error) {
      await logReportActivity({ action: "generate", reportType, format, status: "failed" });
      toast({
        title: "Export failed",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setExporting(null);
    }
  };

  const isExporting = exporting !== null;
  const formatLabel = exporting === "excel" ? "Excel" : exporting?.toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size={compact ? "icon" : "sm"}
          className={compact ? "h-11 w-11" : "gap-2"}
          aria-label={`Export ${title}`}
          title={`Export ${title}`}
          data-testid="button-data-export-menu"
          disabled={disabled || isExporting}
        >
          {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          {!compact && (isExporting ? `Preparing ${formatLabel}…` : "Export")}
          {!compact && <ChevronDown className="h-3.5 w-3.5 opacity-70" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>Export {title}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={disabled || isExporting} onSelect={() => void exportReport("csv")}>
          <FileText />
          CSV
        </DropdownMenuItem>
        <DropdownMenuItem disabled={disabled || isExporting} onSelect={() => void exportReport("excel")}>
          <FileSpreadsheet />
          Excel
        </DropdownMenuItem>
        <DropdownMenuItem disabled={disabled || isExporting} onSelect={() => void exportReport("pdf")}>
          <FileText />
          PDF
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
