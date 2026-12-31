import { VIEW_KEYS, KIND_KEYS, SITE_KEYS } from '../texts.js';
import { Icon, Panel, Select, Slider, Switch } from './controls.jsx';
import { atStandard, chooseSite, controlsOf, SLIDERS, siteChoice, VIEW_GROUPS } from './screenModel.js';

/** The views, by the window on the chest. */
export function ViewPanel({ say, work, act }) {
  return (
    <nav className="echo-views" aria-label={say('views_title')}>
      <h2>{say('views_title')}</h2>
      {VIEW_GROUPS.map(({ windowKey, views }) => (
        <div key={windowKey} role="group" aria-label={say(windowKey)}>
          <h3>{say(windowKey)}</h3>
          {views.map((view) => <button type="button" key={view} aria-pressed={work.view === view} onClick={() => act({ type: 'view', view })}>{say(VIEW_KEYS[view])}</button>)}
        </div>
      ))}
    </nav>
  );
}

/**
 * Probe, picture and Doppler. act(action, options), release(kind): the session's; offers:
 * what the author lets the learner change; sites: { view, sites } from the player, or null.
 */
export function ProbePanels({ say, work, offers, sites, examMode, act, release }) {
  const there = controlsOf(offers, work);
  const slider = (name) => {
    if (!there.includes(name)) return null;
    const { key, range, step, value, text, act: actOf, kind } = SLIDERS[name];
    return (
      <Slider
        key={name} label={say(key)} range={range(work)} step={step} value={value(work)}
        text={text(work) ?? say(name === 'pwScale' ? 'doppler_kind_auto' : 'doppler_site_usual')}
        onMove={(v, moving) => act(actOf(work, v), { moving, kind })} onRelease={() => release(kind)}
      />
    );
  };
  const { doppler } = work, set = (change) => act({ type: 'doppler', change });
  const siteOptions = [
    { value: 'usual', label: say('doppler_site_usual') },
    ...(sites?.view === work.view ? sites.sites : []).filter((s) => Object.hasOwn(SITE_KEYS, s.key)).map((s) => ({ value: s.key, label: `${say(SITE_KEYS[s.key])} (${s.mode})` })),
    ...(doppler?.dopplerPlace ? [{ value: 'hand', label: say('doppler_site_by_hand') }] : []),
  ];
  return (
    <div className="echo-controls">
      <Panel title={say('probe_title')}>
        {!examMode && <p className="echo-help">{say('probe_help')}</p>}
        {['rotate', 'tilt', 'slide', 'depth'].map(slider)}
        <button type="button" className="echo-button" disabled={atStandard(work)} onClick={() => act({ type: 'reset' })}>{say('probe_reset')}</button>
      </Panel>
      <Panel title={say('picture_title')}>
        {there.includes('realismFixed')
          ? <p className="echo-fixed"><span>{say('picture_realism')}</span><strong>{SLIDERS.realism.text(work)}</strong><span className="echo-note"><Icon name="lock" />{say('realism_locked')}</span></p>
          : slider('realism')}
        <p className="echo-ends" aria-hidden="true"><span>{say('realism_clear')}</span><span>{say('realism_real')}</span></p>
      </Panel>
      {there.includes('doppler') && (
        <Panel title={say('doppler_title')}>
          <Switch label={say('doppler_on')} checked={doppler !== null} onChange={(on) => set(on ? {} : null)} />
          {doppler && (<>
            {!examMode && <p className="echo-help">{say('doppler_help')}</p>}
            <Switch label={say('doppler_colour')} checked={doppler.colour} onChange={(colour) => set({ colour })} />
            <Switch label={say('doppler_beam')} checked={doppler.cursor} onChange={(cursor) => set({ cursor })} />
            <Select label={say('doppler_kind')} value={doppler.dopplerMode} options={Object.entries(KIND_KEYS).map(([value, key]) => ({ value, label: say(key) }))} onChange={(dopplerMode) => set({ dopplerMode })} />
            <Select label={say('doppler_site')} value={siteChoice(work)} options={siteOptions} onChange={(choice) => { const action = chooseSite(choice); if (action) act(action); }} />
            {['sampleAngle', 'sampleDepth', 'boxAngle', 'boxDepth', 'boxSize', 'colourScale', 'pwScale', 'cwScale'].map(slider)}
          </>)}
        </Panel>
      )}
    </div>
  );
}
