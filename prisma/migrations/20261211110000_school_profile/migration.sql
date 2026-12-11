-- School profile: medium, founding year, staff, fee range, facilities, existing partners.
ALTER TABLE "Prospect" ADD COLUMN "mediumOfInstruction" TEXT,
ADD COLUMN "establishedYear" INTEGER,
ADD COLUMN "teacherCount" INTEGER,
ADD COLUMN "feeMin" INTEGER,
ADD COLUMN "feeMax" INTEGER,
ADD COLUMN "facilities" TEXT NOT NULL DEFAULT '',
ADD COLUMN "currentPartners" TEXT;

-- Contacts: faculty department and decision-maker flag.
ALTER TABLE "Contact" ADD COLUMN "department" TEXT,
ADD COLUMN "isDecisionMaker" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Prospect_category_idx" ON "Prospect"("category");

-- Gujarat schools recorded as "State Board" are GSEB schools.
UPDATE "Prospect" SET "category" = 'GSEB' WHERE "category" = 'State Board' AND "state" = 'Gujarat';
