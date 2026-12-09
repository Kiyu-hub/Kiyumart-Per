import { useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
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

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={`${title} export options`}>
      <Button variant="outline" size="sm" onClick={() => void exportReport("csv")} disabled={disabled || exporting !== null}>
        <Download className="mr-2 h-4 w-4" />
        {exporting === "csv" ? "Preparing…" : "CSV"}
      </Button>
      <Button variant="outline" size="sm" onClick={() => void exportReport("excel")} disabled={disabled || exporting !== null}>
        <FileSpreadsheet className="mr-2 h-4 w-4" />
        {exporting === "excel" ? "Preparing…" : "Excel"}
      </Button>
      <Button variant="outline" size="sm" onClick={() => void exportReport("pdf")} disabled={disabled || exporting !== null}>
        <FileText className="mr-2 h-4 w-4" />
        {exporting === "pdf" ? "Preparing…" : "PDF"}
      </Button>
    </div>
  );
}
