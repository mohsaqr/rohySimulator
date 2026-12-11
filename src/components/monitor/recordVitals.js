// The monitor and the patient record name the same vitals differently: the
// monitor's params are camelCase (bpSys, bpDia), the record's current state is
// snake_case (bp_sys, bp_dia) because that is what the server reads and what
// session_vitals stores. One mapping, so the two cannot drift again.

const RECORD_KEY = Object.freeze({
    hr: 'hr',
    spo2: 'spo2',
    rr: 'rr',
    temp: 'temp',
    bpSys: 'bp_sys',
    bpDia: 'bp_dia',
});

/**
 * Monitor params -> the patient record's vitals.
 *
 * @param {object} params monitor vitals keyed as the monitor keys them
 * @returns {object} the same readings keyed as PatientRecord.current_state.vitals
 *   keys them; a param the record has no slot for (etco2, rhythm) and a value
 *   that is not a finite number are left out
 */
export function recordVitals(params = {}) {
    return Object.fromEntries(
        Object.entries(params)
            .filter(([key, value]) => Object.hasOwn(RECORD_KEY, key) && Number.isFinite(value))
            .map(([key, value]) => [RECORD_KEY[key], value]),
    );
}
