import { JobPostingCandidate, JobPostingResponse } from "@/lib/types";
import { CandidateRow } from "./CandidateRow";

export type CompanionCardVariant = "job" | "applicants-list";

interface CompanionCardProps {
  job: JobPostingResponse;
  moreCount: number;
  variant?: CompanionCardVariant;
  /** Greys out the card and blocks all interactions. */
  disabled?: boolean;
  onToggleSelect: (id: string, selected: boolean) => void;
  onOpenMore: () => void;
  /** Chevron — opens the applicant profile layer. */
  onOpenCandidate: (id: string) => void;
  /** Row body — mention / select the applicant in chat. */
  onCandidateRowClick: (id: string) => void;
  onScheduleSelected: () => void;
}

export function CompanionCard({
  job,
  moreCount,
  variant = "job",
  disabled = false,
  onToggleSelect,
  onOpenMore,
  onOpenCandidate,
  onCandidateRowClick,
  onScheduleSelected,
}: CompanionCardProps) {
  const isApplicantsList = variant === "applicants-list";
  const hasSelection = job.candidates.some((candidate) => candidate.selected);
  const interactive = !disabled;

  return (
    <div
      className={`companion-card${isApplicantsList ? " companion-card--list" : ""}${
        disabled ? " companion-card--disabled" : ""
      }`}
      aria-disabled={disabled || undefined}
    >
      {!isApplicantsList && (
        <div className="cc-header">
          <div className="cc-header-main">
            <div className="cc-title">{job.title}</div>
            <div className="cc-subline">
              <span className="cc-jobref">({job.subtitle})</span>
              <span className="cc-status">
                <span className="cc-status-dot" aria-hidden="true" />
                {job.badge}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className={`cc-rows${isApplicantsList ? " cc-rows--spaced" : ""}`}>
        {job.candidates.map((candidate: JobPostingCandidate) => (
          <CandidateRow
            key={candidate.id}
            candidate={candidate}
            rowClassName={isApplicantsList ? "cc-row cc-row--list" : "cc-row"}
            selectionDisabled={disabled || isApplicantsList}
            interactionDisabled={disabled}
            showMatchScore={!isApplicantsList}
            showEmployeeBadge={isApplicantsList}
            onToggleSelect={interactive && !isApplicantsList ? onToggleSelect : undefined}
            onOpen={interactive ? onOpenCandidate : undefined}
            onRowClick={interactive ? onCandidateRowClick : undefined}
          />
        ))}
      </div>

      <div className="cc-footer">
        {!isApplicantsList ? (
          <button
            className="cc-footer-btn"
            type="button"
            disabled={disabled || !hasSelection}
            onClick={onScheduleSelected}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <path d="M8 12l3 3 5-6" />
            </svg>
            Schedule selected
          </button>
        ) : (
          <span className="cc-footer-spacer" aria-hidden="true" />
        )}
        <button
          className="cc-footer-btn"
          type="button"
          disabled={disabled}
          onClick={onOpenMore}
        >
          ({moreCount}) More
        </button>
      </div>
    </div>
  );
}
