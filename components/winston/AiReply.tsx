interface AiReplyProps {
  children: React.ReactNode;
  isFirstInGroup?: boolean;
  variant?: "default" | "warning";
}

export function AiReply({
  children,
  isFirstInGroup = true,
  variant = "default",
}: AiReplyProps) {
  if (variant === "warning") {
    return (
      <div className="ai-reply">
        <div className="ai-reply-bubble ai-reply-bubble--warning">
          <img
            className="ai-reply-warning-icon"
            src="/winston/alert-circle-filled.svg"
            alt=""
            width={16}
            height={16}
          />
          <span className="ai-reply-warning-text">{children}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="ai-reply">
      <div
        className={[
          "ai-reply-bubble",
          isFirstInGroup ? "ai-reply-bubble--first" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {children}
      </div>
    </div>
  );
}
