import { VALVE_GRADES, VALVE_LESIONS } from '../case.js';
import { blankEchoDocument } from '../caseDocument.js';
import { GRADE_KEYS, LESION_KEYS, TERRITORY_KEYS } from '../texts.js';
import { Panel, Select, Slider, Switch } from './controls.jsx';
import { addTerritory, changeTerritory, FIELDS, NUMBERS, numberText, removeTerritory, SCAR, SEVERITY, switchLesion, territoriesFor, valueAt, withValue } from './editorModel.js';

/**
 * One number of the document. One that may be left out has a switch: without it the model
 * decides. edit(change, moving): change(document) gives the next document; let go: onRelease().
 */
export function NumberField({ say, document, name, edit, onRelease, help = null }) {
  const spec = NUMBERS[name], stated = valueAt(document, spec.path), value = stated ?? spec.usual;
  const write = (v, moving = false) => edit((d) => withValue(d, spec.path, v), moving);
  const slider = (label) => <Slider label={label} range={spec.range} step={spec.step} value={value} text={numberText(spec, value)} help={help} onMove={write} onRelease={onRelease} />;
  if (!spec.optional) return slider(say(spec.key));
  return (
    <fieldset className="echo-stated">
      <legend>{say(spec.key)}</legend>
      <Switch label={say(stated === undefined ? 'finding_not_stated' : 'finding_state_value')} checked={stated !== undefined} onChange={(on) => write(on ? spec.start : undefined)} />
      {stated !== undefined && slider(say(spec.key))}
    </fieldset>
  );
}

function WallMotion({ say, document, edit, onRelease }) {
  const rows = valueAt(document, FIELDS.regional) ?? [];
  const part = (spec, row, field, i) => (
    <Slider label={say(spec.key)} range={spec.range} step={spec.step} value={row[field] ?? 0} text={numberText(spec, row[field] ?? 0)}
      onMove={(v, moving) => edit((d) => changeTerritory(d, i, { [field]: v }), moving)} onRelease={onRelease} />
  );
  return (
    <fieldset className="echo-stated">
      <legend>{say('finding_wall_motion')}</legend>
      <ul className="echo-territories">
        {rows.map((row, i) => (
          <li key={row.territory}>
            <Select label={say('finding_territory')} value={row.territory} options={territoriesFor(document, i).map((value) => ({ value, label: say(TERRITORY_KEYS[value]) }))} onChange={(territory) => edit((d) => changeTerritory(d, i, { territory }))} />
            {part(SEVERITY, row, 'severity', i)}
            {part(SCAR, row, 'scar', i)}
            <button type="button" className="echo-button" aria-label={`${say('finding_remove')}: ${say(TERRITORY_KEYS[row.territory])}`} onClick={() => edit((d) => removeTerritory(d, i))}>{say('finding_remove')}</button>
          </li>
        ))}
      </ul>
      <button type="button" className="echo-button" disabled={!territoriesFor(document).length} onClick={() => edit(addTerritory)}>{say('finding_add_territory')}</button>
    </fieldset>
  );
}

/** What is wrong with the heart. */
export function HeartForm({ say, document, edit, onRelease }) {
  const number = (name, help = null) => <NumberField key={name} {...{ say, document, name, edit, onRelease, help }} />;
  const lesions = valueAt(document, FIELDS.lesions) ?? [], grade = valueAt(document, FIELDS.grade), grain = valueAt(document, FIELDS.grain);
  return (
    <>
      <Panel title={say('finding_left_ventricle')} aside={<button type="button" className="echo-button" onClick={() => edit((d) => ({ ...d, heart: blankEchoDocument().heart }))}>{say('editor_reset')}</button>}>
        {number('ejectionFraction')}
        {number('filledVolume')}
        <WallMotion {...{ say, document, edit, onRelease }} />
      </Panel>
      <Panel title={say('finding_pericardium')}>
        {number('fluid')}
        {number('tamponade', say('finding_tamponade_help'))}
      </Panel>
      <Panel title={say('finding_right_ventricle')}>{number('strain')}</Panel>
      <Panel title={say('finding_valves')}>
        {number('aorticArea')}
        {number('mitralFraction')}
        <fieldset className="echo-stated">
          <legend>{say('finding_lesions')}</legend>
          {VALVE_LESIONS.map((l) => (
            <label key={l} className="echo-check"><input type="checkbox" checked={lesions.includes(l)} onChange={(e) => edit((d) => switchLesion(d, l, e.target.checked))} /><span>{say(LESION_KEYS[l])}</span></label>
          ))}
          {lesions.length > 0 && (
            <Select label={say('finding_grade')} value={grade ?? ''} options={VALVE_GRADES.map((value) => ({ value, label: say(GRADE_KEYS[value]) }))} onChange={(v) => edit((d) => withValue(d, FIELDS.grade, v))} />
          )}
        </fieldset>
      </Panel>
      <Panel title={say('finding_circulation')}>
        <Switch label={say('finding_follows_rate')} checked={valueAt(document, FIELDS.followsRate) === true} onChange={(on) => edit((d) => withValue(d, FIELDS.followsRate, on))} />
        <label className="echo-field echo-number"><span>{say('finding_grain')}</span>
          <input type="number" min="0" max="2147483647" step="1" value={grain ?? ''} onChange={(e) => { const v = e.target.valueAsNumber; edit((d) => withValue(d, FIELDS.grain, Number.isNaN(v) ? undefined : v)); }} />
        </label>
      </Panel>
    </>
  );
}
