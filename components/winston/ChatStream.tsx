import type { JobPostingCandidate, JobPostingResponse } from "@/lib/types";
import type { ActiveScenarioId } from "@/lib/scenarios";
import {
  CHOOSE_JOB_REPLY,
  GO_BACK_TO_APPLICANT_LIST_REPLY,
  GO_BACK_TO_LIST_AGENT_REPLY,
  RATE_CANDIDATE_PROMPT,
  RATE_CANDIDATES_CHOOSE_JOB,
  RATE_CANDIDATES_SHOW_ALL,
  RATE_NEXT_CANDIDATE_AGENT_REPLY,
  RATE_NEXT_CANDIDATE_REPLY,
  SHOW_ALL_MORE_COUNT,
  SHOW_ALL_REPLY,
  SKIP_APPLICANT_REPLY,
  rateCandidateSubtitle,
} from "@/lib/scenarios";
import { isFirstBubbleInGroup, type BubbleRole } from "@/lib/chatBubbleGrouping";
import { AiReply } from "./AiReply";
import { ChatLoading } from "./ChatLoading";
import { CompanionCard } from "./CompanionCard";
import { QuickReplies } from "./QuickReplies";
import { RateReviewCard } from "./RateReviewCard";
import { UserBubble } from "./UserBubble";
import {
  CompanionCardSkeleton,
  QuickRepliesSkeleton,
  SuggestionChipSkeleton,
} from "./skeletons/LayerSkeletons";

const EMPTY_RATED_IDS = new Set<string>();

export type RatingFeedbackResponse = {
  messageIndex: number;
  variant: "warning" | "success";
  text: string;
  /** Snapshot for the confirmation card shown after successful feedback. */
  submittedCard?: {
    rating: number;
    feedback: string;
    ratingTone: "user" | "preset";
  };
};

export type RatingJourneyState = {
  candidate: JobPostingCandidate;
  /** Index in sentMessages of the user bubble that selected this candidate. */
  startMessageIndex: number;
  loading: boolean;
  stars: number;
  /** True once the user picks stars in this journey (green). Preset stays grey. */
  starsUserSelected: boolean;
  feedback: string | null;
  completed: boolean;
  /** AI replies after feedback submits, keyed by sentMessages index. */
  feedbackResponses: RatingFeedbackResponse[];
  /** True once a post-completion next-step quick reply has been chosen. */
  nextStepRepliesUsed?: boolean;
};

type ChatStreamItem =
  | { type: "user"; text: string; key: string }
  | { type: "agent"; text: string; key: string; variant?: "default" | "warning" }
  | { type: "loading"; key: string }
  | {
      type: "companion";
      key: string;
      job?: JobPostingResponse;
      moreCount?: number;
      variant?: "job" | "applicants-list";
      /** True once the list is no longer the latest agent turn. */
      disabled?: boolean;
    }
  | {
      type: "rate-review";
      key: string;
      candidate: JobPostingCandidate;
      subtitle: string;
      rating: number;
      ratingTone?: "user" | "preset";
      feedback: string | null;
      /** Submitted confirmation cards are display-only. */
      readOnly?: boolean;
      /** True once the card is no longer the latest agent turn. */
      disabled?: boolean;
    }
  | { type: "quick-replies"; key: string; replies?: string[]; disabled?: boolean }
  | { type: "skeleton-chip"; key: string }
  | { type: "skeleton-companion"; key: string }
  | { type: "skeleton-replies"; key: string };

function buildScenarioSeedItems(scenarioId: ActiveScenarioId): ChatStreamItem[] | null {
  if (scenarioId === "rate-candidates") {
    return [
      {
        type: "user",
        text: "I want to rate applicants.",
        key: "scenario-rate-user",
      },
      {
        type: "agent",
        text: "Sure. Would you like to rate applicants for a specific job, or show all applicants you can rate?",
        key: "scenario-rate-agent",
      },
      {
        type: "quick-replies",
        key: "scenario-rate-replies",
        replies: ["Show all", "Choose a job"],
      },
    ];
  }
  return null;
}

