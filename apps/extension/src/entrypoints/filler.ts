import type {
  BeforeState,
  FillAction,
  FillFieldResult,
  FillReason,
  FillState,
} from '@/core/filling/schema';
import { locateFields, type LocatedField } from '@/scanner/locate';
import { isDangerousField, isDisabled, isElementVisible, isReadOnly } from '@/scanner/visibility';
import { resolveLabel } from '@/scanner/labels';
import {
  captureBefore,
  fillLocated,
  readActual,
  restoreLocated,
  verifyLocated,
} from '@/filler/strategies';

export const FILLER_VERSION = '1';
const GLOBAL_KEY = '__jobpilotFiller';
const CIRCUIT_THRESHOLD = 3;
const RETRY_DELAY_MS = 50;

interface FillPayload {
  nonce: string;
  mode: 'fill' | 'undo';
  actions: FillAction[];
  restore?: Array<{ fieldId: string; before: BeforeState }>;
}

interface UndoEntry {
  fieldId: string;
  before: BeforeState;
}

export interface FillerResult {
  ok: true;
  nonce: string;
  mode: 'fill' | 'undo';
  results: FillFieldResult[];
  summary: {
    total: number;
    verified: number;
    mismatch: number;
    skipped: number;
    failed: number;
    unsupported: number;
    durationMs: number;
  };
  undoEntries: UndoEntry[];
}

interface FillerFailure {
  ok: false;
  nonce: string;
  error: string;
}

