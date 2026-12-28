import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { PRODUCT_IMPORT_TEMPLATE, parseProductCsv, type ProductImportRow } from "@/lib/productCsv";
import InAppBulkProductEntry from "@/components/admin/InAppBulkProductEntry";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ArrowLeft, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";

type ManagedStore = {
  id: string;
  name: string;
  primarySellerId: string;
  storeType?: string | null;
};

type ImportResult = {
  createdCount: number;
  failedCount: number;
  results: Array<{ row: number; success: boolean; productId?: string; name?: string; error?: string }>;
};

function downloadTemplate() {
  const blob = new Blob([PRODUCT_IMPORT_TEMPLATE], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "kiyumart-product-import-template.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export default function AdminBulkProductUpload() {
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [storeId, setStoreId] = useState("");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ProductImportRow[]>([]);
  const [fileError, setFileError] = useState("");
  const [mode, setMode] = useState<"in-app" | "csv">("in-app");

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || user?.role !== "super_admin")) navigate("/auth");
  }, [authLoading, isAuthenticated, navigate, user?.role]);

  const { data: stores = [], isLoading: storesLoading } = useQuery<ManagedStore[]>({
    queryKey: ["/api/admin/my-stores"],
    enabled: isAuthenticated && user?.role === "super_admin",
  });

  useEffect(() => {
    if (!storeId && stores.length) setStoreId(stores[0].id);
  }, [storeId, stores]);
  const selectedStore = stores.find((store) => store.id === storeId);

  const eligibleRows = useMemo(() => rows.filter((row) => row.errors.length === 0 && !row.result), [rows]);
  const invalidCount = rows.filter((row) => row.errors.length > 0 || row.result === "failed").length;
  const remainingRows = rows.filter((row) => !row.result && row.errors.length === 0).length;

  const importMutation = useMutation({
    mutationFn: async () => {
      const products = eligibleRows.map(({ errors: _errors, result: _result, resultMessage: _resultMessage, ...row }) => row);
      const response = await apiRequest("POST", "/api/admin/products/bulk-import", { storeId, products });
      return response.json() as Promise<ImportResult>;
    },
    onSuccess: async (result) => {
      const byRow = new Map(result.results.map((item) => [item.row, item]));
      setRows((current) => current.map((row) => {
        const outcome = byRow.get(row.rowNumber);
        if (!outcome) return row;
        return {
          ...row,
          result: outcome.success ? "imported" : "failed",
          resultMessage: outcome.success ? outcome.productId : outcome.error,
        };
      }));
      toast({
        title: "Import finished",
        description: `${result.createdCount} imported, ${result.failedCount} failed. Review each row below.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/products"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/stores"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/homepage/featured-products"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/admin/my-stores"] }),
      ]);
    },
    onError: (error: any) => toast({
      title: "Import failed",
      description: error?.message || "The import request could not be completed.",
      variant: "destructive",
    }),
  });

  const handleFile = async (file?: File) => {
    setRows([]);
    setFileError("");
    setFileName(file?.name || "");
    if (!file) return;
    if (file.size > 1_000_000) {
      setFileError("CSV files must be 1 MB or smaller.");
      return;
    }
    try {
      const parsed = parseProductCsv(await file.text());
      if (parsed.length > 1000) {
        setFileError("Preview up to 1,000 rows at a time.");
        return;
      }
      setRows(parsed);
    } catch (error: any) {
      setFileError(error?.message || "Could not read this CSV file.");
    }
  };

  if (authLoading || !isAuthenticated || user?.role !== "super_admin") {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <DashboardLayout role="super_admin">
      <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
        <div className="flex flex-wrap items-start gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/admin/products")} aria-label="Back to products">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight">Bulk product upload</h1>
            <p className="mt-1 text-sm text-muted-foreground">Create several products together using the in-app form or an existing CSV import.</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Choose a destination store</CardTitle>
            <CardDescription>Every product in this batch will be created in the selected store.</CardDescription>
          </CardHeader>
          <CardContent>
            <label className="block max-w-xl space-y-2 text-sm font-medium">
              Store
              <select
                value={storeId}
                onChange={(event) => setStoreId(event.target.value)}
                disabled={storesLoading || stores.length === 0}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {stores.length === 0 ? <option value="">No managed stores yet</option> : stores.map((store) => (
                  <option key={store.id} value={store.id}>{store.name}</option>
                ))}
              </select>
              {stores.length === 0 && <span className="block font-normal text-muted-foreground">Create a store in My stores before importing products.</span>}
            </label>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Bulk product entry method">
          <Button
            type="button"
            aria-pressed={mode === "in-app"}
            variant={mode === "in-app" ? "default" : "outline"}
            onClick={() => setMode("in-app")}
          >
            <Upload className="mr-2 h-4 w-4" /> In-app product entry
          </Button>
          <Button
            type="button"
            aria-pressed={mode === "csv"}
            variant={mode === "csv" ? "default" : "outline"}
            onClick={() => setMode("csv")}
          >
            <FileSpreadsheet className="mr-2 h-4 w-4" /> CSV import
          </Button>
        </div>

        {mode === "in-app" ? (
          storesLoading ? (
            <Card><CardContent className="flex justify-center py-10"><Loader2 className="h-7 w-7 animate-spin text-primary" /></CardContent></Card>
          ) : selectedStore ? (
            <InAppBulkProductEntry key={selectedStore.id} store={selectedStore} />
          ) : (
            <Alert>
              <AlertTitle>No managed stores yet</AlertTitle>
              <AlertDescription>Create a managed store before adding products.</AlertDescription>
            </Alert>
          )
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5" />Prepare a CSV import</CardTitle>
                <CardDescription>Rows require at least three HTTP/HTTPS image URLs and a delivery duration.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-sm font-medium" htmlFor="product-import-csv">CSV file</label>
                  <Input id="product-import-csv" type="file" accept=".csv,text/csv" onChange={(event) => void handleFile(event.target.files?.[0])} />
                  {fileName && <span className="max-w-full truncate text-sm text-muted-foreground">{fileName}</span>}
                  <Button type="button" variant="outline" onClick={downloadTemplate}>
                    <Download className="mr-2 h-4 w-4" />Download template
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">Maximum 100 products per import; 1 MB file size. Product rows that fail validation will be skipped.</p>
              </CardContent>
            </Card>

            {fileError && (
              <Alert variant="destructive">
                <AlertTitle>CSV could not be prepared</AlertTitle>
                <AlertDescription>{fileError}</AlertDescription>
              </Alert>
            )}

            {rows.length > 0 && (
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle>Preview and validation</CardTitle>
                      <CardDescription className="mt-1">{rows.length} rows · {remainingRows} ready · {invalidCount} need attention</CardDescription>
                    </div>
                    <Button
                      onClick={() => importMutation.mutate()}
                      disabled={!storeId || eligibleRows.length === 0 || eligibleRows.length > 100 || importMutation.isPending}
                    >
                      {importMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                      Import {eligibleRows.length} products
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {eligibleRows.length > 100 && <Alert variant="destructive"><AlertDescription>Split this file into batches of 100 valid products or fewer.</AlertDescription></Alert>}
                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full min-w-[760px] text-left text-sm">
                      <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-3">CSV row</th>
                          <th className="px-3 py-3">Product</th>
                          <th className="px-3 py-3">Price</th>
                          <th className="px-3 py-3">Stock</th>
                          <th className="px-3 py-3">Images</th>
                          <th className="px-3 py-3">Validation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {rows.map((row) => {
                          const rowState = row.result === "imported" ? "Imported" : row.result === "failed" ? "Failed" : row.errors.length ? "Needs attention" : "Ready";
                          return (
                            <tr key={row.rowNumber} className="align-top">
                              <td className="px-3 py-3">{row.rowNumber}</td>
                              <td className="max-w-xs px-3 py-3">
                                <div className="font-medium">{row.name || "Unnamed product"}</div>
                                <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{row.description}</div>
                              </td>
                              <td className="px-3 py-3">GH₵ {row.price || "—"}</td>
                              <td className="px-3 py-3">{row.stock}</td>
                              <td className="px-3 py-3">{row.images.length}/8</td>
                              <td className="px-3 py-3">
                                <Badge variant={row.result === "imported" ? "default" : row.errors.length || row.result === "failed" ? "destructive" : "secondary"}>{rowState}</Badge>
                                {(row.errors.length > 0 || row.resultMessage) && (
                                  <p className="mt-1 max-w-sm text-xs text-destructive">{row.errors.join(" ") || row.resultMessage}</p>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Optional columns: categoryId (from the store category settings), costPrice, discount (0–100), tags separated by |, and dynamicFields as a JSON object.
                  </p>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