/** Follow-up stream items after a rate-candidates quick reply. */
function buildRateCandidatesFollowUp(message: string, index: number): ChatStreamItem[] {
  const normalized = message.toLowerCase();

  if (normalized === "show all") {
    return [
      {
        type: "agent",
        text: SHOW_ALL_REPLY,
        key: `scenario-rate-showall-agent-${index}`,
      },
      {
        type: "companion",
        key: `scenario-rate-showall-list-${index}`,
        job: RATE_CANDIDATES_SHOW_ALL,
        moreCount: SHOW_ALL_MORE_COUNT,
        variant: "applicants-list",
      },
    ];
  }

  if (normalized === "choose a job") {
    return [
      {
        type: "agent",
        text: CHOOSE_JOB_REPLY,
        key: `scenario-rate-choose-agent-${index}`,
      },
      {
        type: "companion",
        key: `scenario-rate-choose-list-${index}`,
        job: RATE_CANDIDATES_CHOOSE_JOB,
        moreCount: 0,
      },
    ];
  }

  if (normalized === RATE_NEXT_CANDIDATE_REPLY.toLowerCase()) {
    return [
      {
        type: "agent",
        text: RATE_NEXT_CANDIDATE_AGENT_REPLY,
        key: `scenario-rate-next-agent-${index}`,
      },
      {
        type: "companion",
        key: `scenario-rate-next-list-${index}`,
        job: RATE_CANDIDATES_SHOW_ALL,
        moreCount: SHOW_ALL_MORE_COUNT,
        variant: "applicants-list",
      },
    ];
  }

  if (normalized === GO_BACK_TO_APPLICANT_LIST_REPLY.toLowerCase()) {
    return [
      {
        type: "agent",
        text: GO_BACK_TO_LIST_AGENT_REPLY,
        key: `scenario-rate-back-agent-${index}`,
      },
      {
        type: "companion",
        key: `scenario-rate-back-list-${index}`,
        job: RATE_CANDIDATES_SHOW_ALL,
        moreCount: SHOW_ALL_MORE_COUNT,
        variant: "applicants-list",
      },
    ];
  }

  return [];
}

function buildRatingJourneyItems(journey: RatingJourneyState): ChatStreamItem[] {
  if (journey.loading) {
    return [{ type: "loading", key: "scenario-rate-loading" }];
  }

  return [
    {
      type: "agent",
      text: RATE_CANDIDATE_PROMPT,
      key: "scenario-rate-prompt",
    },
    {
      type: "rate-review",
      key: "scenario-rate-card",
      candidate: journey.candidate,
      subtitle: rateCandidateSubtitle(journey.candidate),
      rating: journey.stars,
      ratingTone: journey.starsUserSelected ? "user" : "preset",
      feedback: journey.feedback,
      // Lock stars once chosen or once the journey is finished.
      readOnly: journey.completed || journey.starsUserSelected,
    },
    {
      type: "quick-replies",
      key: "scenario-rate-skip",
      replies: [SKIP_APPLICANT_REPLY],
      disabled: journey.completed,
    },
  ];
}

/** Grey out every list / rating card except the latest active one. */
function markStaleListAndRatingCards(items: ChatStreamItem[]): ChatStreamItem[] {
  let lastInteractiveIndex = -1;
  for (let i = 0; i < items.length; i++) {
    const type = items[i]?.type;
    if (type === "companion" || type === "rate-review") {
      lastInteractiveIndex = i;
    }
  }
  if (lastInteractiveIndex < 0) return items;

  // A trailing loading state means the prior list/card is already superseded.
  const supersededByLoading = items
    .slice(lastInteractiveIndex + 1)
    .some((item) => item.type === "loading");

  return items.map((item, index) => {
    if (item.type !== "companion" && item.type !== "rate-review") return item;
    const isLatest = index === lastInteractiveIndex && !supersededByLoading;
    return { ...item, disabled: !isLatest };
  });
}

interface ChatStreamProps {
  items: ChatStreamItem[];
  job: JobPostingResponse | null;
  moreCount: number;
  quickRepliesUsed: boolean;
  /** Candidate ids that completed rating + feedback — show checked in lists. */
  ratedCandidateIds?: Set<string>;
  onToggleSelect: (id: string, selected: boolean) => void;
  onOpenMore: () => void;
  onOpenCandidate: (id: string) => void;
  onCandidateRowClick: (id: string) => void;
  onScheduleSelected: () => void;
  onQuickReply: (label: string) => void;
  onRatingChange?: (rating: number) => void;
}

