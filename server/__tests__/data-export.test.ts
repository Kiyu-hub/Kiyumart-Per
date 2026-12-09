import assert from "node:assert/strict";
import { buildExcelXml, buildExportCsv } from "../../client/src/lib/dataExport";

const columns = [
  { key: "name", label: "Name" },
  { key: "amount", label: "Amount", alignRight: true },
];

assert.equal(
  buildExportCsv(columns, [{ name: '=HYPERLINK("https://example.com")', amount: 12.5 }]),
  '\uFEFF"Name","Amount"\r\n"\'=HYPERLINK(""https://example.com"")",12.5',
);

const excel = buildExcelXml("Payouts / December", columns, [{
  name: "<Seller & Co>",
  amount: 12.5,
}]);
assert.match(excel, /ss:Name="Payouts December"/);
assert.match(excel, /&lt;Seller &amp; Co&gt;/);
assert.match(excel, /ss:Type="Number">12\.5/);

console.log("data-export.test passed");
