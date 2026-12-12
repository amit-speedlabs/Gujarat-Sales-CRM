-- One "Visits & Meetings" activity: field visits move into the Meeting table (kind = 'Field visit').
-- Nothing is lost: every visit becomes a completed in-person activity with the SAME id (so old
-- /visits/<id> links and photo links keep working), its photos are re-linked, and the old Visit
-- table is kept, renamed to "VisitArchive", as a backup.

-- 1. New columns on Meeting
ALTER TABLE "Meeting" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'Meeting';
ALTER TABLE "Meeting" ADD COLUMN "checkInAt" TIMESTAMP(3);
ALTER TABLE "Meeting" ADD COLUMN "checkInLat" DOUBLE PRECISION;
ALTER TABLE "Meeting" ADD COLUMN "checkInLng" DOUBLE PRECISION;
ALTER TABLE "Meeting" ADD COLUMN "checkInAcc" DOUBLE PRECISION;
ALTER TABLE "Meeting" ADD COLUMN "checkOutAt" TIMESTAMP(3);
ALTER TABLE "Meeting" ADD COLUMN "checkOutLat" DOUBLE PRECISION;
ALTER TABLE "Meeting" ADD COLUMN "checkOutLng" DOUBLE PRECISION;
ALTER TABLE "Meeting" ADD COLUMN "followUpId" TEXT;

-- 2. One shared purpose list (see ACTIVITY_PURPOSES in src/lib/constants.ts)
UPDATE "Meeting" SET "meetingType" = CASE "meetingType"
  WHEN 'Introductory' THEN 'Introduction'
  WHEN 'Teacher Training' THEN 'Training / Onboarding'
  WHEN 'Onboarding' THEN 'Training / Onboarding'
  ELSE "meetingType" END;

-- 3. Copy every visit in
INSERT INTO "Meeting" (
  "id", "prospectId", "ownerId", "createdById", "title", "meetingType", "mode", "kind",
  "scheduledAt", "attendees", "agenda", "status", "outcome", "minutes", "nextSteps", "completedAt",
  "checkInAt", "checkInLat", "checkInLng", "checkInAcc", "checkOutAt", "checkOutLat", "checkOutLng",
  "followUpId", "createdAt", "updatedAt"
)
SELECT
  v."id", v."prospectId", v."userId", v."userId",
  CASE v."visitType"
    WHEN 'First Visit / Introduction' THEN 'Introduction'
    WHEN 'Follow-up Visit' THEN 'Follow-up'
    WHEN 'Relationship Visit' THEN 'Relationship Building'
    ELSE v."visitType" END,
  CASE v."visitType"
    WHEN 'First Visit / Introduction' THEN 'Introduction'
    WHEN 'Follow-up Visit' THEN 'Follow-up'
    WHEN 'Relationship Visit' THEN 'Relationship Building'
    ELSE v."visitType" END,
  'In-person', 'Field visit',
  v."visitDate",
  NULLIF(concat_ws(', ', v."personMet", v."personMetRole"), ''),
  v."purpose", 'Completed', v."outcome", v."notes", v."nextSteps", COALESCE(v."checkOutAt", v."createdAt"),
  v."checkInAt", v."checkInLat", v."checkInLng", v."checkInAcc", v."checkOutAt", v."checkOutLat", v."checkOutLng",
  v."followUpId", v."createdAt", v."createdAt"
FROM "Visit" v
WHERE NOT EXISTS (SELECT 1 FROM "Meeting" m WHERE m."id" = v."id");

-- 4. Re-link visit photos to the new activity
UPDATE "Attachment" SET "meetingId" = "visitId" WHERE "visitId" IS NOT NULL AND "meetingId" IS NULL;
ALTER TABLE "Attachment" DROP CONSTRAINT "Attachment_visitId_fkey";
ALTER TABLE "Attachment" DROP COLUMN "visitId";

-- 5. Keep the old table as a backup, detached so it never blocks deleting a user or school
ALTER TABLE "Visit" DROP CONSTRAINT "Visit_prospectId_fkey";
ALTER TABLE "Visit" DROP CONSTRAINT "Visit_userId_fkey";
ALTER TABLE "Visit" RENAME TO "VisitArchive";
ALTER TABLE "VisitArchive" RENAME CONSTRAINT "Visit_pkey" TO "VisitArchive_pkey";
ALTER INDEX "Visit_userId_visitDate_idx" RENAME TO "VisitArchive_userId_visitDate_idx";
ALTER INDEX "Visit_prospectId_idx" RENAME TO "VisitArchive_prospectId_idx";

-- 6. Index for the visit counts on dashboards and reports
CREATE INDEX "Meeting_kind_status_scheduledAt_idx" ON "Meeting"("kind", "status", "scheduledAt");