export function ChatStream({
  items,
  job,
  moreCount,
  quickRepliesUsed,
  ratedCandidateIds,
  onToggleSelect,
  onOpenMore,
  onOpenCandidate,
  onCandidateRowClick,
  onScheduleSelected,
  onQuickReply,
  onRatingChange,
}: ChatStreamProps) {
  let lastBubbleRole: BubbleRole | null = null;
  const ratedIds = ratedCandidateIds ?? EMPTY_RATED_IDS;

  return (
    <>
      {items.map((item) => {
        switch (item.type) {
          case "user": {
            const isFirstInGroup = isFirstBubbleInGroup("user", lastBubbleRole);
            lastBubbleRole = "user";
            return (
              <UserBubble key={item.key} isFirstInGroup={isFirstInGroup}>
                {item.text}
              </UserBubble>
            );
          }
          case "agent": {
            const isFirstInGroup = isFirstBubbleInGroup("agent", lastBubbleRole);
            lastBubbleRole = "agent";
            return (
              <AiReply
                key={item.key}
                isFirstInGroup={isFirstInGroup}
                variant={item.variant === "warning" ? "warning" : "default"}
              >
                {item.text}
              </AiReply>
            );
          }
          case "loading":
            return <ChatLoading key={item.key} />;
          case "companion": {
            lastBubbleRole = null;
            const companionJob = item.job ?? job;
            const companionMore = item.moreCount ?? moreCount;
            const isApplicantsList = item.variant === "applicants-list";
            const displayJob =
              companionJob && isApplicantsList
                ? withRatedSelection(companionJob, ratedIds)
                : companionJob;
            return displayJob ? (
              <CompanionCard
                key={item.key}
                job={displayJob}
                moreCount={companionMore}
                variant={item.variant}
                disabled={item.disabled}
                onToggleSelect={onToggleSelect}
                onOpenMore={onOpenMore}
                onOpenCandidate={onOpenCandidate}
                onCandidateRowClick={onCandidateRowClick}
                onScheduleSelected={onScheduleSelected}
              />
            ) : null;
          }
          case "rate-review": {
            lastBubbleRole = null;
            const locked = Boolean(item.disabled || item.readOnly);
            return (
              <RateReviewCard
                key={item.key}
                candidate={item.candidate}
                subtitle={item.subtitle}
                rating={item.rating}
                ratingTone={item.ratingTone}
                feedback={item.feedback}
                disabled={Boolean(item.disabled)}
                onRatingChange={locked ? undefined : onRatingChange}
              />
            );
          }
          case "quick-replies":
            lastBubbleRole = null;
            return (
              <QuickReplies
                key={item.key}
                replies={item.replies}
                onSelect={onQuickReply}
                disabled={item.disabled ?? quickRepliesUsed}
              />
            );
          case "skeleton-chip":
            return <SuggestionChipSkeleton key={item.key} />;
          case "skeleton-companion":
            return <CompanionCardSkeleton key={item.key} />;
          case "skeleton-replies":
            return <QuickRepliesSkeleton key={item.key} />;
          default:
            return null;
        }
      })}
    </>
  );
}

function appendScenarioSentMessages(
  items: ChatStreamItem[],
  sentMessages: string[],
  scenarioId: ActiveScenarioId,
  ratingJourneys: RatingJourneyState[]
) {
  sentMessages.forEach((message, index) => {
    items.push({ type: "user", text: message, key: `user-${index}` });
    if (scenarioId === "rate-candidates") {
      items.push(...buildRateCandidatesFollowUp(message, index));

      for (const journey of ratingJourneys) {
        if (index === journey.startMessageIndex) {
          items.push(...buildRatingJourneyItems(journey));
        }

        const feedbackResponse = journey.feedbackResponses.find(
          (response) => response.messageIndex === index
        );
        if (!feedbackResponse) continue;

        items.push({
          type: "agent",
          text: feedbackResponse.text,
          key: `scenario-rate-feedback-${journey.startMessageIndex}-${index}`,
          variant: feedbackResponse.variant === "warning" ? "warning" : "default",
        });

        if (feedbackResponse.submittedCard) {
          items.push({
            type: "rate-review",
            key: `scenario-rate-feedback-card-${journey.startMessageIndex}-${index}`,
            candidate: journey.candidate,
            subtitle: rateCandidateSubtitle(journey.candidate),
            rating: feedbackResponse.submittedCard.rating,
            ratingTone: feedbackResponse.submittedCard.ratingTone,
            feedback: feedbackResponse.submittedCard.feedback,
            readOnly: true,
          });
          items.push({
            type: "quick-replies",
            key: `scenario-rate-next-steps-${journey.startMessageIndex}-${index}`,
            replies: [RATE_NEXT_CANDIDATE_REPLY, GO_BACK_TO_APPLICANT_LIST_REPLY],
            disabled: Boolean(journey.nextStepRepliesUsed),
          });
        }
      }
    }
  });
}

