"use client";

import { forwardRef, useState, useRef, useEffect, useLayoutEffect } from "react";
import { JobPostingResponse, CandidateDetailResponse, JobPostingCandidate } from "@/lib/types";
import type { ActiveScenarioId } from "@/lib/scenarios";
import {
  FEEDBACK_SUCCESS_REPLY,
  FEEDBACK_WARNING_REPLY,
  findRateCandidateById,
  GO_BACK_TO_APPLICANT_LIST_REPLY,
  RATE_CANDIDATE_LOADING_MS,
  RATE_NEXT_CANDIDATE_REPLY,
  ratingAskFeedbackReply,
  ratingWithFeedbackReply,
  SKIP_APPLICANT_REPLY,
} from "@/lib/scenarios";
import { useAndroidChromeInset } from "@/hooks/useAndroidChromeInset";
import { useSkeletonReveal } from "@/hooks/useSkeletonReveal";
import { useSheetSnap } from "@/hooks/useSheetSnap";
import {
  ChatStream,
  buildMainChatStreamItems,
  buildSheetFullHistoryItems,
  buildSheetPeekStreamItems,
  getActiveRatingJourney,
  getRatedCandidateIds,
  isRatingCardLatest,
  type RatingJourneyState,
} from "./ChatStream";
import { JobListLayer } from "./JobListLayer";
import { CandidateAppLayer } from "./CandidateAppLayer";
import { ContactCardLayer } from "./ContactCardLayer";
import { PanelHeader } from "./PanelHeader";
import { ActionPanelHeader } from "./ActionPanelHeader";
import { WelcomeView } from "./WelcomeView";

interface WinstonPanelProps {
  isOpen: boolean;
  job: JobPostingResponse | null;
  allCandidates: JobPostingCandidate[];
  selectedCandidate: CandidateDetailResponse | null;
  jobListOpen: boolean;
  candidateAppOpen: boolean;
  contactCardOpen: boolean;
  actionPanelOpen: boolean;
  headerMode: "default" | "jobList" | "candidate" | "contact";
  isDesktop: boolean;
  swapSides: boolean;
  scenarioId: ActiveScenarioId;
  onToggle: () => void;
  onToggleMenu: (e?: React.MouseEvent) => void;
  onMenuAction: (action: "reset" | "history") => void;
  onOpenJobList: () => void;
  onCloseJobList: () => void;
  onCloseCandidateApp: () => void;
  onOpenContactCard: () => void;
  onCloseContactCard: () => void;
  onReturnToChat: () => void;
  onToggleSelect: (id: string, selected: boolean) => void;
  onOpenCandidate: (id: string) => void;
  menuRef: React.RefObject<HTMLDivElement | null>;
  menuBtnRef: React.RefObject<HTMLDivElement | null>;
  actionColRef: React.RefObject<HTMLDivElement | null>;
  jobListLayerRef: React.RefObject<HTMLDivElement | null>;
  candidateAppLayerRef: React.RefObject<HTMLDivElement | null>;
  contactCardLayerRef: React.RefObject<HTMLDivElement | null>;
}

