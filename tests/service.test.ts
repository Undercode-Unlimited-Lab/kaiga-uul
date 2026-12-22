import assert from "node:assert/strict";
import test from "node:test";
import {
  createQuickTask,
  listMyEpics,
  sortEpicsWithPins,
  updateTaskBundle,
  type TaigaServiceClient,
} from "../src/lib/taiga-service.ts";
import { cleanAttributes } from "../src/lib/utils.ts";

function makeFakeClient(): TaigaServiceClient {
  return {
    listProjects: async () => [{ id: 272, name: "MyPertamina 2.0", slug: "M20" }],
    getProjectBySlug: async () => ({ id: 272, name: "MyPertamina 2.0", slug: "M20" }),
    listEpics: async () => [],
    listUserStories: async ({ watchers }) =>
      watchers
        ? [
            {
              id: 769418,
              ref: 106186,
              subject: "Activity Task Engineer",
              project: 272,
              status: 1,
              epics: [{ id: 7583, ref: 106154, subject: "Liveness Epic", project: 272 }],
            },
          ]
        : [],
    listTasks: async () => [
      {
        id: 1,
        ref: 10,
        subject: "Task A",
        project: 272,
        user_story: 769418,
        status: 1854,
        assigned_to: 3715,
        version: 1,
        is_closed: false,
        modified_date: "2026-12-18T10:00:00Z",
        user_story_extra_info: {
          id: 769418,
          ref: 106186,
          subject: "Activity Task Engineer",
          epics: [{ id: 7583, ref: 106154, subject: "Liveness Epic", project: 272 }],
        },
      },
      {
        id: 2,
        ref: 11,
        subject: "Task B",
        project: 272,
        user_story: 900,
        status: 1860,
        assigned_to: 3715,
        version: 1,
        is_closed: true,
        modified_date: "2026-12-20T10:00:00Z",
        user_story_extra_info: {
          id: 900,
          ref: 200,
          subject: "Other Story",
          epics: [{ id: 8000, ref: 2000, subject: "Newer Epic", project: 272 }],
        },
      },
    ],
    search: async () => ({ epics: [], userstories: [], tasks: [], issues: [], wikipages: [], count: 0 }),
    createTask: async (payload) => ({
      id: 99,
      ref: 500,
      subject: payload.subject,
      project: payload.project,
      user_story: payload.user_story,
      status: payload.status ?? 1854,
      assigned_to: payload.assigned_to,
      version: 1,
    }),
    updateTask: async (taskId, version, fields) => ({
      id: taskId,
      ref: 500,
      subject: fields.subject ?? "Updated",
      project: 272,
      user_story: 769418,
      status: fields.status ?? 1860,
      assigned_to: fields.assigned_to ?? 3715,
      version: version + 1,
    }),
    deleteTask: async () => {},
    getTaskCustomAttributes: async (taskId) => ({ attributes_values: {}, version: 1, task: taskId }),
    updateTaskCustomAttributes: async (taskId, attributes_values, version) => ({
      attributes_values,
      version: version + 1,
      task: taskId,
    }),
  };
}

test("listMyEpics deduplicates and sorts by latest modified", async () => {
  const epics = await listMyEpics(makeFakeClient(), 3715, 272);
  assert.equal(epics.length, 2);
  assert.equal(epics[0].id, 8000);
  assert.equal(epics[1].id, 7583);
  assert.equal(epics[1].myTaskCount, 1);
  assert.equal(epics[1].openTaskCount, 1);
  assert.deepEqual(epics[1].relatedStoryIds, [769418]);
  assert.deepEqual(epics[1].sources.sort(), ["story_watched", "task"]);
});

test("createQuickTask creates task and cleans custom attributes", async () => {
  const res = await createQuickTask(makeFakeClient(), 3715, {
    project: 272,
    user_story: 769418,
    subject: "[BE] Ext task",
    status: 1854,
    assign_to_me: true,
    attributes_values: { "5747": "2026-12-21", "5748": "", "5749": 60 },
  });
  assert.equal(res.task.assigned_to, 3715);
  assert.deepEqual(res.customAttributes?.attributes_values, { "5747": "2026-12-21", "5749": 60 });
});

test("updateTaskBundle updates task and custom attributes", async () => {
  const res = await updateTaskBundle(makeFakeClient(), 99, {
    version: 1,
    subject: "Renamed",
    status: 1860,
    attributes_values: { "5749": 90 },
    attributes_version: 2,
  });
  assert.equal(res.task?.version, 2);
  assert.equal(res.customAttributes?.version, 3);
  assert.deepEqual(cleanAttributes({ a: "", b: 0, c: false }), { b: 0, c: false });
});

test("sortEpicsWithPins puts pinned epics first then keeps latest order", async () => {
  const epics = await listMyEpics(makeFakeClient(), 3715, 272);
  assert.equal(epics[0].id, 8000);
  const pinned = sortEpicsWithPins(epics, [7583]);
  assert.equal(pinned[0].id, 7583);
  assert.equal(pinned[1].id, 8000);
});
