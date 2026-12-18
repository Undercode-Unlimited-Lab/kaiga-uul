import crypto from "node:crypto";

const DEFAULT_API_BASE = (process.env.TAIGA_ORIGIN || "https://projects.digitaltelkom.id").replace(/\/$/, "") + "/api/v1";
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 OPR/142.0.0.0";

export class TaigaApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status = 502, payload: unknown = null) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

export interface TaigaStatusOption {
  id: number;
  name: string;
  order: number;
  is_closed: boolean;
  color: string;
  slug: string;
}

export interface TaigaCustomAttrDef {
  id: number;
  name: string;
  description: string;
  order: number;
  type: "date" | "dropdown" | "number" | "text" | "checkbox" | string;
  extra: string[] | null;
}

export interface TaigaProject {
  id: number;
  name: string;
  slug: string;
  default_task_status?: number;
  task_statuses?: TaigaStatusOption[];
  task_custom_attributes?: TaigaCustomAttrDef[];
}

export interface TaigaEpicSummary {
  id: number;
  ref: number;
  subject: string;
  color?: string;
  status?: number;
  project?: number | { id: number; name: string; slug: string };
  status_extra_info?: { name: string; color: string; is_closed: boolean };
}

export interface TaigaUserStory {
  id: number;
  ref: number;
  subject: string;
  project: number;
  status: number;
  is_closed?: boolean;
  assigned_to?: number | null;
  assigned_users?: number[];
  watchers?: number[];
  epics?: TaigaEpicSummary[] | null;
  status_extra_info?: { name: string; color: string; is_closed: boolean };
  tasks?: TaigaTask[];
}

export interface TaigaTask {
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
    epics?: TaigaEpicSummary[] | null;
  } | null;
}

export interface TaigaSearchResult {
  epics: Array<{ id: number; ref: number; subject: string; status?: number }>;
  userstories: Array<{ id: number; ref: number; subject: string; status?: number }>;
  tasks: Array<{ id: number; ref: number; subject: string; status?: number }>;
  issues: unknown[];
  wikipages: unknown[];
  count: number;
}

export interface TaigaCustomAttrValues {
  attributes_values: Record<string, string | number | boolean>;
  version: number;
  task?: number;
}

export class TaigaClient {
  private readonly authToken: string;
  private readonly sessionId: string;

  constructor(authToken: string) {
    this.authToken = authToken;
    this.sessionId = crypto.randomBytes(20).toString("hex");
  }

  private async request<T>(
    method: string,
    path: string,
    options?: {
      params?: Record<string, string | number | boolean | null | undefined>;
      body?: unknown;
      disablePagination?: boolean;
    }
  ): Promise<T> {
    const url = new URL(`${DEFAULT_API_BASE}/${path.replace(/^\//, "")}`);
    if (options?.params) {
      for (const [k, v] of Object.entries(options.params)) {
        if (v !== undefined && v !== null) {
          url.searchParams.set(k, String(v));
        }
      }
    }

    const headers: Record<string, string> = {
      Accept: "application/json, text/plain, */*",
      "Accept-Language": "en",
      Authorization: `Bearer ${this.authToken}`,
      "User-Agent": BROWSER_USER_AGENT,
      "x-session-id": this.sessionId,
    };
    if (options?.disablePagination) {
      headers["x-disable-pagination"] = "1";
    }
    if (options?.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(url.toString(), {
      method,
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });

    const raw = await res.text();
    let parsed: unknown = null;
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = raw;
      }
    }

    if (!res.ok) {
      throw new TaigaApiError(`Taiga HTTP ${res.status} on ${method} ${url.pathname}`, res.status, parsed);
    }

    return parsed as T;
  }

  listProjects(memberId: number): Promise<TaigaProject[]> {
    return this.request<TaigaProject[]>("GET", "projects", {
      params: { member: memberId, order_by: "user_order", slight: true },
      disablePagination: true,
    });
  }

  getProjectBySlug(slug: string): Promise<TaigaProject> {
    return this.request<TaigaProject>("GET", "projects/by_slug", {
      params: { slug },
    });
  }

  listEpics(params: {
    assigned_to?: number;
    watchers?: number;
    status__is_closed?: boolean;
  }): Promise<TaigaEpicSummary[]> {
    return this.request<TaigaEpicSummary[]>("GET", "epics", {
      params,
      disablePagination: true,
    });
  }

  listUserStories(params: {
    assigned_users?: number;
    watchers?: number;
    dashboard?: boolean;
    is_closed?: boolean;
    epic?: number;
    include_tasks?: boolean;
    order_by?: string;
  }): Promise<TaigaUserStory[]> {
    return this.request<TaigaUserStory[]>("GET", "userstories", {
      params,
      disablePagination: true,
    });
  }

  listTasks(params: {
    assigned_to?: number;
    watchers?: number;
    status__is_closed?: boolean;
    project?: number;
    user_story?: number;
    order_by?: string;
  }): Promise<TaigaTask[]> {
    return this.request<TaigaTask[]>("GET", "tasks", {
      params,
      disablePagination: true,
    });
  }

  search(projectId: number, text: string): Promise<TaigaSearchResult> {
    return this.request<TaigaSearchResult>("GET", "search", {
      params: { get_all: false, project: projectId, text },
    });
  }

  createTask(payload: {
    project: number;
    user_story: number;
    subject: string;
    status?: number;
    assigned_to: number | null;
  }): Promise<TaigaTask> {
    return this.request<TaigaTask>("POST", "tasks", { body: payload });
  }

  updateTask(
    taskId: number,
    version: number,
    fields: { subject?: string; status?: number; assigned_to?: number | null }
  ): Promise<TaigaTask> {
    return this.request<TaigaTask>("PATCH", `tasks/${taskId}`, {
      body: { version, ...fields },
    });
  }

  deleteTask(taskId: number): Promise<void> {
    return this.request<void>("DELETE", `tasks/${taskId}`, { body: {} });
  }

  getTaskCustomAttributes(taskId: number): Promise<TaigaCustomAttrValues> {
    return this.request<TaigaCustomAttrValues>("GET", `tasks/custom-attributes-values/${taskId}`, {
      disablePagination: true,
    });
  }

  updateTaskCustomAttributes(
    taskId: number,
    attributes_values: Record<string, string | number | boolean>,
    version: number
  ): Promise<TaigaCustomAttrValues> {
    return this.request<TaigaCustomAttrValues>("PATCH", `tasks/custom-attributes-values/${taskId}`, {
      body: { attributes_values, version },
    });
  }
}
