"use client";

import type { JobPostingCandidate } from "@/lib/types";

export interface RateReviewCardProps {
  candidate: JobPostingCandidate;
  /** Job line under the name, e.g. "Sales Executive (REQ-1042)". */
  subtitle: string;
  rating: number;
  feedback?: string | null;
  /**
   * Filled-star colour: "user" (green) after the user picks a rating;
   * "preset" (grey-black) when a rating is already present for another use case.
   */
  ratingTone?: "user" | "preset";
  /** Greys out the card and blocks all interactions. */
  disabled?: boolean;
  onRatingChange?: (rating: number) => void;
  onOpen?: () => void;
}

export function RateReviewCard({
  candidate,
  subtitle,
  rating,
  feedback = null,
  ratingTone = "preset",
  disabled = false,
  onRatingChange,
  onOpen,
}: RateReviewCardProps) {
  const badgeClass =
    candidate.badgeType === "Referral"
      ? "cc-badge cc-badge-green"
      : "cc-badge cc-badge-grey";
  const filledStarSrc =
    ratingTone === "user"
      ? "/winston/star-filled-green.svg"
      : "/winston/star-filled.svg";
  const canRate = Boolean(onRatingChange) && !disabled;

  return (
    <div
      className={`rate-review-card${disabled ? " rate-review-card--disabled" : ""}`}
      aria-disabled={disabled || undefined}
    >
      <div className="rate-review-header">
        <div className="rate-review-header-main">
          <div className="rate-review-name">{candidate.name}</div>
          <div className="rate-review-subline">
            <span className="rate-review-subtitle">{subtitle}</span>
            {candidate.badgeType ? (
              <span className={badgeClass}>{candidate.badgeType}</span>
            ) : null}
          </div>
        </div>
        <button
          className="rate-review-chevron"
          type="button"
          aria-label={`Open ${candidate.name}`}
          disabled={disabled}
          onClick={() => {
            if (disabled) return;
            onOpen?.();
          }}
        >
          <img src="/winston/chevron-right.svg" alt="" width={6} height={10} />
        </button>
      </div>

      <div className="rate-review-body">
        <p className="rate-review-label">Overall rating*</p>
        <div
          className={`rate-review-stars rate-review-stars--${ratingTone}`}
          role="radiogroup"
          aria-label="Overall rating"
          aria-disabled={disabled || undefined}
        >
          {[1, 2, 3, 4, 5].map((value) => {
            const selected = value <= rating;
            return (
              <button
                key={value}
                type="button"
                className={`rate-review-star${selected ? " is-selected" : ""}`}
                role="radio"
                aria-checked={selected && value === rating}
                aria-label={`${value} star${value === 1 ? "" : "s"}`}
                disabled={!canRate}
                onClick={() => onRatingChange?.(value)}
              >
                <img
                  src={selected ? filledStarSrc : "/winston/star-outline.svg"}
                  alt=""
                  width={24}
                  height={24}
                />
              </button>
            );
          })}
        </div>

        <div className="rate-review-feedback">
          <p className="rate-review-feedback-label">Feedback</p>
          <p
            className={`rate-review-feedback-value${
              feedback ? "" : " is-empty"
            }`}
          >
            {feedback?.trim() ? feedback : "-"}
          </p>
        </div>
      </div>
    </div>
  );
}
