"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, RefreshCw, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useTheme } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CustomAttrFields } from "./custom-attr-fields";
import { DeleteTaskDialog, EditTaskDialog } from "./task-dialogs";
import {
  apiFetch,
  SessionExpiredError,
  type MyEpicItem,
  type ProjectInfo,
  type SearchResponse,
  type StoryItem,
  type TaskItem,
} from "./types";

interface WorkbenchProps {
  userId: number;
  onLogout: (notice?: string) => void;
}

export function Workbench({ userId, onLogout }: WorkbenchProps) {
  const { theme, toggleTheme } = useTheme();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState("epics");
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [selectedEpic, setSelectedEpic] = useState<MyEpicItem | null>(null);
  const [selectedStory, setSelectedStory] = useState<StoryItem | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [onlyMyStoryTasks, setOnlyMyStoryTasks] = useState(true);
  const [includeClosedMyTasks, setIncludeClosedMyTasks] = useState(false);
  const [myTasksFilter, setMyTasksFilter] = useState("");

  // Quick Task Form State
  const [subject, setSubject] = useState("");
  const [statusId, setStatusId] = useState<number | "">("");
  const [assignToMe, setAssignToMe] = useState(true);
  const [customAttrs, setCustomAttrs] = useState<Record<string, string | number | boolean>>(() => ({
    "5747": new Date().toISOString().slice(0, 10),
  }));
  const [creating, setCreating] = useState(false);

  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskItem | null>(null);

  const handleSessionError = (err: unknown) => {
    if (err instanceof SessionExpiredError) {
      onLogout("Sesi atau token Taiga Anda tidak valid / kedaluwarsa. Silakan masukkan ulang.");
    }
  };

  const bootstrapQuery = useQuery({
    queryKey: ["bootstrap", userId],
    queryFn: () => apiFetch<{ userId: number; projects: ProjectInfo[] }>("/api/taiga/bootstrap"),
  });

  const projects = bootstrapQuery.data?.projects ?? [];
  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? projects[0] ?? null;
  const effectiveStatusId =
    statusId !== "" ? statusId : activeProject?.default_task_status ?? activeProject?.task_statuses?.[0]?.id ?? "";

  const myEpicsQuery = useQuery({
    queryKey: ["my-epics", userId, activeProject?.id],
    enabled: Boolean(activeProject),
    queryFn: () =>
      apiFetch<{ epics: MyEpicItem[] }>(
        `/api/taiga/my-epics?project_id=${encodeURIComponent(String(activeProject!.id))}`
      ),
  });

  const searchQuery = useQuery({
    queryKey: ["search", activeProject?.id, submittedSearch],
    enabled: Boolean(activeProject && submittedSearch),
    queryFn: () =>
      apiFetch<SearchResponse>(
        `/api/taiga/search?project_id=${encodeURIComponent(String(activeProject!.id))}&q=${encodeURIComponent(
          submittedSearch
        )}`
      ),
  });

  const epicStoriesQuery = useQuery({
    queryKey: ["epic-stories", selectedEpic?.id],
    enabled: Boolean(selectedEpic),
    queryFn: () => apiFetch<{ stories: StoryItem[] }>(`/api/taiga/epics/${selectedEpic!.id}/stories`),
  });

  const storyTasksQuery = useQuery({
    queryKey: ["story-tasks", activeProject?.id, selectedStory?.id],
    enabled: Boolean(activeProject && selectedStory),
    queryFn: () =>
      apiFetch<{ tasks: TaskItem[] }>(
        `/api/taiga/stories/${selectedStory!.id}/tasks?project_id=${encodeURIComponent(
          String(activeProject!.id)
        )}`
      ),
  });

  const myTasksQuery = useQuery({
    queryKey: ["my-tasks", userId, includeClosedMyTasks],
    queryFn: () =>
      apiFetch<{ tasks: TaskItem[] }>(`/api/taiga/my-tasks?include_closed=${includeClosedMyTasks}`),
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
        onLogout("Sesi atau token Taiga Anda tidak valid / kedaluwarsa. Silakan masukkan ulang.");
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

  const rawStories = epicStoriesQuery.data?.stories;
  const sortedStories = useMemo(() => {
    const raw = rawStories ?? [];
    const relatedSet = new Set(selectedEpic?.relatedStoryIds ?? []);
    const isStoryMine = (s: StoryItem) =>
      relatedSet.has(s.id) ||
      s.assigned_to === userId ||
      (s.assigned_users ?? []).includes(userId) ||
      (s.watchers ?? []).includes(userId) ||
      (s.tasks ?? []).some((t) => t.assigned_to === userId);

    return [...raw].sort((a, b) => Number(isStoryMine(b)) - Number(isStoryMine(a)));
  }, [rawStories, selectedEpic, userId]);

  const rawStoryTasks = storyTasksQuery.data?.tasks;
  const visibleStoryTasks = useMemo(() => {
    const tasks = rawStoryTasks ?? [];
    if (!onlyMyStoryTasks) return tasks;
    return tasks.filter((t) => t.assigned_to === userId);
  }, [rawStoryTasks, onlyMyStoryTasks, userId]);

  const rawMyTasks = myTasksQuery.data?.tasks;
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

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setSubmittedSearch("");
      return;
    }
    setSubmittedSearch(trimmed);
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
      const res = await apiFetch<{ task: TaskItem }>("/api/taiga/quick-task", {
        method: "POST",
        body: JSON.stringify({
          project: activeProject.id,
          user_story: selectedStory.id,
          subject: subject.trim(),
          status: effectiveStatusId === "" ? undefined : Number(effectiveStatusId),
          assign_to_me: assignToMe,
          attributes_values: customAttrs,
        }),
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
      handleSessionError(err);
      setBanner({ type: "error", text: err instanceof Error ? err.message : "Gagal membuat task." });
    } finally {
      setCreating(false);
    }
  };

  const handleLogoutClick = async () => {
    await apiFetch("/api/auth/session", { method: "DELETE" }).catch(() => null);
    queryClient.clear();
    onLogout();
  };

  const isStoryRelatedToMe = (s: StoryItem) => {
    if (selectedEpic?.relatedStoryIds.includes(s.id)) return true;
    if (s.assigned_to === userId) return true;
    if ((s.assigned_users ?? []).includes(userId)) return true;
    if ((s.watchers ?? []).includes(userId)) return true;
    return (s.tasks ?? []).some((t) => t.assigned_to === userId);
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-6">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[var(--border-soft)] pb-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--ink)] sm:text-2xl">Taiga Quick Task</h1>
          <p className="mt-0.5 text-sm text-[var(--muted)] tabular-nums">
            Draft without direction (ENERGY 1 / RHYTHM 1 / MOTION 2) | User ID: {userId}
            {activeProject ? ` | ${activeProject.name} (${activeProject.slug})` : ""}
          </p>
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
                  setSubmittedSearch("");
                }}
                className="w-auto min-w-44"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.slug})
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          <Button onClick={refreshAll} disabled={bootstrapQuery.isFetching}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Muat Ulang</span>
          </Button>
          <Button onClick={toggleTheme} aria-pressed={theme === "dark"}>
            {theme === "dark" ? "Mode Terang" : "Mode Gelap"}
          </Button>
          <Button onClick={handleLogoutClick}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Ganti Akun</span>
          </Button>
        </div>
      </header>

      {banner ? (
        <div
          role="status"
          aria-live="polite"
          className={`mb-4 rounded-sm border px-4 py-3 text-sm ${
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
          className="mb-4 rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-4 py-3 text-sm text-[var(--err-ink)]"
        >
          Gagal memuat data project: {(bootstrapQuery.error as Error).message}
        </div>
      ) : null}

      <main>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <nav aria-label="Navigasi tampilan" className="mb-5">
            <TabsList>
              <TabsTrigger value="epics">
                Epic & Related Stories ({myEpicsQuery.data?.epics.length ?? 0})
              </TabsTrigger>
              <TabsTrigger value="my-tasks">
                Task Saya ({myTasksQuery.data?.tasks.length ?? 0})
              </TabsTrigger>
            </TabsList>
          </nav>

          <TabsContent value="epics">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.25fr)] items-start">
            {/* KOLOM 1: SEARCH + EPIC SAYA */}
            <section className="rounded-md border border-[var(--border-soft)] bg-[var(--surface)] p-4 sm:p-5">
              <h2 className="text-lg font-bold text-[var(--ink)]">1. Epic Saya & Pencarian</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Menampilkan Epic yang terhubung dengan User Story atau Task Anda.
              </p>

              <form onSubmit={handleSearchSubmit} className="mt-4 space-y-2">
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
                    placeholder="Ketik judul Epic, User Story, atau #ref..."
                    className="flex-1 min-w-44"
                  />
                  <Button type="submit" variant="primary" disabled={!activeProject || searchQuery.isFetching}>
                    <Search className="h-4 w-4" aria-hidden="true" />
                    <span>Cari</span>
                  </Button>
                </div>
              </form>

              <AnimatePresence mode="wait">
                {submittedSearch ? (
                  <motion.div
                    key={`search-${submittedSearch}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="mt-4 space-y-3 border-t border-[var(--border-soft)] pt-4"
                  >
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
                        Kembali ke Epic Saya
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
                      <div className="space-y-4">
                        <div>
                          <p className="mb-2 text-xs font-bold text-[var(--muted)]">
                            EPIC ({searchQuery.data?.epics.length ?? 0})
                          </p>
                          {!searchQuery.data?.epics.length ? (
                            <p className="text-sm text-[var(--muted)]">Tidak ada Epic cocok.</p>
                          ) : (
                            <ul className="space-y-2">
                              {searchQuery.data.epics.map((ep) => {
                                const isActive = selectedEpic?.id === ep.id;
                                return (
                                  <li key={ep.id}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedEpic({
                                          id: ep.id,
                                          ref: ep.ref,
                                          subject: ep.subject,
                                          projectId: activeProject?.id ?? null,
                                          relatedStoryIds: [],
                                          myTaskCount: 0,
                                          openTaskCount: 0,
                                          latestModified: "",
                                          sources: ["search"],
                                        });
                                        setSelectedStory(null);
                                      }}
                                      className={`w-full min-h-11 rounded-sm border p-3 text-left transition-colors ${
                                        isActive
                                          ? "border-[var(--accent)] bg-[var(--surface-alt)]"
                                          : "border-[var(--border-soft)] bg-[var(--surface)] hover:bg-[var(--surface-alt)]"
                                      }`}
                                    >
                                      <div className="text-sm font-semibold text-[var(--ink)] tabular-nums">
                                        #{ep.ref} {ep.subject}
                                      </div>
                                    </button>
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
                            <p className="text-sm text-[var(--muted)]">Tidak ada User Story cocok.</p>
                          ) : (
                            <ul className="space-y-2">
                              {searchQuery.data.userstories.map((st) => (
                                <li key={st.id}>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedStory({
                                        id: st.id,
                                        ref: st.ref,
                                        subject: st.subject,
                                        project: activeProject?.id ?? 0,
                                        status: st.status ?? 0,
                                      })
                                    }
                                    className={`w-full min-h-11 rounded-sm border p-3 text-left transition-colors ${
                                      selectedStory?.id === st.id
                                        ? "border-[var(--accent)] bg-[var(--surface-alt)]"
                                        : "border-[var(--border-soft)] bg-[var(--surface)] hover:bg-[var(--surface-alt)]"
                                    }`}
                                  >
                                    <div className="text-sm font-semibold text-[var(--ink)] tabular-nums">
                                      #{st.ref} {st.subject}
                                    </div>
                                    <div className="mt-0.5 text-xs text-[var(--muted)]">
                                      Langsung buka task di Story ini
                                    </div>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="my-epics-list"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.16 }}
                    className="mt-4 border-t border-[var(--border-soft)] pt-4"
                  >
                    <h3 className="mb-2.5 text-sm font-bold text-[var(--ink)]">Epic Terkait Akun Anda</h3>

                    {myEpicsQuery.isLoading || bootstrapQuery.isLoading ? (
                      <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-3 text-sm text-[var(--muted)]">
                        Mengumpulkan daftar Epic dari Story dan Task Anda...
                      </p>
                    ) : myEpicsQuery.isError ? (
                      <p className="rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-3 py-3 text-sm text-[var(--err-ink)]">
                        {(myEpicsQuery.error as Error).message}
                      </p>
                    ) : !myEpicsQuery.data?.epics.length ? (
                      <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-3 text-sm text-[var(--muted)]">
                        Belum ada Epic yang terhubung ke akun Anda. Gunakan kotak pencarian di atas untuk mencari Epic.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {myEpicsQuery.data.epics.map((ep) => {
                          const isActive = selectedEpic?.id === ep.id;
                          return (
                            <li key={ep.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedEpic(ep);
                                  setSelectedStory(null);
                                }}
                                className={`w-full min-h-11 rounded-sm border p-3 text-left transition-colors ${
                                  isActive
                                    ? "border-[var(--accent)] bg-[var(--surface-alt)]"
                                    : "border-[var(--border-soft)] bg-[var(--surface)] hover:bg-[var(--surface-alt)]"
                                }`}
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <span className="text-sm font-semibold text-[var(--ink)] tabular-nums">
                                    #{ep.ref} {ep.subject}
                                  </span>
                                  <Badge variant={isActive ? "accent" : "neutral"}>
                                    {ep.myTaskCount} task
                                  </Badge>
                                </div>
                                <p className="mt-1 text-xs text-[var(--muted)] tabular-nums">
                                  {ep.relatedStoryIds.length} story terkait | {ep.openTaskCount} task open
                                </p>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* KOLOM 2: RELATED USER STORIES -> QUICK ENTRY & TASKS */}
            <div className="space-y-5 min-w-0">
              <section className="rounded-md border border-[var(--border-soft)] bg-[var(--surface)] p-4 sm:p-5">
                <h2 className="text-lg font-bold text-[var(--ink)]">2. Related User Stories</h2>

                {!selectedEpic ? (
                  <p className="mt-3 rounded-sm bg-[var(--surface-alt)] px-3 py-3 text-sm text-[var(--muted)]">
                    Pilih salah satu Epic di sebelah kiri untuk melihat daftar Related User Stories.
                  </p>
                ) : (
                  <motion.div
                    key={`epic-stories-${selectedEpic.id}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                    className="mt-3"
                  >
                    <p className="mb-3 text-sm text-[var(--muted)] tabular-nums">
                      Epic aktif: <strong className="text-[var(--ink)]">#{selectedEpic.ref} {selectedEpic.subject}</strong>
                    </p>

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
                          const isSelected = selectedStory?.id === st.id;
                          const related = isStoryRelatedToMe(st);
                          return (
                            <li key={st.id}>
                              <button
                                type="button"
                                onClick={() => setSelectedStory(st)}
                                className={`w-full min-h-11 rounded-sm border p-3 text-left transition-colors ${
                                  isSelected
                                    ? "border-[var(--accent)] bg-[var(--surface-alt)]"
                                    : "border-[var(--border-soft)] bg-[var(--surface)] hover:bg-[var(--surface-alt)]"
                                }`}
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
                  </motion.div>
                )}
              </section>

              <AnimatePresence mode="wait">
                {selectedStory ? (
                  <motion.section
                    key={`story-panel-${selectedStory.id}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="rounded-md border border-[var(--border-soft)] bg-[var(--surface)] p-4 sm:p-5 space-y-5"
                  >
                    <div>
                      <h2 className="text-lg font-bold text-[var(--ink)]">
                        3. Task di User Story #{selectedStory.ref}
                      </h2>
                      <p className="mt-0.5 text-sm text-[var(--muted)]">{selectedStory.subject}</p>
                    </div>

                    {/* FORM BUAT TASK 1 LANGKAH */}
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

                    {/* DAFTAR TASK DI STORY INI */}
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
                          {visibleStoryTasks.map((task) => (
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
                                  <span className="tabular-nums">
                                    Assignee: {task.assigned_to ?? "Belum di-assign"}
                                  </span>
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
                    </div>
                  </motion.section>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="my-tasks">
          <section className="rounded-md border border-[var(--border-soft)] bg-[var(--surface)] p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-1 flex-wrap items-end gap-3 min-w-0">
                <div className="flex-1 min-w-56 space-y-1.5">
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
                {myTasksQuery.data?.tasks.length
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
                            Story #{task.user_story_extra_info.ref} {task.user_story_extra_info.subject}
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
        task={editingTask}
        project={projects.find((p) => p.id === editingTask?.project) ?? activeProject}
        onClose={() => setEditingTask(null)}
        onSaved={async (msg) => {
          setBanner({ type: "success", text: msg });
          await queryClient.invalidateQueries();
        }}
        onSessionExpired={(msg) => onLogout(msg)}
      />

      <DeleteTaskDialog
        task={deletingTask}
        onClose={() => setDeletingTask(null)}
        onDeleted={async (msg) => {
          setBanner({ type: "success", text: msg });
          await queryClient.invalidateQueries();
        }}
      />
    </div>
  );
}
