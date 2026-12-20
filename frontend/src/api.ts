import type {
  ControlPlan,
  Drawing,
  DrawingDetail,
  ExtractedFeature,
  FloorAskResult,
  FloorChatMessage,
  FloorGage,
  FloorInspection,
  FloorPhoto,
  FloorPlan,
  Gage,
  GageImportResult,
  Health,
  ProcessResult,
  ReviewQueueItem,
  RuleCatalogItem,
  TokenResponse,
  User,
  ViewInterpretResult,
} from "./types";

const TOKEN_KEY = "qa101_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(path, { ...init, headers });
  if (response.status === 401) {
    setToken(null);
  }
  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {
      /* keep status text */
    }
    throw new Error(detail);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export const api = {
  health: () => request<Health>("/api/health"),
  login: (username: string, password: string) =>
    request<TokenResponse>("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<User>("/api/auth/me"),
  rules: () => request<RuleCatalogItem[]>("/api/rules"),
  drawings: () => request<Drawing[]>("/api/drawings"),
  drawing: (id: number) => request<DrawingDetail>(`/api/drawings/${id}`),
  extraction: (id: number) => request<Record<string, unknown>>(`/api/drawings/${id}/extraction`),
  previewBlob: async (id: number, page: number) => {
    const headers = new Headers();
    const token = getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const response = await fetch(`/api/drawings/${id}/previews/${page}`, { headers });
    if (!response.ok) throw new Error("Preview unavailable");
    return URL.createObjectURL(await response.blob());
  },
  upload: async (file: File) => {
    const body = new FormData();
    body.append("file", file);
    return request<Drawing>("/api/drawings/upload", { method: "POST", body });
  },
  process: (id: number) =>
    request<ProcessResult>(`/api/drawings/${id}/process`, { method: "POST" }),
  gages: (params?: { gage_type?: string; status?: string }) => {
    const search = new URLSearchParams();
    if (params?.gage_type) search.set("gage_type", params.gage_type);
    if (params?.status) search.set("status", params.status);
    const suffix = search.toString() ? `?${search.toString()}` : "";
    return request<Gage[]>(`/api/gages${suffix}`);
  },
  importGages: async (file: File, replace: boolean) => {
    const body = new FormData();
    body.append("file", file);
    return request<GageImportResult>(`/api/gages/import?replace=${replace ? "true" : "false"}`, {
      method: "POST",
      body,
    });
  },
  reseedGages: () => request<GageImportResult>("/api/gages/reseed", { method: "POST" }),
  reviewQueue: () => request<ReviewQueueItem[]>("/api/review-queue"),
  approve: (itemId: number, payload: { comment?: string; override_gage_id?: number }) =>
    request(`/api/review/${itemId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  reject: (itemId: number, payload: { comment?: string; override_gage_id?: number }) =>
    request(`/api/review/${itemId}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  controlPlan: (drawingId: number) => request<ControlPlan>(`/api/control-plans/${drawingId}`),
  releasePlan: (drawingId: number) =>
    request(`/api/control-plans/${drawingId}/release`, { method: "POST" }),
  interpretView: (query: string) =>
    request<ViewInterpretResult>("/api/views/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    }),
  patchFeature: (
    drawingId: number,
    featureId: number,
    payload: {
      characteristic?: string;
      nominal?: number;
      tolerance_plus?: number;
      tolerance_minus?: number;
      accept?: boolean;
    },
  ) =>
    request<ExtractedFeature>(`/api/drawings/${drawingId}/features/${featureId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  floorPlans: () => request<FloorPlan[]>("/api/floor/plans"),
  floorPlan: (drawingId: number) => request<FloorPlan>(`/api/floor/plans/${drawingId}`),
  floorGages: (q?: string) => request<FloorGage[]>(`/api/floor/gages${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  floorInspections: () => request<FloorInspection[]>("/api/floor/inspections"),
  submitInspection: (payload: {
    drawing_id?: number;
    part_number: string;
    serial: string;
    work_center: string;
    qty_inspected: number;
    defect_count: number;
    inspector_name: string;
    photo_name?: string;
    photo_id?: number;
    notes?: string;
  }) =>
    request<FloorInspection>("/api/floor/inspections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  uploadFloorPhoto: async (file: File) => {
    const body = new FormData();
    body.append("file", file);
    return request<FloorPhoto>("/api/floor/photos", { method: "POST", body });
  },
  askPlan: (question: string, threadId?: string) =>
    request<FloorAskResult>("/api/floor/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, thread_id: threadId }),
    }),
  askThread: (threadId: string) => request<FloorChatMessage[]>(`/api/floor/ask/${encodeURIComponent(threadId)}`),
  exportBlob: async (drawingId: number, kind: "xlsx" | "pdf") => {
    const headers = new Headers();
    const token = getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const response = await fetch(`/api/control-plans/${drawingId}/export.${kind}`, { headers });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({ detail: "Export blocked" }))) as { detail?: string };
      throw new Error(body.detail ?? "Export blocked");
    }
    return response.blob();
  },
};
