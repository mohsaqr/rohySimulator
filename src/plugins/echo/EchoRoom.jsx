import { lazy, Suspense } from 'react';

// Every selector in it lies under the package's own two roots.
import '../../components/echo-styles/package.css';
// The package's own texts: a direct call of the translator here would be extracted into Rohy's catalogue.
import { textsFrom } from '../../components/echo/i18n.js';

// Loaded when a learner opens the room: the heart model behind it is large.
const EchoScreen = lazy(() => import('../../components/echo/ui/EchoScreen.jsx').then((m) => ({ default: m.EchoScreen })));

/**
 * Rohy's chrome around the echo screen. The screen has a top bar of its own with a place for
 * the case title and Rohy's controls; the room navigator stays below.
 *
 * `--echo-shell-height: 100%`: the screen is as high as this box, not as the window, and
 * scrolls inside its own panes. This wrapper does not scroll.
 */
export function EchoRoom({ topBarControls = null, caseTitle = null, roomNav = null, ...props }) {
    return (
        <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-900">
            <div className="min-h-0 flex-1 overflow-hidden" style={{ '--echo-shell-height': '100%' }}>
                <Suspense fallback={<p role="status" className="p-6 text-sm text-slate-300">{textsFrom(props.t)('state_loading')}</p>}>
                    <EchoScreen
                        {...props}
                        topBarControls={(
                            <span className="flex items-center gap-3">
                                {caseTitle && (
                                    <span className="max-w-56 truncate text-sm text-slate-300 max-lg:hidden">{caseTitle}</span>
                                )}
                                {topBarControls}
                            </span>
                        )}
                    />
                </Suspense>
            </div>
            <div className="shrink-0">{roomNav}</div>
        </div>
    );
}

export default EchoRoom;