export function buildMainChatStreamItems(options: {
  chatStreamLoading: boolean;
  sentMessages: string[];
  scheduling: boolean;
  scenarioId?: ActiveScenarioId;
  ratingJourneys?: RatingJourneyState[];
}): ChatStreamItem[] {
  const {
    chatStreamLoading,
    sentMessages,
    scheduling,
    scenarioId = null,
    ratingJourneys = [],
  } = options;
  const scenarioItems = buildScenarioSeedItems(scenarioId);

  if (scenarioItems) {
    const items: ChatStreamItem[] = [...scenarioItems];
    appendScenarioSentMessages(items, sentMessages, scenarioId, ratingJourneys);
    if (scheduling) {
      items.push({ type: "loading", key: "scheduling-loading" });
    }
    return markStaleListAndRatingCards(items);
  }

  const items: ChatStreamItem[] = [];

  if (chatStreamLoading) {
    items.push({ type: "skeleton-chip", key: "skeleton-chip" });
  } else {
    items.push({
      type: "user",
      text: "show my Sales Executive job",
      key: "seed-user",
    });
    items.push({
      type: "agent",
      text: "Sure thing Ali, you have this job that is currently in the hiring stage.",
      key: "seed-agent",
    });
  }

  if (chatStreamLoading) {
    items.push({ type: "skeleton-companion", key: "skeleton-companion" });
    items.push({ type: "skeleton-replies", key: "skeleton-replies" });
  } else {
    items.push({ type: "companion", key: "companion" });
    items.push({ type: "quick-replies", key: "quick-replies" });
  }

  sentMessages.forEach((message, index) => {
    items.push({ type: "user", text: message, key: `user-${index}` });
  });

  if (scheduling) {
    items.push({ type: "loading", key: "scheduling-loading" });
  }

  return markStaleListAndRatingCards(items);
}

export function buildSheetPeekStreamItems(
  latestExchange: { prompt: string; reply: string | null }
): ChatStreamItem[] {
  const items: ChatStreamItem[] = [
    { type: "user", text: latestExchange.prompt, key: "sheet-prompt" },
  ];

  if (latestExchange.reply === null) {
    items.push({ type: "loading", key: "sheet-loading" });
  } else {
    items.push({ type: "agent", text: latestExchange.reply, key: "sheet-reply" });
  }

  return items;
}

export function buildSheetFullHistoryItems(options: {
  chatStreamLoading: boolean;
  sentMessages: string[];
  latestExchange: { prompt: string; reply: string | null } | null;
  scheduling: boolean;
  scenarioId?: ActiveScenarioId;
  ratingJourneys?: RatingJourneyState[];
}): ChatStreamItem[] {
  const {
    chatStreamLoading,
    sentMessages,
    latestExchange,
    scheduling,
    scenarioId = null,
    ratingJourneys = [],
  } = options;
  const items: ChatStreamItem[] = [];
  const scenarioItems = buildScenarioSeedItems(scenarioId);

  if (scenarioItems) {
    items.push(...scenarioItems);
    appendScenarioSentMessages(items, sentMessages, scenarioId, ratingJourneys);
  } else if (!chatStreamLoading) {
    items.push({
      type: "user",
      text: "show my Sales Executive job",
      key: "seed-user",
    });
    items.push({
      type: "agent",
      text: "Sure thing Ali, you have this job that is currently in the hiring stage.",
      key: "seed-agent",
    });
    sentMessages.forEach((message, index) => {
      items.push({ type: "user", text: message, key: `user-${index}` });
    });
  } else {
    sentMessages.forEach((message, index) => {
      items.push({ type: "user", text: message, key: `user-${index}` });
    });
  }

  if (latestExchange?.reply === null) {
    items.push({ type: "loading", key: "sheet-loading" });
  } else if (latestExchange?.reply) {
    items.push({ type: "agent", text: latestExchange.reply, key: "sheet-reply" });
  }

  if (scheduling) {
    items.push({ type: "loading", key: "scheduling-loading" });
  }

  return markStaleListAndRatingCards(items);
}

export function isRatingCardLatest(
  ratingJourney: RatingJourneyState | null,
  _sentMessagesLength?: number
): boolean {
  if (!ratingJourney || ratingJourney.loading || ratingJourney.completed) return false;
  return true;
}

export function getActiveRatingJourney(
  journeys: RatingJourneyState[]
): RatingJourneyState | null {
  return journeys.find((journey) => !journey.completed) ?? null;
}

/** Candidates who finished rating + feedback (confirmation card submitted). */
export function getRatedCandidateIds(journeys: RatingJourneyState[]): Set<string> {
  const ids = new Set<string>();
  for (const journey of journeys) {
    if (journey.feedbackResponses.some((response) => response.submittedCard)) {
      ids.add(journey.candidate.id);
    }
  }
  return ids;
}

function withRatedSelection(
  job: JobPostingResponse,
  ratedCandidateIds: Set<string>
): JobPostingResponse {
  if (ratedCandidateIds.size === 0) return job;
  return {
    ...job,
    candidates: job.candidates.map((candidate) =>
      ratedCandidateIds.has(candidate.id)
        ? { ...candidate, selected: true }
        : candidate
    ),
  };
}
