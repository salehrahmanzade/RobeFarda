import { writeHabitTargetChanges } from "../activities/habit-targets";
import {
  type Activity,
  type Note,
  createActivityEntity,
  createNoteEntity,
  isConvertedNote,
} from "../../../domain/entities";
import { ConflictError, NotFoundError } from "../../../domain/errors";
import {
  assertNotDeleted,
  assertRevisionMatch,
  computeNextRevision,
} from "../../../domain/policies";
import {
  type ConvertNoteToActivityInput,
  type CreateNoteInput,
  type NoteQuery,
  type RevisionActionInput,
  type UpdateNoteInput,
  convertNoteToActivitySchema,
  createNoteSchema,
  noteQuerySchema,
  updateNoteSchema,
} from "../../../shared/contracts";
import type { UseCaseDeps } from "../../ports";
import {
  executeArchiveEntity,
  executeRestoreEntity,
  executeSoftDeleteEntity,
  executeUnarchiveEntity,
  parseInput,
  requireEntityId,
  requireUserId,
  resolveDeps,
  resolveNextSortKey,
  serializeForChangeLog,
} from "../_shared/helpers";

export interface ConvertNoteToActivityResult {
  readonly note: Note;
  readonly activity: Activity;
}

function deriveActivityTitleFromContent(content: string): string {
  const firstLine = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) {
    return "";
  }
  return firstLine.slice(0, 240);
}

export async function createNote(
  deps: UseCaseDeps,
  userId: string,
  input: CreateNoteInput,
): Promise<Note> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(createNoteSchema, input);

  return uow.execute(async (repos) => {
    const existingList = await repos.notes.list(validUserId, {
      includeArchived: true,
      includeDeleted: false,
    });
    const sortKey = resolveNextSortKey(
      parsed.sortKey,
      existingList.map((item) => item.sortKey),
    );

    const entity = createNoteEntity({
      id: idGenerator(),
      userId: validUserId,
      title: parsed.title ?? null,
      content: parsed.content,
      noteKind: parsed.noteKind,
      isPinned: parsed.isPinned,
      color: parsed.color ?? null,
      sortKey,
      now: now(),
    });

    const created = await repos.notes.create(entity);

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "note",
      entityId: created.id,
      operationKind: "create",
      entityRevision: created.serverRevision,
      payload: serializeForChangeLog({
        id: created.id,
        title: created.title,
        content: created.content,
        noteKind: created.noteKind,
        isPinned: created.isPinned,
        color: created.color,
        sortKey: created.sortKey,
      }),
    });

    return created;
  });
}

export async function listNotes(
  deps: UseCaseDeps,
  userId: string,
  query?: Partial<NoteQuery>,
): Promise<readonly Note[]> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const parsed = parseInput(noteQuerySchema, query ?? {});

  return uow.execute((repos) => repos.notes.list(validUserId, parsed));
}

export async function getNote(
  deps: UseCaseDeps,
  userId: string,
  id: string,
): Promise<Note> {
  const { uow } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);

  return uow.execute(async (repos) => {
    const found = await repos.notes.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!found) {
      throw NotFoundError.forEntity("note", validId);
    }
    return found;
  });
}

export async function updateNote(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input: UpdateNoteInput,
): Promise<Note> {
  const { uow, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validId = requireEntityId(id);
  const parsed = parseInput(updateNoteSchema, input);

  return uow.execute(async (repos) => {
    const existing = await repos.notes.findById(validUserId, validId, {
      includeDeleted: false,
    });
    if (!existing) {
      throw NotFoundError.forEntity("note", validId);
    }
    assertNotDeleted(existing, "note", validId);
    assertRevisionMatch(parsed.baseServerRevision, existing.serverRevision, {
      entityType: "note",
      id: validId,
    });

    const normalizedTitle =
      parsed.title === undefined
        ? undefined
        : parsed.title !== null && parsed.title.trim().length > 0
          ? parsed.title.trim()
          : null;

    const timestamp = now();
    const nextRevision = computeNextRevision(existing.serverRevision);
    const updated = await repos.notes.update(validUserId, validId, {
      ...(normalizedTitle !== undefined ? { title: normalizedTitle } : {}),
      ...(parsed.content !== undefined ? { content: parsed.content } : {}),
      ...(parsed.noteKind !== undefined ? { noteKind: parsed.noteKind } : {}),
      ...(parsed.isPinned !== undefined ? { isPinned: parsed.isPinned } : {}),
      ...(parsed.color !== undefined ? { color: parsed.color } : {}),
      ...(parsed.sortKey !== undefined ? { sortKey: parsed.sortKey } : {}),
      updatedAt: timestamp,
      serverRevision: nextRevision,
      baseServerRevision: existing.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "note",
      entityId: updated.id,
      operationKind: "update",
      entityRevision: updated.serverRevision,
      payload: serializeForChangeLog({
        title: normalizedTitle,
        content: parsed.content,
        noteKind: parsed.noteKind,
        isPinned: parsed.isPinned,
        color: parsed.color,
        sortKey: parsed.sortKey,
      }),
    });

    return updated;
  });
}

export async function archiveNote(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Note> {
  return executeArchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "note",
    getRepo: (repos) => repos.notes,
  });
}

