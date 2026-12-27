export interface ProductImportRow {
  rowNumber: number;
  name: string;
  description: string;
  price: string;
  stock: number;
  deliveryDuration: string;
  categoryId: string;
  images: string[];
  costPrice: string;
  discount: number;
  tags: string[];
  dynamicFields: Record<string, unknown>;
  errors: string[];
  result?: "imported" | "failed";
  resultMessage?: string;
}

const REQUIRED_COLUMNS = [
  "name",
  "description",
  "price",
  "stock",
  "deliveryduration",
  "image1",
  "image2",
  "image3",
];

function parseCsvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === ",") {
      row.push(field);
      field = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error("The CSV has a quoted field that was not closed.");
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function isDecimal(value: string): boolean {
  return /^\d+(?:\.\d{1,2})?$/.test(value);
}

export function parseProductCsv(input: string): ProductImportRow[] {
  const rows = parseCsvRows(input);
  if (rows.length < 2) throw new Error("Add a header row and at least one product row.");
  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const duplicates = headers.filter((header, index) => header && headers.indexOf(header) !== index);
  if (duplicates.length) throw new Error(`Duplicate column: ${duplicates[0]}.`);
  const missing = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length) throw new Error(`Missing required columns: ${missing.join(", ")}.`);

  const column = (cells: string[], key: string) => {
    const index = headers.indexOf(key.toLowerCase());
    return index < 0 ? "" : String(cells[index] || "").trim();
  };

  return rows.slice(1).map((cells, index) => {
    const errors: string[] = [];
    if (cells.length > headers.length && cells.slice(headers.length).some((cell) => cell.trim())) {
      errors.push("Row has more values than the header.");
    }
    const name = column(cells, "name");
    const description = column(cells, "description");
    const price = column(cells, "price");
    const rawStock = column(cells, "stock");
    const deliveryDuration = column(cells, "deliveryDuration");
    const rawDiscount = column(cells, "discount");
    const costPrice = column(cells, "costPrice");
    const images = Array.from({ length: 8 }, (_, imageIndex) => column(cells, `image${imageIndex + 1}`)).filter(Boolean);
    const rawTags = column(cells, "tags");
    let dynamicFields: Record<string, unknown> = {};
    const rawDynamicFields = column(cells, "dynamicFields");

    if (name.length < 3) errors.push("Name must have at least 3 characters.");
    if (!description) errors.push("Description is required.");
    if (!isDecimal(price) || Number(price) <= 0) errors.push("Price must be a positive number with up to two decimal places.");
    if (!/^\d+$/.test(rawStock)) errors.push("Stock must be a whole number of zero or more.");
    if (!deliveryDuration) errors.push("Delivery duration is required.");
    if (images.length < 3) errors.push("Add at least three image URLs.");
    if (images.some((image) => !isHttpUrl(image))) errors.push("Every image must be an HTTP or HTTPS URL.");
    if (rawDiscount && (!/^\d+$/.test(rawDiscount) || Number(rawDiscount) > 100)) errors.push("Discount must be a whole number from 0 to 100.");
    if (costPrice && (!isDecimal(costPrice) || Number(costPrice) < 0)) errors.push("Cost price must be zero or a positive number with up to two decimal places.");
    if (rawDynamicFields) {
      try {
        const parsed = JSON.parse(rawDynamicFields);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          errors.push("Dynamic fields must be a JSON object.");
        } else {
          dynamicFields = parsed as Record<string, unknown>;
        }
      } catch {
        errors.push("Dynamic fields must be valid JSON.");
      }
    }

    return {
      rowNumber: index + 2,
      name,
      description,
      price,
      stock: /^\d+$/.test(rawStock) ? Number(rawStock) : 0,
      deliveryDuration,
      categoryId: column(cells, "categoryId"),
      images,
      costPrice,
      discount: rawDiscount && /^\d+$/.test(rawDiscount) ? Number(rawDiscount) : 0,
      tags: rawTags ? rawTags.split("|").map((tag) => tag.trim()).filter(Boolean) : [],
      dynamicFields,
      errors,
    };
  });
}

export const PRODUCT_IMPORT_TEMPLATE = [
  "name,description,price,stock,deliveryDuration,categoryId,image1,image2,image3,image4,image5,image6,image7,image8,costPrice,discount,tags,dynamicFields",
  "Sample shirt,Comfortable cotton shirt,120.00,25,2-4 business days,,https://example.com/front.jpg,https://example.com/back.jpg,https://example.com/detail.jpg,,,,,,,0,,{}",
].join("\r\n");
