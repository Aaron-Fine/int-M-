export class RenderCancelledError extends Error {
  public constructor() {
    super('render cancelled');
    this.name = 'RenderCancelledError';
  }
}

export const throwIfAborted = (signal: AbortSignal): void => {
  if (signal.aborted) throw new RenderCancelledError();
};
