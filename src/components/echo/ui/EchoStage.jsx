import { VIEW_KEYS } from '../texts.js';
import { Icon } from './controls.jsx';
import { PICTURE_PX, TRACE_PX } from './echoSession.js';

const TRACE_WORDS = { making: 'doppler_trace_making', no_site: 'doppler_no_site', none: 'doppler_no_trace', failed: 'doppler_trace_failed' };

/**
 * The picture, the Doppler trace under it, and what there is to say about them.
 * stage: what useEchoSession() gave; hasTrace: whether Doppler can be switched on at all here;
 * onRetry: what "Try again" does, null when trying again would not help.
 */
export function EchoStage({ say, stage, hasTrace, onRetry = null }) {
  const { canvasRef, traceRef, markRef, session, status, work } = stage, { picture, coarse, trace } = status;
  const view = say(VIEW_KEYS[work.view]), seen = picture === 'ready' || picture === 'behind';
  // (a click puts the sample there; without a pointer the two sliders do the same)
  const place = (e) => {
    if (!work.doppler || !seen) return;
    const at = e.currentTarget.getBoundingClientRect(), { width, height } = PICTURE_PX;
    const point = session()?.placeAt((e.clientX - at.left) * width / at.width, (e.clientY - at.top) * height / at.height);
    if (point) session().act({ type: 'doppler', change: { dopplerPlace: point, dopplerSite: null } });
  };
  return (
    <div className="echo-stage">
      <div className="echo-stage-head">
        <strong>{view}</strong>
        <span role="status" className="echo-notes">
          {picture === 'behind' && <span className="echo-note is-waiting"><Icon name="wait" />{say('state_behind')}</span>}
          {coarse && <span className="echo-note"><Icon name="coarse" />{say('state_coarse')}</span>}
        </span>
      </div>
      <div className="echo-picture-room">
        <div className="echo-picture">
          <canvas
            ref={canvasRef} {...PICTURE_PX} role="img" aria-label={say('picture_label', { view })} onClick={place}
            className={`${picture === 'behind' ? 'is-behind' : ''}${seen ? '' : ' is-covered'}${work.doppler ? ' is-aimed' : ''}`}
          />
          {picture === 'loading' && <p className="echo-cover" role="status"><Icon name="wait" />{say('state_loading')}</p>}
          {picture === 'failed' && (
            <div className="echo-cover" role="alert">
              <p><Icon name="warning" />{say('state_failed')}</p>
              {onRetry && <button type="button" className="echo-button" onClick={onRetry}>{say('state_try_again')}</button>}
            </div>
          )}
        </div>
      </div>
      {hasTrace && (
        <div className="echo-trace" hidden={work.doppler === null}>
          <canvas ref={traceRef} {...TRACE_PX} role="img" aria-label={say('trace_label')} className={trace === 'ready' ? '' : 'is-covered'} />
          <i ref={markRef} className="echo-trace-mark" hidden aria-hidden="true" />
          {TRACE_WORDS[trace] && <p className="echo-cover" role="status">{trace === 'making' && <Icon name="wait" />}{trace === 'failed' && <Icon name="warning" />}{say(TRACE_WORDS[trace])}</p>}
        </div>
      )}
    </div>
  );
}
