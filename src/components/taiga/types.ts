export interface StatusOption {
  id: number;
  name: string;
  order: number;
  is_closed: boolean;
  color: string;
  slug: string;
}

export interface CustomAttrDef {
  id: number;
  name: string;
  description: string;
  order: number;
  type: string;
  extra: string[] | null;
}

export interface ProjectInfo {
  id: number;
  name: string;
  slug: string;
  default_task_status?: number;
  task_statuses?: StatusOption[];
  task_custom_attributes?: CustomAttrDef[];
}

export interface MyEpicItem {
  id: number;
  ref: number;
  subject: string;
  color?: string;
  projectId: number | null;
  relatedStoryIds: number[];
  myTaskCount: number;
  openTaskCount: number;
  latestModified: string;
  sources: string[];
}

export interface StoryItem {
  id: number;
  ref: number;
  subject: string;
  project: number;
  status: number;
  is_closed?: boolean;
  assigned_to?: number | null;
  assigned_users?: number[];
  watchers?: number[];
  status_extra_info?: { name: string; color: string; is_closed: boolean };
  tasks?: TaskItem[];
}

export interface TaskItem {
  id: number;
  ref: number;
  subject: string;
  project: number;
  user_story: number | null;
  status: number;
  assigned_to: number | null;
  version: number;
  is_closed?: boolean;
  modified_date?: string;
  status_extra_info?: { name: string; color: string; is_closed: boolean };
  project_extra_info?: { id: number; name: string; slug: string };
  user_story_extra_info?: {
    id: number;
    ref: number;
    subject: string;
  } | null;
}

export interface SearchResponse {
  epics: Array<{ id: number; ref: number; subject: string; status?: number }>;
  userstories: Array<{ id: number; ref: number; subject: string; status?: number }>;
  tasks: Array<{ id: number; ref: number; subject: string; status?: number }>;
  count: number;
}

export class SessionExpiredError extends Error {
  constructor(message = "Sesi berakhir atau token tidak valid.") {
    super(message);
  }
}

export async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    throw new SessionExpiredError(data.error || "Sesi tidak valid atau kedaluwarsa.");
  }
  if (!res.ok) {
    throw new Error(data.error || `Request gagal (HTTP ${res.status})`);
  }
  return data as T;
}
