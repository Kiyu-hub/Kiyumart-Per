import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { buildChatAttachmentMessage } from "@/lib/chatAttachments";
import { compressChatImage } from "@/lib/chatImageCompression";

export interface ChatAttachment {
  kind: "image" | "video" | "audio" | "file";
  url: string;
  name: string;
  size: number;
}

interface ChatMessageRecord {
  id: string;
  senderId: string;
  receiverId: string;
  message: string;
  messageType?: string;
  createdAt: string;
  isRead: boolean;
  status: "sent" | "delivered" | "read";
  deliveredAt?: string | null;
  readAt?: string | null;
  pending?: boolean;
}

interface UploadAndSendOptions {
  file: File;
  senderId: string;
  receiverId: string;
  queryClient: QueryClient;
  queryKey: QueryKey;
  send: (message: string, messageType: ChatAttachment["kind"]) => Promise<unknown>;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const DOCUMENT_MIME_BY_EXTENSION: Record<string, string> = {
  ".csv": "text/csv",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".odp": "application/vnd.oasis.opendocument.presentation",
  ".ods": "application/vnd.oasis.opendocument.spreadsheet",
  ".odt": "application/vnd.oasis.opendocument.text",
  ".pdf": "application/pdf",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".rtf": "application/rtf",
  ".txt": "text/plain",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function getUploadUrls(endpoint: string): string[] {
  const urls: string[] = [];
  const add = (url?: string) => {
    if (url && !urls.includes(url)) urls.push(url);
  };
  const base = String((import.meta.env as any).VITE_API_URL || "").trim().replace(/\/$/, "");
  add(endpoint);
  if (base) add(`${base}${endpoint}`);

  if (typeof window !== "undefined") {
    const protocol = window.location.protocol === "https:" ? "https:" : "http:";
    const currentPort = window.location.port || (protocol === "https:" ? "443" : "80");
    if (currentPort !== "5000") add(`${protocol}//${window.location.hostname}:5000${endpoint}`);
    if (currentPort !== "5001") add(`${protocol}//${window.location.hostname}:5001${endpoint}`);
    if ((import.meta.env as any).DEV) {
      add(`http://localhost:5000${endpoint}`);
      add(`http://127.0.0.1:5000${endpoint}`);
      add(`http://localhost:5001${endpoint}`);
      add(`http://127.0.0.1:5001${endpoint}`);
    }
  }
  return urls;
}

function getAttachmentKind(mimeType: string): ChatAttachment["kind"] {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  if (Object.values(DOCUMENT_MIME_BY_EXTENSION).includes(mimeType)) return "file";
  throw new Error("Choose an image, video, audio recording, or supported document.");
}

export async function uploadChatAttachment(file: File): Promise<ChatAttachment> {
  const extension = file.name.toLowerCase().match(/\.[^.]+$/)?.[0] || "";
  const reportedMime = file.type.toLowerCase().split(";")[0].trim();
  const mimeType =
    !reportedMime || reportedMime === "application/octet-stream"
      ? DOCUMENT_MIME_BY_EXTENSION[extension] || reportedMime
      : reportedMime;
  let uploadFile =
    mimeType && mimeType !== file.type
      ? new File([file], file.name, { type: mimeType, lastModified: file.lastModified })
      : file;

  const kind = getAttachmentKind(mimeType);

  if (kind === "image") {
    try {
      uploadFile = await compressChatImage(uploadFile, 2 * 1024 * 1024);
    } catch (error) {
      if (uploadFile.size > MAX_FILE_SIZE) throw error;
    }
  }
  if (uploadFile.size > MAX_FILE_SIZE) {
    throw new Error("Maximum supported attachment size is 5 MB.");
  }

  let lastNetworkError: Error | null = null;
  for (const url of getUploadUrls("/api/upload/support-media")) {
    let response: Response;
    try {
      const requestBody = new FormData();
      requestBody.append("file", uploadFile);
      response = await fetch(url, {
        method: "POST",
        credentials: "include",
        body: requestBody,
      });
    } catch (error) {
      lastNetworkError = error instanceof Error ? error : new Error("Network error while uploading.");
      continue;
    }

    const contentType = response.headers.get("content-type") || "";
    const payload = await response.json().catch(() => null);
    if (contentType.includes("text/html")) continue;
    if (!response.ok || typeof payload?.url !== "string") {
      throw new Error(payload?.error || `Failed to upload attachment (${response.status}).`);
    }
    return { kind, url: payload.url, name: file.name, size: uploadFile.size };
  }

  throw lastNetworkError || new Error("No API endpoint returned a valid attachment upload response.");
}

function replaceMessage(
  queryClient: QueryClient,
  queryKey: QueryKey,
  optimisticId: string,
  message: ChatMessageRecord | null,
) {
  queryClient.setQueryData<ChatMessageRecord[]>(queryKey, (current = []) => {
    const remaining = current.filter((item) => item.id !== optimisticId && item.id !== message?.id);
    return message ? [...remaining, message] : remaining;
  });
}

export async function uploadAndSendChatAttachment({
  file,
  senderId,
  receiverId,
  queryClient,
  queryKey,
  send,
}: UploadAndSendOptions): Promise<void> {
  await queryClient.cancelQueries({ queryKey });
  const optimisticId = `attachment-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const objectUrl = URL.createObjectURL(file);
  const reportedLocalMime = file.type.toLowerCase().split(";")[0].trim();
  const localMime =
    !reportedLocalMime || reportedLocalMime === "application/octet-stream"
      ? DOCUMENT_MIME_BY_EXTENSION[file.name.toLowerCase().match(/\.[^.]+$/)?.[0] || ""] || reportedLocalMime
      : reportedLocalMime;
  const localKind = getAttachmentKind(localMime);
  const optimisticMessage: ChatMessageRecord = {
    id: optimisticId,
    senderId,
    receiverId,
    message: buildChatAttachmentMessage({
      kind: localKind,
      url: objectUrl,
      name: file.name,
      size: file.size,
    }),
    createdAt: new Date().toISOString(),
    isRead: false,
    status: "sent",
    messageType: localKind,
    pending: true,
  };
  queryClient.setQueryData<ChatMessageRecord[]>(queryKey, (current = []) => [
    ...current,
    optimisticMessage,
  ]);

  try {
    const attachment = await uploadChatAttachment(file);
    queryClient.setQueryData<ChatMessageRecord[]>(queryKey, (current = []) =>
      current.map((item) =>
        item.id === optimisticId
          ? { ...item, message: buildChatAttachmentMessage(attachment) }
          : item,
      ),
    );

    const result = await send(buildChatAttachmentMessage(attachment), attachment.kind);
    const savedMessage = result instanceof Response ? await result.json() : result;
    const saved =
      typeof savedMessage === "object" && savedMessage !== null
        ? (savedMessage as Partial<ChatMessageRecord>)
        : null;
    if (
      !saved ||
      typeof saved.id !== "string" ||
      typeof saved.message !== "string"
    ) {
      throw new Error("The server did not confirm the attachment. Please try again.");
    }
    replaceMessage(queryClient, queryKey, optimisticId, {
      ...optimisticMessage,
      id: saved.id,
      message: saved.message,
      senderId: saved.senderId || senderId,
      receiverId: saved.receiverId || receiverId,
      messageType: saved.messageType,
      createdAt: saved.createdAt || optimisticMessage.createdAt,
      isRead: saved.isRead ?? false,
      status: saved.status || "sent",
      deliveredAt: saved.deliveredAt ?? null,
      readAt: saved.readAt ?? null,
      pending: false,
    });
    void queryClient.invalidateQueries({ queryKey });
  } catch (error) {
    replaceMessage(queryClient, queryKey, optimisticId, null);
    throw error;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
