import { DEFAULT_SORT_KEY } from "../../shared/sort-key";

export type NoteKind = "note" | "idea" | "journal" | "inbox";

export interface Note {
  readonly id: string;
  readonly userId: string;
  readonly title: string | null;
  readonly content: string;
  readonly noteKind: NoteKind;
  readonly isPinned: boolean;
  readonly color: string | null;
  readonly sortKey: string;
  readonly convertedActivityId: string | null;
  readonly archivedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly clientModifiedAt: Date | null;
  readonly serverRevision: number;
}

export function isConvertedNote(
  note: Pick<Note, "convertedActivityId">,
): boolean {
  return note.convertedActivityId !== null;
}

export interface CreateNoteEntityParams {
  readonly id: string;
  readonly userId: string;
  readonly title?: string | null;
  readonly content?: string;
  readonly noteKind?: NoteKind;
  readonly isPinned?: boolean;
  readonly color?: string | null;
  readonly sortKey?: string;
  readonly clientModifiedAt?: Date | null;
  readonly now: Date;
}

export function createNoteEntity(params: CreateNoteEntityParams): Note {
  const trimmedTitle =
    params.title !== undefined && params.title !== null
      ? params.title.trim()
      : null;
  return {
    id: params.id,
    userId: params.userId,
    title: trimmedTitle && trimmedTitle.length > 0 ? trimmedTitle : null,
    content: params.content ?? "",
    noteKind: params.noteKind ?? "note",
    isPinned: params.isPinned ?? false,
    color: params.color ?? null,
    sortKey: params.sortKey ?? DEFAULT_SORT_KEY,
    convertedActivityId: null,
    archivedAt: null,
    deletedAt: null,
    createdAt: params.now,
    updatedAt: params.now,
    clientModifiedAt: params.clientModifiedAt ?? null,
    serverRevision: 1,
  };
}
