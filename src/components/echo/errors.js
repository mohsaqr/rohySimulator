// The errors Echoyon raises. Callers and tests tell them apart by class (or `code`),
// never by the message text.

/** Any error raised on purpose by Echoyon. */
export class EchoyonError extends Error {
  constructor(message, code = 'echoyon_error') {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

/** The case object breaks the case format. `issues`: [{ path, message }], every problem found. */
export class CaseFormatError extends EchoyonError {
  constructor(issues) {
    super(`The case is not valid:\n${issues.map((i) => `- ${i.path}: ${i.message}`).join('\n')}`, 'case_format');
    this.issues = issues;
  }
}

/** Each value is in range, but the heart model cannot show them together. */
export class CaseUnreachableError extends EchoyonError {
  constructor(message) { super(message, 'case_unreachable'); }
}

/** Two cases between which there is no gradual change. `issues`: [{ path, message }]. */
export class TransitionError extends EchoyonError {
  constructor(issues) {
    super(`There is no gradual change between these cases:\n${issues.map((i) => `- ${i.path}: ${i.message}`).join('\n')}`, 'case_transition');
    this.issues = issues;
  }
}

/** An unknown view name. */
export class ViewError extends EchoyonError {
  constructor(message) { super(message, 'unknown_view'); }
}

/** Bad beat times, clock time or probe movement. */
export class InputError extends EchoyonError {
  constructor(message) { super(message, 'bad_input'); }
}

/** A call on an echo that was disposed of. */
export class DisposedError extends EchoyonError {
  constructor() { super('This echo was disposed of; create a new one.', 'disposed'); }
}
