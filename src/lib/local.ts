"use client";

export type Draft = { title: string; slug: string; expiry: string; content: string; savedAt: string };
export type SavedPaste = { slug: string; title: string | null; editKey: string; savedAt: string };

const PASTES_KEY = "nuska:pastes";

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch { /* storage full or unavailable */ }
}

export function loadDraft(key: string): Draft | null {
  return read<Draft>(`nuska:draft:${key}`);
}

export function saveDraft(key: string, draft: Omit<Draft, "savedAt">): void {
  write(`nuska:draft:${key}`, { ...draft, savedAt: new Date().toISOString() });
}

export function clearDraft(key: string): void {
  try {
    window.localStorage.removeItem(`nuska:draft:${key}`);
  } catch { /* ignore */ }
}

export function listSaved(): SavedPaste[] {
  const items = read<SavedPaste[]>(PASTES_KEY);
  return Array.isArray(items) ? items.filter((item) => item && typeof item.slug === "string" && typeof item.editKey === "string") : [];
}

export function rememberPaste(entry: Omit<SavedPaste, "savedAt">): void {
  const items = listSaved().filter((item) => item.slug !== entry.slug);
  items.unshift({ ...entry, savedAt: new Date().toISOString() });
  write(PASTES_KEY, items.slice(0, 100));
}

export function forgetPaste(slug: string): void {
  write(PASTES_KEY, listSaved().filter((item) => item.slug !== slug));
}

export function savedEditKey(slug: string): string | null {
  return listSaved().find((item) => item.slug === slug)?.editKey ?? null;
}
