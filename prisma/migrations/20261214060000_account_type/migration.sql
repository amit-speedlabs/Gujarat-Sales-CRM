-- Coaching institutes alongside schools. Every existing record is a school.
ALTER TABLE "Prospect" ADD COLUMN "accountType" TEXT NOT NULL DEFAULT 'School';
ALTER TABLE "Prospect" ADD COLUMN "exams" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Prospect" ADD COLUMN "deliveryMode" TEXT;

CREATE INDEX "Prospect_accountType_idx" ON "Prospect"("accountType");
