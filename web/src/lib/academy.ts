// ScamShield Academy: practice modules. All messages are fictional.
// Answer index: 0 = no obvious warning signs, 1 = strong warning signs, 2 = need more evidence.
export type Answer = 0 | 1 | 2;
export type Channel = "sms" | "email" | "call" | "chat" | "letter";
export interface Scenario { id: string; answer: Answer; channel?: Channel }
export interface Module { id: "urgency" | "impersonation" | "credentials" | "payment" | "authority"; scenarios: Scenario[] }

export const modules: Module[] = [
  { id: "urgency", scenarios: [{ id: "u1", answer: 1, channel: "sms" }, { id: "u2", answer: 1, channel: "sms" }, { id: "u3", answer: 0, channel: "sms" }, { id: "u4", answer: 2, channel: "call" }] },
  { id: "impersonation", scenarios: [{ id: "i1", answer: 1, channel: "chat" }, { id: "i2", answer: 1, channel: "email" }, { id: "i3", answer: 0, channel: "sms" }, { id: "i4", answer: 2, channel: "chat" }] },
  { id: "credentials", scenarios: [{ id: "c1", answer: 1, channel: "call" }, { id: "c2", answer: 1, channel: "email" }, { id: "c3", answer: 0, channel: "sms" }, { id: "c4", answer: 2, channel: "email" }] },
  { id: "payment", scenarios: [{ id: "p1", answer: 1, channel: "email" }, { id: "p2", answer: 1, channel: "chat" }, { id: "p3", answer: 0, channel: "letter" }, { id: "p4", answer: 2, channel: "chat" }] },
  { id: "authority", scenarios: [{ id: "a1", answer: 1, channel: "sms" }, { id: "a2", answer: 1, channel: "call" }, { id: "a3", answer: 0, channel: "letter" }, { id: "a4", answer: 2, channel: "sms" }] },
];

/** Mixed practice: the first two scenarios of every module, alternating topics. */
export const mixed: Scenario[] = [0, 1, 2].flatMap((i) => modules.map((m) => m.scenarios[i])).slice(0, 10);

/** Every scenario in every module (used for scoring and tests). */
export const scenarios: Scenario[] = modules.flatMap((m) => m.scenarios);

/** The module to suggest after finishing one (the next in the list; after the last, the challenge). */
export const nextModuleAfter = (id: string): string => {
  const i = modules.findIndex((m) => m.id === id);
  return i >= 0 && i < modules.length - 1 ? modules[i + 1].id : i === modules.length - 1 ? "mixed" : modules[0].id;
};

export const moduleOf = (scenarioId: string) => modules.find((m) => m.scenarios.some((s) => s.id === scenarioId))?.id;

const lessonMap = ({ urgency: "urgency", threat: "urgency", credential_request: "credentials", otp_request: "credentials", payment_request: "payment", authority: "authority", sender_lookalike: "impersonation", sender_freemail_brand: "impersonation", sender_brand_mismatch: "impersonation" } as Record<string, string>);
export const lessonForFinding = (id: string): string | undefined => (Object.hasOwn(lessonMap, id) ? lessonMap[id] : undefined);

export function scoreAnswers(answers: Record<string, number>, set: Scenario[] = scenarios) {
  return set.filter((s) => answers[s.id] === s.answer).length;
}
