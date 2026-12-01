import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  foreignKey,
  numeric,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { activities } from "./activities";
import { lifeAreas, tags } from "./core";
import { goals, milestones, projects, visions } from "./goals";
import { notes } from "./notes";

function relationSyncColumns() {
  return {
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    serverRevision: bigint("server_revision", { mode: "number" }).notNull().default(1),
  };
}

export const goalVisions = pgTable(
  "goal_visions",
  {
    userId: uuid("user_id").notNull(),
    goalId: uuid("goal_id").notNull(),
    visionId: uuid("vision_id").notNull(),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_goal_visions", columns: [t.goalId, t.visionId] }),
    foreignKey({
      name: "fk_goal_visions_goal",
      columns: [t.userId, t.goalId],
      foreignColumns: [goals.userId, goals.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_goal_visions_vision",
      columns: [t.userId, t.visionId],
      foreignColumns: [visions.userId, visions.id],
    }).onDelete("restrict"),
  ],
);

export const goalLifeAreas = pgTable(
  "goal_life_areas",
  {
    userId: uuid("user_id").notNull(),
    goalId: uuid("goal_id").notNull(),
    lifeAreaId: uuid("life_area_id").notNull(),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_goal_life_areas", columns: [t.goalId, t.lifeAreaId] }),
    foreignKey({
      name: "fk_goal_life_areas_goal",
      columns: [t.userId, t.goalId],
      foreignColumns: [goals.userId, goals.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_goal_life_areas_life_area",
      columns: [t.userId, t.lifeAreaId],
      foreignColumns: [lifeAreas.userId, lifeAreas.id],
    }).onDelete("restrict"),
  ],
);

export const projectGoals = pgTable(
  "project_goals",
  {
    userId: uuid("user_id").notNull(),
    projectId: uuid("project_id").notNull(),
    goalId: uuid("goal_id").notNull(),
    weight: numeric("weight", { precision: 7, scale: 4 }),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_project_goals", columns: [t.projectId, t.goalId] }),
    foreignKey({
      name: "fk_project_goals_project",
      columns: [t.userId, t.projectId],
      foreignColumns: [projects.userId, projects.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_project_goals_goal",
      columns: [t.userId, t.goalId],
      foreignColumns: [goals.userId, goals.id],
    }).onDelete("restrict"),
    check("chk_project_goals_weight", sql`${t.weight} IS NULL OR ${t.weight} > 0`),
  ],
);

export const projectMilestones = pgTable(
  "project_milestones",
  {
    userId: uuid("user_id").notNull(),
    projectId: uuid("project_id").notNull(),
    milestoneId: uuid("milestone_id").notNull(),
    weight: numeric("weight", { precision: 7, scale: 4 }),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_project_milestones", columns: [t.projectId, t.milestoneId] }),
    foreignKey({
      name: "fk_project_milestones_project",
      columns: [t.userId, t.projectId],
      foreignColumns: [projects.userId, projects.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_project_milestones_milestone",
      columns: [t.userId, t.milestoneId],
      foreignColumns: [milestones.userId, milestones.id],
    }).onDelete("restrict"),
    check("chk_project_milestones_weight", sql`${t.weight} IS NULL OR ${t.weight} > 0`),
  ],
);

export const activityGoals = pgTable(
  "activity_goals",
  {
    userId: uuid("user_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    goalId: uuid("goal_id").notNull(),
    weight: numeric("weight", { precision: 7, scale: 4 }),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_activity_goals", columns: [t.activityId, t.goalId] }),
    foreignKey({
      name: "fk_activity_goals_activity",
      columns: [t.userId, t.activityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_activity_goals_goal",
      columns: [t.userId, t.goalId],
      foreignColumns: [goals.userId, goals.id],
    }).onDelete("restrict"),
    check("chk_activity_goals_weight", sql`${t.weight} IS NULL OR ${t.weight} > 0`),
  ],
);

export const activityProjects = pgTable(
  "activity_projects",
  {
    userId: uuid("user_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    projectId: uuid("project_id").notNull(),
    weight: numeric("weight", { precision: 7, scale: 4 }),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_activity_projects", columns: [t.activityId, t.projectId] }),
    foreignKey({
      name: "fk_activity_projects_activity",
      columns: [t.userId, t.activityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_activity_projects_project",
      columns: [t.userId, t.projectId],
      foreignColumns: [projects.userId, projects.id],
    }).onDelete("restrict"),
    check("chk_activity_projects_weight", sql`${t.weight} IS NULL OR ${t.weight} > 0`),
  ],
);

export const activityMilestones = pgTable(
  "activity_milestones",
  {
    userId: uuid("user_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    milestoneId: uuid("milestone_id").notNull(),
    weight: numeric("weight", { precision: 7, scale: 4 }),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_activity_milestones", columns: [t.activityId, t.milestoneId] }),
    foreignKey({
      name: "fk_activity_milestones_activity",
      columns: [t.userId, t.activityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_activity_milestones_milestone",
      columns: [t.userId, t.milestoneId],
      foreignColumns: [milestones.userId, milestones.id],
    }).onDelete("restrict"),
    check("chk_activity_milestones_weight", sql`${t.weight} IS NULL OR ${t.weight} > 0`),
  ],
);

export const activityVisions = pgTable(
  "activity_visions",
  {
    userId: uuid("user_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    visionId: uuid("vision_id").notNull(),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_activity_visions", columns: [t.activityId, t.visionId] }),
    foreignKey({
      name: "fk_activity_visions_activity",
      columns: [t.userId, t.activityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_activity_visions_vision",
      columns: [t.userId, t.visionId],
      foreignColumns: [visions.userId, visions.id],
    }).onDelete("restrict"),
  ],
);

export const activityLifeAreas = pgTable(
  "activity_life_areas",
  {
    userId: uuid("user_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    lifeAreaId: uuid("life_area_id").notNull(),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_activity_life_areas", columns: [t.activityId, t.lifeAreaId] }),
    foreignKey({
      name: "fk_activity_life_areas_activity",
      columns: [t.userId, t.activityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_activity_life_areas_life_area",
      columns: [t.userId, t.lifeAreaId],
      foreignColumns: [lifeAreas.userId, lifeAreas.id],
    }).onDelete("restrict"),
  ],
);

export const activityTags = pgTable(
  "activity_tags",
  {
    userId: uuid("user_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    tagId: uuid("tag_id").notNull(),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_activity_tags", columns: [t.activityId, t.tagId] }),
    foreignKey({
      name: "fk_activity_tags_activity",
      columns: [t.userId, t.activityId],
      foreignColumns: [activities.userId, activities.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_activity_tags_tag",
      columns: [t.userId, t.tagId],
      foreignColumns: [tags.userId, tags.id],
    }).onDelete("restrict"),
  ],
);

export const noteTags = pgTable(
  "note_tags",
  {
    userId: uuid("user_id").notNull(),
    noteId: uuid("note_id").notNull(),
    tagId: uuid("tag_id").notNull(),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_note_tags", columns: [t.noteId, t.tagId] }),
    foreignKey({
      name: "fk_note_tags_note",
      columns: [t.userId, t.noteId],
      foreignColumns: [notes.userId, notes.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_note_tags_tag",
      columns: [t.userId, t.tagId],
      foreignColumns: [tags.userId, tags.id],
    }).onDelete("restrict"),
  ],
);

export const noteProjects = pgTable(
  "note_projects",
  {
    userId: uuid("user_id").notNull(),
    noteId: uuid("note_id").notNull(),
    projectId: uuid("project_id").notNull(),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_note_projects", columns: [t.noteId, t.projectId] }),
    foreignKey({
      name: "fk_note_projects_note",
      columns: [t.userId, t.noteId],
      foreignColumns: [notes.userId, notes.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_note_projects_project",
      columns: [t.userId, t.projectId],
      foreignColumns: [projects.userId, projects.id],
    }).onDelete("restrict"),
  ],
);

export const noteGoals = pgTable(
  "note_goals",
  {
    userId: uuid("user_id").notNull(),
    noteId: uuid("note_id").notNull(),
    goalId: uuid("goal_id").notNull(),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_note_goals", columns: [t.noteId, t.goalId] }),
    foreignKey({
      name: "fk_note_goals_note",
      columns: [t.userId, t.noteId],
      foreignColumns: [notes.userId, notes.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_note_goals_goal",
      columns: [t.userId, t.goalId],
      foreignColumns: [goals.userId, goals.id],
    }).onDelete("restrict"),
  ],
);

export const noteLifeAreas = pgTable(
  "note_life_areas",
  {
    userId: uuid("user_id").notNull(),
    noteId: uuid("note_id").notNull(),
    lifeAreaId: uuid("life_area_id").notNull(),
    ...relationSyncColumns(),
  },
  (t) => [
    primaryKey({ name: "pk_note_life_areas", columns: [t.noteId, t.lifeAreaId] }),
    foreignKey({
      name: "fk_note_life_areas_note",
      columns: [t.userId, t.noteId],
      foreignColumns: [notes.userId, notes.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_note_life_areas_life_area",
      columns: [t.userId, t.lifeAreaId],
      foreignColumns: [lifeAreas.userId, lifeAreas.id],
    }).onDelete("restrict"),
  ],
);
