import { useId, useMemo, useRef, useState } from 'react';
import { beatOf } from '../beatRunner.js';
import { echoDocumentIssues, echoDocumentServable, issueText, readEchoDocument } from '../caseDocument.js';
import { readEchoWork } from '../echoWork.js';
import { identityT, textsFrom } from '../i18n.js';
import { MECHANICS_KEYS, RHYTHM_KEYS, TERRITORY_KEYS, VIEW_KEYS } from '../texts.js';
import { Choice, Icon, Panel, Select, Switch, TopBar } from './controls.jsx';
import { EchoStage } from './EchoStage.jsx';
import { confirmHeart, expectedOf, FIELDS, linesOf, readingRows, valueAt, withValue } from './editorModel.js';
import { HeartForm, NumberField } from './HeartForm.jsx';
import { VIEW_GROUPS } from './screenModel.js';
import { useEchoSession } from './useEchoSession.jsx';

const PREVIEW = Object.freeze({ doppler: true, realismLocked: false });       // (the author may look at everything)
const options = (say, keys) => Object.entries(keys).map(([value, key]) => ({ value, label: say(key) }));

/**
 * The case author's editor of an echo study, with a live preview.
 *
 * @param {object} props see AGENT-NOTE-ROHY-CONTRACT.md, section 3
 * @param {object|null} [props.initialDocument] the stored document, read once
 * @param {(document: object) => void} [props.onChange] gets the whole document after each change by the author
 * @param {(key: string, fallback: string, values?: object) => string} [props.t] the host's translator
 * @param {import('react').ReactNode} [props.topBarControls] the host's title and buttons
 * @returns {JSX.Element} the editor
 */
export function EchoCaseEditor({ initialDocument = null, onChange = null, t = identityT, topBarControls = null }) {
  const say = useMemo(() => textsFrom(t ?? identityT), [t]);
  const [document, setDocument] = useState(() => readEchoDocument(initialDocument));
  // (what was wrong with the stored one, until the author changes something)
  const [stored, setStored] = useState(() => echoDocumentIssues(initialDocument).filter((i) => i.level === 'error' && i.code !== 'heart_not_confirmed'));
  const current = useRef(document), touched = useRef(false);
  const [begin] = useState(() => ({ heart: document.heart, offers: PREVIEW, work: readEchoWork(null, { learner: { doppler: true, realism: { ...document.learner.realism, locked: true } } }) }));
  const stage = useEchoSession({ begin, beat: beatOf(document), onReading: confirm }), { session, reading } = stage;

  // (unasked, only a study that would otherwise stay shut is told to the host)
  function confirm(answer) {
    const before = current.current, next = confirmHeart(before, answer);
    if (next === before) return;
    current.current = next; setDocument(next);
    if (touched.current || echoDocumentServable(next)) onChange?.(next);
  }
  /** change(document) gives the next one; moving: a slider is still held. */
  function edit(change, moving = false) {
    const before = current.current, next = change(before);
    if (next === before) return;
    current.current = next; touched.current = true;
    setDocument(next); setStored([]);
    if (next.heart !== before.heart) session()?.setHeart(next.heart, { moving });
    if (next.learner.realism.value !== before.learner.realism.value) session()?.act({ type: 'realism', value: next.learner.realism.value }, { moving, kind: 'realism' });
    if (!next.learner.doppler) session()?.act({ type: 'doppler', change: null });
    onChange?.(next);
  }
  const onRelease = () => { session()?.release('heart'); session()?.release('realism'); };
  const field = (path) => valueAt(document, path), write = (path) => (v) => edit((d) => withValue(d, path, v));
  const number = (name, help = null) => <NumberField {...{ say, document, name, edit, onRelease, help }} />;

  const unreachable = reading?.unreachable ? [{ level: 'error', code: 'heart_unreachable', path: 'heart', values: { problem: reading.unreachable } }] : [];
  // (not confirmed yet is no problem of the author's as long as the answer is on its way, or is there and says why)
  const open = echoDocumentIssues(document), problems = [...stored, ...open.filter((i) => i.code !== 'heart_not_confirmed'), ...unreachable];
  const checking = reading === null && open.some((i) => i.code === 'heart_not_confirmed') && !problems.some((i) => i.level === 'error');
  const issues = reading?.failed ? [...stored, ...open] : problems;
  const heartWrong = issues.some((i) => /^heart(\.|$)/.test(i.path) && i.level === 'error');
  const ready = echoDocumentServable(document) && !problems.some((i) => i.level === 'error');

  return (
    <div className="echo-editor">
      <TopBar title={say('editor_title')}>{topBarControls}</TopBar>
      <main className="echo-editor-room">
        <div className="echo-form">
          <Switch large label={say('editor_has_study')} help={say('editor_has_study_help')} checked={document.has_study} onChange={write(FIELDS.hasStudy)} />
          <h2 className="echo-form-title">{say('editor_heart')}</h2>
          <HeartForm {...{ say, document, edit, onRelease }} />
          <p className="echo-help">{say('editor_browser_note')}</p>
          <Panel title={say('editor_beat')}>
            <Choice label={say('beat_state')} value={field(FIELDS.mechanics)} options={options(say, MECHANICS_KEYS)} onChange={write(FIELDS.mechanics)} />
            {number('rate')}
            <Choice label={say('beat_rhythm')} value={field(FIELDS.rhythm)} options={options(say, RHYTHM_KEYS)} onChange={write(FIELDS.rhythm)} />
            {number('response', say('beat_response_help'))}
          </Panel>
          <Panel title={say('editor_learner')}>
            <Switch label={say('learner_doppler')} checked={field(FIELDS.doppler)} onChange={write(FIELDS.doppler)} />
            {number('realism')}
            <p className="echo-ends" aria-hidden="true"><span>{say('realism_clear')}</span><span>{say('realism_real')}</span></p>
            <Switch label={say('learner_realism_locked')} checked={field(FIELDS.realismLocked)} onChange={write(FIELDS.realismLocked)} />
          </Panel>
          <Rubric {...{ say, document, write }} />
        </div>
        <aside className="echo-side">
          <Readiness {...{ say, ready, checking, issues }} />
          <Panel title={say('editor_preview')}>
            <div className="echo-preview-choices">
              <Select label={say('views_title')} value={stage.work.view} onChange={(view) => session()?.act({ type: 'view', view })}
                options={VIEW_GROUPS.map((g) => ({ label: say(g.windowKey), options: g.views.map((value) => ({ value, label: say(VIEW_KEYS[value]) })) }))} />
              {document.learner.doppler && <Switch label={say('doppler_on')} checked={stage.work.doppler !== null} onChange={(on) => session()?.act({ type: 'doppler', change: on ? {} : null })} />}
            </div>
            <EchoStage say={say} stage={stage} hasTrace onRetry={heartWrong ? null : () => session()?.retry()} />
          </Panel>
          <Readings {...{ say, reading, blocked: heartWrong }} />
        </aside>
      </main>
    </div>
  );
}

