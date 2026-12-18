import { NextResponse } from "next/server";
import { withTaigaSession } from "@/lib/route-helpers";
import type { TaigaEpicSummary } from "@/lib/taiga-client";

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

export async function GET(req: Request): Promise<NextResponse> {
  const url = new URL(req.url);
  const projectFilterRaw = url.searchParams.get("project_id");
  const projectFilter = projectFilterRaw ? Number(projectFilterRaw) : null;

  return withTaigaSession(async ({ client, session }) => {
    const uid = session.userId;
    const [assignedTasks, assignedStories, watchedStories, assignedEpics, watchedEpics] = await Promise.all([
      client.listTasks({ assigned_to: uid }),
      client.listUserStories({ assigned_users: uid, dashboard: false }),
      client.listUserStories({ watchers: uid, dashboard: false }),
      client.listEpics({ assigned_to: uid }),
      client.listEpics({ watchers: uid }),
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
      if (!item.sources.includes(source)) {
        item.sources.push(source);
      }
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
        upsertEpic(ep, "story_assigned", { storyId: story.id });
      }
    }

    for (const story of watchedStories) {
      for (const ep of story.epics || []) {
        upsertEpic(ep, "story_watched", { storyId: story.id });
      }
    }

    for (const ep of assignedEpics) {
      upsertEpic(ep, "epic_assigned");
    }

    for (const ep of watchedEpics) {
      upsertEpic(ep, "epic_watched");
    }

    const epics = Array.from(map.values()).sort((a, b) =>
      b.latestModified.localeCompare(a.latestModified) || b.ref - a.ref
    );

    return NextResponse.json({ epics });
  });
}
