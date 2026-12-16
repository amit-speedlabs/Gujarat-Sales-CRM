-- Robotics & AI workshops: stored as Meeting rows with kind 'Workshop' plus these columns.
ALTER TABLE "Meeting" ADD COLUMN "workshopTopic" TEXT;
ALTER TABLE "Meeting" ADD COLUMN "workshopFormat" TEXT;
ALTER TABLE "Meeting" ADD COLUMN "workshopFee" DOUBLE PRECISION;
ALTER TABLE "Meeting" ADD COLUMN "workshopGrades" TEXT;
ALTER TABLE "Meeting" ADD COLUMN "workshopStudents" INTEGER;
ALTER TABLE "Meeting" ADD COLUMN "workshopTeachers" INTEGER;
ALTER TABLE "Meeting" ADD COLUMN "workshopTrainer" TEXT;
ALTER TABLE "Meeting" ADD COLUMN "workshopFeedback" TEXT;

-- New sales stage "Workshop Done" right after "Meeting Completed" (existing databases only;
-- a fresh database gets it from the seed).
UPDATE "SalesStage" SET "order" = "order" + 1
WHERE "order" > (SELECT "order" FROM "SalesStage" WHERE "name" = 'Meeting Completed')
  AND NOT EXISTS (SELECT 1 FROM "SalesStage" WHERE "name" = 'Workshop Done');
INSERT INTO "SalesStage" ("id", "name", "order", "color", "isWon", "isClosed", "isActive")
SELECT 'stage_workshop_done', 'Workshop Done', "order" + 1, 'indigo', false, false, true
FROM "SalesStage" WHERE "name" = 'Meeting Completed'
  AND NOT EXISTS (SELECT 1 FROM "SalesStage" WHERE "name" = 'Workshop Done');
