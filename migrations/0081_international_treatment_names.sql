-- 0081 — the seeded medications take their international names.
--
-- The seeded list (server/data/treatment_effects.json) called eleven drugs by
-- their American names, or by a brand. A treatment is referred to by its NAME:
-- a case's treatment list, an order and a running session store the text, and
-- the seeders find their own rows by (treatment_name, route) and by a
-- medication_code made from the same two. Changing the file alone would add a
-- second row beside each old one and leave every stored reference on the old
-- name. Migrations run before the seeders, so the stored rows are renamed here
-- and the seeders then land on them.
--
-- The names and codes below are the same as in
-- server/shared/retiredTreatmentNames.js, which the case import uses for
-- packages made before this change. A test holds the two together.
--
-- Exact names, medications only. A database without the old names (a fresh
-- install) matches nothing; running it again changes nothing.
-- Additive: no schema change, no row removed. The two TEMP tables are this
-- script's own lists.

CREATE TEMP TABLE retired_names (old_name TEXT PRIMARY KEY, new_name TEXT NOT NULL);
INSERT INTO retired_names (old_name, new_name) VALUES
    ('Acetaminophen', 'Paracetamol'),
    ('Albuterol', 'Salbutamol'),
    ('Albuterol/Ipratropium (nebulised)', 'Salbutamol/Ipratropium (nebulised)'),
    ('Acyclovir', 'Aciclovir'),
    ('Glycopyrrolate', 'Glycopyrronium bromide'),
    ('Isoproterenol', 'Isoprenaline'),
    ('Penicillin G', 'Benzylpenicillin'),
    ('Rifampin', 'Rifampicin'),
    ('Phytonadione (Vitamin K)', 'Phytomenadione (Vitamin K)'),
    ('Dextrose 50%', 'Glucose 50%'),
    ('Intravenous lipid emulsion 20% (Intralipid)', 'Intravenous lipid emulsion 20%');

CREATE TEMP TABLE retired_codes (old_code TEXT PRIMARY KEY, new_code TEXT NOT NULL, new_name TEXT NOT NULL);
INSERT INTO retired_codes (old_code, new_code, new_name) VALUES
    ('cur-acetaminophen-iv', 'cur-paracetamol-iv', 'Paracetamol'),
    ('cur-acetaminophen-oral', 'cur-paracetamol-oral', 'Paracetamol'),
    ('cur-albuterol-inhaled', 'cur-salbutamol-inhaled', 'Salbutamol'),
    ('cur-albuterol-ipratropium-nebulised-inhaled', 'cur-salbutamol-ipratropium-nebulised-inhaled', 'Salbutamol/Ipratropium (nebulised)'),
    ('cur-acyclovir-iv', 'cur-aciclovir-iv', 'Aciclovir'),
    ('cur-glycopyrrolate-iv', 'cur-glycopyrronium-bromide-iv', 'Glycopyrronium bromide'),
    ('cur-isoproterenol-iv', 'cur-isoprenaline-iv', 'Isoprenaline'),
    ('cur-penicillin-g-iv', 'cur-benzylpenicillin-iv', 'Benzylpenicillin'),
    ('cur-rifampin-oral', 'cur-rifampicin-oral', 'Rifampicin'),
    ('cur-phytonadione-vitamin-k-iv', 'cur-phytomenadione-vitamin-k-iv', 'Phytomenadione (Vitamin K)'),
    ('cur-dextrose-50-iv', 'cur-glucose-50-iv', 'Glucose 50%'),
    ('cur-intravenous-lipid-emulsion-20-intralipid-iv', 'cur-intravenous-lipid-emulsion-20-iv', 'Intravenous lipid emulsion 20%');

-- 1. treatment_effects, unique on (treatment_name, route).
--
-- Where a row already holds the new name on the same route, that row stands in
-- for the seeded one (scope platform, no author): it is made active and
-- platform-wide, because the seeder writes the seeded values into it on this
-- same start and every tenant's cases now refer to it. The old seeded row is
-- switched off. An old name on a row somebody added is renamed as well, when
-- its route is free: references carry the name only, so the name has to move
-- as a whole.
UPDATE treatment_effects
   SET is_active = 1, scope = 'platform', tenant_id = 1
 WHERE id IN (
    SELECT standing.id
      FROM treatment_effects seeded
      JOIN retired_names r ON r.old_name = seeded.treatment_name
      JOIN treatment_effects standing
        ON standing.treatment_name = r.new_name AND standing.route IS seeded.route
     WHERE seeded.treatment_type = 'medication'
       AND seeded.scope = 'platform' AND seeded.created_by IS NULL AND seeded.is_active = 1);

UPDATE treatment_effects
   SET is_active = 0
 WHERE treatment_type = 'medication' AND scope = 'platform' AND created_by IS NULL
   AND EXISTS (
    SELECT 1 FROM retired_names r
      JOIN treatment_effects standing
        ON standing.treatment_name = r.new_name AND standing.route IS treatment_effects.route
     WHERE r.old_name = treatment_effects.treatment_name);

