import { parseProductCsv } from "./productCsv";

let failures = 0;
function check(condition: boolean, message: string) {
  if (condition) console.log(`✓ ${message}`);
  else {
    failures += 1;
    console.error(`✗ ${message}`);
  }
}

const parsed = parseProductCsv([
  "\uFEFFname,description,price,stock,deliveryDuration,image1,image2,image3,tags",
  '"Summer shirt","Light, breathable shirt",125.50,12,2-3 days,https://x.test/1,https://x.test/2,https://x.test/3,"summer|cotton"',
].join("\r\n"));
check(parsed[0]?.description === "Light, breathable shirt", "parses quoted commas and a UTF-8 BOM");
check(parsed[0]?.images.length === 3 && parsed[0]?.tags.join(",") === "summer,cotton", "parses image URL columns and pipe-separated tags");

const invalid = parseProductCsv([
  "name,description,price,stock,deliveryDuration,image1,image2,image3",
  "AB,,not-money,-1,,file://one,https://x.test/2,https://x.test/3",
].join("\n"));
check(invalid[0]?.errors.length >= 5, "reports row-level validation issues before upload");

let rejectedUnclosedQuote = false;
try {
  parseProductCsv('name,description,price,stock,deliveryDuration,image1,image2,image3\n"unclosed,desc,10,1,1 day,https://a,https://b,https://c');
} catch {
  rejectedUnclosedQuote = true;
}
check(rejectedUnclosedQuote, "rejects malformed quoted CSV");

if (failures) process.exit(1);
console.log("Product CSV checks passed");
