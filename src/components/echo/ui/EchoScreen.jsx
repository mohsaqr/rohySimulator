import { useMemo, useState } from 'react';
import { beatOf } from '../beatRunner.js';
import { createEchoLogger, SILENT_LOGGER } from '../echoEvents.js';
import { readEchoWork } from '../echoWork.js';
import { identityT, textsFrom } from '../i18n.js';
import { TopBar } from './controls.jsx';
import { EchoStage } from './EchoStage.jsx';
import { ProbePanels, ViewPanel } from './ProbePanels.jsx';
import { offersOf } from './screenModel.js';
import { useEchoSession } from './useEchoSession.jsx';

/**
 * The learner's scanning screen. It shows the heart and never says what is wrong with it.
 *
 * @param {object} props see AGENT-NOTE-ROHY-CONTRACT.md, section 3
 * @param {object|null} [props.study] what learnerEcho() gave; null: there is no study
 * @param {object|null} [props.beats] a live monitor's beat: { rateBpm, rhythm, mechanics, response }
 * @param {{ log: Function }} [props.eventLogger] the host's learning log
 * @param {boolean} [props.examMode] hides the texts that teach how to look
 * @param {object|null} [props.initialWork] saved work, read once
 * @param {(work: object) => void} [props.onWorkChange] gets the whole work after each change
 * @param {(key: string, fallback: string, values?: object) => string} [props.t] the host's translator
 * @param {import('react').ReactNode} [props.topBarControls] the host's title and buttons
 * @returns {JSX.Element} the screen
 */
export function EchoScreen({ study = null, beats = null, eventLogger = SILENT_LOGGER, examMode = false, initialWork = null, onWorkChange = null, t = identityT, topBarControls = null }) {
  const say = useMemo(() => textsFrom(t ?? identityT), [t]);
  // Another study is another patient: a new room, and saved work belongs to the first one only.
  const text = useMemo(() => JSON.stringify(study), [study]);
  const [room, setRoom] = useState({ text, number: 0, first: study ? 0 : 1 });
  if (room.text !== text) setRoom({ text, number: room.number + 1, first: room.first });
  return (
    <div className="echo-screen">
      <TopBar title={say('screen_subtitle')}>{topBarControls}</TopBar>
      {study
        ? <ScanRoom key={room.number} {...{ say, study, beats, examMode, onWorkChange }} eventLogger={eventLogger ?? SILENT_LOGGER} initialWork={room.number === room.first ? initialWork : null} />
        : <p className="echo-empty">{say('state_no_study')}</p>}
    </div>
  );
}

function ScanRoom({ say, study, beats, eventLogger, examMode, initialWork, onWorkChange }) {
  const logger = useMemo(() => createEchoLogger(eventLogger), [eventLogger]);
  const [offers] = useState(() => offersOf(study));
  const [begin] = useState(() => ({
    heart: study.heart, work: readEchoWork(initialWork, study), offers,
    opened: { examMode, dopplerOffered: offers.doppler, realismLocked: offers.realismLocked },
  }));
  const stage = useEchoSession({ begin, beat: beatOf(study, beats), logger, onSave: onWorkChange });
  const { session, work, sites } = stage;
  const act = (action, options) => session()?.act(action, options), release = (kind) => session()?.release(kind);
  return (
    <main className="echo-room">
      <ViewPanel {...{ say, work, act }} />
      <EchoStage say={say} stage={stage} hasTrace={offers.doppler} onRetry={() => session()?.retry()} />
      <ProbePanels {...{ say, work, offers, sites, examMode, act, release }} />
    </main>
  );
}
