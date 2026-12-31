// What a learner chose in the echo room, as a host keeps it between visits: only settings
// that can be put back exactly. Nothing of the case is in it.
import { dopplerSites, readDoppler, readPicture, readProbe, readView, VIEWS } from './index.js';
import { InputError, ViewError } from './errors.js';

export const ECHO_WORK_VERSION = 1;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// What `read` makes of a saved setting, or `otherwise` when it cannot be used.
function usable(read, otherwise) {
  try { return read(); } catch (e) {
    if (e instanceof InputError || e instanceof ViewError) return otherwise;
    throw e;
  }
}

/**
 * The learner's work, complete: { version, view, probe, realism, doppler }. saved: what the
 * host kept, of any age or shape; study: the learner's copy of the document (learnerEcho()).
 * Each part that cannot be used has its default by itself. What the document does not leave to
 * the learner is the document's: its picture quality when locked, no Doppler when not offered.
 */
export function readEchoWork(saved, study) {
  const given = isObject(saved) && saved.version === ECHO_WORK_VERSION ? saved : {}, offer = study?.learner ?? {}, quality = offer.realism ?? { value: 1, locked: false };
  const view = usable(() => readView(given.view), VIEWS[0].name), known = view === given.view;      // (a probe and a sample belong to their view)
  const doppler = () => {
    const next = readDoppler(given.doppler);
    return next.dopplerSite === null || dopplerSites(view).some((s) => s.key === next.dopplerSite) ? next : { ...next, dopplerSite: null };
  };
  return {
    version: ECHO_WORK_VERSION,
    view,
    probe: usable(() => readProbe(known && isObject(given.probe) ? given.probe : {}), readProbe()),
    realism: quality.locked || given.realism === undefined ? quality.value : usable(() => readPicture({ realism: given.realism }).realism, quality.value),
    doppler: offer.doppler === true && known && isObject(given.doppler) ? usable(doppler, null) : null,
  };
}
