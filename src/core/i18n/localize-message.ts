/**
 * Shows a customer-facing message from shared code in the chosen language.
 * Validation, the customer service and the customer API return the English text from
 * `EN.messages` (so the server and tests stay in English); the browser swaps a known message
 * for its translation here. Anything unknown is shown as it is.
 */
import { EN, TranslationType } from './en';
import { fill } from './fill';
import { MESSAGE_LIMITS } from '@/core/utils/customer-validation.util';

type MessageKey = keyof typeof EN.messages;

let byEnglish: Map<string, MessageKey> | null = null;

function lookup(message: string): MessageKey | undefined {
  if (!byEnglish) {
    byEnglish = new Map(
      (Object.keys(EN.messages) as MessageKey[]).map((key) => [fill(EN.messages[key], MESSAGE_LIMITS), key]),
    );
  }
  return byEnglish.get(message);
}

/** Returns `message` in the language of `t`, or unchanged when it is not a known message. */
export function localizeMessage(message: string, t: TranslationType): string {
  const key = lookup(message);
  return key ? fill(t.messages[key], MESSAGE_LIMITS) : message;
}
