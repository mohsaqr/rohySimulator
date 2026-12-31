// Treatments of the seeded list that once had another name, and what they are
// called now (the international non-proprietary name).
//
// A treatment is referred to by its name: a case's treatment list, an order and
// a running session all store the text. Migration 0081 renamed the copies an
// install already holds. A case package exported before that still carries the
// old names, so the import (services/caseTransfer.js) passes every treatment
// through currentTreatment(). The same two tables are pinned against the
// migration's own list in tests/server/migrations-0081-treatment-names.test.js.
//
// Exact names only: text a teacher typed is not ours to rewrite.

/** Old treatment name -> current name. Medications only. */
export const RETIRED_TREATMENT_NAMES = Object.freeze({
    'Acetaminophen': 'Paracetamol',
    'Albuterol': 'Salbutamol',
    'Albuterol/Ipratropium (nebulised)': 'Salbutamol/Ipratropium (nebulised)',
    'Acyclovir': 'Aciclovir',
    'Glycopyrrolate': 'Glycopyrronium bromide',
    'Isoproterenol': 'Isoprenaline',
    'Penicillin G': 'Benzylpenicillin',
    'Rifampin': 'Rifampicin',
    'Phytonadione (Vitamin K)': 'Phytomenadione (Vitamin K)',
    'Dextrose 50%': 'Glucose 50%',
    'Intravenous lipid emulsion 20% (Intralipid)': 'Intravenous lipid emulsion 20%',
});

/** Old medication_code -> current code. The seeder derives a code from name + route. */
export const RETIRED_MEDICATION_CODES = Object.freeze({
    'cur-acetaminophen-iv': 'cur-paracetamol-iv',
    'cur-acetaminophen-oral': 'cur-paracetamol-oral',
    'cur-albuterol-inhaled': 'cur-salbutamol-inhaled',
    'cur-albuterol-ipratropium-nebulised-inhaled': 'cur-salbutamol-ipratropium-nebulised-inhaled',
    'cur-acyclovir-iv': 'cur-aciclovir-iv',
    'cur-glycopyrrolate-iv': 'cur-glycopyrronium-bromide-iv',
    'cur-isoproterenol-iv': 'cur-isoprenaline-iv',
    'cur-penicillin-g-iv': 'cur-benzylpenicillin-iv',
    'cur-rifampin-oral': 'cur-rifampicin-oral',
    'cur-phytonadione-vitamin-k-iv': 'cur-phytomenadione-vitamin-k-iv',
    'cur-dextrose-50-iv': 'cur-glucose-50-iv',
    'cur-intravenous-lipid-emulsion-20-intralipid-iv': 'cur-intravenous-lipid-emulsion-20-iv',
});

const currentIn = (table, value) => (Object.hasOwn(table, value) ? table[value] : value);

/**
 * A treatment of a case document under its current name, its medication link
 * included. Anything that is not a retired name comes back unchanged.
 *
 * @param {{treatment_type: string, treatment_name: string, medication?: object|null}} treatment
 * @returns {object} the same treatment, or a copy with the current names
 */
export function currentTreatment(treatment) {
    if (treatment.treatment_type !== 'medication') return treatment;
    const { medication } = treatment;
    return {
        ...treatment,
        treatment_name: currentIn(RETIRED_TREATMENT_NAMES, treatment.treatment_name),
        ...(medication ? {
            medication: {
                ...medication,
                medication_code: currentIn(RETIRED_MEDICATION_CODES, medication.medication_code),
                generic_name: currentIn(RETIRED_TREATMENT_NAMES, medication.generic_name),
            },
        } : {}),
    };
}
