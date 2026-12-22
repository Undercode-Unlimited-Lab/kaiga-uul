import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, LogOut, Pin, PinOff, RefreshCw, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { ThemeSelect } from "@/components/theme-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  clearSession,
  loadPinnedEpics,
  savePinnedEpics,
  type ExtensionSession,
  type PinnedEpic,
} from "@/lib/ext-session";
import {
  SessionExpiredError,
  TaigaClient,
  type TaigaTask,
  type TaigaUserStory,
} from "@/lib/taiga-client";
import {
  bootstrapProjectData,
  createQuickTask,
  listMyEpics,
  sortEpicsWithPins,
  type AggregatedEpic,
} from "@/lib/taiga-service";
import { CustomAttrFields } from "./custom-attr-fields";
import { DeleteTaskDialog, EditTaskDialog } from "./task-dialogs";

interface WorkbenchProps {
  session: ExtensionSession;
  onLogout: (notice?: string) => void;
}

type DrillView = "epics" | "stories" | "tasks";

export function Workbench({ session, onLogout }: WorkbenchProps) {
  const queryClient = useQueryClient();
  const userId = session.userId;

  const client = useMemo(() => new TaigaClient(session.authToken), [session.authToken]);

  const [activeTab, setActiveTab] = useState("epics");
  const [drillView, setDrillView] = useState<DrillView>("epics");
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [selectedEpic, setSelectedEpic] = useState<AggregatedEpic | null>(null);
  const [selectedStory, setSelectedStory] = useState<TaigaUserStory | null>(null);
  const [pinnedEpicsRaw, setPinnedEpicsRaw] = useState<Array<PinnedEpic | number>>([]);

  const [searchInput, setSearchInput] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [onlyMyStoryTasks, setOnlyMyStoryTasks] = useState(true);
  const [includeClosedMyTasks, setIncludeClosedMyTasks] = useState(false);
  const [myTasksFilter, setMyTasksFilter] = useState("");

  const [subject, setSubject] = useState("");
  const [statusId, setStatusId] = useState<number | "">("");
  const [assignToMe, setAssignToMe] = useState(true);
  const [customAttrs, setCustomAttrs] = useState<Record<string, string | number | boolean>>(() => ({
    "5747": new Date().toISOString().slice(0, 10),
  }));
  const [creating, setCreating] = useState(false);

  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [editingTask, setEditingTask] = useState<TaigaTask | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaigaTask | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadPinnedEpics(userId).then((items) => {
      if (!cancelled) setPinnedEpicsRaw(items);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const bootstrapQuery = useQuery({
    queryKey: ["bootstrap", userId],
    queryFn: () => bootstrapProjectData(client, userId),
  });

  const projects = bootstrapQuery.data?.projects ?? [];
  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? projects[0] ?? null;
  const effectiveStatusId =
    statusId !== ""
      ? statusId
      : activeProject?.default_task_status ?? activeProject?.task_statuses?.[0]?.id ?? "";

  const myEpicsQuery = useQuery({
    queryKey: ["my-epics", userId, activeProject?.id],
    enabled: Boolean(activeProject),
    queryFn: () => listMyEpics(client, userId, activeProject!.id),
  });

  const searchQuery = useQuery({
    queryKey: ["search", activeProject?.id, submittedSearch],
    enabled: Boolean(activeProject && submittedSearch),
    queryFn: () => client.search(activeProject!.id, submittedSearch),
  });

  const epicStoriesQuery = useQuery({
    queryKey: ["epic-stories", selectedEpic?.id],
    enabled: Boolean(selectedEpic && drillView !== "epics"),
    queryFn: () =>
      client.listUserStories({
        epic: selectedEpic!.id,
        include_tasks: true,
        order_by: "epic_order",
      }),
  });

  const storyTasksQuery = useQuery({
    queryKey: ["story-tasks", activeProject?.id, selectedStory?.id],
    enabled: Boolean(activeProject && selectedStory && drillView === "tasks"),
    queryFn: () =>
      client.listTasks({
        project: activeProject!.id,
        user_story: selectedStory!.id,
        order_by: "us_order",
      }),
  });

  const myTasksQuery = useQuery({
    queryKey: ["my-tasks", userId, includeClosedMyTasks],
    queryFn: () =>
      client.listTasks({
        assigned_to: userId,
        status__is_closed: includeClosedMyTasks ? undefined : false,
      }),
  });

  useEffect(() => {
    const errors = [
      bootstrapQuery.error,
      myEpicsQuery.error,
      myTasksQuery.error,
      epicStoriesQuery.error,
      storyTasksQuery.error,
      searchQuery.error,
    ];
    for (const err of errors) {
      if (err instanceof SessionExpiredError) {
        void clearSession().finally(() => {
          onLogout("Token Taiga tidak valid atau kedaluwarsa. Ambil ulang sesi dari tab Taiga.");
        });
        break;
      }
    }
  }, [
    bootstrapQuery.error,
    myEpicsQuery.error,
    myTasksQuery.error,
    epicStoriesQuery.error,
    storyTasksQuery.error,
    searchQuery.error,
    onLogout,
  ]);

  const rawEpics = myEpicsQuery.data;
  const pinnedEpics = useMemo<PinnedEpic[]>(() => {
    const epicById = new Map((rawEpics ?? []).map((e) => [e.id, e]));
    const resolved: PinnedEpic[] = [];
    const seen = new Set<number>();
    for (const item of pinnedEpicsRaw) {
      const id = typeof item === "number" ? item : item.id;
      if (seen.has(id)) continue;
      seen.add(id);
      const live = epicById.get(id);
      if (live) {
        resolved.push({ id: live.id, ref: live.ref, subject: live.subject, projectId: live.projectId });
      } else if (typeof item !== "number") {
        resolved.push(item);
      }
    }
    return resolved;
  }, [pinnedEpicsRaw, rawEpics]);

  const pinnedEpicIds = useMemo(() => pinnedEpics.map((p) => p.id), [pinnedEpics]);

  const togglePinEpic = async (epic: Pick<AggregatedEpic, "id" | "ref" | "subject" | "projectId">) => {
    const exists = pinnedEpics.some((p) => p.id === epic.id);
    const next = exists
      ? pinnedEpics.filter((p) => p.id !== epic.id)
      : [
          ...pinnedEpics,
          { id: epic.id, ref: epic.ref, subject: epic.subject, projectId: epic.projectId },
        ];
    setPinnedEpicsRaw(next);
    await savePinnedEpics(userId, next);
  };

  const sortedEpics = useMemo(() => {
    return sortEpicsWithPins(rawEpics ?? [], pinnedEpicIds);
  }, [rawEpics, pinnedEpicIds]);

  const rawStories = epicStoriesQuery.data;
  const sortedStories = useMemo(() => {
    const raw = rawStories ?? [];
    const relatedSet = new Set(selectedEpic?.relatedStoryIds ?? []);
    const isStoryMine = (s: TaigaUserStory) =>
      relatedSet.has(s.id) ||
      s.assigned_to === userId ||
      (s.assigned_users ?? []).includes(userId) ||
      (s.watchers ?? []).includes(userId) ||
      (s.tasks ?? []).some((t) => t.assigned_to === userId);
    return [...raw].sort((a, b) => Number(isStoryMine(b)) - Number(isStoryMine(a)));
  }, [rawStories, selectedEpic, userId]);

  const rawStoryTasks = storyTasksQuery.data;
  const visibleStoryTasks = useMemo(() => {
    const tasks = rawStoryTasks ?? [];
    if (!onlyMyStoryTasks) return tasks;
    return tasks.filter((t) => t.assigned_to === userId);
  }, [rawStoryTasks, onlyMyStoryTasks, userId]);

  const rawMyTasks = myTasksQuery.data;
  const filteredMyTasks = useMemo(() => {
    const tasks = rawMyTasks ?? [];
    const term = myTasksFilter.trim().toLowerCase();
    if (!term) return tasks;
    return tasks.filter((t) => {
      const hay = `#${t.ref} ${t.subject} ${t.status_extra_info?.name ?? ""} ${
        t.project_extra_info?.name ?? ""
      } ${t.user_story_extra_info?.subject ?? ""}`.toLowerCase();
      return hay.includes(term);
    });
  }, [rawMyTasks, myTasksFilter]);

  const refreshAll = async () => {
    setBanner(null);
    await queryClient.invalidateQueries();
  };

  const handleOpenFullTab = () => {
    if (typeof chrome !== "undefined" && chrome.tabs?.create && chrome.runtime?.getURL) {
      void chrome.tabs.create({ url: chrome.runtime.getURL("index.html") });
    }
  };

  const handleSelectEpic = (epic: AggregatedEpic) => {
    setSelectedEpic(epic);
    setSelectedStory(null);
    setDrillView("stories");
  };

  const handleSelectStory = (story: TaigaUserStory, keepEpic = true) => {
    if (!keepEpic) setSelectedEpic(null);
    setSelectedStory(story);
    setDrillView("tasks");
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedSearch(searchInput.trim());
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !selectedStory) return;
    if (!subject.trim()) {
      setBanner({ type: "error", text: "Judul task wajib diisi." });
      return;
    }
    setCreating(true);
    setBanner(null);
    try {
      const res = await createQuickTask(client, userId, {
        project: activeProject.id,
        user_story: selectedStory.id,
        subject: subject.trim(),
        status: effectiveStatusId === "" ? undefined : Number(effectiveStatusId),
        assign_to_me: assignToMe,
        attributes_values: customAttrs,
      });
      setSubject("");
      setBanner({
        type: "success",
        text: `Task #${res.task.ref} "${res.task.subject}" berhasil dibuat.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["story-tasks", activeProject.id, selectedStory.id] }),
        queryClient.invalidateQueries({ queryKey: ["my-tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["my-epics"] }),
      ]);
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        await clearSession();
        onLogout(err.message);
        return;
      }
      setBanner({ type: "error", text: err instanceof Error ? err.message : "Gagal membuat task." });
    } finally {
      setCreating(false);
    }
  };

  const handleLogoutClick = async () => {
    await clearSession();
    queryClient.clear();
    onLogout();
  };

  const isStoryRelatedToMe = (s: TaigaUserStory) => {
    if (selectedEpic?.relatedStoryIds.includes(s.id)) return true;
    if (s.assigned_to === userId) return true;
    if ((s.assigned_users ?? []).includes(userId)) return true;
    if ((s.watchers ?? []).includes(userId)) return true;
    return (s.tasks ?? []).some((t) => t.assigned_to === userId);
  };

  const canOpenTab = typeof chrome !== "undefined" && Boolean(chrome.tabs?.create);
  const pinnedSet = new Set(pinnedEpicIds);

  return (
    <div className="mx-auto w-full max-w-4xl px-3 py-3 sm:px-5 sm:py-5">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--border-soft)] pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="/icons/icon-48.png"
            alt="Logo kaiga-uul"
            width={38}
            height={38}
            className="h-[38px] w-[38px] shrink-0 rounded-sm border border-[var(--border-soft)] bg-white p-0.5 object-contain"
          />
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-[var(--ink)] sm:text-2xl">kaiga-uul</h1>
            <p className="mt-0.5 text-xs text-[var(--muted)] tabular-nums sm:text-sm">
              User ID: {userId}
              {activeProject ? ` | ${activeProject.name} (${activeProject.slug})` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {projects.length > 1 ? (
            <div className="flex items-center gap-2">
              <label htmlFor="project-switcher" className="text-sm font-semibold">
                Project
              </label>
              <Select
                id="project-switcher"
                value={String(activeProject?.id ?? "")}
                onChange={(e) => {
                  setSelectedProjectId(Number(e.target.value));
                  setSelectedEpic(null);
                  setSelectedStory(null);
                  setDrillView("epics");
                  setSubmittedSearch("");
                }}
                className="w-auto min-w-40"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.slug})
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          {canOpenTab ? (
            <Button size="sm" onClick={handleOpenFullTab}>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>Tab Penuh</span>
            </Button>
          ) : null}
          <Button size="sm" onClick={refreshAll} disabled={bootstrapQuery.isFetching}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Muat Ulang</span>
          </Button>
          <ThemeSelect id="workbench-theme-select" />
          <Button size="sm" onClick={handleLogoutClick}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Ganti Akun</span>
          </Button>
        </div>
      </header>

      {banner ? (
        <div
          role="status"
          aria-live="polite"
          className={`mb-4 rounded-sm border px-3 py-2.5 text-sm ${
            banner.type === "error"
              ? "border-[var(--err-ink)] bg-[var(--err-bg)] text-[var(--err-ink)]"
              : "border-[var(--ok-ink)] bg-[var(--ok-bg)] text-[var(--ok-ink)]"
          }`}
        >
          {banner.text}
        </div>
      ) : null}

      {bootstrapQuery.isError ? (
        <div
          role="alert"
          className="mb-4 rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-3 py-2.5 text-sm text-[var(--err-ink)]"
        >
          Gagal memuat data project: {(bootstrapQuery.error as Error).message}
        </div>
      ) : null}

      <main>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <nav
            aria-label="Navigasi tampilan"
            className="mb-4 flex flex-wrap items-center gap-2"
          >
            <TabsList>
              <TabsTrigger value="epics">
                Epic ({myEpicsQuery.data?.length ?? 0})
              </TabsTrigger>
              <TabsTrigger value="my-tasks">
                Task Saya ({myTasksQuery.data?.length ?? 0})
              </TabsTrigger>
            </TabsList>

            {pinnedEpics.map((ep) => {
              const isJumpActive =
                activeTab === "epics" && drillView !== "epics" && selectedEpic?.id === ep.id;
              return (
                <button
                  key={ep.id}
                  type="button"
                  title={ep.subject}
                  aria-label={`Buka pinned Epic #${ep.ref}: ${ep.subject}`}
                  onClick={() => {
                    const live = (myEpicsQuery.data ?? []).find((e) => e.id === ep.id);
                    const target: AggregatedEpic = live ?? {
                      id: ep.id,
                      ref: ep.ref,
                      subject: ep.subject,
                      projectId: ep.projectId,
                      relatedStoryIds: [],
                      myTaskCount: 0,
                      openTaskCount: 0,
                      latestModified: "",
                      sources: ["pin"],
                    };
                    setActiveTab("epics");
                    handleSelectEpic(target);
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-sm border px-3 py-2 text-sm font-semibold tabular-nums transition-colors ${
                    isJumpActive
                      ? "border-[var(--accent)] border-b-[3px] bg-[var(--surface-alt)] text-[var(--accent-text)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-alt)]"
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>#{ep.ref}</span>
                </button>
              );
            })}
          </nav>

          <TabsContent value="epics">
            <AnimatePresence mode="wait">
              {drillView === "epics" ? (
                <motion.section
                  key="drill-epics"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className="rounded-md border border-[var(--border-soft)] bg-[var(--surface)] p-4 sm:p-5"
                >
                  <h2 className="text-base font-bold text-[var(--ink)] sm:text-lg">
                    Daftar Epic Terbaru
                  </h2>
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    Epic yang Anda pin selalu tampil paling atas (tersimpan per User ID {userId}).
                  </p>

                  <form onSubmit={handleSearchSubmit} className="mt-3 space-y-2">
                    <label htmlFor="epic-search-input" className="block text-sm font-semibold">
                      Cari Epic atau User Story di Project
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Input
                        id="epic-search-input"
                        type="search"
                        value={searchInput}
                        onChange={(e) => {
                          setSearchInput(e.target.value);
                          if (!e.target.value.trim()) setSubmittedSearch("");
                        }}
                        placeholder="Ketik judul Epic, Story, atau #ref..."
                        className="flex-1 min-w-44"
                      />
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={!activeProject || searchQuery.isFetching}
                      >
                        <Search className="h-4 w-4" aria-hidden="true" />
                        <span>Cari</span>
                      </Button>
                    </div>
                  </form>

                  {submittedSearch ? (
                    <div className="mt-4 space-y-4 border-t border-[var(--border-soft)] pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[var(--ink)]">
                          Hasil Pencarian: &quot;{submittedSearch}&quot;
                        </h3>
                        <Button
                          size="sm"
                          onClick={() => {
                            setSearchInput("");
                            setSubmittedSearch("");
                          }}
                        >
                          Reset Pencarian
                        </Button>
                      </div>

                      {searchQuery.isLoading ? (
                        <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-2.5 text-sm text-[var(--muted)]">
                          Mencari Epic dan User Story...
                        </p>
                      ) : searchQuery.isError ? (
                        <p className="rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-3 py-2.5 text-sm text-[var(--err-ink)]">
                          {(searchQuery.error as Error).message}
                        </p>
                      ) : (
                        <>
                          <div>
                            <p className="mb-2 text-xs font-bold text-[var(--muted)]">
                              EPIC ({searchQuery.data?.epics.length ?? 0})
                            </p>
                            {!searchQuery.data?.epics.length ? (
                              <p className="text-sm text-[var(--muted)]">Tidak ada Epic cocok.</p>
                            ) : (
                              <ul className="space-y-2">
                                {searchQuery.data.epics.map((ep) => {
                                  const isPinned = pinnedSet.has(ep.id);
                                  const epicObj: AggregatedEpic =
                                    sortedEpics.find((e) => e.id === ep.id) ?? {
                                      id: ep.id,
                                      ref: ep.ref,
                                      subject: ep.subject,
                                      projectId: activeProject?.id ?? null,
                                      relatedStoryIds: [],
                                      myTaskCount: 0,
                                      openTaskCount: 0,
                                      latestModified: "",
                                      sources: ["search"],
                                    };
                                  return (
                                    <li
                                      key={ep.id}
                                      className="flex flex-col gap-2 rounded-sm border border-[var(--border-soft)] bg-[var(--surface)] p-3 sm:flex-row sm:items-center sm:justify-between"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleSelectEpic(epicObj)}
                                        className="min-h-11 flex-1 text-left"
                                      >
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="text-sm font-semibold text-[var(--ink)] tabular-nums">
                                            #{ep.ref} {ep.subject}
                                          </span>
                                          {isPinned ? <Badge variant="accent">Di-pin</Badge> : null}
                                        </div>
                                        <p className="mt-0.5 text-xs text-[var(--muted)]">
                                          Klik untuk membuka Related User Stories
                                        </p>
                                      </button>
                                      <Button
                                        size="sm"
                                        aria-pressed={isPinned}
                                        onClick={() => void togglePinEpic(epicObj)}
                                        className="shrink-0"
                                      >
                                        {isPinned ? (
                                          <PinOff className="h-4 w-4" aria-hidden="true" />
                                        ) : (
                                          <Pin className="h-4 w-4" aria-hidden="true" />
                                        )}
                                        <span>{isPinned ? "Lepas Pin" : "Pin"}</span>
                                      </Button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>

                          <div>
                            <p className="mb-2 text-xs font-bold text-[var(--muted)]">
                              USER STORY ({searchQuery.data?.userstories.length ?? 0})
                            </p>
                            {!searchQuery.data?.userstories.length ? (
                              <p className="text-sm text-[var(--muted)]">
                                Tidak ada User Story cocok.
                              </p>
                            ) : (
                              <ul className="space-y-2">
                                {searchQuery.data.userstories.map((st) => (
                                  <li key={st.id}>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSelectStory(
                                          {
                                            id: st.id,
                                            ref: st.ref,
                                            subject: st.subject,
                                            project: activeProject?.id ?? 0,
                                            status: st.status ?? 0,
                                          },
                                          false
                                        )
                                      }
                                      className="w-full min-h-11 rounded-sm border border-[var(--border-soft)] bg-[var(--surface)] p-3 text-left transition-colors hover:bg-[var(--surface-alt)]"
                                    >
                                      <div className="text-sm font-semibold text-[var(--ink)] tabular-nums">
                                        #{st.ref} {st.subject}
                                      </div>
                                      <div className="mt-0.5 text-xs text-[var(--muted)]">
                                        Langsung buka Task di User Story ini
                                      </div>
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="mt-4 border-t border-[var(--border-soft)] pt-4">
                      {myEpicsQuery.isLoading || bootstrapQuery.isLoading ? (
                        <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-3 text-sm text-[var(--muted)]">
                          Mengumpulkan daftar Epic dari Story dan Task Anda...
                        </p>
                      ) : myEpicsQuery.isError ? (
                        <p className="rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-3 py-3 text-sm text-[var(--err-ink)]">
                          {(myEpicsQuery.error as Error).message}
                        </p>
                      ) : !sortedEpics.length ? (
                        <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-3 text-sm text-[var(--muted)]">
                          Belum ada Epic terhubung. Gunakan kotak pencarian di atas.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {sortedEpics.map((ep) => {
                            const isPinned = pinnedSet.has(ep.id);
                            return (
                              <li
                                key={ep.id}
                                className={`flex flex-col gap-2 rounded-sm border p-3 sm:flex-row sm:items-center sm:justify-between ${
                                  isPinned
                                    ? "border-[var(--accent)] bg-[var(--surface-alt)]"
                                    : "border-[var(--border-soft)] bg-[var(--surface)]"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleSelectEpic(ep)}
                                  className="min-h-11 flex-1 text-left"
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold text-[var(--ink)] tabular-nums">
                                      #{ep.ref} {ep.subject}
                                    </span>
                                    {isPinned ? <Badge variant="accent">Di-pin</Badge> : null}
                                    <Badge>{ep.myTaskCount} task</Badge>
                                  </div>
                                  <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
                                    {ep.relatedStoryIds.length} story terkait | {ep.openTaskCount} task open
                                  </p>
                                </button>
                                <Button
                                  size="sm"
                                  aria-pressed={isPinned}
                                  onClick={() => void togglePinEpic(ep)}
                                  className="shrink-0"
                                >
                                  {isPinned ? (
                                    <PinOff className="h-4 w-4" aria-hidden="true" />
                                  ) : (
                                    <Pin className="h-4 w-4" aria-hidden="true" />
                                  )}
                                  <span>{isPinned ? "Lepas Pin" : "Pin"}</span>
                                </Button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </motion.section>
              ) : drillView === "stories" && selectedEpic ? (
                <motion.section
                  key={`drill-stories-${selectedEpic.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className="rounded-md border border-[var(--border-soft)] bg-[var(--surface)] p-4 sm:p-5"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        setSelectedStory(null);
                        setDrillView("epics");
                      }}
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>Kembali ke Daftar Epic</span>
                    </Button>
                    <Button
                      size="sm"
                      aria-pressed={pinnedSet.has(selectedEpic.id)}
                      onClick={() => void togglePinEpic(selectedEpic)}
                    >
                      {pinnedSet.has(selectedEpic.id) ? (
                        <PinOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Pin className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{pinnedSet.has(selectedEpic.id) ? "Lepas Pin Epic" : "Pin Epic"}</span>
                    </Button>
                  </div>

                  <h2 className="text-base font-bold text-[var(--ink)] sm:text-lg">
                    Related User Stories
                  </h2>
                  <p className="mt-1 text-sm text-[var(--muted)] tabular-nums">
                    Epic: <strong className="text-[var(--ink)]">#{selectedEpic.ref} {selectedEpic.subject}</strong>
                  </p>

                  <div className="mt-4">
                    {epicStoriesQuery.isLoading ? (
                      <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-3 text-sm text-[var(--muted)]">
                        Memuat Related User Stories...
                      </p>
                    ) : epicStoriesQuery.isError ? (
                      <p className="rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-3 py-3 text-sm text-[var(--err-ink)]">
                        {(epicStoriesQuery.error as Error).message}
                      </p>
                    ) : !sortedStories.length ? (
                      <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-3 text-sm text-[var(--muted)]">
                        Epic ini belum memiliki User Story.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {sortedStories.map((st) => {
                          const related = isStoryRelatedToMe(st);
                          return (
                            <li key={st.id}>
                              <button
                                type="button"
                                onClick={() => handleSelectStory(st, true)}
                                className="w-full min-h-11 rounded-sm border border-[var(--border-soft)] bg-[var(--surface)] p-3 text-left transition-colors hover:bg-[var(--surface-alt)]"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <span className="text-sm font-semibold text-[var(--ink)] tabular-nums">
                                    #{st.ref} {st.subject}
                                  </span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {related ? <Badge variant="accent">Terkait Saya</Badge> : null}
                                    {st.status_extra_info?.name ? (
                                      <Badge>{st.status_extra_info.name}</Badge>
                                    ) : null}
                                  </div>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </motion.section>
              ) : drillView === "tasks" && selectedStory ? (
                <motion.section
                  key={`drill-tasks-${selectedStory.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className="rounded-md border border-[var(--border-soft)] bg-[var(--surface)] p-4 sm:p-5 space-y-5"
                >
                  <div>
                    <Button
                      size="sm"
                      onClick={() => setDrillView(selectedEpic ? "stories" : "epics")}
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {selectedEpic ? "Kembali ke Related User Stories" : "Kembali ke Daftar Epic"}
                      </span>
                    </Button>
                  </div>

                  <div>
                    {selectedEpic ? (
                      <p className="mb-1 text-xs font-semibold text-[var(--muted)] tabular-nums">
                        Epic #{selectedEpic.ref} {selectedEpic.subject}
                      </p>
                    ) : null}
                    <h2 className="text-base font-bold text-[var(--ink)] sm:text-lg tabular-nums">
                      Task di User Story #{selectedStory.ref}
                    </h2>
                    <p className="mt-0.5 text-sm text-[var(--muted)]">{selectedStory.subject}</p>
                  </div>

                  <form
                    onSubmit={handleCreateTask}
                    className="rounded-sm border border-[var(--border-soft)] bg-[var(--surface-alt)] p-4 space-y-4"
                  >
                    <h3 className="text-sm font-bold text-[var(--ink)]">
                      Buat Task Baru (1 Langkah)
                    </h3>

                    <div className="space-y-1.5">
                      <label htmlFor="quick-task-subject" className="block text-sm font-semibold">
                        Judul Task
                      </label>
                      <Input
                        id="quick-task-subject"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="[BE] Contoh aktivitas task..."
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label htmlFor="quick-task-status" className="block text-sm font-semibold">
                          Status
                        </label>
                        <Select
                          id="quick-task-status"
                          value={String(effectiveStatusId)}
                          onChange={(e) => setStatusId(Number(e.target.value))}
                        >
                          {(activeProject?.task_statuses || []).map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.name}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div className="flex items-end">
                        <label
                          htmlFor="quick-task-assign-me"
                          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--ink)]"
                        >
                          <input
                            id="quick-task-assign-me"
                            type="checkbox"
                            checked={assignToMe}
                            onChange={(e) => setAssignToMe(e.target.checked)}
                            className="h-5 w-5 accent-[var(--accent)]"
                          />
                          <span>Assign ke saya (ID {userId})</span>
                        </label>
                      </div>
                    </div>

                    <CustomAttrFields
                      defs={activeProject?.task_custom_attributes || []}
                      values={customAttrs}
                      prefix="create"
                      onChange={(id, val) => setCustomAttrs((prev) => ({ ...prev, [id]: val }))}
                    />

                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" variant="primary" disabled={creating}>
                        {creating ? "Menyimpan Task..." : "Simpan Task"}
                      </Button>
                      <Button
                        type="button"
                        onClick={() => {
                          setSubject("");
                          setCustomAttrs({ "5747": new Date().toISOString().slice(0, 10) });
                        }}
                      >
                        Reset
                      </Button>
                    </div>
                  </form>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[var(--ink)]">
                        Daftar Task ({visibleStoryTasks.length})
                      </h3>
                      <label
                        htmlFor="only-my-story-tasks"
                        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"
                      >
                        <input
                          id="only-my-story-tasks"
                          type="checkbox"
                          checked={onlyMyStoryTasks}
                          onChange={(e) => setOnlyMyStoryTasks(e.target.checked)}
                          className="h-5 w-5 accent-[var(--accent)]"
                        />
                        <span>Hanya task saya</span>
                      </label>
                    </div>

                    {storyTasksQuery.isLoading ? (
                      <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-2.5 text-sm text-[var(--muted)]">
                        Memuat task pada User Story...
                      </p>
                    ) : storyTasksQuery.isError ? (
                      <p className="rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-3 py-2.5 text-sm text-[var(--err-ink)]">
                        {(storyTasksQuery.error as Error).message}
                      </p>
                    ) : !visibleStoryTasks.length ? (
                      <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-2.5 text-sm text-[var(--muted)]">
                        {onlyMyStoryTasks
                          ? "Belum ada task yang di-assign ke Anda di Story ini."
                          : "Belum ada task di Story ini."}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {visibleStoryTasks.map((task) => {
                          const isMine = task.assigned_to === userId || task.owner === userId;
                          const assigneeLabel =
                            task.assigned_to_extra_info?.full_name_display ||
                            task.assigned_to_extra_info?.username ||
                            (task.assigned_to !== null ? String(task.assigned_to) : "Belum di-assign");
                          const creatorLabel =
                            task.owner_extra_info?.full_name_display ||
                            task.owner_extra_info?.username ||
                            (task.owner ? `User ${task.owner}` : "Tidak diketahui");

                          return (
                            <article
                              key={task.id}
                              className="flex flex-col gap-3 rounded-sm border border-[var(--border-soft)] p-3 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-[var(--ink)] tabular-nums break-words">
                                  #{task.ref} {task.subject}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                                  <Badge>
                                    {task.status_extra_info?.name ?? `Status ${task.status}`}
                                  </Badge>
                                  <span className="tabular-nums">Assignee: {assigneeLabel}</span>
                                </div>
                              </div>
                              {isMine ? (
                                <div className="flex flex-wrap gap-2 shrink-0">
                                  <Button size="sm" onClick={() => setEditingTask(task)}>
                                    Edit
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    onClick={() => setDeletingTask(task)}
                                  >
                                    Hapus
                                  </Button>
                                </div>
                              ) : (
                                <div className="shrink-0 text-xs font-semibold text-[var(--muted)]">
                                  {creatorLabel}
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </motion.section>
              ) : null}
            </AnimatePresence>
          </TabsContent>

          <TabsContent value="my-tasks">
            <section className="rounded-md border border-[var(--border-soft)] bg-[var(--surface)] p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-1 flex-wrap items-end gap-3 min-w-0">
                  <div className="flex-1 min-w-48 space-y-1.5">
                    <label htmlFor="my-tasks-filter-input" className="block text-sm font-semibold">
                      Filter Task Saya
                    </label>
                    <Input
                      id="my-tasks-filter-input"
                      type="search"
                      value={myTasksFilter}
                      onChange={(e) => setMyTasksFilter(e.target.value)}
                      placeholder="Filter judul, #ref, status, atau story..."
                    />
                  </div>
                  <label
                    htmlFor="my-tasks-include-closed"
                    className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"
                  >
                    <input
                      id="my-tasks-include-closed"
                      type="checkbox"
                      checked={includeClosedMyTasks}
                      onChange={(e) => setIncludeClosedMyTasks(e.target.checked)}
                      className="h-5 w-5 accent-[var(--accent)]"
                    />
                    <span>Tampilkan yang closed</span>
                  </label>
                </div>
                <Button onClick={() => myTasksQuery.refetch()} disabled={myTasksQuery.isFetching}>
                  Refresh Task
                </Button>
              </div>

              {myTasksQuery.isLoading ? (
                <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-3 text-sm text-[var(--muted)]">
                  Memuat seluruh task Anda...
                </p>
              ) : myTasksQuery.isError ? (
                <p className="rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-3 py-3 text-sm text-[var(--err-ink)]">
                  {(myTasksQuery.error as Error).message}
                </p>
              ) : !filteredMyTasks.length ? (
                <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-3 text-sm text-[var(--muted)]">
                  {myTasksQuery.data?.length
                    ? "Tidak ada task yang cocok dengan filter."
                    : "Belum ada task yang di-assign ke akun Anda."}
                </p>
              ) : (
                <div className="space-y-2">
                  {filteredMyTasks.map((task) => (
                    <article
                      key={task.id}
                      className="flex flex-col gap-3 rounded-sm border border-[var(--border-soft)] p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--ink)] tabular-nums break-words">
                          #{task.ref} {task.subject}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                          <Badge>{task.status_extra_info?.name ?? `Status ${task.status}`}</Badge>
                          <span>{task.project_extra_info?.name ?? `Project ${task.project}`}</span>
                          {task.user_story_extra_info ? (
                            <span className="tabular-nums">
                              Story #{task.user_story_extra_info.ref}{" "}
                              {task.user_story_extra_info.subject}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <Button size="sm" onClick={() => setEditingTask(task)}>
                          Edit
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => setDeletingTask(task)}>
                          Hapus
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </TabsContent>
        </Tabs>
      </main>

      <EditTaskDialog
        client={client}
        task={editingTask}
        project={projects.find((p) => p.id === editingTask?.project) ?? activeProject}
        onClose={() => setEditingTask(null)}
        onSaved={async (msg) => {
          setBanner({ type: "success", text: msg });
          await queryClient.invalidateQueries();
        }}
        onSessionExpired={(msg) => {
          void clearSession().finally(() => onLogout(msg));
        }}
      />

      <DeleteTaskDialog
        client={client}
        task={deletingTask}
        onClose={() => setDeletingTask(null)}
        onDeleted={async (msg) => {
          setBanner({ type: "success", text: msg });
          await queryClient.invalidateQueries();
        }}
        onSessionExpired={(msg) => {
          void clearSession().finally(() => onLogout(msg));
        }}
      />
    </div>
  );
}