export const WinstonPanel = forwardRef<HTMLDivElement, WinstonPanelProps>(
  function WinstonPanel(
    {
      isOpen,
      job,
      allCandidates,
      selectedCandidate,
      jobListOpen,
      candidateAppOpen,
      contactCardOpen,
      actionPanelOpen,
      headerMode,
      isDesktop,
      swapSides,
      scenarioId,
      onToggle,
      onToggleMenu,
      onMenuAction,
      onOpenJobList,
      onCloseJobList,
      onCloseCandidateApp,
      onOpenContactCard,
      onCloseContactCard,
      onReturnToChat,
      onToggleSelect,
      onOpenCandidate,
      menuRef,
      menuBtnRef,
      actionColRef,
      jobListLayerRef,
      candidateAppLayerRef,
      contactCardLayerRef,
    },
    ref
  ) {
    const chatStreamLoading = useSkeletonReveal({ ready: !!job });
    const { isAndroidChromeBrowser, bottomInsetPx } = useAndroidChromeInset();

    const [inputValue, setInputValue] = useState("");
    const [sentMessages, setSentMessages] = useState<string[]>([]);
    const [quickRepliesUsed, setQuickRepliesUsed] = useState(false);
    const [scheduling, setScheduling] = useState(false);
    const [selectionDisabled, setSelectionDisabled] = useState(false);
    const [ratingJourneys, setRatingJourneys] = useState<RatingJourneyState[]>([]);
    const ratingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const ratingJourney = getActiveRatingJourney(ratingJourneys);

    const updateActiveJourney = (
      updater: (journey: RatingJourneyState) => RatingJourneyState
    ) => {
      setRatingJourneys((prev) => {
        const activeIndex = prev.findIndex((journey) => !journey.completed);
        if (activeIndex < 0) return prev;
        return prev.map((journey, index) =>
          index === activeIndex ? updater(journey) : journey
        );
      });
    };

    const markJourneyNextStepUsed = (startMessageIndex: number) => {
      setRatingJourneys((prev) =>
        prev.map((journey) =>
          journey.startMessageIndex === startMessageIndex
            ? { ...journey, nextStepRepliesUsed: true }
            : journey
        )
      );
    };

    const clearRatingTimer = () => {
      if (ratingTimerRef.current) {
        clearTimeout(ratingTimerRef.current);
        ratingTimerRef.current = null;
      }
    };

    useEffect(() => {
      setSentMessages([]);
      setQuickRepliesUsed(false);
      setScheduling(false);
      clearRatingTimer();
      setRatingJourneys([]);
    }, [scenarioId]);

    // Mobile-only slide-up sheet: three snap states (collapsed, peek, full history).
    const [latestExchange, setLatestExchange] = useState<
      { prompt: string; reply: string | null } | null
    >(null);
    const sheetReplyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const sheetBodyRef = useRef<HTMLDivElement>(null);
    const {
      snap: sheetSnap,
      isDragging: sheetDragging,
      isExpanded: sheetExpanded,
      expandedBodyHeight,
      footerRef: sheetFooterRef,
      resetSnap: resetSheetSnap,
      expandToPeek,
      handlePointerDown: handleSheetPointerDown,
      handlePointerMove: handleSheetPointerMove,
      handlePointerUp: handleSheetPointerUp,
      handlePointerCancel: handleSheetPointerCancel,
    } = useSheetSnap();

    const layerOpen = jobListOpen || candidateAppOpen || contactCardOpen;
    const sheetMode = !isDesktop && layerOpen;

    // Welcome screen: shown once per browser session (resets on refresh) and
    // dismissed when the user enters their first prompt.
    const [welcomeDismissed, setWelcomeDismissed] = useState(false);
    const [welcomeExited, setWelcomeExited] = useState(false);
    // Scenario stubs replace the default stream — skip the welcome overlay so
    // the scenario chat is visible immediately.
    const welcomeInverted =
      isOpen && !welcomeDismissed && !welcomeExited && scenarioId === null;
    const bodyRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const scheduleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const handleInputRowFocus = (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === inputRef.current) return;
      inputRef.current?.focus();
    };

    const openSheet = (prompt: string) => {
      // Keep the real chat history intact behind the layer, then surface just
      // this exchange in the sheet (loading first, then a static reply).
      setSentMessages((prev) => [...prev, prompt]);
      setLatestExchange({ prompt, reply: null });
      expandToPeek();
      if (sheetReplyTimerRef.current) clearTimeout(sheetReplyTimerRef.current);
      sheetReplyTimerRef.current = setTimeout(() => {
        setLatestExchange((prev) =>
          prev ? { ...prev, reply: "Here's what I found based on that." } : prev
        );
      }, 900);
    };

    const handleLayerAction = (label: string) => {
      if (sheetMode) openSheet(label);
    };

    const handleSend = () => {
      const text = inputValue.trim();
      if (!text) return;
      if (sheetMode) {
        openSheet(text);
        setInputValue("");
        return;
      }

      const messageIndex = sentMessages.length;
      setSentMessages((prev) => [...prev, text]);
      setInputValue("");
      setWelcomeDismissed(true);

      if (
        scenarioId === "rate-candidates" &&
        ratingJourney &&
        !ratingJourney.loading &&
        !ratingJourney.completed
      ) {
        const hasRating = ratingJourney.stars > 0;
        if (hasRating) {
          updateActiveJourney((prev) => ({
            ...prev,
            completed: true,
            feedback: text,
            feedbackResponses: [
              ...prev.feedbackResponses,
              {
                messageIndex,
                variant: "success",
                text: FEEDBACK_SUCCESS_REPLY,
                submittedCard: {
                  rating: prev.stars,
                  feedback: text,
                  ratingTone: prev.starsUserSelected ? "user" : "preset",
                },
              },
            ],
          }));
        } else {
          // Keep pending feedback on the card so a later rating can complete the journey.
          updateActiveJourney((prev) => ({
            ...prev,
            feedback: text,
            feedbackResponses: [
              ...prev.feedbackResponses,
              {
                messageIndex,
                variant: "warning",
                text: FEEDBACK_WARNING_REPLY,
              },
            ],
          }));
        }
      }
    };

    const handleQuickReply = (label: string) => {
      const normalized = label.toLowerCase();

      if (normalized === SKIP_APPLICANT_REPLY) {
        if (!ratingJourney || ratingJourney.loading || ratingJourney.completed) return;
        setSentMessages((prev) => [...prev, label]);
        updateActiveJourney((prev) => ({ ...prev, completed: true }));
        return;
      }

      if (
        normalized === RATE_NEXT_CANDIDATE_REPLY.toLowerCase() ||
        normalized === GO_BACK_TO_APPLICANT_LIST_REPLY.toLowerCase()
      ) {
        const completedJourney = [...ratingJourneys]
          .reverse()
          .find((journey) => journey.completed && !journey.nextStepRepliesUsed);
        if (!completedJourney) return;
        markJourneyNextStepUsed(completedJourney.startMessageIndex);
        setSentMessages((prev) => [...prev, label]);
        setWelcomeDismissed(true);
        return;
      }

      if (quickRepliesUsed) return;
      setSentMessages((prev) => [...prev, label]);
      setQuickRepliesUsed(true);
      setWelcomeDismissed(true);
    };

    const handleOpenCandidate = (id: string) => {
      onOpenCandidate(id);
    };

    const findCandidateName = (id: string): string | null => {
      const fromRate = findRateCandidateById(id);
      if (fromRate) return fromRate.name;
      const fromJob = job?.candidates.find((candidate) => candidate.id === id);
      if (fromJob) return fromJob.name;
      const fromAll = allCandidates.find((candidate) => candidate.id === id);
      return fromAll?.name ?? null;
    };

    const handleCandidateRowClick = (id: string) => {
      if (scenarioId === "rate-candidates") {
        // Only one in-progress rating at a time; completed journeys stay in history.
        if (ratingJourney) return;

        // Expanded "(N) More" list uses API candidates — resolve from there too.
        const candidate =
          findRateCandidateById(id) ??
          allCandidates.find((c) => c.id === id) ??
          job?.candidates.find((c) => c.id === id) ??
          null;

        if (candidate) {
          clearRatingTimer();
          const startMessageIndex = sentMessages.length;
          setSentMessages((prev) => [...prev, candidate.name]);
          setWelcomeDismissed(true);
          if (jobListOpen) onCloseJobList();
          setRatingJourneys((prev) => [
            ...prev,
            {
              candidate,
              startMessageIndex,
              loading: true,
              stars: 0,
              starsUserSelected: false,
              feedback: null,
              completed: false,
              feedbackResponses: [],
            },
          ]);
          ratingTimerRef.current = setTimeout(() => {
            setRatingJourneys((prev) =>
              prev.map((journey) =>
                journey.startMessageIndex === startMessageIndex
                  ? { ...journey, loading: false }
                  : journey
              )
            );
            ratingTimerRef.current = null;
          }, RATE_CANDIDATE_LOADING_MS);
          return;
        }
      }

      const name = findCandidateName(id);
      if (!name) return;

      if (sheetMode) {
        openSheet(name);
        return;
      }

      setSentMessages((prev) => [...prev, name]);
      setWelcomeDismissed(true);
    };

    const handleRatingChange = (stars: number) => {
      if (
        !ratingJourney ||
        ratingJourney.loading ||
        ratingJourney.completed ||
        ratingJourney.starsUserSelected
      ) {
        return;
      }

      const wholeNumber = Math.round(stars);
      const messageIndex = sentMessages.length;
      const hasFeedback = Boolean(ratingJourney.feedback?.trim());

      // Pass the overall rating into chat as a whole-number user message.
      setSentMessages((prev) => [...prev, String(wholeNumber)]);

      if (hasFeedback) {
        updateActiveJourney((prev) => ({
          ...prev,
          stars: wholeNumber,
          starsUserSelected: true,
          completed: true,
          feedbackResponses: [
            ...prev.feedbackResponses,
            {
              messageIndex,
              variant: "success",
              text: ratingWithFeedbackReply(wholeNumber),
              submittedCard: {
                rating: wholeNumber,
                feedback: prev.feedback!.trim(),
                ratingTone: "user",
              },
            },
          ],
        }));
        return;
      }

      updateActiveJourney((prev) => ({
        ...prev,
        stars: wholeNumber,
        starsUserSelected: true,
        feedbackResponses: [
          ...prev.feedbackResponses,
          {
            messageIndex,
            variant: "success",
            text: ratingAskFeedbackReply(prev.candidate.name, wholeNumber),
          },
        ],
      }));
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    };

    const handleScheduleSelected = () => {
      if (sheetMode) {
        openSheet("Schedule selected");
        return;
      }
      const keepActionPanelOpen = isDesktop && actionPanelOpen && jobListOpen;
      setSentMessages((prev) => [...prev, "Schedule selected"]);
      if (jobListOpen && !keepActionPanelOpen) {
        onCloseJobList();
      } else if (candidateAppOpen) {
        onCloseCandidateApp();
      }
      if (keepActionPanelOpen) {
        setSelectionDisabled(true);
      }
      if (scheduleTimerRef.current) clearTimeout(scheduleTimerRef.current);
      setScheduling(false);
      scheduleTimerRef.current = setTimeout(() => setScheduling(true), 400);
    };

    useEffect(() => {
      return () => {
        if (scheduleTimerRef.current) clearTimeout(scheduleTimerRef.current);
        if (sheetReplyTimerRef.current) clearTimeout(sheetReplyTimerRef.current);
        clearRatingTimer();
      };
    }, []);

    // Collapse and clear the sheet when it no longer applies (layer closed or
    // switched to desktop where the chat stream is always visible).
    useEffect(() => {
      if (!sheetMode) {
        resetSheetSnap();
        setLatestExchange(null);
        if (sheetReplyTimerRef.current) clearTimeout(sheetReplyTimerRef.current);
      }
    }, [sheetMode, resetSheetSnap]);

    useEffect(() => {
      const el = sheetBodyRef.current;
      if (el && sheetSnap > 0) el.scrollTop = el.scrollHeight;
    }, [sentMessages, latestExchange, scheduling, sheetSnap, ratingJourneys]);

    useEffect(() => {
      if (!jobListOpen) setSelectionDisabled(false);
    }, [jobListOpen]);

    useLayoutEffect(() => {
      const el = bodyRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    }, [sentMessages, scheduling, job, chatStreamLoading, ratingJourneys]);

    const ratingCardLatest = isRatingCardLatest(ratingJourney, sentMessages.length);
    const ratedCandidateIds = getRatedCandidateIds(ratingJourneys);
    const inputPlaceholder = ratingCardLatest ? "Add feedback..." : "Message Winston...";

    const canReturnToChat =
      [jobListOpen, candidateAppOpen, contactCardOpen].filter(Boolean).length > 1;

    const showActionColumn = actionPanelOpen;

    const sheetAriaLabel =
      sheetSnap === 0
        ? "Expand recent reply"
        : sheetSnap === 1
          ? "Expand full chat history"
          : "Collapse chat sheet";

    const renderSheetPeekContent = () => {
      if (!latestExchange) return null;
      return (
        <ChatStream
          items={buildSheetPeekStreamItems(latestExchange)}
          job={job}
          moreCount={allCandidates.length}
          quickRepliesUsed={quickRepliesUsed}
          ratedCandidateIds={ratedCandidateIds}
          onToggleSelect={onToggleSelect}
          onOpenMore={onOpenJobList}
          onOpenCandidate={handleOpenCandidate}
          onCandidateRowClick={handleCandidateRowClick}
          onScheduleSelected={handleScheduleSelected}
          onQuickReply={handleQuickReply}
          onRatingChange={handleRatingChange}
        />
      );
    };

    const renderSheetFullHistory = () => (
      <ChatStream
        items={buildSheetFullHistoryItems({
          chatStreamLoading,
          sentMessages,
          latestExchange,
          scheduling,
          scenarioId,
          ratingJourneys,
        })}
        job={job}
        moreCount={allCandidates.length}
        quickRepliesUsed={quickRepliesUsed}
        ratedCandidateIds={ratedCandidateIds}
        onToggleSelect={onToggleSelect}
        onOpenMore={onOpenJobList}
        onOpenCandidate={handleOpenCandidate}
        onCandidateRowClick={handleCandidateRowClick}
        onScheduleSelected={handleScheduleSelected}
        onQuickReply={handleQuickReply}
        onRatingChange={handleRatingChange}
      />
    );

    return (
      <div
        className={[
          "panel",
          isDesktop ? "panel--desktop" : "",
          actionPanelOpen && isDesktop ? "panel--extended" : "",
          swapSides ? "panel--swapped" : "",
          isAndroidChromeBrowser ? "panel--android-chrome" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        ref={ref}
        style={
          isAndroidChromeBrowser
            ? ({ "--android-chrome-bottom-inset": `${bottomInsetPx}px` } as React.CSSProperties)
            : undefined
        }
      >
        <div className="panel-columns">
          <div className="panel-chat-col">
            <PanelHeader
              headerMode={headerMode}
              canReturnToChat={canReturnToChat}
              inverted={welcomeInverted}
              isDesktop={isDesktop}
              onToggle={onToggle}
              onToggleMenu={onToggleMenu}
              onMenuAction={onMenuAction}
              onCloseJobList={onCloseJobList}
              onCloseCandidateApp={onCloseCandidateApp}
              onCloseContactCard={onCloseContactCard}
              onReturnToChat={onReturnToChat}
              menuRef={menuRef}
              menuBtnRef={menuBtnRef}
            />

            <div className="panel-body-wrap">
              <div className="panel-body" ref={bodyRef}>
                <div className="panel-body-stream">
                <ChatStream
                  items={buildMainChatStreamItems({
                    chatStreamLoading,
                    sentMessages,
                    scheduling,
                    scenarioId,
                    ratingJourneys,
                  })}
                  job={job}
                  moreCount={allCandidates.length}
                  quickRepliesUsed={quickRepliesUsed}
                  ratedCandidateIds={ratedCandidateIds}
                  onToggleSelect={onToggleSelect}
                  onOpenMore={onOpenJobList}
                  onOpenCandidate={handleOpenCandidate}
                  onCandidateRowClick={handleCandidateRowClick}
                  onScheduleSelected={handleScheduleSelected}
                  onQuickReply={handleQuickReply}
                  onRatingChange={handleRatingChange}
                />
                </div>
              </div>
            </div>

            {!welcomeExited && scenarioId === null ? (
              <WelcomeView
                isOpen={isOpen}
                dismissed={welcomeDismissed}
                onExited={() => setWelcomeExited(true)}
              />
            ) : null}
          </div>

          <div className={`panel-action-col${showActionColumn ? " panel-action-col--visible" : ""}`} ref={actionColRef}>
            {isDesktop ? (
              <ActionPanelHeader
                headerMode={headerMode}
                visible={actionPanelOpen}
                canReturnToChat={canReturnToChat}
                onCloseJobList={onCloseJobList}
                onCloseCandidateApp={onCloseCandidateApp}
                onCloseContactCard={onCloseContactCard}
                onReturnToChat={onReturnToChat}
              />
            ) : null}

            <div className="panel-action-body">
              <JobListLayer
                ref={jobListLayerRef}
                candidates={allCandidates}
                isOpen={jobListOpen}
                selectionDisabled={selectionDisabled}
                singleSelect={scenarioId === "rate-candidates"}
                onToggleSelect={onToggleSelect}
                onOpenCandidate={onOpenCandidate}
                onCandidateRowClick={handleCandidateRowClick}
                onScheduleSelected={handleScheduleSelected}
              />

              <CandidateAppLayer
                ref={candidateAppLayerRef}
                candidate={selectedCandidate}
                isOpen={candidateAppOpen}
                onContact={onOpenContactCard}
                onAction={handleLayerAction}
              />

              <ContactCardLayer
                ref={contactCardLayerRef}
                candidate={selectedCandidate}
                isOpen={contactCardOpen}
              />
            </div>
          </div>
        </div>

        <div
          ref={sheetFooterRef}
          className={[
            "panel-footer",
            sheetMode ? "panel-footer--sheet" : "",
            sheetMode && sheetExpanded ? "is-expanded" : "",
            sheetMode && sheetSnap === 1 ? "is-peek" : "",
            sheetMode && sheetSnap === 2 ? "is-full" : "",
            sheetMode && sheetDragging ? "is-dragging" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {sheetMode ? (
            <button
              className="panel-sheet-handle"
              type="button"
              aria-label={sheetAriaLabel}
              aria-expanded={sheetSnap > 0}
              onPointerDown={handleSheetPointerDown}
              onPointerMove={handleSheetPointerMove}
              onPointerUp={handleSheetPointerUp}
              onPointerCancel={handleSheetPointerCancel}
            />
          ) : null}
          {sheetMode ? (
            <div
              ref={sheetBodyRef}
              className="panel-sheet-body"
              style={
                sheetExpanded && (sheetDragging || sheetSnap < 2)
                  ? { height: expandedBodyHeight, maxHeight: expandedBodyHeight }
                  : undefined
              }
            >
              {sheetSnap === 2 || (sheetDragging && expandedBodyHeight > 360)
                ? renderSheetFullHistory()
                : renderSheetPeekContent()}
            </div>
          ) : null}
          <div className="panel-input-row" onMouseDown={handleInputRowFocus}>
            <input
              ref={inputRef}
              className="panel-input"
              type="text"
              placeholder={inputPlaceholder}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button className="panel-send-btn" type="button" aria-label="Send message" onClick={handleSend} disabled={!inputValue.trim()}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M22 2L11 13" stroke="#383C38" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M22 2L15 22L11 13L2 9L22 2Z" stroke="#383C38" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
          <div className="panel-footer-caption">Winston uses AI, verify results.</div>
        </div>
      </div>
    );
  }
);
