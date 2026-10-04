import { useEffect, useMemo, useState } from "react";

const API_BASE = "";

const demoMessages = [
  {
    label: "EN · Booking",
    text: "Hi, can we book a coffee farm tour tomorrow for 3 people?",
    intent: "booking",
    language: "English",
  },
  {
    label: "DE · Price",
    text: "Hallo, was kostet eine Tour fuer 4 Personen?",
    intent: "price",
    language: "German",
  },
  {
    label: "ES · Directions",
    text: "Hola, como llegamos a la granja?",
    intent: "directions",
    language: "Spanish",
  },
  {
    label: "FR · Availability",
    text: "Bonjour, etes-vous disponible le 2026-10-04?",
    intent: "availability",
    language: "French",
  },
  {
    label: "EN · What to bring",
    text: "Can we wear sandals or should we bring walking shoes?",
    intent: "what_to_bring",
    language: "English",
  },
  {
    label: "Fail-safe",
    text: "purple bicycle window ocean",
    intent: "other",
    language: "Unknown",
  },
];

const loadingSteps = [
  "Reading visitor message",
  "Finding request type",
  "Checking confidence",
];

const intentTheme = {
  booking: {
    label: "Booking",
    color: "#b7791f",
    bg: "#fff7ed",
    border: "#fed7aa",
  },
  price: {
    label: "Price",
    color: "#4f46e5",
    bg: "#eef2ff",
    border: "#c7d2fe",
  },
  directions: {
    label: "Directions",
    color: "#0f766e",
    bg: "#ecfdf5",
    border: "#99f6e4",
  },
  availability: {
    label: "Availability",
    color: "#2563eb",
    bg: "#eff6ff",
    border: "#bfdbfe",
  },
  what_to_bring: {
    label: "What to bring",
    color: "#15803d",
    bg: "#f0fdf4",
    border: "#bbf7d0",
  },
  other: {
    label: "Needs review",
    color: "#b91c1c",
    bg: "#fef2f2",
    border: "#fecaca",
  },
};

const evidenceMarkers = {
  booking: ["book", "tour", "tomorrow", "people", "group"],
  price: ["cost", "price", "kostet", "person"],
  directions: ["directions", "llegamos", "where", "farm", "granja"],
  availability: ["available", "disponible", "2026-10-04", "date"],
  what_to_bring: ["wear", "sandals", "bring", "walking shoes", "shoes"],
};

function getSlotValue(slot) {
  if (slot == null) return null;
  if (typeof slot === "object") return slot.value ?? null;
  return slot;
}

function getGroupSize(slot) {
  const value = getSlotValue(slot);
  if (value == null || value === "") return null;
  return value;
}

function getTheme(intent) {
  return intentTheme[intent] || intentTheme.other;
}

function formatConfidence(value) {
  if (typeof value !== "number") return "0%";
  return `${Math.round(value * 100)}%`;
}

function buildWhatsAppLink(reply) {
  return `https://wa.me/?text=${encodeURIComponent(reply || "")}`;
}

function highlightEvidence(text, intent) {
  const markers = evidenceMarkers[intent] || [];
  if (!text || markers.length === 0) return text;

  const escaped = markers
    .sort((first, second) => second.length - first.length)
    .map((marker) => marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`(${escaped.join("|")})`, "gi");

  return text.split(pattern).map((part, index) => {
    if (markers.some((marker) => marker.toLowerCase() === part.toLowerCase())) {
      return (
        <mark key={`${part}-${index}`} style={styles.evidenceMark}>
          {part}
        </mark>
      );
    }

    return part;
  });
}

