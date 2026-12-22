export interface ExtensionSession {
  authToken: string;
  userId: number;
}

const STORAGE_KEY = "taiga_quick_session";

function hasChromeStorage(): boolean {
  return typeof chrome !== "undefined" && Boolean(chrome.storage?.local);
}

export async function loadSession(): Promise<ExtensionSession | null> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    const data = result[STORAGE_KEY] as Partial<ExtensionSession> | undefined;
    if (typeof data?.authToken === "string" && typeof data?.userId === "number") {
      return { authToken: data.authToken, userId: data.userId };
    }
    return null;
  }
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ExtensionSession>;
    if (typeof parsed.authToken === "string" && typeof parsed.userId === "number") {
      return { authToken: parsed.authToken, userId: parsed.userId };
    }
  } catch {
    return null;
  }
  return null;
}

export async function saveSession(session: ExtensionSession): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [STORAGE_KEY]: session });
    return;
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.remove(STORAGE_KEY);
    return;
  }
  window.localStorage.removeItem(STORAGE_KEY);
}

export interface PinnedEpic {
  id: number;
  ref: number;
  subject: string;
  projectId: number | null;
}

function pinnedEpicsKey(userId: number): string {
  return `taiga_pinned_epics_${userId}`;
}

export async function loadPinnedEpics(userId: number): Promise<Array<PinnedEpic | number>> {
  const key = pinnedEpicsKey(userId);
  const normalize = (val: unknown): Array<PinnedEpic | number> => {
    if (!Array.isArray(val)) return [];
    return val.filter((x): x is PinnedEpic | number => {
      if (typeof x === "number") return true;
      return Boolean(x && typeof x === "object" && typeof (x as PinnedEpic).id === "number" && typeof (x as PinnedEpic).ref === "number");
    });
  };

  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(key);
    return normalize(result[key]);
  }
  const raw = window.localStorage.getItem(key);
  if (!raw) return [];
  try {
    return normalize(JSON.parse(raw));
  } catch {
    return [];
  }
}

export async function savePinnedEpics(userId: number, epics: PinnedEpic[]): Promise<void> {
  const key = pinnedEpicsKey(userId);
  const byId = new Map<number, PinnedEpic>();
  for (const ep of epics) byId.set(ep.id, ep);
  const unique = Array.from(byId.values());
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [key]: unique });
    return;
  }
  window.localStorage.setItem(key, JSON.stringify(unique));
}

export async function readTaigaSessionFromOpenTab(): Promise<ExtensionSession> {
  if (typeof chrome === "undefined" || !chrome.tabs?.query || !chrome.scripting?.executeScript) {
    throw new Error("Fitur ambil sesi otomatis hanya tersedia saat dijalankan sebagai Browser Extension.");
  }

  const tabs = await chrome.tabs.query({ url: "https://projects.digitaltelkom.id/*" });
  const target = tabs.find((t) => t.id !== undefined);
  if (!target || target.id === undefined) {
    throw new Error(
      "Tab projects.digitaltelkom.id tidak ditemukan. Buka dan login Taiga dulu di tab browser, lalu coba lagi."
    );
  }

  const [injected] = await chrome.scripting.executeScript({
    target: { tabId: target.id },
    func: () => {
      const stripQuotes = (val: string | null) => {
        if (!val) return null;
        try {
          const parsed = JSON.parse(val);
          return typeof parsed === "string" ? parsed : val;
        } catch {
          return val;
        }
      };

      const rawToken = stripQuotes(window.localStorage.getItem("token"));
      const rawUserInfo = window.localStorage.getItem("userInfo");
      let userId: number | null = null;
      if (rawUserInfo) {
        try {
          const parsed = JSON.parse(rawUserInfo) as { id?: number };
          if (typeof parsed.id === "number" && parsed.id > 0) {
            userId = parsed.id;
          }
        } catch {
          userId = null;
        }
      }

      return { authToken: rawToken, userId };
    },
  });

  const result = injected?.result as { authToken: string | null; userId: number | null } | undefined;
  if (!result?.authToken || !result?.userId) {
    throw new Error(
      "Token atau User ID tidak ditemukan di localStorage tab Taiga. Pastikan Anda sudah login atau masukkan manual."
    );
  }

  return { authToken: result.authToken, userId: result.userId };
}
