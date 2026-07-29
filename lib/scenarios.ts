import type { JobPostingCandidate, JobPostingResponse } from "@/lib/types";

export type ScenarioId = "rate-candidates";

export type ActiveScenarioId = ScenarioId | null;

export interface Scenario {
  id: ScenarioId;
  /** Display number in the Animation Tester scenario list (Default is 0). */
  number: number;
  label: string;
}

/** Extensible list of stub scenarios for the Animation Tester. */
export const SCENARIOS: Scenario[] = [
  { id: "rate-candidates", number: 1, label: "I want to rate candidates" },
];

/** Stub applicants for Show All — Figma companion / card / list (363:41545). */
export const RATE_CANDIDATES_SHOW_ALL: JobPostingResponse = {
  id: "scenario-rate-show-all",
  title: "All applicants",
  subtitle: "REF9CF",
  badge: "",
  secondaryText: "",
  candidates: [
    {
      id: "scenario-show-1",
      name: "Zackary Hale",
      address: "Retail Sales Assistant (REF9CF)",
      badgeType: "Employee",
      matchScore: 0,
      selected: false,
    },
    {
      id: "scenario-show-2",
      name: "James Leecham",
      address: "Senior Sales Executive (REF9CF)",
      badgeType: "Employee",
      matchScore: 0,
      selected: false,
    },
    {
      id: "scenario-show-3",
      name: "Sonia Levisham",
      address: "Retail Sales Assistant (REF9CF)",
      badgeType: "Employee",
      matchScore: 0,
      selected: false,
    },
  ] satisfies JobPostingCandidate[],
};

/** Total applicants implied by the "(N) More" footer in the show-all list. */
export const SHOW_ALL_MORE_COUNT = 50;

/** Stub job + three applicants for the rate-candidates "choose a job" branch. */
export const RATE_CANDIDATES_CHOOSE_JOB: JobPostingResponse = {
  id: "scenario-rate-job",
  title: "Sales Executive",
  subtitle: "REQ-1042",
  badge: "Open",
  secondaryText: "Hiring stage",
  candidates: [
    {
      id: "scenario-cand-1",
      name: "Maya Chen",
      address: "Account Executive · San Francisco, CA",
      badgeType: "Referral",
      matchScore: 4,
      selected: false,
    },
    {
      id: "scenario-cand-2",
      name: "Jordan Blake",
      address: "Sales Development Representative · Austin, TX",
      badgeType: "Employee",
      matchScore: 3,
      selected: false,
    },
    {
      id: "scenario-cand-3",
      name: "Sam Rivera",
      address: "Regional Sales Manager · Chicago, IL",
      badgeType: "Agency",
      matchScore: 2,
      selected: false,
    },
  ] satisfies JobPostingCandidate[],
};

export const SHOW_ALL_REPLY =
  "Okay, no problem. Here's a list of all possible applicants you can rate.";

export const CHOOSE_JOB_REPLY =
  "Sure — here are jobs with applicants you can rate.";

export const RATE_CANDIDATE_PROMPT =
  "Please provide a rating. Optionally, you can pass me feedback.";

export const SKIP_APPLICANT_REPLY = "skip this applicant";

export const RATE_NEXT_CANDIDATE_REPLY = "Rate the next candidate";

export const GO_BACK_TO_APPLICANT_LIST_REPLY = "Go back to applicant list";

export const RATE_NEXT_CANDIDATE_AGENT_REPLY =
  "Sure — who would you like to rate next?";

export const GO_BACK_TO_LIST_AGENT_REPLY =
  "Okay, here's the applicant list again.";

/** Shown when feedback is submitted without an overall rating. */
export const FEEDBACK_WARNING_REPLY =
  "Feedback alone isn't possible in SmartRecruiters. If you give me a rating, I can submit your feedback.";

/** Shown when feedback is submitted after an overall rating. */
export const FEEDBACK_SUCCESS_REPLY =
  "I hear your feedback, and I have added it to your overall rating.";

/** Shown when the user rates and has not yet provided feedback. */
export function ratingAskFeedbackReply(applicantName: string, stars: number): string {
  return `You've given ${applicantName}, ${stars} stars. Would you like to add any feedback?`;
}

/** Shown when the user rates after already providing feedback. */
export function ratingWithFeedbackReply(stars: number): string {
  return `Great I'll add that your ${stars} to your feedback.`;
}

/** Delay before the rate/feedback card appears after candidate selection. */
export const RATE_CANDIDATE_LOADING_MS = 900;

const RATE_SCENARIO_CANDIDATES: JobPostingCandidate[] = [
  ...RATE_CANDIDATES_SHOW_ALL.candidates,
  ...RATE_CANDIDATES_CHOOSE_JOB.candidates,
];

export function findRateCandidateById(id: string): JobPostingCandidate | undefined {
  return RATE_SCENARIO_CANDIDATES.find((candidate) => candidate.id === id);
}

export function rateCandidateSubtitle(candidate: JobPostingCandidate): string {
  // Show-all stubs already encode "Role (REF…)" in address.
  if (candidate.address.includes("(") && !candidate.address.includes("·")) {
    return candidate.address;
  }
  const role = candidate.address.split("·")[0]?.trim() || RATE_CANDIDATES_CHOOSE_JOB.title;
  return `${role} (${RATE_CANDIDATES_CHOOSE_JOB.subtitle})`;
}
