import "server-only";
import { createContext, Script } from "node:vm";

const context = createContext({ task: undefined });
const script = new Script("task()");

/**
 * Runs synchronous work and stops it at the limit. Some Markdown takes quadratic
 * time to parse, and a timer can't interrupt that because it never yields.
 * This is a time limit, not a sandbox: the task runs with normal access.
 */
export function runBounded<T>(task: () => T, limitMs: number): T {
  let result: T;
  const outer = context.task;
  context.task = () => { result = task(); };
  try {
    script.runInContext(context, { timeout: limitMs });
  } finally {
    context.task = outer;
  }
  return result!;
}

export function isTimeout(error: unknown): boolean {
  // The error is created in the other context, so `instanceof Error` is false here.
  return typeof error === "object" && error !== null && "code" in error && error.code === "ERR_SCRIPT_EXECUTION_TIMEOUT";
}
