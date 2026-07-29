import { JobPostingCandidate } from "@/lib/types";
import { MatchScore } from "./MatchScore";

const chevronSvg = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ width: 16, height: 16 }}
  >
    <path d="M9 6l6 6-6 6" />
  </svg>
);

interface CandidateRowProps {
  candidate: JobPostingCandidate;
  rowClassName?: string;
  selectionDisabled?: boolean;
  /** Blocks row open / chevron as well as selection. */
  interactionDisabled?: boolean;
  onToggleSelect?: (id: string, selected: boolean) => void;
  /** Chevron only — opens the applicant profile layer. */
  onOpen?: (id: string) => void;
  /** Row body (not checkbox / chevron) — e.g. mention name in chat. */
  onRowClick?: (id: string) => void;
  showCheckbox?: boolean;
  showChevron?: boolean;
  showMatchScore?: boolean;
  /** When true, show badgeType including "Employee". Default hides Employee. */
  showEmployeeBadge?: boolean;
}

export function CandidateRow({
  candidate,
  rowClassName = "cc-row",
  selectionDisabled = false,
  interactionDisabled = false,
  onToggleSelect,
  onOpen,
  onRowClick,
  showCheckbox = true,
  showChevron = true,
  showMatchScore = true,
  showEmployeeBadge = false,
}: CandidateRowProps) {
  const showBadge =
    !!candidate.badgeType &&
    (showEmployeeBadge || candidate.badgeType !== "Employee");
  const canOpen = Boolean(onOpen) && !interactionDisabled;
  const canRowClick = Boolean(onRowClick) && !interactionDisabled;
  const canSelect = showCheckbox && !selectionDisabled && !interactionDisabled;

  return (
    <div
      className={rowClassName}
      onClick={() => {
        if (!canRowClick) return;
        onRowClick?.(candidate.id);
      }}
      onKeyDown={(e) => {
        if (!canRowClick) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onRowClick?.(candidate.id);
        }
      }}
      role={canRowClick ? "button" : undefined}
      tabIndex={canRowClick ? 0 : undefined}
      aria-disabled={interactionDisabled || undefined}
    >
      {showCheckbox ? (
        <span
          className="cc-checkbox"
          role="checkbox"
          aria-checked={candidate.selected}
          aria-disabled={!canSelect || undefined}
          onClick={(e) => {
            if (!canSelect) return;
            e.stopPropagation();
            onToggleSelect?.(candidate.id, !candidate.selected);
          }}
          onKeyDown={(e) => {
            if (!canSelect) return;
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              onToggleSelect?.(candidate.id, !candidate.selected);
            }
          }}
          tabIndex={canSelect ? 0 : -1}
        />
      ) : null}
      <div className="cc-row-main">
        <div className="cc-row-top">
          <span className="cc-name">{candidate.name}</span>
          {showBadge && (
            <span
              className={`cc-badge ${
                candidate.badgeType === "Referral" ? "cc-badge-green" : "cc-badge-grey"
              }`}
            >
              {candidate.badgeType}
            </span>
          )}
        </div>
        <div className="cc-address">{candidate.address}</div>
      </div>
      {showMatchScore && <MatchScore score={candidate.matchScore} />}
      {showChevron && (
        <button
          className="cc-row-chevron"
          aria-label="Open"
          type="button"
          disabled={!canOpen}
          onClick={(e) => {
            e.stopPropagation();
            if (!canOpen) return;
            onOpen?.(candidate.id);
          }}
        >
          {chevronSvg}
        </button>
      )}
    </div>
  );
}