function Readiness({ say, ready, checking, issues }) {
  const [icon, key] = ready ? ['check', 'editor_ready'] : checking ? ['wait', 'editor_checking'] : ['warning', 'editor_not_ready'];
  return (
    <section className={`echo-readiness${ready ? ' is-ready' : ''}`} role="status">
      <h2><Icon name={icon} />{say(key)}</h2>
      {issues.length > 0 && <ul>{issues.map((i, n) => <li key={`${n}-${i.code}-${i.path}`} className={`is-${i.level}`}>{issueText(say, i)}</li>)}</ul>}
    </section>
  );
}

function Readings({ say, reading, blocked }) {
  const rows = reading?.reading ? readingRows(reading.reading) : null;
  return (
    <Panel title={say('editor_measured')} className="echo-readings">
      {rows && (
        <table>
          <thead><tr><td /><th scope="col">{say('reading_set')}</th><th scope="col">{say('reading_measured')}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.key}-${r.territory}`}>
                <th scope="row">{say(r.key)}{r.territory && <small>{say(TERRITORY_KEYS[r.territory])}</small>}</th>
                <td>{r.setKey && <small>{say(r.setKey)}</small>}{r.set ?? say('reading_not_set')}</td>
                <td>{r.measured}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!rows && !blocked && <p className="echo-help">{say(reading?.failed ? 'state_failed' : 'state_loading')}</p>}
    </Panel>
  );
}

function Rubric({ say, document, write }) {
  const id = useId(), [lines, setLines] = useState(() => linesOf(valueAt(document, FIELDS.expected)));
  return (
    <Panel title={say('editor_teacher')}>
      <p className="echo-help">{say('editor_teacher_help')}</p>
      <div className="echo-field">
        <label htmlFor={`${id}-expected`}>{say('rubric_expected')}</label>
        <textarea id={`${id}-expected`} rows="4" value={lines} aria-describedby={`${id}-help`} onChange={(e) => { setLines(e.target.value); write(FIELDS.expected)(expectedOf(e.target.value)); }} />
        <p className="echo-help" id={`${id}-help`}>{say('rubric_expected_help')}</p>
      </div>
      <div className="echo-field">
        <label htmlFor={`${id}-notes`}>{say('rubric_notes')}</label>
        <textarea id={`${id}-notes`} rows="4" value={valueAt(document, FIELDS.notes)} onChange={(e) => write(FIELDS.notes)(e.target.value)} />
      </div>
    </Panel>
  );
}
