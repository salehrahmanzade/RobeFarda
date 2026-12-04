import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { closeDbPool, getDb, type LifeOsDatabase } from "./index";
import { appUsers, changeLog, lifeAreas } from "./schema";

export const DEFAULT_PERSONAL_USER_ID = "00000000-0000-4000-8000-000000000001";

export interface DefaultLifeAreaSeed {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly sortKey: string;
  readonly color: string;
  readonly icon: string;
}

export const DEFAULT_SYSTEM_LIFE_AREAS: readonly DefaultLifeAreaSeed[] = [
  {
    id: "00000000-0000-4000-8000-000000000101",
    name: "سلامت و تندرستی",
    description: "سلامت جسم، تغذیه، خواب و ورزش",
    sortKey: "a0",
    color: "#52B788",
    icon: "heart-pulse",
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    name: "یادگیری و مهارت",
    description: "مطالعه، آموزش و توسعه دانش",
    sortKey: "a1",
    color: "#4EA8DE",
    icon: "book-open",
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    name: "کار و مالی",
    description: "مسیر شغلی، پروژه‌ها و مدیریت مالی",
    sortKey: "a2",
    color: "#E09F3E",
    icon: "briefcase",
  },
  {
    id: "00000000-0000-4000-8000-000000000104",
    name: "رشد فردی و معنویت",
    description: "عادت‌های درونی، آرامش ذهن و چشم‌انداز زندگی",
    sortKey: "a3",
    color: "#9D8DF1",
    icon: "sparkles",
  },
  {
    id: "00000000-0000-4000-8000-000000000105",
    name: "خانواده و روابط",
    description: "خانواده، دوستان و تعاملات اجتماعی",
    sortKey: "a4",
    color: "#E07A5F",
    icon: "users",
  },
] as const;

export interface SeedResult {
  readonly userInserted: boolean;
  readonly lifeAreasInserted: number;
}

export async function seedDatabase(db: LifeOsDatabase): Promise<SeedResult> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${DEFAULT_PERSONAL_USER_ID}::text, 0))`);
    const insertedUsers = await tx
      .insert(appUsers)
      .values({
        id: DEFAULT_PERSONAL_USER_ID,
        displayName: "کاربر شخصی",
        timezone: "Asia/Tehran",
        locale: "fa-IR",
        calendarPreference: "jalali",
      })
      .onConflictDoNothing({ target: appUsers.id })
      .returning({ id: appUsers.id });

    let lifeAreasInserted = 0;

    for (const area of DEFAULT_SYSTEM_LIFE_AREAS) {
      const insertedAreas = await tx
        .insert(lifeAreas)
        .values({
          id: area.id,
          userId: DEFAULT_PERSONAL_USER_ID,
          name: area.name,
          description: area.description,
          isSystem: true,
          sortKey: area.sortKey,
          color: area.color,
          icon: area.icon,
          serverRevision: 1,
        })
        .onConflictDoNothing()
        .returning({ id: lifeAreas.id });

      if (insertedAreas.length > 0) {
        lifeAreasInserted += 1;

        await tx.insert(changeLog).values({
          userId: DEFAULT_PERSONAL_USER_ID,
          entityType: "life_area",
          entityId: area.id,
          operationKind: "create",
          entityRevision: 1,
          payload: {
            id: area.id,
            name: area.name,
            description: area.description,
            is_system: true,
            sort_key: area.sortKey,
            color: area.color,
            icon: area.icon,
          },
        });
      }
    }

    return {
      userInserted: insertedUsers.length > 0,
      lifeAreasInserted,
    };
  });
}

function isDirectEntrypoint(importMetaUrl: string): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  const resolvedEntry = path.resolve(entry);
  const currentFile = fileURLToPath(importMetaUrl);
  return process.platform === "win32"
    ? resolvedEntry.toLowerCase() === currentFile.toLowerCase()
    : resolvedEntry === currentFile;
}

if (isDirectEntrypoint(import.meta.url)) {
  (async () => {
    const db = getDb();
    try {
      const result = await seedDatabase(db);
      console.info(
        `LifeOS seed complete (userInserted=${result.userInserted}, lifeAreasInserted=${result.lifeAreasInserted}).`,
      );
    } finally {
      await closeDbPool();
    }
  })().catch((error: unknown) => {
    console.error("Failed to seed LifeOS database:", error);
    process.exitCode = 1;
  });
}
