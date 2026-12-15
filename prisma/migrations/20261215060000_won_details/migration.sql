-- What was signed when a deal is Won: students per grade/course, total and signed value.
ALTER TABLE "Opportunity" ADD COLUMN "wonStudents" TEXT;
ALTER TABLE "Opportunity" ADD COLUMN "studentsSigned" INTEGER;
ALTER TABLE "Opportunity" ADD COLUMN "signedValue" DOUBLE PRECISION;
