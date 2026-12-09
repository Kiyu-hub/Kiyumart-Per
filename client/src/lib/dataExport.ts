export interface ExportColumn {
  key: string;
  label: string;
  alignRight?: boolean;
}

export type ExportRow = Record<string, unknown>;

const cellText = (value: unknown) => {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const csvCell = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  const text = cellText(value);
  const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
};

export function buildExportCsv(columns: ExportColumn[], rows: ExportRow[]): string {
  const header = columns.map((column) => csvCell(column.label)).join(",");
  const body = rows.map((row) => columns.map((column) => csvCell(row[column.key])).join(","));
  return `\uFEFF${[header, ...body].join("\r\n")}`;
}

const xmlEscape = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const excelCell = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<Cell><Data ss:Type="Number">${value}</Data></Cell>`;
  }
  return `<Cell><Data ss:Type="String">${xmlEscape(cellText(value))}</Data></Cell>`;
};

export function buildExcelXml(title: string, columns: ExportColumn[], rows: ExportRow[]): string {
  const sheetName = (title.replace(/[\\/*?:[\]]/g, " ").replace(/\s+/g, " ").trim() || "Report").slice(0, 31);
  const header = `<Row>${columns.map((column) => excelCell(column.label)).join("")}</Row>`;
  const body = rows
    .map((row) => `<Row>${columns.map((column) => excelCell(row[column.key])).join("")}</Row>`)
    .join("");

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="${xmlEscape(sheetName)}">
    <Table>${header}${body}</Table>
  </Worksheet>
</Workbook>`;
}

export function downloadTextFile(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
