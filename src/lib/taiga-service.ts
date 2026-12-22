import type { QuickTaskInput, UpdateTaskInput } from "./schemas.ts";
import type {
  TaigaClient,
  TaigaCustomAttrValues,
  TaigaEpicSummary,
  TaigaProject,
  TaigaTask,
} from "./taiga-client.ts";
import { cleanAttributes } from "./utils.ts";

export interface AggregatedEpic {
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

export type TaigaServiceClient = Pick<
  TaigaClient,
  | "listProjects"
  | "getProjectBySlug"
  | "listEpics"
  | "listUserStories"
  | "listTasks"
  | "search"
  | "createTask"
  | "updateTask"
  | "deleteTask"
  | "getTaskCustomAttributes"
  | "updateTaskCustomAttributes"
>;

export async function bootstrapProjectData(
  client: TaigaServiceClient,
  userId: number
): Promise<{ userId: number; projects: TaigaProject[] }> {
  const projects = await client.listProjects(userId);
  const detailed = await Promise.all(
    projects.map((p) => (p.slug ? client.getProjectBySlug(p.slug) : Promise.resolve(p)))
  );
  return { userId, projects: detailed };
}

export async function listMyEpics(
  client: TaigaServiceClient,
  userId: number,
  projectFilter?: number | null
): Promise<AggregatedEpic[]> {
  const [assignedTasks, assignedStories, watchedStories, assignedEpics, watchedEpics] =
    await Promise.all([
      client.listTasks({ assigned_to: userId }),
      client.listUserStories({ assigned_users: userId, dashboard: false }),
      client.listUserStories({ watchers: userId, dashboard: false }),
      client.listEpics({ assigned_to: userId }),
      client.listEpics({ watchers: userId }),
    ]);

  const map = new Map<number, AggregatedEpic>();

  const upsertEpic = (
    ep: TaigaEpicSummary,
    source: string,
    opts?: { storyId?: number; modified?: string; countTask?: boolean; isOpenTask?: boolean }
  ) => {
    const pid = typeof ep.project === "number" ? ep.project : ep.project?.id ?? null;
    if (projectFilter && pid && pid !== projectFilter) return;

    let item = map.get(ep.id);
    if (!item) {
      item = {
        id: ep.id,
        ref: ep.ref,
        subject: ep.subject,
        color: ep.color,
        projectId: pid,
        relatedStoryIds: [],
        myTaskCount: 0,
        openTaskCount: 0,
        latestModified: "",
        sources: [],
      };
      map.set(ep.id, item);
    }
    if (!item.sources.includes(source)) item.sources.push(source);
    if (opts?.storyId && !item.relatedStoryIds.includes(opts.storyId)) {
      item.relatedStoryIds.push(opts.storyId);
    }
    if (opts?.countTask) {
      item.myTaskCount += 1;
      if (opts.isOpenTask) item.openTaskCount += 1;
    }
    if (opts?.modified && opts.modified > item.latestModified) {
      item.latestModified = opts.modified;
    }
  };

  for (const task of assignedTasks) {
    const us = task.user_story_extra_info;
    for (const ep of us?.epics || []) {
      upsertEpic(ep, "task", {
        storyId: us?.id,
        modified: task.modified_date,
        countTask: true,
        isOpenTask: !task.is_closed,
      });
    }
  }
  for (const story of assignedStories) {
    for (const ep of story.epics || []) {
      upsertEpic(ep, "story_assigned", {
        storyId: story.id,
        modified: story.modified_date || story.created_date,
      });
    }
  }
  for (const story of watchedStories) {
    for (const ep of story.epics || []) {
      upsertEpic(ep, "story_watched", {
        storyId: story.id,
        modified: story.modified_date || story.created_date,
      });
    }
  }
  for (const ep of assignedEpics) {
    upsertEpic(ep, "epic_assigned", { modified: ep.modified_date || ep.created_date });
  }
  for (const ep of watchedEpics) {
    upsertEpic(ep, "epic_watched", { modified: ep.modified_date || ep.created_date });
  }

  return Array.from(map.values()).sort(
    (a, b) => b.latestModified.localeCompare(a.latestModified) || b.ref - a.ref
  );
}

export function sortEpicsWithPins(epics: AggregatedEpic[], pinnedIds: number[]): AggregatedEpic[] {
  const pinnedSet = new Set(pinnedIds);
  return [...epics].sort((a, b) => {
    const pinDiff = Number(pinnedSet.has(b.id)) - Number(pinnedSet.has(a.id));
    if (pinDiff !== 0) return pinDiff;
    return b.latestModified.localeCompare(a.latestModified) || b.ref - a.ref;
  });
}

export async function createQuickTask(
  client: TaigaServiceClient,
  userId: number,
  input: QuickTaskInput
): Promise<{ task: TaigaTask; customAttributes: TaigaCustomAttrValues | null }> {
  const created = await client.createTask({
    project: input.project,
    user_story: input.user_story,
    subject: input.subject,
    status: input.status,
    assigned_to: input.assign_to_me ? userId : null,
  });

  const attrs = cleanAttributes(input.attributes_values);
  let customAttributes: TaigaCustomAttrValues | null = null;
  if (Object.keys(attrs).length > 0) {
    const current = await client.getTaskCustomAttributes(created.id);
    customAttributes = await client.updateTaskCustomAttributes(
      created.id,
      attrs,
      current.version ?? 1
    );
  }
  return { task: created, customAttributes };
}

export async function updateTaskBundle(
  client: TaigaServiceClient,
  taskId: number,
  input: UpdateTaskInput
): Promise<{ task: TaigaTask | null; customAttributes: TaigaCustomAttrValues | null }> {
  const fields: { subject?: string; status?: number; assigned_to?: number | null } = {};
  if (input.subject !== undefined) fields.subject = input.subject;
  if (input.status !== undefined) fields.status = input.status;
  if (input.assigned_to !== undefined) fields.assigned_to = input.assigned_to;

  const task =
    Object.keys(fields).length > 0 ? await client.updateTask(taskId, input.version, fields) : null;

  let customAttributes: TaigaCustomAttrValues | null = null;
  if (input.attributes_values !== undefined) {
    const attrs = cleanAttributes(input.attributes_values);
    let attrVersion = input.attributes_version;
    if (attrVersion === undefined) {
      const current = await client.getTaskCustomAttributes(taskId);
      attrVersion = current.version ?? 1;
    }
    customAttributes = await client.updateTaskCustomAttributes(taskId, attrs, attrVersion);
  }
  return { task, customAttributes };
}
