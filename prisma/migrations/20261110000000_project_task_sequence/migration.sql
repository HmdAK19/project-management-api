ALTER TABLE "projects" ADD COLUMN "nextTaskNumber" INTEGER NOT NULL DEFAULT 1;

-- Continue after the largest existing PROJECT-N key. The counter is stored on
-- the project so allocating the next key is O(1) and can use an atomic update.
UPDATE "projects"
SET "nextTaskNumber" = COALESCE((
  SELECT MAX(CAST(SUBSTR("tasks"."key", LENGTH("projects"."key") + 2) AS INTEGER)) + 1
  FROM "tasks"
  WHERE "tasks"."projectId" = "projects"."id"
    AND "tasks"."key" GLOB "projects"."key" || '-[0-9]*'
), 1);
