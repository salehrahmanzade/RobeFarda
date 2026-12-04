import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type {
  LifeAreaRepository,
  TagRepository,
  VisionRepository,
} from "../../application/ports";
import { lifeAreas, tags, visions } from "../db/schema";
import { mapLifeAreaRow, mapTagRow, mapVisionRow } from "./mappers";
import {
  type DbExecutor,
  buildFindByIdCondition,
  buildListConditions,
  buildRevisionMutationWhere,
  executeCheckedInsert,
  executeCheckedRevisionMutation,
  sortKeyAsc,
} from "./repository-helpers";

const LIFE_AREA_COLS = {
  userId: lifeAreas.userId,
  id: lifeAreas.id,
  deletedAt: lifeAreas.deletedAt,
  serverRevision: lifeAreas.serverRevision,
};

const TAG_COLS = {
  userId: tags.userId,
  id: tags.id,
  deletedAt: tags.deletedAt,
  serverRevision: tags.serverRevision,
};

const VISION_COLS = {
  userId: visions.userId,
  id: visions.id,
  deletedAt: visions.deletedAt,
  serverRevision: visions.serverRevision,
};

export function createDrizzleLifeAreaRepository(executor: DbExecutor): LifeAreaRepository {
  return {
    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(lifeAreas)
        .where(
          buildFindByIdCondition(
            lifeAreas.userId,
            lifeAreas.id,
            lifeAreas.deletedAt,
            userId,
            id,
            options,
          ),
        )
        .limit(1);
      return row ? mapLifeAreaRow(row) : null;
    },

    async findActiveByNameLower(userId, nameLower) {
      const normalized = nameLower.toLowerCase();
      const [row] = await executor
        .select()
        .from(lifeAreas)
        .where(
          and(
            eq(lifeAreas.userId, userId),
            isNull(lifeAreas.deletedAt),
            sql`lower(${lifeAreas.name}) = ${normalized}`,
          ),
        )
        .limit(1);
      return row ? mapLifeAreaRow(row) : null;
    },

    async list(userId, query) {
      const conditions = buildListConditions(
        lifeAreas.userId,
        lifeAreas.deletedAt,
        lifeAreas.archivedAt,
        lifeAreas.sortKey,
        lifeAreas.id,
        userId,
        query,
      );
      const baseQuery = executor
        .select()
        .from(lifeAreas)
        .where(and(...conditions))
        .orderBy(sortKeyAsc(lifeAreas.sortKey), asc(lifeAreas.id));
      const rows =
        query?.limit !== undefined ? await baseQuery.limit(query.limit) : await baseQuery;
      return rows.map(mapLifeAreaRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "life_area",
        id: entity.id,
        nameForConflict: entity.name,
        runInsert: () =>
          executor
            .insert(lifeAreas)
            .values({
              id: entity.id,
              userId: entity.userId,
              name: entity.name,
              description: entity.description,
              isSystem: entity.isSystem,
              sortKey: entity.sortKey,
              color: entity.color,
              icon: entity.icon,
              archivedAt: entity.archivedAt,
              deletedAt: entity.deletedAt,
              createdAt: entity.createdAt,
              updatedAt: entity.updatedAt,
              clientModifiedAt: entity.clientModifiedAt,
              serverRevision: 1,
            })
            .returning(),
      });
      return mapLifeAreaRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: lifeAreas,
        cols: LIFE_AREA_COLS,
        entityType: "life_area",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        nameForConflict: patch.name,
        runUpdate: () =>
          executor
            .update(lifeAreas)
            .set({
              ...(patch.name !== undefined ? { name: patch.name } : {}),
              ...(patch.description !== undefined ? { description: patch.description } : {}),
              ...(patch.color !== undefined ? { color: patch.color } : {}),
              ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
              ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
              ...(patch.clientModifiedAt !== undefined
                ? { clientModifiedAt: patch.clientModifiedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${lifeAreas.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: LIFE_AREA_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapLifeAreaRow(row);
    },

    async archive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: lifeAreas,
        cols: LIFE_AREA_COLS,
        entityType: "life_area",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(lifeAreas)
            .set({
              archivedAt: params.archivedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${lifeAreas.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: LIFE_AREA_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapLifeAreaRow(row);
    },

    async unarchive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: lifeAreas,
        cols: LIFE_AREA_COLS,
        entityType: "life_area",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(lifeAreas)
            .set({
              archivedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${lifeAreas.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: LIFE_AREA_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapLifeAreaRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: lifeAreas,
        cols: LIFE_AREA_COLS,
        entityType: "life_area",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(lifeAreas)
            .set({
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${lifeAreas.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: LIFE_AREA_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapLifeAreaRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: lifeAreas,
        cols: LIFE_AREA_COLS,
        entityType: "life_area",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: () =>
          executor
            .update(lifeAreas)
            .set({
              deletedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${lifeAreas.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: LIFE_AREA_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
                requireDeleted: true,
              }),
            )
            .returning(),
      });
      return mapLifeAreaRow(row);
    },
  };
}

export function createDrizzleTagRepository(executor: DbExecutor): TagRepository {
  return {
    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(tags)
        .where(
          buildFindByIdCondition(tags.userId, tags.id, tags.deletedAt, userId, id, options),
        )
        .limit(1);
      return row ? mapTagRow(row) : null;
    },

    async findActiveByNameLower(userId, nameLower) {
      const normalized = nameLower.toLowerCase();
      const [row] = await executor
        .select()
        .from(tags)
        .where(
          and(
            eq(tags.userId, userId),
            isNull(tags.deletedAt),
            sql`lower(${tags.name}) = ${normalized}`,
          ),
        )
        .limit(1);
      return row ? mapTagRow(row) : null;
    },

    async list(userId, query) {
      const conditions = buildListConditions(
        tags.userId,
        tags.deletedAt,
        null,
        tags.name,
        tags.id,
        userId,
        query,
        false,
      );
      const baseQuery = executor
        .select()
        .from(tags)
        .where(and(...conditions))
        .orderBy(asc(tags.name), asc(tags.id));
      const rows =
        query?.limit !== undefined ? await baseQuery.limit(query.limit) : await baseQuery;
      return rows.map(mapTagRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "tag",
        id: entity.id,
        nameForConflict: entity.name,
        runInsert: () =>
          executor
            .insert(tags)
            .values({
              id: entity.id,
              userId: entity.userId,
              name: entity.name,
              color: entity.color,
              deletedAt: entity.deletedAt,
              createdAt: entity.createdAt,
              updatedAt: entity.updatedAt,
              clientModifiedAt: entity.clientModifiedAt,
              serverRevision: 1,
            })
            .returning(),
      });
      return mapTagRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: tags,
        cols: TAG_COLS,
        entityType: "tag",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        nameForConflict: patch.name,
        runUpdate: () =>
          executor
            .update(tags)
            .set({
              ...(patch.name !== undefined ? { name: patch.name } : {}),
              ...(patch.color !== undefined ? { color: patch.color } : {}),
              ...(patch.clientModifiedAt !== undefined
                ? { clientModifiedAt: patch.clientModifiedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${tags.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: TAG_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapTagRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: tags,
        cols: TAG_COLS,
        entityType: "tag",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(tags)
            .set({
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${tags.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: TAG_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapTagRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: tags,
        cols: TAG_COLS,
        entityType: "tag",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: () =>
          executor
            .update(tags)
            .set({
              deletedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${tags.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: TAG_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
                requireDeleted: true,
              }),
            )
            .returning(),
      });
      return mapTagRow(row);
    },
  };
}

export function createDrizzleVisionRepository(executor: DbExecutor): VisionRepository {
  return {
    async findById(userId, id, options) {
      const [row] = await executor
        .select()
        .from(visions)
        .where(
          buildFindByIdCondition(
            visions.userId,
            visions.id,
            visions.deletedAt,
            userId,
            id,
            options,
          ),
        )
        .limit(1);
      return row ? mapVisionRow(row) : null;
    },

    async list(userId, query) {
      const conditions = buildListConditions(
        visions.userId,
        visions.deletedAt,
        visions.archivedAt,
        visions.sortKey,
        visions.id,
        userId,
        query,
      );
      const baseQuery = executor
        .select()
        .from(visions)
        .where(and(...conditions))
        .orderBy(sortKeyAsc(visions.sortKey), asc(visions.id));
      const rows =
        query?.limit !== undefined ? await baseQuery.limit(query.limit) : await baseQuery;
      return rows.map(mapVisionRow);
    },

    async create(entity) {
      const row = await executeCheckedInsert({
        entityType: "vision",
        id: entity.id,
        runInsert: () =>
          executor
            .insert(visions)
            .values({
              id: entity.id,
              userId: entity.userId,
              title: entity.title,
              description: entity.description,
              imageAttachmentId: entity.imageAttachmentId,
              externalUrl: entity.externalUrl,
              sortKey: entity.sortKey,
              archivedAt: entity.archivedAt,
              deletedAt: entity.deletedAt,
              createdAt: entity.createdAt,
              updatedAt: entity.updatedAt,
              clientModifiedAt: entity.clientModifiedAt,
              serverRevision: 1,
            })
            .returning(),
      });
      return mapVisionRow(row);
    },

    async update(userId, id, patch) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: visions,
        cols: VISION_COLS,
        entityType: "vision",
        userId,
        id,
        baseServerRevision: patch.baseServerRevision,
        runUpdate: () =>
          executor
            .update(visions)
            .set({
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.description !== undefined ? { description: patch.description } : {}),
              ...(patch.imageAttachmentId !== undefined
                ? { imageAttachmentId: patch.imageAttachmentId }
                : {}),
              ...(patch.externalUrl !== undefined ? { externalUrl: patch.externalUrl } : {}),
              ...(patch.sortKey !== undefined ? { sortKey: patch.sortKey } : {}),
              ...(patch.clientModifiedAt !== undefined
                ? { clientModifiedAt: patch.clientModifiedAt }
                : {}),
              updatedAt: patch.updatedAt,
              serverRevision: sql`${visions.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: VISION_COLS,
                userId,
                id,
                baseServerRevision: patch.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapVisionRow(row);
    },

    async archive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: visions,
        cols: VISION_COLS,
        entityType: "vision",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(visions)
            .set({
              archivedAt: params.archivedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${visions.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: VISION_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapVisionRow(row);
    },

    async unarchive(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: visions,
        cols: VISION_COLS,
        entityType: "vision",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(visions)
            .set({
              archivedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${visions.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: VISION_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapVisionRow(row);
    },

    async softDelete(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: visions,
        cols: VISION_COLS,
        entityType: "vision",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        runUpdate: () =>
          executor
            .update(visions)
            .set({
              deletedAt: params.deletedAt,
              updatedAt: params.updatedAt,
              serverRevision: sql`${visions.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: VISION_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
              }),
            )
            .returning(),
      });
      return mapVisionRow(row);
    },

    async restore(userId, id, params) {
      const row = await executeCheckedRevisionMutation({
        executor,
        table: visions,
        cols: VISION_COLS,
        entityType: "vision",
        userId,
        id,
        baseServerRevision: params.baseServerRevision,
        expectDeletedForRestore: true,
        runUpdate: () =>
          executor
            .update(visions)
            .set({
              deletedAt: null,
              updatedAt: params.updatedAt,
              serverRevision: sql`${visions.serverRevision} + 1`,
            })
            .where(
              buildRevisionMutationWhere({
                cols: VISION_COLS,
                userId,
                id,
                baseServerRevision: params.baseServerRevision,
                requireDeleted: true,
              }),
            )
            .returning(),
      });
      return mapVisionRow(row);
    },
  };
}