UPDATE treatment_effects
   SET treatment_name = (SELECT r.new_name FROM retired_names r WHERE r.old_name = treatment_effects.treatment_name)
 WHERE treatment_type = 'medication'
   AND treatment_name IN (SELECT old_name FROM retired_names)
   AND NOT EXISTS (
    SELECT 1 FROM retired_names r
      JOIN treatment_effects standing
        ON standing.treatment_name = r.new_name AND standing.route IS treatment_effects.route
     WHERE r.old_name = treatment_effects.treatment_name);

-- 2. medications, unique on medication_code. Only the seeder's own codes: a
-- drug somebody added has another code and is referred to by id.
--
-- Where the new code already exists, everything that points at the old seeded
-- row is pointed at the standing one, which is made visible if the old one was,
-- and the old row is switched off.
CREATE TEMP TABLE standing_medications AS
    SELECT old.id AS old_id, standing.id AS new_id,
           (old.is_active = 1 AND old.deleted_at IS NULL) AS old_visible
      FROM retired_codes r
      JOIN medications old ON old.medication_code = r.old_code
      JOIN medications standing ON standing.medication_code = r.new_code;

UPDATE medications SET is_active = 1, deleted_at = NULL
 WHERE id IN (SELECT new_id FROM standing_medications WHERE old_visible = 1);
UPDATE medications SET is_active = 0
 WHERE id IN (SELECT old_id FROM standing_medications);

UPDATE treatment_effects
   SET medication_id = (SELECT new_id FROM standing_medications WHERE old_id = medication_id)
 WHERE medication_id IN (SELECT old_id FROM standing_medications);
UPDATE case_treatments
   SET medication_id = (SELECT new_id FROM standing_medications WHERE old_id = medication_id)
 WHERE medication_id IN (SELECT old_id FROM standing_medications);
UPDATE treatment_orders
   SET medication_id = (SELECT new_id FROM standing_medications WHERE old_id = medication_id)
 WHERE medication_id IN (SELECT old_id FROM standing_medications);
-- OR IGNORE: a group that already holds both keeps both.
UPDATE OR IGNORE custom_drug_group_items
   SET medication_id = (SELECT new_id FROM standing_medications WHERE old_id = medication_id)
 WHERE medication_id IN (SELECT old_id FROM standing_medications);

UPDATE medications
   SET generic_name = (SELECT r.new_name FROM retired_codes r WHERE r.old_code = medications.medication_code),
       medication_code = (SELECT r.new_code FROM retired_codes r WHERE r.old_code = medications.medication_code)
 WHERE medication_code IN (SELECT old_code FROM retired_codes)
   AND id NOT IN (SELECT old_id FROM standing_medications);

-- 3. The references by name: each case's treatment list, and the orders (the
-- effect of an order is looked up by this name when it is administered, and the
-- debrief compares it with the case's list).
UPDATE case_treatments
   SET treatment_name = (SELECT r.new_name FROM retired_names r WHERE r.old_name = case_treatments.treatment_name)
 WHERE treatment_type = 'medication' AND treatment_name IN (SELECT old_name FROM retired_names);

UPDATE treatment_orders
   SET treatment_item = (SELECT r.new_name FROM retired_names r WHERE r.old_name = treatment_orders.treatment_item)
 WHERE treatment_type = 'medication' AND treatment_item IN (SELECT old_name FROM retired_names);

-- 4. The copy of the case's treatment list that a session keeps from its start.
-- Read before any case row, so it has to agree with the orders above. A
-- snapshot that is not valid JSON, or whose list holds anything but objects, is
-- left as it is: CASE stops at the first branch that holds, so it is never parsed.
UPDATE session_settings
   SET settings_snapshot = json_set(settings_snapshot, '$.case_treatments', json((
        SELECT json_group_array(json(item))
          FROM (SELECT CASE WHEN r.new_name IS NULL THEN j.value
                            ELSE json_set(j.value, '$.treatment_name', r.new_name) END AS item
                  FROM json_each(session_settings.settings_snapshot, '$.case_treatments') j
                  LEFT JOIN retired_names r
                    ON r.old_name = json_extract(j.value, '$.treatment_name')
                   AND json_extract(j.value, '$.treatment_type') = 'medication'
                 ORDER BY j.key))))
 WHERE CASE
        WHEN NOT json_valid(settings_snapshot) THEN 0
        WHEN json_type(settings_snapshot, '$.case_treatments') IS NOT 'array' THEN 0
        WHEN EXISTS (SELECT 1 FROM json_each(settings_snapshot, '$.case_treatments') j WHERE j.type <> 'object') THEN 0
        ELSE EXISTS (
            SELECT 1 FROM json_each(settings_snapshot, '$.case_treatments') j
              JOIN retired_names r ON r.old_name = json_extract(j.value, '$.treatment_name')
             WHERE json_extract(j.value, '$.treatment_type') = 'medication')
       END;

DROP TABLE standing_medications;
DROP TABLE retired_codes;
DROP TABLE retired_names;