export default function App() {
  const [message, setMessage] = useState("");
  const [selectedDemo, setSelectedDemo] = useState(demoMessages[0]);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingIndex, setLoadingIndex] = useState(0);
  const [error, setError] = useState("");
  const [humanReviewRequested, setHumanReviewRequested] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );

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

  useEffect(() => {
    localStorage.setItem("guest-book-outbox", JSON.stringify(outbox));
  }, [outbox]);

  useEffect(() => {
    function updateOnlineState() {
      setIsOnline(navigator.onLine);
    }

    window.addEventListener("online", updateOnlineState);
    window.addEventListener("offline", updateOnlineState);

    return () => {
      window.removeEventListener("online", updateOnlineState);
      window.removeEventListener("offline", updateOnlineState);
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      setLoadingIndex(0);
      return undefined;
    }

    const timer = window.setInterval(() => {
      setLoadingIndex((current) => (current + 1) % loadingSteps.length);
    }, 520);

    return () => window.clearInterval(timer);
  }, [loading]);

  const dateValue = getSlotValue(analysis?.slots?.date);
  const rawDate = analysis?.slots?.date?.raw;
  const groupSizeValue = getGroupSize(analysis?.slots?.groupSize);
  const needsPerson = analysis?.status === "needs_person";
  const activeTheme = getTheme(analysis?.intent || selectedDemo.intent);
  const confidenceValue = analysis
    ? Math.min(analysis.langConfidence || 0, analysis.intentConfidence || 0)
    : 0;

  const inboxItems = useMemo(() => {
    const current = message.trim()
      ? [
          {
            id: "current",
            label: "Current draft",
            text: message,
            intent: analysis?.intent || selectedDemo.intent,
            language: selectedDemo.language,
            active: true,
          },
        ]
      : [];

    return [
      ...current,
      ...demoMessages.map((demo, index) => ({
        ...demo,
        id: `demo-${index}`,
        active: !message.trim() && selectedDemo.text === demo.text,
      })),
    ];
  }, [analysis?.intent, message, selectedDemo]);

  function pickDemo(demo) {
    setSelectedDemo(demo);
    setMessage(demo.text);
    setAnalysis(null);
    setError("");
    setHumanReviewRequested(false);
  }

  async function analyzeMessage(text = message.trim()) {
    if (!text) return;

    setLoading(true);
    setError("");
    setAnalysis(null);
    setHumanReviewRequested(false);

    try {
      const response = await fetch(`${API_BASE}/api/analyze`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text }),
      });

      if (!response.ok) {
        throw new Error("Could not analyze the message.");
      }

      setAnalysis(await response.json());
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function runScenario() {
    const scenario = demoMessages[0];
    setSelectedDemo(scenario);
    setMessage(scenario.text);
    setError("");
    setHumanReviewRequested(false);
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/api/analyze`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text: scenario.text }),
      });

      if (!response.ok) {
        throw new Error("Could not analyze the scenario.");
      }

      const data = await response.json();
      setAnalysis(data);

      if (data.draft) {
        setOutbox((current) => [
          buildOutboxItem(data, scenario.text, "Queued offline"),
          ...current,
        ]);
      }
    } catch (err) {
      setError(err.message || "Could not run the scenario.");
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

  function buildOutboxItem(sourceAnalysis, originalMessage, status) {
    return {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      originalMessage,
      intent: sourceAnalysis.intent || "Unknown",
      date: getSlotValue(sourceAnalysis.slots?.date),
      groupSize: getGroupSize(sourceAnalysis.slots?.groupSize),
      reply: sourceAnalysis.draft?.touristText || "",
      status,
      timestamp: new Date().toLocaleString(),
    };
  }

  function saveToOutbox(status = "Queued offline") {
    if (!analysis?.draft) return;
    setOutbox((current) => [
      buildOutboxItem(analysis, message, status),
      ...current,
    ]);
  }

  function approveReply() {
    if (!analysis?.draft || needsPerson) return;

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
    setOutbox((current) => current.filter((item) => item.id !== id));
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
        body: JSON.stringify({ reviews: reviewList }),
      });

      if (!response.ok) {
        throw new Error("Could not analyze reviews.");
      }

      setReviewAnalysis(await response.json());
    } catch (err) {
      setError(err.message || "Could not analyze reviews.");
    } finally {
      setReviewLoading(false);
    }
  }

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <div style={styles.logo}>Guest Book</div>
          <div style={styles.subtitle}>Operator inbox for small tours</div>
        </div>

        <div style={styles.headerTools}>
          <span style={styles.queuePill}>{outbox.length} queued</span>
          <span
            style={{
              ...styles.headerBadge,
              background: isOnline ? "#ecfdf5" : "#fff7ed",
              color: isOnline ? "#047857" : "#9a3412",
            }}
          >
            {isOnline ? "Online" : "Offline"} mode
          </span>
        </div>
      </header>

      <section style={styles.hero}>
        <div>
          <p style={styles.eyebrow}>Small AI for tourism</p>
          <h1 style={styles.title}>A safer inbox for visitor messages.</h1>
          <p style={styles.description}>
            Triage multilingual enquiries, approve fixed replies, and keep an offline outbox for the operator.
          </p>
        </div>

        <button onClick={runScenario} style={styles.scenarioButton}>
          Play demo scenario
        </button>
      </section>

      {error && <div style={styles.error}>{error}</div>}

      <section id="inbox" className="workspace-shell" style={styles.workspace}>
        <aside style={styles.inboxPane}>
          <div style={styles.paneHeader}>
            <div>
              <h2 style={styles.heading}>Inbox</h2>
              <p style={styles.muted}>Choose an example or paste a new visitor message.</p>
            </div>
          </div>

          <div style={styles.demoRow}>
            {demoMessages.map((demo) => {
              const theme = getTheme(demo.intent);
              return (
                <button
                  key={demo.label}
                  onClick={() => pickDemo(demo)}
                  style={{
                    ...styles.demoButton,
                    background: theme.bg,
                    color: theme.color,
                    borderColor: theme.border,
                  }}
                >
                  {demo.label}
                </button>
              );
            })}
          </div>

          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Paste a visitor message..."
            style={styles.textarea}
            rows={5}
          />

          <button
            onClick={() => analyzeMessage()}
            disabled={loading || !message.trim()}
            style={{
              ...styles.primaryButton,
              opacity: loading || !message.trim() ? 0.55 : 1,
            }}
          >
            {loading ? "Analyzing..." : "Analyze message"}
          </button>

          <div style={styles.messageList}>
            {inboxItems.map((item) => {
              const theme = getTheme(item.intent);
              return (
                <button
                  key={item.id}
                  onClick={() => item.text && pickDemo(item)}
                  style={{
                    ...styles.inboxItem,
                    borderColor: item.active ? theme.border : "#e5e7eb",
                    background: item.active ? theme.bg : "#ffffff",
                  }}
                >
                  <span style={{ ...styles.intentChip, color: theme.color, background: "#ffffff" }}>
                    {theme.label}
                  </span>
                  <strong>{item.label}</strong>
                  <span style={styles.inboxPreview}>{item.text}</span>
                </button>
              );
            })}
          </div>
        </aside>

        <section style={styles.detailPane}>
          <div style={styles.detailHeader}>
            <div>
              <p style={styles.eyebrow}>Analysis desk</p>
              <h2 style={styles.heading}>Reply review</h2>
            </div>
            <span
              style={{
                ...styles.intentBadge,
                color: activeTheme.color,
                background: activeTheme.bg,
                borderColor: activeTheme.border,
              }}
            >
              {activeTheme.label}
            </span>
          </div>

          {loading && (
            <div style={styles.loadingCard}>
              {loadingSteps.map((step, index) => (
                <div
                  key={step}
                  style={{
                    ...styles.loadingStep,
                    opacity: loadingIndex === index ? 1 : 0.42,
                  }}
                >
                  <span style={styles.stepDot} />
                  {step}
                </div>
              ))}
            </div>
          )}

          {!analysis && !loading && (
            <div style={styles.emptyState}>
              <h3 style={styles.smallHeading}>No message analyzed yet</h3>
              <p style={styles.muted}>
                Pick a chip on the left and run analysis to see intent, confidence, missing fields, and safe reply controls.
              </p>
            </div>
          )}

          {analysis && (
            <div className="fade-in" style={styles.analysisStack}>
              <div style={styles.visitorCard}>
                <div style={styles.cardLabel}>Visitor message evidence</div>
                <p style={styles.visitorText}>
                  {highlightEvidence(analysis.originalText || message, analysis.intent)}
                </p>
              </div>

              <div style={styles.grid}>
                <InfoCard title="Intent" value={getTheme(analysis.intent).label} theme={getTheme(analysis.intent)} />
                <InfoCard
                  title="Group size"
                  value={groupSizeValue ? `${groupSizeValue} people` : "Group size needed"}
                  warning={!groupSizeValue && analysis.missing?.includes("groupSize")}
                />
                <InfoCard
                  title="Date"
                  value={dateValue || rawDate || "Date needed"}
                  warning={analysis.uncertainFields?.includes("date") || analysis.missing?.includes("date")}
                />
              </div>

              <div style={styles.confidenceCard}>
                <div style={styles.confidenceHeader}>
                  <span>Confidence</span>
                  <strong>{formatConfidence(confidenceValue)}</strong>
                </div>
                <div style={styles.meterTrack}>
                  <div
                    style={{
                      ...styles.meterFill,
                      width: `${Math.round(confidenceValue * 100)}%`,
                      background: needsPerson ? "#f59e0b" : activeTheme.color,
                    }}
                  />
                </div>
                <p style={styles.smallText}>
                  {needsPerson
                    ? "Low confidence or unknown intent. Human review is required."
                    : "Above threshold. The operator can review a fixed-template reply."}
                </p>
              </div>

              <div style={styles.subCard}>
                <h3 style={styles.smallHeading}>Operator summary</h3>
                <p style={styles.bodyText}>
                  {analysis.summaryForOperator || analysis.summaryForNoor || "No summary available."}
                </p>
              </div>

              {Array.isArray(analysis.uncertainFields) && analysis.uncertainFields.length > 0 && (
                <div style={styles.warningBox}>
                  <strong>Needs confirmation</strong>
                  <div style={styles.missingChips}>
                    {analysis.uncertainFields.map((field) => (
                      <span key={field} style={styles.missingChip}>
                        {field === "date" ? "Date needed" : `${field} needed`}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {analysis.draft ? (
                <div style={styles.replyCard}>
                  <div style={styles.cardLabel}>Approved-template reply</div>
                  <p style={styles.replyText}>{analysis.draft.touristText || "No reply available."}</p>

                  {analysis.approved ? (
                    <div style={styles.successBox}>Reply approved and saved to outbox.</div>
                  ) : (
                    <div style={styles.actionRow}>
                      <button
                        onClick={approveReply}
                        disabled={needsPerson}
                        style={{
                          ...styles.primaryButton,
                          background: needsPerson ? "#f59e0b" : "#17201a",
                          opacity: needsPerson ? 0.5 : 1,
                        }}
                      >
                        Approve reply
                      </button>
                      <button onClick={askPerson} style={styles.secondaryButton}>
                        Ask a person
                      </button>
                      <button onClick={() => saveToOutbox()} style={styles.secondaryButton}>
                        Save to outbox
                      </button>
                      <a
                        href={buildWhatsAppLink(analysis.draft.touristText)}
                        target="_blank"
                        rel="noreferrer"
                        style={styles.whatsAppButton}
                      >
                        Send via WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <div style={styles.warningBox}>
                  <strong>Not sure - ask a person</strong>
                  <p style={styles.smallText}>
                    No reply was created because the message did not clear the safety checks.
                  </p>
                  <button onClick={askPerson} style={styles.secondaryButton}>
                    Ask a person
                  </button>
                </div>
              )}

              {(analysis.humanReviewRequested || humanReviewRequested) && (
                <div style={styles.warningBox}>Human review requested. No reply was automatically sent.</div>
              )}
            </div>
          )}
        </section>
      </section>

      <section className="lower-grid" style={styles.lowerGrid}>
        <section id="outbox" style={styles.card}>
          <div style={styles.sectionHeader}>
            <div>
              <h2 style={styles.heading}>Outbox</h2>
              <p style={styles.muted}>Approved replies stay on this phone after refresh.</p>
            </div>
            <span style={styles.countBadge}>{outbox.length}</span>
          </div>

          {outbox.length === 0 ? (
            <p style={styles.muted}>No approved replies yet.</p>
          ) : (
            <div>
              {outbox.map((item) => {
                const itemTheme = getTheme(item.intent);
                return (
                  <div
                    key={item.id}
                    style={{
                      ...styles.outboxItem,
                      borderLeftColor: itemTheme.color,
                    }}
                  >
                    <div>
                      <span
                        style={{
                          ...styles.intentChip,
                          color: itemTheme.color,
                          background: itemTheme.bg,
                        }}
                      >
                        {item.status}
                      </span>
                      <p style={styles.smallText}>
                        {item.date || "No date"} ·{" "}
                        {item.groupSize ? `${item.groupSize} people` : "Group size unknown"}
                        {item.timestamp ? ` · ${item.timestamp}` : ""}
                      </p>
                      <p style={styles.bodyText}>{item.reply}</p>
                    </div>

                    <button onClick={() => removeFromOutbox(item.id)} style={styles.removeButton}>
                      Remove
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section id="insights" style={styles.card}>
          <div>
            <h2 style={styles.heading}>Visitor feedback</h2>
            <p style={styles.muted}>Connect reviews back to repeat inbox questions.</p>
          </div>

          <textarea
            value={reviews}
            onChange={(event) => setReviews(event.target.value)}
            style={styles.textarea}
            rows={5}
          />

          <div style={styles.actionRow}>
            <button onClick={analyzeReviews} disabled={reviewLoading} style={styles.primaryButton}>
              {reviewLoading ? "Analyzing..." : "Analyze feedback"}
            </button>
          </div>

          {reviewAnalysis && (
            <div className="fade-in" style={styles.insightStack}>
              <div style={styles.grid}>
                <InsightCard title="Visitors loved" items={reviewAnalysis.topThemes} />
                <InsightCard title="Pain points" items={reviewAnalysis.visitorPainPoints} />
              </div>
              <div style={styles.subCard}>
                <h3 style={styles.smallHeading}>Recommended action</h3>
                <p style={styles.bodyText}>
                  {reviewAnalysis.recommendedAction ||
                    reviewAnalysis.recommendation ||
                    "No recommendation available."}
                </p>
              </div>
            </div>
          )}
        </section>
      </section>

      <section style={styles.infoGrid}>
        <InfoPanel
          title="Why AI?"
          text="The backend classifies visitor intent, extracts details, flags uncertainty, and summarizes review themes."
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

      <nav className="mobile-tab-bar" style={styles.mobileTabBar}>
        <a href="#inbox" style={styles.mobileTab}>
          Inbox
        </a>
        <a href="#outbox" style={styles.mobileTab}>
          Outbox
        </a>
        <a href="#insights" style={styles.mobileTab}>
          Insights
        </a>
      </nav>
    </main>
  );
}

function InfoCard({ title, value, warning, theme }) {
  return (
    <div
      style={{
        ...styles.infoCard,
        borderColor: warning ? "#f59e0b" : theme?.border || "#e5e7eb",
        background: warning ? "#fffbeb" : theme?.bg || "#fafafa",
      }}
    >
      <div style={styles.cardLabel}>{title}</div>
      <div style={{ ...styles.cardValue, color: warning ? "#92400e" : theme?.color || "#17201a" }}>
        {String(value)}
      </div>
    </div>
  );
}

function InsightCard({ title, items }) {
  return (
    <div style={styles.infoCard}>
      <div style={styles.cardLabel}>{title}</div>
      {Array.isArray(items) && items.length > 0 ? (
        <ul style={styles.list}>
          {items.map((item, index) => (
            <li key={index}>{String(item)}</li>
          ))}
        </ul>
      ) : (
        <p style={styles.smallText}>No data available.</p>
      )}
    </div>
  );
}

function InfoPanel({ title, text }) {
  return (
    <div style={styles.infoPanel}>
      <h3 style={styles.smallHeading}>{title}</h3>
      <p style={styles.smallText}>{text}</p>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f3f0e8",
    color: "#17201a",
    fontFamily:
      "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
    paddingBottom: "4rem",
  },
  header: {
    background: "rgba(255,255,255,0.88)",
    borderBottom: "1px solid #e5e1d7",
    padding: "1rem 5%",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    position: "sticky",
    top: 0,
    zIndex: 10,
    backdropFilter: "blur(14px)",
  },
  logo: {
    fontFamily: "Fraunces, Georgia, serif",
    fontSize: "1.6rem",
    fontWeight: "800",
    letterSpacing: "0",
  },
  subtitle: {
    color: "#6b7280",
    fontSize: "0.82rem",
    marginTop: "0.1rem",
  },
  headerTools: {
    display: "flex",
    alignItems: "center",
    gap: "0.65rem",
    flexWrap: "wrap",
    justifyContent: "flex-end",
  },
  headerBadge: {
    padding: "0.5rem 0.8rem",
    borderRadius: "999px",
    fontSize: "0.8rem",
    fontWeight: "700",
  },
  queuePill: {
    background: "#17201a",
    color: "#ffffff",
    borderRadius: "999px",
    padding: "0.5rem 0.8rem",
    fontSize: "0.8rem",
    fontWeight: "700",
  },
  hero: {
    maxWidth: "1280px",
    margin: "0 auto",
    padding: "3rem 1.5rem 1.5rem",
    display: "flex",
    justifyContent: "space-between",
    gap: "1.5rem",
    alignItems: "flex-end",
  },
  eyebrow: {
    margin: "0 0 0.45rem",
    textTransform: "uppercase",
    color: "#77715f",
    fontSize: "0.75rem",
    fontWeight: "800",
    letterSpacing: "0.12em",
  },
  title: {
    fontFamily: "Fraunces, Georgia, serif",
    fontSize: "clamp(2.3rem, 5vw, 4.8rem)",
    lineHeight: 1,
    letterSpacing: "0",
    margin: 0,
    maxWidth: "720px",
  },
  description: {
    color: "#5f6a62",
    maxWidth: "680px",
    lineHeight: 1.65,
    fontSize: "1rem",
  },
  scenarioButton: {
    background: "#0f766e",
    color: "#ffffff",
    border: "none",
    borderRadius: "12px",
    padding: "0.9rem 1rem",
    fontWeight: "800",
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  workspace: {
    maxWidth: "1280px",
    margin: "1rem auto",
    padding: "0 1.5rem",
    display: "grid",
    gridTemplateColumns: "minmax(330px, 0.9fr) minmax(460px, 1.4fr)",
    gap: "1rem",
    alignItems: "start",
  },
  inboxPane: {
    background: "#ffffff",
    border: "1px solid #e5e1d7",
    borderRadius: "18px",
    padding: "1.2rem",
    boxSizing: "border-box",
    boxShadow: "0 18px 50px rgba(23,32,26,0.08)",
  },
  detailPane: {
    background: "#ffffff",
    border: "1px solid #e5e1d7",
    borderRadius: "18px",
    padding: "1.35rem",
    minHeight: "610px",
    boxSizing: "border-box",
    boxShadow: "0 18px 50px rgba(23,32,26,0.08)",
  },
  paneHeader: {
    display: "flex",
    justifyContent: "space-between",
    gap: "1rem",
    alignItems: "flex-start",
  },
  detailHeader: {
    display: "flex",
    justifyContent: "space-between",
    gap: "1rem",
    alignItems: "flex-start",
    marginBottom: "1rem",
  },
  heading: {
    margin: 0,
    fontSize: "1.22rem",
  },
  muted: {
    color: "#6b7280",
    marginTop: "0.35rem",
    lineHeight: 1.5,
  },
  textarea: {
    width: "100%",
    boxSizing: "border-box",
    border: "1px solid #d6d1c6",
    borderRadius: "12px",
    padding: "0.95rem",
    fontSize: "1rem",
    fontFamily: "inherit",
    resize: "vertical",
    background: "#fffdf8",
    color: "#17201a",
  },
  demoRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.5rem",
    margin: "0.9rem 0",
  },
  demoButton: {
    border: "1px solid #d1d5db",
    borderRadius: "999px",
    padding: "0.48rem 0.75rem",
    cursor: "pointer",
    fontWeight: "750",
    fontSize: "0.8rem",
  },
  primaryButton: {
    background: "#17201a",
    color: "#ffffff",
    border: "none",
    borderRadius: "10px",
    padding: "0.75rem 1rem",
    fontWeight: "800",
    cursor: "pointer",
  },
  secondaryButton: {
    background: "#ffffff",
    color: "#17201a",
    border: "1px solid #d1d5db",
    borderRadius: "10px",
    padding: "0.75rem 1rem",
    fontWeight: "700",
    cursor: "pointer",
  },
  whatsAppButton: {
    background: "#ecfdf5",
    color: "#047857",
    border: "1px solid #a7f3d0",
    borderRadius: "10px",
    padding: "0.75rem 1rem",
    fontWeight: "800",
    textDecoration: "none",
  },
  messageList: {
    display: "grid",
    gap: "0.65rem",
    marginTop: "1rem",
  },
  inboxItem: {
    border: "1px solid #e5e7eb",
    borderRadius: "14px",
    padding: "0.85rem",
    textAlign: "left",
    cursor: "pointer",
    display: "grid",
    gap: "0.4rem",
    color: "#17201a",
  },
  inboxPreview: {
    color: "#66736b",
    fontSize: "0.85rem",
    lineHeight: 1.45,
  },
  intentChip: {
    display: "inline-flex",
    width: "fit-content",
    borderRadius: "999px",
    padding: "0.28rem 0.55rem",
    fontSize: "0.72rem",
    fontWeight: "850",
    textTransform: "uppercase",
    letterSpacing: "0.04em",
  },
  intentBadge: {
    border: "1px solid",
    borderRadius: "999px",
    padding: "0.45rem 0.7rem",
    fontSize: "0.8rem",
    fontWeight: "850",
  },
  loadingCard: {
    border: "1px solid #e5e1d7",
    borderRadius: "14px",
    padding: "1rem",
    display: "grid",
    gap: "0.6rem",
    background: "#fffdf8",
  },
  loadingStep: {
    display: "flex",
    alignItems: "center",
    gap: "0.55rem",
    fontWeight: "750",
    transition: "opacity 180ms ease",
  },
  stepDot: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    background: "#0f766e",
  },
  emptyState: {
    minHeight: "460px",
    border: "1px dashed #d6d1c6",
    borderRadius: "16px",
    display: "grid",
    placeContent: "center",
    textAlign: "center",
    padding: "2rem",
    background: "#fffdf8",
  },
  analysisStack: {
    display: "grid",
    gap: "1rem",
  },
  visitorCard: {
    border: "1px solid #e5e1d7",
    background: "#fffdf8",
    borderRadius: "14px",
    padding: "1rem",
  },
  visitorText: {
    margin: 0,
    lineHeight: 1.7,
    color: "#17201a",
  },
  evidenceMark: {
    background: "#fef3c7",
    color: "#78350f",
    borderRadius: "5px",
    padding: "0 0.18rem",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    gap: "0.8rem",
  },
  infoCard: {
    border: "1px solid #e5e7eb",
    borderRadius: "12px",
    padding: "1rem",
    background: "#fafafa",
  },
  cardLabel: {
    color: "#6b7280",
    fontSize: "0.74rem",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    marginBottom: "0.35rem",
    fontWeight: "800",
  },
  cardValue: {
    fontSize: "1.08rem",
    fontWeight: "850",
  },
  confidenceCard: {
    border: "1px solid #e5e1d7",
    borderRadius: "14px",
    padding: "1rem",
    background: "#ffffff",
  },
  confidenceHeader: {
    display: "flex",
    justifyContent: "space-between",
    marginBottom: "0.65rem",
  },
  meterTrack: {
    height: "10px",
    background: "#f1f5f9",
    borderRadius: "999px",
    overflow: "hidden",
  },
  meterFill: {
    height: "100%",
    borderRadius: "999px",
    transition: "width 240ms ease",
  },
  subCard: {
    background: "#f9fafb",
    borderRadius: "12px",
    padding: "1rem",
    border: "1px solid #eef0ec",
  },
  smallHeading: {
    margin: "0 0 0.4rem",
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
  missingChips: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.45rem",
    marginTop: "0.65rem",
  },
  missingChip: {
    background: "#fffbeb",
    color: "#92400e",
    border: "1px solid #fde68a",
    borderRadius: "999px",
    padding: "0.35rem 0.6rem",
    fontSize: "0.8rem",
    fontWeight: "800",
  },
  warningBox: {
    background: "#fff7ed",
    border: "1px solid #fed7aa",
    borderRadius: "12px",
    padding: "1rem",
  },
  successBox: {
    background: "#ecfdf5",
    border: "1px solid #bbf7d0",
    color: "#166534",
    borderRadius: "12px",
    padding: "0.9rem",
    marginTop: "0.85rem",
    fontWeight: "750",
  },
  replyCard: {
    background: "#ffffff",
    border: "1px solid #e5e1d7",
    borderRadius: "14px",
    padding: "1rem",
  },
  replyText: {
    fontSize: "1.05rem",
    lineHeight: 1.7,
    margin: "0 0 0.8rem",
  },
  actionRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.7rem",
    marginTop: "1rem",
  },
  lowerGrid: {
    maxWidth: "1280px",
    margin: "1rem auto",
    padding: "0 1.5rem",
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
    gap: "1rem",
  },
  card: {
    background: "#ffffff",
    border: "1px solid #e5e1d7",
    borderRadius: "18px",
    padding: "1.3rem",
    boxSizing: "border-box",
    boxShadow: "0 14px 40px rgba(23,32,26,0.06)",
  },
  sectionHeader: {
    display: "flex",
    justifyContent: "space-between",
    gap: "1rem",
    alignItems: "flex-start",
    marginBottom: "1rem",
  },
  countBadge: {
    background: "#17201a",
    color: "#ffffff",
    borderRadius: "999px",
    minWidth: "28px",
    height: "28px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: "800",
  },
  outboxItem: {
    display: "flex",
    justifyContent: "space-between",
    gap: "1rem",
    padding: "1rem",
    border: "1px solid #e5e7eb",
    borderLeft: "5px solid",
    borderRadius: "14px",
    marginTop: "0.75rem",
  },
  removeButton: {
    alignSelf: "flex-start",
    border: "none",
    background: "transparent",
    color: "#991b1b",
    cursor: "pointer",
    fontWeight: "700",
  },
  insightStack: {
    display: "grid",
    gap: "1rem",
    marginTop: "1rem",
  },
  list: {
    margin: "0.5rem 0 0",
    paddingLeft: "1.2rem",
    lineHeight: 1.7,
  },
  infoGrid: {
    maxWidth: "1280px",
    margin: "1rem auto",
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    gap: "1rem",
    padding: "0 1.5rem",
    boxSizing: "border-box",
  },
  infoPanel: {
    background: "#ffffff",
    border: "1px solid #e5e1d7",
    borderRadius: "14px",
    padding: "1.2rem",
  },
  error: {
    maxWidth: "1280px",
    margin: "1rem auto",
    background: "#fef2f2",
    border: "1px solid #fecaca",
    color: "#991b1b",
    borderRadius: "12px",
    padding: "1rem",
  },
  mobileTabBar: {
    display: "none",
  },
  mobileTab: {
    color: "#17201a",
    textDecoration: "none",
    fontWeight: "800",
  },
};
