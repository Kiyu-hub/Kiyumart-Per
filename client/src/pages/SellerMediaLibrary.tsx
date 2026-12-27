import { useRef, useState } from "react";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell, PrimaryButton, EmptyState, Spinner, Ico, MI, MTEAL, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { useQuery, useMutation } from "@tanstack/react-query";
import DashboardLayout from "@/components/DashboardLayout";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Upload, Trash2, Copy, Loader2, Image as ImageIcon, Check, FolderOpen, Link as LinkIcon } from "lucide-react";
import type { MediaLibrary } from "@shared/schema";

export default function SellerMediaLibrary() {
  const { toast } = useToast();
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<"file" | "url" | "library">("file");
  const [uploadForm, setUploadForm] = useState({
    url: "",
    filename: "",
    altText: "",
    tags: "",
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedImages, setSelectedImages] = useState<Set<string>>(new Set());
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const { isMobile } = useMobileDevice();
  const [phoneSearch, setPhoneSearch] = useState("");
  const [phoneOpenId, setPhoneOpenId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const phoneFileRef = useRef<HTMLInputElement>(null);

  const { data: mediaItems = [], isLoading } = useQuery<MediaLibrary[]>({
    queryKey: ["/api/media-library", "product"],
    queryFn: async () => {
      const res = await fetch("/api/media-library?category=product");
      const data = await res.json();
      // Ensure we always return an array
      return Array.isArray(data) ? data : [];
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (data: typeof uploadForm) => {
      return apiRequest("POST", "/api/media-library", {
        ...data,
        category: "product",
        tags: data.tags ? data.tags.split(",").map(t => t.trim()) : [],
        isTemporary: false,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/media-library"] });
      toast({
        title: "Success",
        description: "Product image uploaded successfully",
      });
      setUploadDialogOpen(false);
      setUploadForm({
        url: "",
        filename: "",
        altText: "",
        tags: "",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to upload image",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("DELETE", `/api/media-library/${id}`);
      return response.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/media-library"] });
      setSelectedImages(new Set());
      toast({
        title: result.permanentlyDeleted ? "Image permanently deleted" : "Media removed",
        description: result.warning || result.message || "Image deleted successfully",
        variant: result.warning ? "destructive" : "default",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete image",
        variant: "destructive",
      });
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const results: Array<{ permanentlyDeleted?: boolean; warning?: string }> = [];
      for (const id of ids) {
        const response = await apiRequest("DELETE", `/api/media-library/${id}`);
        results.push(await response.json());
      }
      return {
        count: ids.length,
        retainedCount: results.filter((result) => !result.permanentlyDeleted).length,
        warningCount: results.filter((result) => result.warning).length,
      };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/media-library"] });
      setSelectedImages(new Set());
      toast({
        title: result.warningCount ? "Some files need attention" : "Media removed",
        description: result.warningCount
          ? `${result.warningCount} item(s) were removed from the library, but Cloudinary cleanup failed.`
          : result.retainedCount
            ? `${result.count} item(s) were removed. ${result.retainedCount} file(s) were retained because they are referenced or aren't Cloudinary uploads.`
            : `${result.count} image(s) permanently deleted.`,
        variant: result.warningCount ? "destructive" : "default",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete images",
        variant: "destructive",
      });
    },
  });

  const toggleImageSelection = (id: string) => {
    const newSelected = new Set(selectedImages);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedImages(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedImages.size === mediaItems.length) {
      setSelectedImages(new Set());
    } else {
      setSelectedImages(new Set(mediaItems.map(item => item.id)));
    }
  };

  const handleBulkDelete = () => {
    if (selectedImages.size === 0) return;
    
    if (confirm(`Are you sure you want to delete ${selectedImages.size} selected item(s)?`)) {
      bulkDeleteMutation.mutate(Array.from(selectedImages));
    }
  };

  const copyToClipboard = (url: string, id: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    toast({
      title: "Copied!",
      description: "Image URL copied to clipboard",
    });
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleFileUpload = async (file: File) => {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast({
        title: "Invalid file type",
        description: "Please upload an image file",
        variant: "destructive",
      });
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Maximum file size is 10MB",
        variant: "destructive",
      });
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      setIsUploading(true);
      const res = await fetch("/api/upload/image", {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload?.url) {
        throw new Error(payload?.error || "Could not upload image");
      }

      setUploadForm((prev) => ({
        ...prev,
        url: payload.url,
        filename: prev.filename || file.name,
      }));
      toast({
        title: "Upload successful",
        description: "Image uploaded. Review the details and click Save.",
      });
    } catch (error: any) {
      toast({
        title: "Upload failed",
        description: error?.message || "Could not upload image",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      void handleFileUpload(file);
    }
  };

  // ── Phone layout (approved design, 6 Dec 2026): same upload, copy and delete as desktop ──
  if (isMobile) {
    const p = sellerPalette();
    const q = phoneSearch.trim().toLowerCase();
    const shown = !q ? mediaItems : mediaItems.filter((m: any) =>
      String(m.filename || "").toLowerCase().includes(q) || (Array.isArray(m.tags) ? m.tags.join(" ") : String(m.tags || "")).toLowerCase().includes(q));
    const openItem = phoneOpenId ? mediaItems.find((m) => m.id === phoneOpenId) as any : null;
    const tagsText = (m: any) => (Array.isArray(m?.tags) ? m.tags.filter(Boolean).join(", ") : String(m?.tags || ""));
    const pickFile = () => phoneFileRef.current?.click();
    return (
      <MobileSellerShell title="Media" testId="m-seller-media"
        right={selectMode ? <button type="button" onClick={() => { setSelectMode(false); setSelectedImages(new Set()); }} style={{ border: "none", background: "transparent", color: MTEAL, font: "700 15px inherit", fontFamily: "inherit", padding: "0 12px", cursor: "pointer" }}>Done</button> : undefined}>
        <input ref={phoneFileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { setUploadForm({ url: "", filename: f.name, altText: "", tags: "" }); setUploadDialogOpen(true); void handleFileUpload(f); } }} />
        <label style={{ margin: "8px 24px 0", height: 44, borderRadius: 22, background: p.chip, display: "flex", alignItems: "center", gap: 10, padding: "0 16px" }}>
          <Ico d={MI.search} size={18} color={p.faint} />
          <input value={phoneSearch} onChange={(e) => setPhoneSearch(e.target.value)} placeholder="Search by name or tag" inputMode="search"
            style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", fontSize: 16, color: p.ink, fontFamily: "inherit" }} />
        </label>
        {isLoading ? <Spinner /> : mediaItems.length === 0 ? (
          <EmptyState icon={ImageIcon} title="No product photos yet" text="Upload photos once and use them in any product." />
        ) : (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 24px 0", minHeight: 22 }}>
              <span style={{ fontSize: 13, color: p.soft }}>{selectMode ? `${selectedImages.size} selected` : `${mediaItems.length} photo${mediaItems.length === 1 ? "" : "s"}`}</span>
              {!selectMode
                ? <button type="button" onClick={() => setSelectMode(true)} style={{ border: "none", background: "transparent", color: MTEAL, font: "700 14px inherit", fontFamily: "inherit", padding: 0, cursor: "pointer" }}>Select</button>
                : <button type="button" onClick={toggleSelectAll} style={{ border: "none", background: "transparent", color: MTEAL, font: "700 14px inherit", fontFamily: "inherit", padding: 0, cursor: "pointer" }}>{selectedImages.size === mediaItems.length ? "Clear" : "Select all"}</button>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, padding: "10px 24px 0" }}>
              {shown.map((m: any) => {
                const sel = selectedImages.has(m.id);
                return (
                  <button key={m.id} type="button" data-testid={`m-media-${m.id}`} aria-pressed={selectMode ? sel : undefined}
                    onClick={() => (selectMode ? toggleImageSelection(m.id) : setPhoneOpenId(m.id))}
                    style={{ position: "relative", aspectRatio: "1", padding: 0, border: sel ? `3px solid ${MTEAL}` : "none", borderRadius: 12, overflow: "hidden", background: p.chip, cursor: "pointer", boxSizing: "border-box" }}>
                    <img src={m.url} alt={m.altText || m.filename || ""} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                    {selectMode && sel && <span style={{ position: "absolute", top: 6, right: 6, width: 22, height: 22, borderRadius: 11, background: MTEAL, display: "grid", placeItems: "center" }}><Ico d={MI.check} size={14} color="#fff" w={3} /></span>}
                  </button>
                );
              })}
            </div>
            {shown.length === 0 && <div style={{ textAlign: "center", fontSize: 14, color: p.soft, padding: "20px 0" }}>No photos match your search.</div>}
          </>
        )}
        <div style={{ padding: "18px 24px 0" }}>
          {selectMode
            ? <PrimaryButton disabled={selectedImages.size === 0 || bulkDeleteMutation.isPending} onClick={handleBulkDelete}>{bulkDeleteMutation.isPending ? "Deleting…" : selectedImages.size ? `Delete ${selectedImages.size} selected` : "Select photos to delete"}</PrimaryButton>
            : <PrimaryButton testId="m-media-upload" disabled={isUploading} onClick={pickFile}><Ico d={Upload} size={20} color="#fff" /> {isUploading ? "Uploading…" : "Upload photo"}</PrimaryButton>}
        </div>

        {openItem && (
          <div role="dialog" aria-modal="true" aria-label="Photo details" data-fullscreen="" onClick={() => setPhoneOpenId(null)}
            style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,.4)", display: "flex", alignItems: "flex-end" }}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", background: p.bg, color: p.ink, borderRadius: "22px 22px 0 0", padding: "16px 20px calc(20px + env(safe-area-inset-bottom, 0px))", boxSizing: "border-box" }}>
              <img src={openItem.url} alt={openItem.altText || ""} style={{ width: "100%", maxHeight: "46dvh", objectFit: "contain", borderRadius: 14, background: p.chip, display: "block" }} />
              <div style={{ fontSize: 16, fontWeight: 700, marginTop: 12, wordBreak: "break-all" }}>{openItem.filename}</div>
              {tagsText(openItem) && <div style={{ fontSize: 13, color: p.soft, marginTop: 2 }}>{tagsText(openItem)}</div>}
              <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                <div style={{ flex: 1 }}><PrimaryButton outline onClick={() => copyToClipboard(openItem.url, openItem.id)}><Ico d={Copy} size={18} color={MTEAL} /> {copiedId === openItem.id ? "Copied" : "Copy link"}</PrimaryButton></div>
                <button type="button" disabled={deleteMutation.isPending}
                  onClick={() => { if (window.confirm("Delete this photo from your media?")) { deleteMutation.mutate(openItem.id); setPhoneOpenId(null); } }}
                  style={{ height: 48, padding: "0 18px", borderRadius: 24, border: `1.5px solid ${p.border}`, background: p.bg, color: "#B3261E", font: "600 15px inherit", fontFamily: "inherit", cursor: "pointer" }}>Delete</button>
              </div>
            </div>
          </div>
        )}

        {uploadDialogOpen && (
          <div role="dialog" aria-modal="true" aria-label="Save photo" data-fullscreen=""
            style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,.4)", display: "flex", alignItems: "flex-end" }}>
            <div style={{ width: "100%", background: p.bg, color: p.ink, borderRadius: "22px 22px 0 0", padding: "16px 20px calc(20px + env(safe-area-inset-bottom, 0px))", boxSizing: "border-box" }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>New photo</div>
              <div style={{ marginTop: 12, height: 160, borderRadius: 14, background: p.chip, display: "grid", placeItems: "center", overflow: "hidden" }}>
                {uploadForm.url ? <img src={uploadForm.url} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <Spinner />}
              </div>
              {[["Name", "filename", "elegant-abaya.jpg"], ["Description (optional)", "altText", "What's in the photo"], ["Tags (optional, comma separated)", "tags", "abaya, modest"]].map(([label, key, ph]) => (
                <label key={key} style={{ display: "block", marginTop: 12 }}>
                  <span style={{ fontSize: 13, color: p.soft }}>{label}</span>
                  <input value={(uploadForm as any)[key]} placeholder={ph} onChange={(e) => setUploadForm((f) => ({ ...f, [key]: e.target.value }))}
                    style={{ display: "block", width: "100%", boxSizing: "border-box", height: 46, marginTop: 4, border: `1px solid ${p.border}`, borderRadius: 12, padding: "0 12px", fontSize: 16, color: p.ink, background: p.bg, fontFamily: "inherit" }} />
                </label>
              ))}
              <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                <PrimaryButton testId="m-media-save" disabled={!uploadForm.url || !uploadForm.filename.trim() || uploadMutation.isPending || isUploading} onClick={() => uploadMutation.mutate(uploadForm)}>
                  {uploadMutation.isPending ? "Saving…" : isUploading ? "Uploading…" : "Save photo"}
                </PrimaryButton>
                <button type="button" onClick={() => setUploadDialogOpen(false)} style={{ height: 44, border: "none", background: "transparent", color: p.ink, font: "600 15px inherit", fontFamily: "inherit" }}>Cancel</button>
              </div>
            </div>
          </div>
        )}
      </MobileSellerShell>
    );
  }

  return (
    <DashboardLayout role="seller" showBackButton>
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-end gap-2">
          {mediaItems.length > 0 && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={toggleSelectAll}
                data-testid="button-select-all"
              >
                {selectedImages.size === mediaItems.length ? "Deselect All" : "Select All"}
              </Button>
              {selectedImages.size > 0 && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleBulkDelete}
                  disabled={bulkDeleteMutation.isPending}
                  data-testid="button-bulk-delete"
                >
                  {bulkDeleteMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete ({selectedImages.size})
                    </>
                  )}
                </Button>
              )}
            </>
          )}
          <Dialog open={uploadDialogOpen} onOpenChange={setUploadDialogOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-upload-media">
                <Upload className="mr-2 h-4 w-4" />
                Upload Image
              </Button>
            </DialogTrigger>
                <DialogContent data-testid="dialog-upload-media">
                  <DialogHeader>
                    <DialogTitle>Upload Product Image</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4">
                    <Tabs value={uploadMode} onValueChange={(v) => setUploadMode(v as "file" | "url" | "library")}>
                      <TabsList className="grid w-full grid-cols-3">
                        <TabsTrigger value="file">
                          <Upload className="mr-2 h-4 w-4" />
                          Upload File
                        </TabsTrigger>
                        <TabsTrigger value="url">
                          <LinkIcon className="mr-2 h-4 w-4" />
                          Enter URL
                        </TabsTrigger>
                        <TabsTrigger value="library">
                          <FolderOpen className="mr-2 h-4 w-4" />
                          Library
                        </TabsTrigger>
                      </TabsList>

                      <TabsContent value="file" className="mt-4">
                        <div
                          onDragOver={handleDragOver}
                          onDragLeave={handleDragLeave}
                          onDrop={handleDrop}
                          className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                            isDragging ? "border-primary bg-primary/5" : "border-border/70 hover:border-primary/50"
                          } ${isUploading ? "pointer-events-none opacity-60" : "cursor-pointer"}`}
                          onClick={() => document.getElementById("seller-media-file-upload")?.click()}
                        >
                          <input
                            id="seller-media-file-upload"
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={isUploading}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                void handleFileUpload(file);
                              }
                              e.currentTarget.value = "";
                            }}
                          />
                          {isUploading ? (
                            <div className="flex flex-col items-center gap-2">
                              <Loader2 className="h-8 w-8 animate-spin text-primary" />
                              <p className="text-sm text-muted-foreground">Uploading to Cloudinary...</p>
                            </div>
                          ) : uploadForm.url ? (
                            <div className="flex flex-col items-center gap-2">
                              <Check className="h-8 w-8 text-green-500" />
                              <p className="text-sm font-medium text-green-600">Image uploaded</p>
                              <img src={uploadForm.url} alt="Preview" className="mt-2 max-h-24 rounded border" />
                              <p className="text-xs text-muted-foreground">Click to upload a different image</p>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-2">
                              <Upload className="h-8 w-8 text-muted-foreground" />
                              <p className="text-sm font-medium">Drop image here or click to browse</p>
                              <p className="text-xs text-muted-foreground">PNG, JPG, GIF up to 10MB</p>
                            </div>
                          )}
                        </div>
                      </TabsContent>

                      <TabsContent value="url" className="mt-4">
                        <div>
                          <Label htmlFor="url">Image URL *</Label>
                          <Input
                            id="url"
                            value={uploadForm.url}
                            onChange={(e) => setUploadForm({ ...uploadForm, url: e.target.value })}
                            placeholder="https://example.com/product-image.jpg"
                            data-testid="input-media-url"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            Paste an external image URL if the file is already hosted elsewhere.
                          </p>
                        </div>
                      </TabsContent>

                      <TabsContent value="library" className="mt-4">
                        {mediaItems.length === 0 ? (
                          <div className="rounded-xl border border-border/70 p-6 text-center text-sm text-muted-foreground">
                            No saved product images yet. Upload one first, then you can reuse it from your library.
                          </div>
                        ) : (
                          <ScrollArea className="h-56 rounded-xl border border-border/70 p-2">
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                              {mediaItems.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() =>
                                    setUploadForm((prev) => ({
                                      ...prev,
                                      url: item.url,
                                      filename: prev.filename || item.filename,
                                      altText: prev.altText || item.altText || "",
                                    }))
                                  }
                                  className={`relative aspect-square overflow-hidden rounded-md border-2 transition-all ${
                                    uploadForm.url === item.url
                                      ? "border-primary ring-2 ring-primary/30"
                                      : "border-transparent hover:border-border"
                                  }`}
                                >
                                  <img src={item.url} alt={item.filename} className="h-full w-full object-cover" />
                                  <div className="absolute inset-x-0 bottom-0 bg-black/60 px-1 py-0.5">
                                    <p className="truncate text-[10px] text-white">{item.filename}</p>
                                  </div>
                                </button>
                              ))}
                            </div>
                          </ScrollArea>
                        )}
                      </TabsContent>
                    </Tabs>

                    <div>
                      <Label htmlFor="filename">Filename *</Label>
                      <Input
                        id="filename"
                        value={uploadForm.filename}
                        onChange={(e) => setUploadForm({ ...uploadForm, filename: e.target.value })}
                        placeholder="elegant-abaya.jpg"
                        data-testid="input-media-filename"
                      />
                    </div>
                    <div>
                      <Label htmlFor="altText">Alt Text</Label>
                      <Input
                        id="altText"
                        value={uploadForm.altText}
                        onChange={(e) => setUploadForm({ ...uploadForm, altText: e.target.value })}
                        placeholder="Description of the product"
                        data-testid="input-media-alt"
                      />
                    </div>
                    <div>
                      <Label htmlFor="tags">Tags (comma separated)</Label>
                      <Input
                        id="tags"
                        value={uploadForm.tags}
                        onChange={(e) => setUploadForm({ ...uploadForm, tags: e.target.value })}
                        placeholder="abaya, modest, fashion"
                        data-testid="input-media-tags"
                      />
                    </div>
                    <Button
                      onClick={() => uploadMutation.mutate(uploadForm)}
                      disabled={!uploadForm.url || !uploadForm.filename || uploadMutation.isPending || isUploading}
                      className="w-full"
                      data-testid="button-submit-media"
                    >
                      {uploadMutation.isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Uploading...
                        </>
                      ) : (
                        "Upload"
                      )}
                    </Button>
                  </div>
                </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <div className="flex justify-center p-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : mediaItems.length === 0 ? (
          <Card className="border-border/70 bg-card/80 shadow-sm">
            <CardContent className="flex min-h-[340px] flex-col items-center justify-center p-8 text-center md:p-12">
              <div className="mb-5 rounded-2xl border border-border/70 bg-muted/40 p-4">
                <ImageIcon className="h-12 w-12 text-muted-foreground" />
              </div>
              <h3 className="text-2xl font-semibold tracking-tight">No product images found</h3>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
                Upload your first product image to get started. You can reuse these images across multiple products and keep your listing workflow much faster.
              </p>
              <div className="mt-6">
                <Button
                  onClick={() => setUploadDialogOpen(true)}
                  data-testid="button-upload-first-media"
                >
                  <Upload className="mr-2 h-4 w-4" />
                  Upload Your First Image
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {mediaItems.map((item) => (
              <Card key={item.id} className={`overflow-hidden border-border/70 bg-card/80 shadow-sm ${selectedImages.has(item.id) ? 'ring-2 ring-primary' : ''}`} data-testid={`media-card-${item.id}`}>
                <div className="relative aspect-[4/3] bg-muted">
                  <img
                    src={item.url}
                    alt={item.altText || item.filename}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100'%3E%3Crect fill='%23ddd' width='100' height='100'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23999'%3ENo Image%3C/text%3E%3C/svg%3E";
                    }}
                  />
                  <div className="absolute top-2 left-2">
                    <Checkbox
                      checked={selectedImages.has(item.id)}
                      onCheckedChange={() => toggleImageSelection(item.id)}
                      className="bg-white"
                      data-testid={`checkbox-select-${item.id}`}
                    />
                  </div>
                  {item.isTemporary && (
                    <div className="absolute top-2 right-2 bg-yellow-500 text-white text-xs px-2 py-1 rounded">
                      Sample
                    </div>
                  )}
                  {item.uploaderRole === "admin" && (
                    <div className="absolute bottom-2 right-2 bg-blue-500 text-white text-xs px-2 py-1 rounded">
                      Platform
                    </div>
                  )}
                </div>
                <CardContent className="space-y-2 p-3">
                  <div>
                    <p className="truncate text-sm font-semibold" title={item.filename}>
                      {item.filename}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {item.altText || "Reusable product image for seller listings"}
                    </p>
                  </div>
                  <div className="min-h-[18px]">
                    {item.tags && item.tags.length > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {item.tags.slice(0, 2).join(", ")}
                        {item.tags.length > 2 && ` +${item.tags.length - 2}`}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => copyToClipboard(item.url, item.id)}
                      data-testid={`button-copy-${item.id}`}
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="h-4 w-4 mr-1" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 mr-1" />
                          Copy
                        </>
                      )}
                    </Button>
                    {item.uploaderRole !== "admin" && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          if (confirm("Are you sure you want to delete this image?")) {
                            deleteMutation.mutate(item.id);
                          }
                        }}
                        data-testid={`button-delete-${item.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
