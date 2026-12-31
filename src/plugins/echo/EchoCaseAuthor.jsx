import { lazy, Suspense } from 'react';

import '../../components/echo-styles/package.css';
// The package's own texts: a direct call of the translator here would be extracted into Rohy's catalogue.
import { textsFrom } from '../../components/echo/i18n.js';

const EchoCaseEditor = lazy(() => import('../../components/echo/ui/EchoCaseEditor.jsx').then((m) => ({ default: m.EchoCaseEditor })));

/**
 * Rohy's chrome around the echo editor. Done and Discard come in `topBarControls`; they are
 * shown while the editor loads too, so that an author can always leave.
 */
export function EchoCaseAuthor({ topBarControls = null, caseTitle = null, ...props }) {
    const controls = (
        <span className="flex items-center gap-3">
            {caseTitle && (
                <span className="max-w-56 truncate text-sm text-slate-300 max-lg:hidden">{caseTitle}</span>
            )}
            {topBarControls}
        </span>
    );
    return (
        <div className="flex h-full w-full flex-col overflow-hidden bg-slate-950">
            <div className="min-h-0 flex-1 overflow-hidden" style={{ '--echo-shell-height': '100%' }}>
                <Suspense
                    fallback={(
                        <div className="flex items-center justify-between p-4 text-sm text-slate-300">
                            <p role="status">{textsFrom(props.t)('state_loading')}</p>
                            {controls}
                        </div>
                    )}
                >
                    <EchoCaseEditor {...props} topBarControls={controls} />
                </Suspense>
            </div>
        </div>
    );
}

export default EchoCaseAuthor;
