// Translation: the host gives one function, t(key, fallback, values), and nothing else is
// needed. Without one the English of texts.js is shown. This fills {name} and no more; the
// host's own message format does the rest for its translations.
import { TEXTS } from './texts.js';

const PLACE = /\{([A-Za-z_]\w*)\}/g;

/** Fill the {name} places of a text. A name without a value stays as it is, so that the gap can be seen. */
export function fill(text, values = null) {
  return String(text).replace(PLACE, (place, name) => (values !== null && typeof values === 'object' && Object.hasOwn(values, name) && values[name] != null ? String(values[name]) : place));
}

/** The translator used when the host gives none. */
export const identityT = (key, fallback, values = null) => fill(fallback ?? key, values);

/**
 * say(key, values) for a translator t. The English goes with every call, so a key the host
 * does not know is shown in English. A translator that knows nothing of `values` gives the
 * English back as it was; it is filled here. Throws RangeError for a key that is not in TEXTS.
 */
export function textsFrom(t = identityT) {
  const translate = typeof t === 'function' ? t : identityT;
  return (key, values = null) => {
    if (!Object.hasOwn(TEXTS, key)) throw new RangeError(`There is no text ${JSON.stringify(key)}`);
    const english = TEXTS[key], said = translate(key, english, values ?? undefined);
    return said === english || typeof said !== 'string' ? fill(english, values) : said;
  };
}
