import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createEchoSession, FIRST_STATUS } from './echoSession.js';

/**
 * One echo session for as long as the component is there. `begin`: what createEchoSession()
 * takes, read once. The picture runs in the animation frame, outside React: only a change of
 * the status, the work, the places for a sample or the readings renders anything.
 * onSave(work): the work after each change; onReading(r): the author's readings, null for a learner.
 * Returns { canvasRef, traceRef, markRef, session, status, work, sites, reading }; session() gives
 * the session now alive, or null.
 */
export function useEchoSession({ begin, beat, logger = null, onSave = null, onReading = null }) {
  const canvasRef = useRef(null), traceRef = useRef(null), markRef = useRef(null), sessionRef = useRef(null);
  const [status, setStatus] = useState(FIRST_STATUS), [work, setWork] = useState(begin.work), [sites, setSites] = useState(null), [reading, setReading] = useState(null);
  // (what may be another one at every render, kept where the session finds the latest)
  const latest = useRef(null), first = useRef(begin);
  useLayoutEffect(() => { latest.current = { onSave, onReading, beat, logger, work }; });

  const readings = onReading !== null;
  useEffect(() => {
    const session = createEchoSession({
      ...first.current, work: latest.current.work, canvas: canvasRef.current, trace: traceRef.current,
      beat: latest.current.beat, logger: latest.current.logger,
      onWork: setWork, onSave: (next) => latest.current.onSave?.(next), onStatus: setStatus, onSites: setSites, onReading: readings ? (r) => { setReading(r); latest.current.onReading(r); } : null,
    });
    sessionRef.current = session;
    let request = 0;
    const frame = (now) => {
      request = requestAnimationFrame(frame);
      const shown = session.frame(now), mark = markRef.current;
      if (mark) { mark.hidden = !shown || shown.place === null || shown.traceBehind || shown.traceMode === null; if (!mark.hidden) mark.style.left = `${100 * shown.place}%`; }
    };
    request = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(request);
      session.dispose();
      sessionRef.current = null;
    };
  }, [readings]);

  const { rateBpm, rhythm, mechanics, response } = beat;
  useEffect(() => { sessionRef.current?.setBeat({ rateBpm, rhythm, mechanics, response }); }, [rateBpm, rhythm, mechanics, response]);
  useEffect(() => { sessionRef.current?.setLogger(logger); }, [logger]);

  const session = useCallback(() => sessionRef.current, []);
  return { canvasRef, traceRef, markRef, session, status, work, sites, reading };
}
