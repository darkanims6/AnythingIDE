import type { EditorTab, PersistedTab } from "../types";

export interface DiskFile {
  content: string;
  eol: "LF" | "CRLF";
}

export function serializeOpenTabs(tabs: EditorTab[]): PersistedTab[] {
  return tabs.map((tab) => {
    const shouldRestoreBuffer = tab.path === null || tab.dirty;
    return {
      id: tab.id,
      path: tab.path,
      title: tab.title,
      dirty: tab.dirty,
      eol: tab.eol,
      content: shouldRestoreBuffer ? tab.content : null,
      savedContent: shouldRestoreBuffer ? tab.savedContent : null,
    };
  });
}

export function restoreOpenTab(
  snapshot: PersistedTab,
  diskFile?: DiskFile,
): EditorTab {
  if (snapshot.path && (!snapshot.dirty || snapshot.content === null || snapshot.savedContent === null)) {
    if (!diskFile) {
      throw new Error(`Missing disk content for ${snapshot.path}.`);
    }
    return {
      id: snapshot.path,
      path: snapshot.path,
      title: snapshot.title,
      content: diskFile.content,
      savedContent: diskFile.content,
      dirty: false,
      eol: diskFile.eol,
    };
  }

  return {
    id: snapshot.id,
    path: snapshot.path,
    title: snapshot.title,
    content: snapshot.content ?? "",
    savedContent: snapshot.savedContent ?? "",
    dirty: snapshot.path === null || snapshot.content !== snapshot.savedContent,
    eol: snapshot.eol,
  };
}
