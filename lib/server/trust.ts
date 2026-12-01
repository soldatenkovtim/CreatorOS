/** All observed events are internal to a workspace unless separate provider consent exists. */
export interface BehavioralEvent {
  id: string;
  workspaceId: string;
  accountId: string;
  action: string;
  occurredAt: string;
}

export interface AccountSignal {
  workspaceId: string;
  accountId: string;
  observedAt: string;
  recentEntries: number;
}

export interface RiskFactor {
  ruleVersion: "entry-frequency/v1";
  fact: string;
  hypothesis: string;
}

export interface RiskAssessment {
  status: "insufficient_data" | "no_flag" | "review";
  factors: RiskFactor[];
}

/** Input counts distinct draws entered in this workspace within the preceding 60 seconds. */
export function assessRecentEntries(
  recentEntries: number | undefined,
): RiskAssessment {
  if (
    recentEntries === undefined ||
    !Number.isSafeInteger(recentEntries) ||
    recentEntries < 0
  ) {
    return { status: "insufficient_data", factors: [] };
  }
  if (recentEntries < 3) return { status: "no_flag", factors: [] };
  return {
    status: "review",
    factors: [
      {
        ruleVersion: "entry-frequency/v1",
        fact: `Заявки в ${recentEntries} разных розыгрышах сообщества за последние 60 секунд.`,
        hypothesis: "Высокая частота заявок требует проверки их контекста.",
      },
    ],
  };
}

export interface BehavioralPattern {
  id: string;
  ruleVersion: string;
  evidenceEventIds: string[];
}

export interface SuspiciousCluster {
  workspaceId: string;
  patternId: string;
  accountIds: string[];
  hypothesis: string;
}

export interface ReviewCase {
  id: string;
  workspaceId: string;
  accountId: string;
  assessment: RiskAssessment;
}

export interface ModerationDecision {
  reviewCaseId: string;
  reviewerId: string;
  blocked: boolean;
  decidedAt: string;
  reversesDecisionId?: string;
}

/** Subscribers must treat event.id as their idempotency key before acknowledging delivery. */
export interface EventSubscriber {
  handle(event: BehavioralEvent): Promise<void>;
}

export interface EventQueue {
  enqueue(event: BehavioralEvent): Promise<void>;
}
