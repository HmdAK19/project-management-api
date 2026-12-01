UPDATE "sprints"
SET "status" = 'FUTURE'
WHERE "id" IN (
  SELECT "id" FROM (
    SELECT "id", ROW_NUMBER() OVER (
      PARTITION BY "projectId" ORDER BY "createdAt" DESC, "id" DESC
    ) AS "position"
    FROM "sprints" WHERE "projectId" IS NOT NULL AND "status" = 'ACTIVE'
  ) AS "ranked_sprints" WHERE "position" > 1
);
CREATE UNIQUE INDEX "sprints_one_active_per_project"
  ON "sprints"("projectId") WHERE "status" = 'ACTIVE' AND "projectId" IS NOT NULL;
