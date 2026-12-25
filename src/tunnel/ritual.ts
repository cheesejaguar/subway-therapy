// The ritual, as a set of stages and the only ways between them:
// take a note, write it, carry it, choose a place, press it on.

export type Stage = "roam" | "write" | "carry" | "aim" | "send" | "read";

export interface Ritual {
  stage: Stage;
  /** Today's note is already on the wall. */
  spent: boolean;
  /** How long until another, in words, when known. */
  wait?: string;
  /** The note being read. */
  reading?: string;
}

export type Step =
  | { type: "session"; canPost: boolean; wait?: string }
  | { type: "take" }
  | { type: "putBack" }
  | { type: "finish" }
  | { type: "aim" }
  | { type: "lift" }
  | { type: "press" }
  | { type: "stuck" }
  /** Moderation said no: the note comes back to be rewritten, and the day isn't used up. */
  | { type: "refused" }
  /** The place or the network failed; the note itself is fine. */
  | { type: "failed" }
  /** Somebody already posted today from here. */
  | { type: "tooSoon"; wait?: string }
  | { type: "read"; id: string }
  | { type: "leave" };

export const START: Ritual = { stage: "roam", spent: false };

export function next(r: Ritual, s: Step): Ritual {
  const go = (stage: Stage, from: Stage[]): Ritual => (from.includes(r.stage) ? { ...r, stage, reading: undefined } : r);
  switch (s.type) {
    case "session": return { ...r, spent: !s.canPost, wait: s.canPost ? undefined : s.wait };
    case "take": return r.spent ? r : go("write", ["roam", "read"]);
    case "putBack": return go("roam", ["write", "carry", "aim"]);
    case "finish": return go("carry", ["write"]);
    case "aim": return go("aim", ["carry", "aim"]);
    case "lift": return go("carry", ["aim"]);
    case "press": return go("send", ["aim"]);
    case "stuck": return r.stage === "send" ? { stage: "roam", spent: true } : r;
    case "refused": return go("write", ["send"]);
    case "failed": return go("aim", ["send"]);
    case "tooSoon": return { stage: "roam", spent: true, wait: s.wait };
    case "read": return r.stage === "roam" || r.stage === "read" ? { ...r, stage: "read", reading: s.id } : r;
    case "leave": return go("roam", ["read"]);
  }
}
