/**
 * How a queued change ended, for the form that is still open waiting for it. `settleOutcome` answers false when nobody
 * waits any more: then a refusal needs its own notice.
 */
type Settle = (error: string | null) => void;
const waiting = new Map<string, Settle>();

export function settleOutcome(id: string, error: string | null): boolean {
  const settle = waiting.get(id);
  waiting.delete(id);
  settle?.(error);
  return settle !== undefined;
}

export type Outcome = { ok: true; /** still on the phone: it goes when there is network */ queued: boolean } | { ok: false; error: string };

/** A form waits this long for the server; past it the change stays queued and the form closes. */
export const PATIENCE_MS = 8_000;

/** Runs `send` and answers what happened to `id`, or `queued` when it did not leave in time. */
export function awaitOutcome(id: string, send: () => Promise<unknown>): Promise<Outcome> {
  return new Promise((resolve) => {
    const end = (outcome: Outcome) => {
      clearTimeout(timer);
      waiting.delete(id);
      resolve(outcome);
    };
    const timer = setTimeout(() => end({ ok: true, queued: true }), PATIENCE_MS);
    waiting.set(id, (error) => end(error === null ? { ok: true, queued: false } : { ok: false, error }));
    const left = () => end({ ok: true, queued: true });
    void send().then(left, left);
  });
}
