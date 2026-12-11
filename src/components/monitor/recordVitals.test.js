// Regression lock: a vital changed on the monitor never reached the patient record's current vitals (the monitor logged labels under 'vitals', the record updates keys under 'vital'), so the patient could not feel the change
import { describe, expect, it } from 'vitest';
import { recordVitals } from './recordVitals';
import PatientRecord from '../../services/PatientRecord/PatientRecord';

describe('recordVitals', () => {
    it('renames the monitor keys to the record keys', () => {
        expect(recordVitals({ hr: 112, spo2: 91, rr: 24, temp: 38.2, bpSys: 88, bpDia: 54 }))
            .toEqual({ hr: 112, spo2: 91, rr: 24, temp: 38.2, bp_sys: 88, bp_dia: 54 });
    });

    it('drops what the record has no slot for, and values that are not readings', () => {
        expect(recordVitals({ etco2: 31, rhythm: 'NSR', hr: NaN, spo2: null, rr: 20 })).toEqual({ rr: 20 });
        expect(recordVitals()).toEqual({});
    });

    it('every key it emits is a slot of the record, so updateVitals lands', () => {
        const record = new PatientRecord(1, 1, {});
        const slots = Object.keys(record.getCurrentState().vitals);
        const emitted = Object.keys(recordVitals({ hr: 1, spo2: 1, rr: 1, temp: 1, bpSys: 1, bpDia: 1 }));
        expect(emitted.every((key) => slots.includes(key))).toBe(true);
        record.updateVitals(recordVitals({ bpSys: 88 }));
        expect(record.getCurrentState().vitals.bp_sys).toBe(88);
    });
});
