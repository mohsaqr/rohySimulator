// The errors of the player. Tell them apart by class (or `code`), never by the message.

/** Any error raised on purpose by the player. */
export class PlayerError extends Error {
  constructor(message, code = 'player_error', options = undefined) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
  }
}

/** A setting, key or clock reading the player cannot use. */
export class PlayerInputError extends PlayerError {
  constructor(message) { super(message, 'player_input'); }
}

/** A call on a player or renderer that was disposed of. */
export class PlayerDisposedError extends PlayerError {
  constructor() { super('This player was disposed of; create a new one.', 'player_disposed'); }
}

/** No worker can render (none started, or all of them stopped). */
export class WorkersUnavailableError extends PlayerError {
  constructor(message) { super(message, 'workers_unavailable'); this.fatal = true; }
}

/**
 * One picture could not be rendered. `request`: which picture, { ref, phase, beat, quality },
 * ref being what setKey() returned; `causeCode`: the code of what the renderer threw; `cause`:
 * that error itself, unless it says something about the patient (`confidential`), so that
 * this one can be logged; `stale`: true when its key was no longer wanted; `fatal`: true
 * when no picture of this key can be rendered (the renderer said so with `cause.fatal`).
 */
export class RenderError extends PlayerError {
  constructor(cause, request, stale) {
    const open = cause?.confidential !== true;
    super(`A picture could not be rendered (phase ${request.phase.toFixed(3)}, quality ${request.quality}): ${open ? cause?.message ?? String(cause) : cause.code}`, 'render_failed', open ? { cause } : undefined);
    this.causeCode = cause?.code ?? null;
    this.request = request;
    this.stale = stale;
    this.fatal = cause?.fatal === true;
  }
}