export async function unarchiveNote(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Note> {
  return executeUnarchiveEntity({
    deps,
    userId,
    id,
    input,
    entityType: "note",
    getRepo: (repos) => repos.notes,
  });
}

export async function softDeleteNote(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Note> {
  return executeSoftDeleteEntity({
    deps,
    userId,
    id,
    input,
    entityType: "note",
    getRepo: (repos) => repos.notes,
  });
}

export async function restoreNote(
  deps: UseCaseDeps,
  userId: string,
  id: string,
  input?: RevisionActionInput,
): Promise<Note> {
  return executeRestoreEntity({
    deps,
    userId,
    id,
    input,
    entityType: "note",
    getRepo: (repos) => repos.notes,
  });
}

export async function convertNoteToActivity(
  deps: UseCaseDeps,
  userId: string,
  noteId: string,
  input?: ConvertNoteToActivityInput,
): Promise<ConvertNoteToActivityResult> {
  const { uow, idGenerator, now } = resolveDeps(deps);
  const validUserId = requireUserId(userId);
  const validNoteId = requireEntityId(noteId, "noteId");
  const parsed = parseInput(convertNoteToActivitySchema, input ?? {});

  return uow.execute(async (repos) => {
    const note = await repos.notes.findById(validUserId, validNoteId, {
      includeDeleted: false,
    });
    if (!note) {
      throw NotFoundError.forEntity("note", validNoteId);
    }
    assertNotDeleted(note, "note", validNoteId);
    assertRevisionMatch(parsed.baseServerRevision, note.serverRevision, {
      entityType: "note",
      id: validNoteId,
    });

    if (isConvertedNote(note)) {
      throw new ConflictError("Note has already been converted to an activity", {
        details: {
          noteId: validNoteId,
          convertedActivityId: note.convertedActivityId,
        },
      });
    }

    const existingActivities = await repos.activities.list(validUserId, {
      includeArchived: true,
      includeDeleted: false,
    });
    const sortKey = resolveNextSortKey(
      undefined,
      existingActivities.map((item) => item.sortKey),
    );

    const timestamp = now();
    const resolvedTitle =
      parsed.title ?? note.title ?? deriveActivityTitleFromContent(note.content);

    const activityEntity = createActivityEntity({
      id: idGenerator(),
      userId: validUserId,
      type: parsed.type,
      title: resolvedTitle,
      description: note.content.length > 0 ? note.content : null,
      plannedForDate: parsed.plannedForDate ?? null,
      isStarred: parsed.isStarred ?? false,
      priority: parsed.priority ?? 0,
      sortKey,
      now: timestamp,
    });

    const createdActivity = await repos.activities.create(activityEntity);
    const targetChanges = await writeHabitTargetChanges(repos, createdActivity, null, timestamp, idGenerator);

    const nextNoteRevision = computeNextRevision(note.serverRevision);
    const updatedNote = await repos.notes.update(validUserId, validNoteId, {
      convertedActivityId: createdActivity.id,
      updatedAt: timestamp,
      serverRevision: nextNoteRevision,
      baseServerRevision: note.serverRevision,
    });

    await repos.changeLog.append({
      userId: validUserId,
      entityType: "activity",
      entityId: createdActivity.id,
      relatedEntityId: note.id,
      operationKind: "create",
      entityRevision: createdActivity.serverRevision,
      payload: serializeForChangeLog({
        id: createdActivity.id,
        type: createdActivity.type,
        title: createdActivity.title,
        description: createdActivity.description,
        plannedForDate: createdActivity.plannedForDate,
        isStarred: createdActivity.isStarred,
        priority: createdActivity.priority,
        sortKey: createdActivity.sortKey,
        convertedFromNoteId: note.id,
      }),
    });

    for (const change of targetChanges) await repos.changeLog.append(change);
    await repos.changeLog.append({
      userId: validUserId,
      entityType: "note",
      entityId: updatedNote.id,
      relatedEntityId: createdActivity.id,
      operationKind: "update",
      entityRevision: updatedNote.serverRevision,
      payload: {
        convertedActivityId: createdActivity.id,
      },
    });

    return {
      note: updatedNote,
      activity: createdActivity,
    };
  });
}
