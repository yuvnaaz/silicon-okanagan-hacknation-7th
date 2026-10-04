import { useEffect, useState } from "react";

const API_BASE = "";

const demoMessages = [
  "Hi, can we book a coffee farm tour tomorrow for 3 people?",
  "Hallo, was kostet eine Tour fuer 4 Personen?",
  "Hola, como llegamos a la granja?",
  "Bonjour, etes-vous disponible le 2026-10-04?",
  "Can we wear sandals or should we bring walking shoes?",
  "purple bicycle window ocean",
];

// Safely handles backend slots whether they are:
// "tomorrow"
// OR
// { value: "tomorrow" }
function getSlotValue(slot) {
  if (slot == null) return null;

  if (typeof slot === "object") {
    return slot.value ?? null;
  }

  return slot;
}

function getGroupSize(slot) {
  const value = getSlotValue(slot);

  if (value == null || value === "") {
    return null;
  }

  return value;
}

export default function App() {
  const [message, setMessage] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [audioStatus, setAudioStatus] = useState("");

  const [outbox, setOutbox] = useState(() => {
    try {
      const savedOutbox = JSON.parse(
        localStorage.getItem("guest-book-outbox") ||
          localStorage.getItem("noor-outbox") ||
          "[]"
      );

      return Array.isArray(savedOutbox) ? savedOutbox : [];
    } catch {
      return [];
    }
  });

  const [reviews, setReviews] = useState(
    "The coffee tasting was amazing but it was hard to find the farm.\nThe host was kind and the tour felt authentic."
  );

  const [reviewAnalysis, setReviewAnalysis] = useState(null);
  const [reviewLoading, setReviewLoading] = useState(false);

  const [humanReviewRequested, setHumanReviewRequested] = useState(false);

  useEffect(() => {
    localStorage.setItem("guest-book-outbox", JSON.stringify(outbox));
  }, [outbox]);

  async function analyzeMessage() {
    if (!message.trim()) return;

    setLoading(true);
    setError("");
    setAudioStatus("");
    setAnalysis(null);
    setHumanReviewRequested(false);

    try {
      const response = await fetch(`${API_BASE}/api/analyze`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: message.trim(),
        }),
      });

      if (!response.ok) {
        throw new Error("Could not analyze the message.");
      }

      const data = await response.json();

      setAnalysis(data);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function askPerson() {
    setHumanReviewRequested(true);

    setAnalysis((current) => {
      if (!current) return current;

      return {
        ...current,
        humanReviewRequested: true,
      };
    });
  }

  function saveToOutbox(status = "Queued offline") {
    if (!analysis?.draft) return;

    const item = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      originalMessage: message,

      intent: analysis.intent || "Unknown",

      date: getSlotValue(analysis.slots?.date),

      groupSize: getGroupSize(analysis.slots?.groupSize),

      reply: analysis.draft.touristText || "",

      localText: analysis.draft.localText || analysis.draft.noorText || "",

      status,

      timestamp: new Date().toLocaleString(),
    };

    setOutbox((current) => [item, ...current]);
  }

  function approveReply() {
    if (!analysis?.draft) return;

    saveToOutbox("Ready to send");

    setAnalysis((current) => {
      if (!current) return current;

      return {
        ...current,
        approved: true,
      };
    });
  }

  function removeFromOutbox(id) {
    setOutbox((current) =>
      current.filter((item) => item.id !== id)
    );
  }

  function playLocalAudio() {
    setAudioStatus("");

    const localText =
      analysis?.draft?.localText || analysis?.draft?.noorText;

    if (
      !localText ||
      typeof window === "undefined" ||
      !window.speechSynthesis
    ) {
      setAudioStatus(
        "Audio unavailable on this device; local-language text is shown for approval."
      );
      return;
    }

    const voices = window.speechSynthesis.getVoices();
    const localVoice = voices.find((voice) =>
      voice.lang.toLowerCase().startsWith("sw")
    );

    if (!localVoice) {
      setAudioStatus(
        "Audio unavailable on this device; local-language text is shown for approval."
      );
      return;
    }

    const utterance = new SpeechSynthesisUtterance(localText);
    utterance.lang = localVoice.lang;
    utterance.voice = localVoice;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setAudioStatus("Playing local-language approval audio.");
  }

  async function analyzeReviews() {
    const reviewList = reviews
      .split("\n")
      .map((review) => review.trim())
      .filter(Boolean);

    if (!reviewList.length) return;

    setReviewLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE}/api/reviews/analyze`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reviews: reviewList,
        }),
      });

      if (!response.ok) {
        throw new Error("Could not analyze reviews.");
      }

      const data = await response.json();

      setReviewAnalysis(data);
    } catch (err) {
      setError(err.message || "Could not analyze reviews.");
    } finally {
      setReviewLoading(false);
    }
  }

  const dateValue = getSlotValue(analysis?.slots?.date);
  const groupSizeValue = getGroupSize(
    analysis?.slots?.groupSize
  );

  const needsPerson = analysis?.status === "needs_person";

  return (
    <main style={styles.page}>
      {/* HEADER */}
      <header style={styles.header}>
        <div>
          <div style={styles.logo}>GUEST BOOK</div>

          <div style={styles.subtitle}>
            Operator inbox for small tours
          </div>
        </div>

        <div style={styles.headerBadge}>
          ● Offline-ready demo
        </div>
      </header>

      {/* HERO */}
      <section style={styles.hero}>
        <h1 style={styles.title}>
          Guest Book Inbox
        </h1>

        <p style={styles.description}>
          Help a small tour operator understand visitor messages,
          approve safe replies, and learn from guest feedback.
        </p>
      </section>

      {/* MESSAGE INPUT */}
      <section style={styles.card}>
        <div style={styles.sectionHeader}>
          <div>
            <h2 style={styles.heading}>
              1. Visitor message
            </h2>

            <p style={styles.muted}>
              Paste a visitor message to analyze.
            </p>
          </div>
        </div>

        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Example: Hi, can we book a coffee farm tour tomorrow for 3 people?"
          style={styles.textarea}
          rows={4}
        />

        <div style={styles.demoRow}>
          {demoMessages.map((demo, index) => (
            <button
              key={index}
              onClick={() => {
                setMessage(demo);
                setAnalysis(null);
                setError("");
              }}
              style={styles.demoButton}
            >
              Example {index + 1}
            </button>
          ))}
        </div>

        <button
          onClick={analyzeMessage}
          disabled={loading || !message.trim()}
          style={{
            ...styles.primaryButton,
            opacity:
              loading || !message.trim() ? 0.5 : 1,
          }}
        >
          {loading
            ? "Analyzing..."
            : "Analyze message"}
        </button>
      </section>

      {/* ERROR */}
      {error && (
        <div style={styles.error}>
          {error}
        </div>
      )}

      {/* ANALYSIS */}
      {analysis && (
        <section style={styles.card}>
          <div style={styles.sectionHeader}>
            <div>
              <h2 style={styles.heading}>
                2. AI analysis
              </h2>

              <p style={styles.muted}>
                The AI helps the operator understand the request.
                The operator stays in control.
              </p>
            </div>

            <span
              style={
                needsPerson
                  ? styles.warningBadge
                  : styles.successBadge
              }
            >
              {needsPerson
                ? "Needs person"
                : "Ready for review"}
            </span>
          </div>

          {/* BASIC INFORMATION */}
          <div style={styles.grid}>
            <InfoCard
              title="Intent"
              value={
                analysis.intent || "Unknown"
              }
            />

            <InfoCard
              title="Group size"
              value={
                groupSizeValue
                  ? `${groupSizeValue} people`
                  : "Not provided"
              }
            />

            <InfoCard
              title="Date"
              value={
                dateValue || "Not provided"
              }
              warning={analysis.uncertainFields?.includes(
                "date"
              )}
            />
          </div>

          {/* OPERATOR SUMMARY */}
          <div style={styles.subCard}>
            <h3 style={styles.smallHeading}>
              Operator summary
            </h3>

            <p style={styles.bodyText}>
              {analysis.summaryForOperator ||
                analysis.summaryForNoor ||
                "No summary available."}
            </p>
          </div>

          {/* UNCERTAIN FIELDS */}
          {Array.isArray(
            analysis.uncertainFields
          ) &&
            analysis.uncertainFields.length > 0 && (
              <div style={styles.warningBox}>
                <strong>
                  ⚠ Needs confirmation
                </strong>

                <p>
                  {analysis.uncertainFields.join(
                    ", "
                  )}
                </p>

                <p style={styles.smallText}>
                  The operator should confirm these details
                  before approving the reply.
                </p>
              </div>
            )}

          {/* DRAFT EXISTS */}
          {analysis.draft ? (
            <>
              {/* TOURIST REPLY */}
              <div style={styles.subCard}>
                <h3 style={styles.smallHeading}>
                  Suggested reply to visitor
                </h3>

                <p style={styles.bodyText}>
                  {analysis.draft.touristText ||
                    "No reply available."}
                </p>
              </div>

              {/* LOCAL LANGUAGE */}
              <div style={styles.languageCard}>
                <div style={styles.languageLabel}>
                  LOCAL-LANGUAGE MEANING
                </div>

                <h3 style={styles.smallHeading}>
                  Meaning for operator
                </h3>

                <p style={styles.bodyText}>
                  {analysis.draft.localText ||
                    analysis.draft.noorText ||
                    "No local-language meaning available."}
                </p>

                <button
                  onClick={playLocalAudio}
                  style={{
                    ...styles.secondaryButton,
                    marginTop: "0.8rem",
                  }}
                >
                  Play local-language audio
                </button>

                {audioStatus && (
                  <p style={styles.audioStatus}>
                    {audioStatus}
                  </p>
                )}
              </div>

              {/* APPROVAL */}
              {analysis.approved ? (
                <div style={styles.successBox}>
                  ✓ Reply approved and saved to
                  outbox.
                </div>
              ) : (
                <div style={styles.actionRow}>
                  <button
                    onClick={approveReply}
                    disabled={needsPerson}
                    style={{
                      ...styles.primaryButton,
                      opacity: needsPerson
                        ? 0.4
                        : 1,
                    }}
                  >
                    Approve reply
                  </button>

                  <button
                    onClick={askPerson}
                    style={styles.secondaryButton}
                  >
                    Ask a person
                  </button>

                  <button
                    onClick={() => saveToOutbox()}
                    disabled={!analysis.draft}
                    style={{
                      ...styles.secondaryButton,
                      opacity: !analysis.draft
                        ? 0.4
                        : 1,
                    }}
                  >
                    Save to outbox
                  </button>
                </div>
              )}

              {(analysis.humanReviewRequested ||
                humanReviewRequested) && (
                <div style={styles.warningBox}>
                  ✓ Human review requested. No reply
                  was automatically sent.
                </div>
              )}
            </>
          ) : (
            /* NO DRAFT / NEEDS PERSON */
            <div style={styles.warningBox}>
              <strong>
                Not sure — ask a person
              </strong>

              <p>
                The AI could not safely create a
                reply for this message.
              </p>

              <button
                onClick={askPerson}
                style={styles.secondaryButton}
              >
                Ask a person
              </button>

              {(analysis.humanReviewRequested ||
                humanReviewRequested) && (
                <p
                  style={{
                    marginBottom: 0,
                    marginTop: "0.8rem",
                  }}
                >
                  ✓ Human review requested. No reply
                  was automatically sent.
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* OUTBOX */}
      <section style={styles.card}>
        <div style={styles.sectionHeader}>
          <div>
            <h2 style={styles.heading}>
              3. Outbox
            </h2>

            <p style={styles.muted}>
              Approved replies stay on this phone even
              after refreshing the page.
            </p>
          </div>

          <span style={styles.countBadge}>
            {outbox.length}
          </span>
        </div>

        {outbox.length === 0 ? (
          <p style={styles.muted}>
            No approved replies yet.
          </p>
        ) : (
          <div>
            {outbox.map((item) => (
              <div
                key={item.id}
                style={styles.outboxItem}
              >
                <div>
                  <strong>
                    {item.intent}
                  </strong>

                  <p style={styles.smallText}>
                    {item.date || "No date"} ·{" "}
                    {item.groupSize
                      ? `${item.groupSize} people`
                      : "Group size unknown"}
                    {item.timestamp
                      ? ` · ${item.timestamp}`
                      : ""}
                  </p>

                  <p style={styles.bodyText}>
                    {item.reply}
                  </p>

                  <span style={styles.successBadge}>
                    {item.status}
                  </span>
                </div>

                <button
                  onClick={() =>
                    removeFromOutbox(item.id)
                  }
                  style={styles.removeButton}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* REVIEWS */}
      <section style={styles.card}>
        <div>
          <h2 style={styles.heading}>
            4. Visitor feedback
          </h2>

          <p style={styles.muted}>
            Turn several reviews into useful
            insights for the operator.
          </p>
        </div>

        <textarea
          value={reviews}
          onChange={(e) =>
            setReviews(e.target.value)
          }
          style={styles.textarea}
          rows={5}
        />

        <div style={styles.actionRow}>
          <button
            onClick={analyzeReviews}
            disabled={reviewLoading}
            style={styles.primaryButton}
          >
            {reviewLoading
              ? "Analyzing..."
              : "Analyze feedback"}
          </button>

          <button
            onClick={() =>
              setReviews(
                "The coffee tasting was amazing but it was hard to find the farm.\nThe host was kind and the tour felt authentic."
              )
            }
            style={styles.secondaryButton}
          >
            Load sample feedback
          </button>
        </div>

        {reviewAnalysis && (
          <div style={{ marginTop: "1.5rem" }}>
            <div style={styles.grid}>
              <InsightCard
                title="What visitors loved"
                items={
                  reviewAnalysis.topThemes
                }
              />

              <InsightCard
                title="Visitor pain points"
                items={
                  reviewAnalysis.visitorPainPoints
                }
              />
            </div>

            <div style={styles.subCard}>
              <h3 style={styles.smallHeading}>
                Recommendation
              </h3>

              <p style={styles.bodyText}>
                {reviewAnalysis.recommendedAction ||
                  reviewAnalysis.recommendation ||
                  "No recommendation available."}
              </p>
            </div>

            {reviewAnalysis.evidenceKeywords && (
              <div style={styles.subCard}>
                <h3 style={styles.smallHeading}>
                  Evidence keywords
                </h3>

                <p style={styles.bodyText}>
                  {Array.isArray(
                    reviewAnalysis.evidenceKeywords
                  )
                    ? reviewAnalysis.evidenceKeywords.join(
                        ", "
                      )
                    : reviewAnalysis.evidenceKeywords}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* CHALLENGE EXPLANATION */}
      <section style={styles.infoGrid}>
        <InfoPanel
          title="Why AI?"
          text="The system classifies visitor intent, extracts details, flags uncertainty, and summarizes review themes."
        />

        <InfoPanel
          title="Guardrails"
          text="Replies use fixed templates only. The operator approves every reply, and uncertain messages ask for a person."
        />

        <InfoPanel
          title="Data grounding"
          text="The demo is grounded in MASSIVE-style intents, FLORES/NLLB language ideas, tourism review patterns, and disclosed synthetic messages."
        />
      </section>

      <footer style={styles.footer}>
        Small AI for practical tourism workflows · Guest Book
      </footer>
    </main>
  );
}

/* =========================
   REUSABLE COMPONENTS
========================= */

function InfoCard({
  title,
  value,
  warning,
}) {
  return (
    <div
      style={{
        ...styles.infoCard,
        borderColor: warning
          ? "#d97706"
          : "#e5e7eb",
      }}
    >
      <div style={styles.cardLabel}>
        {title}
      </div>

      <div style={styles.cardValue}>
        {String(value)}
        {warning && " ⚠"}
      </div>
    </div>
  );
}

function InsightCard({
  title,
  items,
}) {
  return (
    <div style={styles.infoCard}>
      <div style={styles.cardLabel}>
        {title}
      </div>

      {Array.isArray(items) &&
      items.length > 0 ? (
        <ul style={styles.list}>
          {items.map((item, index) => (
            <li key={index}>
              {String(item)}
            </li>
          ))}
        </ul>
      ) : (
        <p style={styles.smallText}>
          No data available.
        </p>
      )}
    </div>
  );
}

function InfoPanel({
  title,
  text,
}) {
  return (
    <div style={styles.infoPanel}>
      <h3 style={styles.smallHeading}>
        {title}
      </h3>

      <p style={styles.smallText}>
        {text}
      </p>
    </div>
  );
}

/* =========================
   STYLES
========================= */

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f6f7f5",
    color: "#17201a",
    fontFamily:
      "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
    paddingBottom: "4rem",
  },

  header: {
    background: "#ffffff",
    borderBottom:
      "1px solid #e5e7eb",
    padding: "1rem 6%",
    display: "flex",
    justifyContent:
      "space-between",
    alignItems: "center",
  },

  logo: {
    fontSize: "1.4rem",
    fontWeight: "800",
    letterSpacing: "0.15em",
  },

  subtitle: {
    color: "#6b7280",
    fontSize: "0.8rem",
    marginTop: "0.15rem",
  },

  headerBadge: {
    background: "#ecfdf3",
    color: "#166534",
    padding: "0.5rem 0.8rem",
    borderRadius: "999px",
    fontSize: "0.8rem",
    fontWeight: "600",
  },

  hero: {
    maxWidth: "1050px",
    margin: "0 auto",
    padding:
      "3rem 1.5rem 1.5rem",
  },

  title: {
    fontSize: "2.4rem",
    margin: 0,
  },

  description: {
    color: "#6b7280",
    maxWidth: "650px",
    lineHeight: 1.6,
  },

  card: {
    maxWidth: "1050px",
    margin: "1rem auto",
    background: "#ffffff",
    border:
      "1px solid #e5e7eb",
    borderRadius: "18px",
    padding: "1.5rem",
    boxSizing: "border-box",
  },

  sectionHeader: {
    display: "flex",
    justifyContent:
      "space-between",
    gap: "1rem",
    alignItems:
      "flex-start",
    marginBottom: "1rem",
  },

  heading: {
    margin: 0,
    fontSize: "1.25rem",
  },

  muted: {
    color: "#6b7280",
    marginTop: "0.35rem",
    lineHeight: 1.5,
  },

  textarea: {
    width: "100%",
    boxSizing: "border-box",
    border:
      "1px solid #d1d5db",
    borderRadius: "12px",
    padding: "0.9rem",
    fontSize: "1rem",
    fontFamily: "inherit",
    resize: "vertical",
  },

  demoRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.5rem",
    margin: "0.8rem 0",
  },

  demoButton: {
    border:
      "1px solid #d1d5db",
    background: "#ffffff",
    borderRadius: "999px",
    padding:
      "0.45rem 0.7rem",
    cursor: "pointer",
  },

  primaryButton: {
    background: "#17201a",
    color: "#ffffff",
    border: "none",
    borderRadius: "10px",
    padding:
      "0.75rem 1rem",
    fontWeight: "700",
    cursor: "pointer",
  },

  secondaryButton: {
    background: "#ffffff",
    color: "#17201a",
    border:
      "1px solid #d1d5db",
    borderRadius: "10px",
    padding:
      "0.75rem 1rem",
    fontWeight: "600",
    cursor: "pointer",
  },

  actionRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.7rem",
    marginTop: "1rem",
  },

  grid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "0.8rem",
    marginTop: "1rem",
  },

  infoCard: {
    border:
      "1px solid #e5e7eb",
    borderRadius: "12px",
    padding: "1rem",
    background: "#fafafa",
  },

  cardLabel: {
    color: "#6b7280",
    fontSize: "0.8rem",
    textTransform:
      "uppercase",
    letterSpacing: "0.05em",
    marginBottom:
      "0.35rem",
  },

  cardValue: {
    fontSize: "1.15rem",
    fontWeight: "700",
  },

  subCard: {
    background: "#f9fafb",
    borderRadius: "12px",
    padding: "1rem",
    marginTop: "1rem",
  },

  languageCard: {
    background: "#f0fdf4",
    border:
      "1px solid #bbf7d0",
    borderRadius: "12px",
    padding: "1rem",
    marginTop: "1rem",
  },

  languageLabel: {
    color: "#166534",
    fontSize: "0.72rem",
    fontWeight: "800",
    letterSpacing: "0.08em",
    marginBottom: "0.5rem",
  },

  smallHeading: {
    margin:
      "0 0 0.4rem",
    fontSize: "0.95rem",
  },

  bodyText: {
    margin: 0,
    lineHeight: 1.6,
  },

  smallText: {
    color: "#6b7280",
    lineHeight: 1.5,
  },

  audioStatus: {
    color: "#166534",
    fontSize: "0.85rem",
    lineHeight: 1.5,
    marginBottom: 0,
  },

  warningBox: {
    background: "#fff7ed",
    border:
      "1px solid #fed7aa",
    borderRadius: "12px",
    padding: "1rem",
    marginTop: "1rem",
  },

  successBox: {
    background: "#ecfdf3",
    border:
      "1px solid #bbf7d0",
    color: "#166534",
    borderRadius: "12px",
    padding: "1rem",
    marginTop: "1rem",
    fontWeight: "600",
  },

  error: {
    maxWidth: "1050px",
    margin: "1rem auto",
    background: "#fef2f2",
    border:
      "1px solid #fecaca",
    color: "#991b1b",
    borderRadius: "12px",
    padding: "1rem",
  },

  warningBadge: {
    background: "#fff7ed",
    color: "#9a3412",
    borderRadius: "999px",
    padding:
      "0.45rem 0.7rem",
    fontSize: "0.8rem",
    fontWeight: "700",
  },

  successBadge: {
    display: "inline-block",
    background: "#ecfdf3",
    color: "#166534",
    borderRadius: "999px",
    padding:
      "0.4rem 0.65rem",
    fontSize: "0.75rem",
    fontWeight: "700",
  },

  countBadge: {
    background: "#17201a",
    color: "#ffffff",
    borderRadius: "999px",
    minWidth: "28px",
    height: "28px",
    display: "flex",
    alignItems: "center",
    justifyContent:
      "center",
    fontWeight: "700",
  },

  outboxItem: {
    display: "flex",
    justifyContent:
      "space-between",
    gap: "1rem",
    padding: "1rem 0",
    borderBottom:
      "1px solid #e5e7eb",
  },

  removeButton: {
    alignSelf:
      "flex-start",
    border: "none",
    background:
      "transparent",
    color: "#991b1b",
    cursor: "pointer",
  },

  list: {
    margin:
      "0.5rem 0 0",
    paddingLeft: "1.2rem",
    lineHeight: 1.7,
  },

  infoGrid: {
    maxWidth: "1050px",
    margin: "1rem auto",
    display: "grid",
    gridTemplateColumns:
      "repeat(auto-fit, minmax(240px, 1fr))",
    gap: "1rem",
    padding: "0 1.5rem",
    boxSizing: "border-box",
  },

  infoPanel: {
    background: "#ffffff",
    border:
      "1px solid #e5e7eb",
    borderRadius: "14px",
    padding: "1.2rem",
  },

  footer: {
    textAlign: "center",
    color: "#9ca3af",
    padding: "2rem",
    fontSize: "0.8rem",
  },
};
