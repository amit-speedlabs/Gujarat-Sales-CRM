-- Grades available → NEP 2020 stages. Old values were "Pre-Primary" and "Grade 1".."Grade 12".
-- Each school gets every stage that contains at least one of its old grades. Safe to re-run:
-- values that are already stage names map to themselves.
UPDATE "Prospect" AS p
SET "grades" = concat_ws(',',
  CASE WHEN g && ARRAY['Pre-Primary'] THEN 'Pre-Primary' END,
  CASE WHEN g && ARRAY['Foundation', 'Grade 1', 'Grade 2'] THEN 'Foundation' END,
  CASE WHEN g && ARRAY['Preparatory', 'Grade 3', 'Grade 4', 'Grade 5'] THEN 'Preparatory' END,
  CASE WHEN g && ARRAY['Middle', 'Grade 6', 'Grade 7', 'Grade 8'] THEN 'Middle' END,
  CASE WHEN g && ARRAY['Secondary', 'Grade 9', 'Grade 10'] THEN 'Secondary' END,
  CASE WHEN g && ARRAY['Senior Secondary', 'Grade 11', 'Grade 12'] THEN 'Senior Secondary' END
)
FROM (SELECT "id", string_to_array("grades", ',') AS g FROM "Prospect" WHERE "grades" <> '') AS old
WHERE p."id" = old."id";