function now(): number {
  return Date.now();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function result(
  action: FillAction,
  state: FillState,
  reason: FillReason | null,
  expected: string,
  actual: string,
  strategy: string,
  truncated = false,
  attempts = 1,
): FillFieldResult {
  return {
    fieldId: action.fieldId,
    label: action.label,
    state,
    expected: expected.slice(0, 200),
    actual: actual.slice(0, 200),
    reason,
    attempts,
    truncated,
    strategy,
  };
}

function guard(element: HTMLElement): FillReason | null {
  const label = resolveLabel(element).label;
  if (isDangerousField(element, label)) {
    return 'DANGEROUS_FIELD';
  }
  if (!isElementVisible(element)) {
    return 'HIDDEN';
  }
  if (isDisabled(element)) {
    return 'DISABLED';
  }
  if (isReadOnly(element)) {
    return 'READONLY';
  }
  return null;
}

async function fillOne(
  located: LocatedField,
  action: FillAction,
  undoEntries: UndoEntry[],
): Promise<FillFieldResult> {
  const blocked = guard(located.element);
  if (blocked !== null) {
    return result(action, 'skipped', blocked, action.display, readActual(located), 'guard');
  }

  undoEntries.push({ fieldId: action.fieldId, before: captureBefore(located) });

  let outcome = await fillLocated(located, action);
  if (outcome.settleMs > 0) {
    await sleep(outcome.settleMs);
  }

  let verification = verifyLocated(located, action, outcome.expected);
  let attempts = 1;

  if (!verification.verified && outcome.state === 'ok') {
    await sleep(RETRY_DELAY_MS);
    outcome = await fillLocated(located, action);
    if (outcome.settleMs > 0) {
      await sleep(outcome.settleMs);
    }
    verification = verifyLocated(located, action, outcome.expected);
    attempts = 2;
  }

  if (outcome.state === 'unsupported') {
    return result(
      action,
      'unsupported',
      outcome.reason,
      outcome.expected,
      readActual(located),
      outcome.strategy,
      outcome.truncated,
      attempts,
    );
  }

  if (outcome.state === 'failed') {
    return result(
      action,
      'failed',
      outcome.reason,
      outcome.expected,
      readActual(located),
      outcome.strategy,
      outcome.truncated,
      attempts,
    );
  }

  if (!verification.verified) {
    return result(
      action,
      'mismatch',
      'VERIFY_FAILED',
      outcome.expected,
      verification.actual,
      outcome.strategy,
      outcome.truncated,
      attempts,
    );
  }

  return result(
    action,
    'verified',
    outcome.truncated ? 'MAX_LENGTH_TRUNCATED' : null,
    outcome.expected,
    verification.actual,
    outcome.strategy,
    outcome.truncated,
    attempts,
  );
}

async function runFill(payload: FillPayload): Promise<FillerResult> {
  const startedAt = now();
  const located = locateFields(document);
  const results: FillFieldResult[] = [];
  const undoEntries: UndoEntry[] = [];
  let consecutiveFailures = 0;
  let circuitOpen = false;

  for (const action of payload.actions) {
    if (circuitOpen) {
      results.push(result(action, 'skipped', 'CIRCUIT_OPEN', action.display, '—', 'circuit'));
      continue;
    }

    const target = located.get(action.fieldId);
    if (target === undefined) {
      results.push(result(action, 'skipped', 'NOT_FOUND', action.display, '—', 'locate'));
      continue;
    }

    let fieldResult: FillFieldResult;
    try {
      fieldResult = await fillOne(target, action, undoEntries);
    } catch {
      fieldResult = result(action, 'failed', 'SETTER_FAILED', action.display, '—', 'exception');
    }
    results.push(fieldResult);

    if (fieldResult.state === 'failed') {
      consecutiveFailures += 1;
      if (consecutiveFailures >= CIRCUIT_THRESHOLD) {
        circuitOpen = true;
      }
    } else {
      consecutiveFailures = 0;
    }
  }

  return {
    ok: true,
    nonce: payload.nonce,
    mode: 'fill',
    results,
    summary: summarize(results, now() - startedAt),
    undoEntries,
  };
}

function runUndo(payload: FillPayload): FillerResult {
  const startedAt = now();
  const located = locateFields(document);
  const actions = new Map(payload.actions.map((action) => [action.fieldId, action]));
  const results: FillFieldResult[] = [];

  for (const entry of payload.restore ?? []) {
    const target = located.get(entry.fieldId);
    const action = actions.get(entry.fieldId);
    const label = action?.label ?? entry.fieldId;
    if (target === undefined) {
      results.push({
        fieldId: entry.fieldId,
        label: label.slice(0, 200),
        state: 'skipped',
        expected: entry.before.value.slice(0, 200),
        actual: '—',
        reason: 'NOT_FOUND',
        attempts: 1,
        truncated: false,
        strategy: 'undo',
      });
      continue;
    }
    const blocked = guard(target.element);
    if (blocked !== null) {
      results.push({
        fieldId: entry.fieldId,
        label: label.slice(0, 200),
        state: 'skipped',
        expected: entry.before.value.slice(0, 200),
        actual: readActual(target),
        reason: blocked,
        attempts: 1,
        truncated: false,
        strategy: 'undo',
      });
      continue;
    }
    const restored = restoreLocated(target, entry.before);
    results.push({
      fieldId: entry.fieldId,
      label: label.slice(0, 200),
      state: restored ? 'verified' : 'failed',
      expected: entry.before.value.slice(0, 200),
      actual: readActual(target),
      reason: restored ? null : 'SETTER_FAILED',
      attempts: 1,
      truncated: false,
      strategy: 'undo',
    });
  }

  return {
    ok: true,
    nonce: payload.nonce,
    mode: 'undo',
    results,
    summary: summarize(results, now() - startedAt),
    undoEntries: [],
  };
}

function summarize(results: FillFieldResult[], durationMs: number): FillerResult['summary'] {
  const count = (state: FillState): number => results.filter((item) => item.state === state).length;
  return {
    total: results.length,
    verified: count('verified'),
    mismatch: count('mismatch'),
    skipped: count('skipped'),
    failed: count('failed'),
    unsupported: count('unsupported'),
    durationMs: Math.max(0, Math.round(durationMs)),
  };
}

async function run(payloadJson: string): Promise<FillerResult | FillerFailure> {
  let payload: FillPayload;
  try {
    payload = JSON.parse(payloadJson) as FillPayload;
  } catch {
    return { ok: false, nonce: '', error: 'INVALID_PAYLOAD' };
  }
  if (typeof payload.nonce !== 'string' || !Array.isArray(payload.actions)) {
    return { ok: false, nonce: '', error: 'INVALID_PAYLOAD' };
  }

  try {
    return payload.mode === 'undo' ? runUndo(payload) : await runFill(payload);
  } catch (error) {
    return {
      ok: false,
      nonce: payload.nonce,
      error: error instanceof Error ? error.message.slice(0, 120) : 'FILLER_ERROR',
    };
  }
}

/**
 * 以 unlisted script 注入 MAIN world。
 * 结果通过 scripting.executeScript 的返回值回传，不使用 window.postMessage，
 * 页面脚本无法伪造或窃听填写结果。
 */
export default defineUnlistedScript(() => {
  const global = globalThis as Record<string, unknown>;
  const existing = global[GLOBAL_KEY] as { version?: string } | undefined;
  if (existing !== undefined && existing.version === FILLER_VERSION) {
    return;
  }
  global[GLOBAL_KEY] = {
    version: FILLER_VERSION,
    run,
    locate: () => Array.from(locateFields(document).keys()),
  };
});
