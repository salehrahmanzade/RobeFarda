import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { createHash } from "node:crypto";
import { formatLocalIsoDate } from "../../shared/date-time";
import type {
  KnowledgeReader,
  KnowledgeRecord,
} from "../../application/ports/knowledge";
import type {
  KnowledgeEdge,
  KnowledgeKind,
} from "../../shared/contracts/knowledge";
import * as s from "../db/schema";
import type { DbExecutor } from "./repository-helpers";

// Select only graph labels and a short contextual preview, even for long journal notes.
export function createKnowledgeReader(db: DbExecutor): KnowledgeReader {
  return {
    async records(userId) {
      type NodeTable =
        | typeof s.goals
        | typeof s.roadmaps
        | typeof s.milestones
        | typeof s.projects
        | typeof s.activities
        | typeof s.visions
        | typeof s.notes
        | typeof s.lifeAreas
        | typeof s.tags;
      function rows(
        kind: KnowledgeKind,
        table: NodeTable,
        title: SQLWrapper,
        detail: SQLWrapper = sql`null::text`,
        status: SQLWrapper = sql`null::text`,
      ): SQL {
        const archived =
          "archivedAt" in table
            ? sql`${table.archivedAt} is not null`
            : sql`false`;
        const rank = "sortKey" in table ? table.sortKey : table.name;
        const activityType =
          "completionState" in table ? table.type : sql`null::text`;
        const target = "targetAt" in table ? table.targetAt : "dueAt" in table ? table.dueAt : sql`null::timestamptz`;
        const description = kind === "goal" ? s.goals.description : sql`null::text`;
        return sql`select ${table.id} as id, ${kind}::text as kind, ${title} as title,
          left(${detail}, 480) as detail, ${status} as status, ${archived} as archived, ${rank} as rank,
          left(${description}, 480) as description, to_jsonb(${target}) #>> '{}' as "targetAt",
          ${activityType} as "activityType", ${table.serverRevision}::float8 as revision
          from ${table} where ${table.userId} = ${userId} and ${table.deletedAt} is null`;
      }
      const parts = [
        rows(
          "goal",
          s.goals,
          s.goals.title,
          sql`coalesce(nullif(${s.goals.why}, ''), ${s.goals.description})`,
          s.goals.status,
        ),
        rows(
          "roadmap",
          s.roadmaps,
          s.roadmaps.title,
          s.roadmaps.description,
          s.roadmaps.status,
        ),
        rows(
          "milestone",
          s.milestones,
          s.milestones.title,
          s.milestones.description,
          s.milestones.status,
        ),
        rows(
          "project",
          s.projects,
          s.projects.title,
          s.projects.description,
          s.projects.status,
        ),
        rows(
          "activity",
          s.activities,
          s.activities.title,
          s.activities.description,
          s.activities.completionState,
        ),
        rows("vision", s.visions, s.visions.title, s.visions.description),
        rows(
          "note",
          s.notes,
          sql`coalesce(nullif(${s.notes.title}, ''), nullif(left(${s.notes.content}, 60), ''), 'یادداشت')`,
          s.notes.content,
        ),
        rows("area", s.lifeAreas, s.lifeAreas.name, s.lifeAreas.description),
        rows("tag", s.tags, s.tags.name),
      ];
      return (
        await db.execute<KnowledgeRecord & Record<string, unknown>>(sql`
        select id, kind, title, detail, description, "targetAt", status, archived, "activityType", revision from (${sql.join(parts, sql` union all `)}) nodes
        order by kind, rank collate "C", id`)
      ).rows;
    },
    async contextEdges(userId) {
      type LinkTable =
        | typeof s.goalVisions
        | typeof s.goalLifeAreas
        | typeof s.activityVisions
        | typeof s.activityLifeAreas
        | typeof s.activityTags
        | typeof s.noteGoals
        | typeof s.noteProjects
        | typeof s.noteTags
        | typeof s.noteLifeAreas
        | typeof s.notes;
      function links(
        table: LinkTable,
        from: KnowledgeKind,
        fromCol: SQLWrapper,
        to: KnowledgeKind,
        toCol: SQLWrapper,
      ) {
        return sql`select (${from}::text || ':' || ${fromCol}) as "from", (${to}::text || ':' || ${toCol}) as "to"
          from ${table} where ${table.userId} = ${userId} and ${table.deletedAt} is null and ${toCol} is not null`;
      }
      const parts = [
        links(
          s.goalVisions,
          "vision",
          s.goalVisions.visionId,
          "goal",
          s.goalVisions.goalId,
        ),
        links(
          s.goalLifeAreas,
          "area",
          s.goalLifeAreas.lifeAreaId,
          "goal",
          s.goalLifeAreas.goalId,
        ),
        links(
          s.activityVisions,
          "vision",
          s.activityVisions.visionId,
          "activity",
          s.activityVisions.activityId,
        ),
        links(
          s.activityLifeAreas,
          "area",
          s.activityLifeAreas.lifeAreaId,
          "activity",
          s.activityLifeAreas.activityId,
        ),
        links(
          s.activityTags,
          "tag",
          s.activityTags.tagId,
          "activity",
          s.activityTags.activityId,
        ),
        links(s.noteTags, "tag", s.noteTags.tagId, "note", s.noteTags.noteId),
        links(
          s.noteProjects,
          "project",
          s.noteProjects.projectId,
          "note",
          s.noteProjects.noteId,
        ),
        links(
          s.noteGoals,
          "goal",
          s.noteGoals.goalId,
          "note",
          s.noteGoals.noteId,
        ),
        links(
          s.noteLifeAreas,
          "area",
          s.noteLifeAreas.lifeAreaId,
          "note",
          s.noteLifeAreas.noteId,
        ),
        links(
          s.notes,
          "note",
          s.notes.id,
          "activity",
          s.notes.convertedActivityId,
        ),
      ];
      return (
        await db.execute<KnowledgeEdge & Record<string, unknown>>(
          sql.join(parts, sql` union all `),
        )
      ).rows;
    },
    async revision(userId, now) {
      const result = await db.execute<{ revision: string }>(sql`
        select coalesce(max(${s.changeLog.seq}), 0)::text as revision from ${s.changeLog}
        where ${s.changeLog.userId} = ${userId}`);
      const zones = await db.execute<{ zone: string }>(sql`
        select distinct coalesce(${s.activities.habitTimezone}, ${s.appUsers.timezone}) as zone
        from ${s.activities} join ${s.appUsers} on ${s.activities.userId} = ${s.appUsers.id}
        where ${s.activities.userId} = ${userId} and ${s.activities.type} = 'habit'
        and ${s.activities.deletedAt} is null order by zone`);
      const token = createHash("sha256")
        .update(userId)
        .update(result.rows[0]!.revision);
      for (const { zone } of zones.rows)
        token.update(zone).update(formatLocalIsoDate(now, zone));
      return token.digest("hex");
    },
  };
}
