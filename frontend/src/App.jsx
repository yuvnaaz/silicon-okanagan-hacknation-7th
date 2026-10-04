import { useState } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export default function App() {
  const [language, setLanguage] = useState('French');
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [showFeedback, setShowFeedback] = useState(false);
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [feedbackInsight, setFeedbackInsight] = useState(null);

  const languageData = {
    French: {
      flag: '🇫🇷',
      greeting: 'Bonjour ! Comment pouvons-nous vous aider ?',
      placeholder: 'Écrivez votre message...',
      reply:
        'Bonjour ! Nous avons plusieurs options disponibles. Je peux vous aider à trouver une expérience qui vous convient.',
    },
    Spanish: {
      flag: '🇪🇸',
      greeting: '¡Hola! ¿Cómo podemos ayudarte?',
      placeholder: 'Escribe tu mensaje...',
      reply:
        '¡Hola! Tenemos varias opciones disponibles. Puedo ayudarte a encontrar una experiencia que se adapte a ti.',
    },
    German: {
      flag: '🇩🇪',
      greeting: 'Hallo! Wie können wir Ihnen helfen?',
      placeholder: 'Nachricht schreiben...',
      reply:
        'Hallo! Wir haben verschiedene Optionen. Ich kann Ihnen helfen, das passende Erlebnis zu finden.',
    },
    English: {
      flag: '🇨🇦',
      greeting: 'Hi! How can we help you?',
      placeholder: 'Type your message...',
      reply:
        'Hi! We have several options available. I can help you find an experience that works for you.',
    },
  };

  const currentLanguage = languageData[language];

  async function sendMessage() {
    if (!message.trim()) return;

    const textToAnalyze = message.trim();
    const newUserMessage = {
      sender: 'tourist',
      text: textToAnalyze,
    };

    setMessages((currentMessages) => [...currentMessages, newUserMessage]);
    setMessage('');
    setError('');
    setIsSending(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToAnalyze }),
      });

      if (!response.ok) {
        throw new Error('Could not analyze this message.');
      }

      const analysis = await response.json();
      const aiMessage = {
        sender: 'ai',
        text:
          analysis.status === 'needs_person'
            ? 'Not sure - ask a person to review this message.'
            : analysis.draft?.touristText || currentLanguage.reply,
        analysis,
      };

      setMessages((currentMessages) => [...currentMessages, aiMessage]);
    } catch (sendError) {
      setError(sendError.message);
      setMessages((currentMessages) => [
        ...currentMessages,
        {
          sender: 'ai',
          text: 'I could not reach the backend. Please try again when the connection is back.',
        },
      ]);
    } finally {
      setIsSending(false);
    }
  }

  async function submitFeedback() {
    if (!rating || !feedback.trim()) return;

    setError('');

    try {
      const response = await fetch(`${API_BASE_URL}/api/reviews/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviews: [feedback] }),
      });

      if (!response.ok) {
        throw new Error('Could not analyze feedback.');
      }

      setFeedbackInsight(await response.json());
      setSubmitted(true);
    } catch (feedbackError) {
      setError(feedbackError.message);
    }
  }

  return (
    <div style={styles.page}>
      {/* Header */}
      <header style={styles.header}>
        <div style={styles.logoArea}>
          <div style={styles.logo}>N</div>
          <div>
            <div style={styles.logoText}>NOOR</div>
            <div style={styles.tagline}>Local experiences, made easy.</div>
          </div>
        </div>

        <div style={styles.status}>
          <span style={styles.statusDot}></span>
          AI Assistant
        </div>
      </header>

      <main style={styles.container}>
        {/* Hero */}
        <section style={styles.hero}>
          <div style={styles.eyebrow}>WELCOME TO YOUR EXPERIENCE</div>
          <h1 style={styles.title}>
            Discover more.
            <br />
            <span style={styles.gradientText}>Speak your language.</span>
          </h1>
          <p style={styles.subtitle}>
            Chat with your local host in your preferred language.
            Noor helps make every interaction simple.
          </p>
        </section>

        {/* Language selector */}
        <section style={styles.languageCard}>
          <div>
            <div style={styles.smallLabel}>YOUR LANGUAGE</div>
            <div style={styles.languageDescription}>
              Choose the language you'd like to use.
            </div>
          </div>

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            style={styles.select}
          >
            <option value="English">🇨🇦 English</option>
            <option value="French">🇫🇷 Français</option>
            <option value="Spanish">🇪🇸 Español</option>
            <option value="German">🇩🇪 Deutsch</option>
          </select>
        </section>

        {/* Chat */}
        <section style={styles.chatCard}>
          <div style={styles.chatHeader}>
            <div style={styles.hostAvatar}>N</div>

            <div>
              <div style={styles.hostName}>Noor</div>
              <div style={styles.online}>
                <span style={styles.onlineDot}></span>
                Local host assistant
              </div>
            </div>
          </div>

          <div style={styles.chatBody}>
            {/* Greeting */}
            <div style={styles.aiMessage}>
              <div style={styles.aiAvatar}>N</div>
              <div style={styles.bubble}>
                {currentLanguage.greeting}
              </div>
            </div>

            {/* Conversation */}
            {messages.map((msg, index) => (
              <div
                key={index}
                style={
                  msg.sender === 'tourist'
                    ? styles.userMessage
                    : styles.aiMessage
                }
              >
                {msg.sender === 'ai' && (
                  <div style={styles.aiAvatar}>N</div>
                )}

                <div
                  style={
                    msg.sender === 'tourist'
                      ? styles.userBubble
                      : styles.bubble
                  }
                >
                  {msg.text}
                  {msg.analysis && (
                    <div style={styles.analysisCard}>
                      <div style={styles.analysisLine}>
                        <strong>For Noor:</strong> {msg.analysis.summaryForNoor}
                      </div>
                      <div style={styles.analysisLine}>
                        <strong>Intent:</strong> {msg.analysis.intent}
                      </div>
                      <div style={styles.analysisLine}>
                        <strong>Group:</strong>{' '}
                        {msg.analysis.slots.groupSize.value || 'unknown'} ·{' '}
                        <strong>Date:</strong>{' '}
                        {msg.analysis.slots.date.value ||
                          msg.analysis.slots.date.raw ||
                          'unknown'}
                      </div>
                      {msg.analysis.uncertainFields.length > 0 && (
                        <div style={styles.warningText}>
                          Check: {msg.analysis.uncertainFields.join(', ')}
                        </div>
                      )}
                      {msg.analysis.draft?.noorText && (
                        <div style={styles.analysisLine}>
                          <strong>Noor sees:</strong> {msg.analysis.draft.noorText}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div style={styles.aiMessage}>
                <div style={styles.aiAvatar}>N</div>
                <div style={styles.bubble}>Analyzing the message...</div>
              </div>
            )}

            {messages.length === 0 && (
              <div style={styles.exampleBox}>
                <div style={styles.exampleTitle}>Try asking:</div>
                <button
                  style={styles.exampleButton}
                  onClick={() =>
                    setMessage(
                      language === 'French'
                        ? 'Avez-vous des options végétariennes ?'
                        : language === 'Spanish'
                        ? '¿Tienen opciones vegetarianas?'
                        : language === 'German'
                        ? 'Haben Sie vegetarische Optionen?'
                        : 'Do you have vegetarian options?'
                    )
                  }
                >
                  🍽️ Ask about food options
                </button>

                <button
                  style={styles.exampleButton}
                  onClick={() =>
                    setMessage(
                      language === 'French'
                        ? 'Quelles activités recommandez-vous ?'
                        : language === 'Spanish'
                        ? '¿Qué actividades recomienda?'
                        : language === 'German'
                        ? 'Welche Aktivitäten empfehlen Sie?'
                        : 'Hi Noor, can we book a coffee farm tour tomorrow for 3 people?'
                    )
                  }
                >
                  🗺️ Ask about booking
                </button>
              </div>
            )}
          </div>

          {/* Message input */}
          <div style={styles.inputArea}>
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') sendMessage();
              }}
              placeholder={currentLanguage.placeholder}
              style={styles.input}
            />

            <button onClick={sendMessage} style={styles.sendButton}>
              {isSending ? 'Sending...' : 'Send'} <span>→</span>
            </button>
          </div>

          {error && <div style={styles.errorText}>{error}</div>}

          <div style={styles.aiNotice}>
            Noor uses fixed safe replies and asks for help when unsure.
          </div>
        </section>

        {/* Feedback */}
        <section style={styles.feedbackSection}>
          {!showFeedback ? (
            <div style={styles.feedbackPrompt}>
              <div>
                <div style={styles.smallLabel}>AFTER YOUR VISIT</div>
                <h2 style={styles.feedbackTitle}>
                  How was your experience?
                </h2>
                <p style={styles.feedbackText}>
                  Your feedback helps Noor understand what guests love
                  and what experiences to offer next.
                </p>
              </div>

              <button
                style={styles.feedbackButton}
                onClick={() => setShowFeedback(true)}
              >
                Leave feedback →
              </button>
            </div>
          ) : submitted ? (
            <div style={styles.thankYou}>
              <div style={styles.checkCircle}>✓</div>
              <h2>Thank you for your feedback!</h2>
              <p>
                Noor will use your feedback to help improve future
                guest experiences.
              </p>
              {feedbackInsight && (
                <div style={styles.feedbackInsight}>
                  <div>
                    <strong>Top themes:</strong>{' '}
                    {feedbackInsight.topThemes.join(', ') || 'none found'}
                  </div>
                  <div>
                    <strong>Recommended action:</strong>{' '}
                    {feedbackInsight.recommendedAction}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>
              <div style={styles.smallLabel}>YOUR EXPERIENCE</div>
              <h2 style={styles.feedbackTitle}>
                Tell us what you loved.
              </h2>

              <div style={styles.stars}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    onClick={() => setRating(star)}
                    style={{
                      ...styles.starButton,
                      opacity: star <= rating ? 1 : 0.3,
                    }}
                  >
                    ★
                  </button>
                ))}
              </div>

              <textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="What did you enjoy? What could make your next visit even better?"
                style={styles.textarea}
              />

              <button
                style={styles.feedbackButton}
                onClick={submitFeedback}
              >
                Submit feedback →
              </button>
            </div>
          )}
        </section>
      </main>

      <footer style={styles.footer}>
        <span>NOOR</span>
        <span>Making travel more human.</span>
      </footer>
    </div>
  );
}

const styles = {
  page: {
    minHeight: '100vh',
    background:
      'linear-gradient(135deg, #f7f9f7 0%, #eef5f0 50%, #f9f7f2 100%)',
    color: '#18231c',
    fontFamily:
      'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },

  header: {
    height: '76px',
    padding: '0 7%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    background: 'rgba(255,255,255,0.8)',
    borderBottom: '1px solid rgba(24,35,28,0.08)',
    backdropFilter: 'blur(12px)',
  },

  logoArea: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },

  logo: {
    width: '38px',
    height: '38px',
    borderRadius: '12px',
    background: '#173d2a',
    color: 'white',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: '800',
    fontSize: '18px',
  },

  logoText: {
    fontWeight: '800',
    letterSpacing: '3px',
    fontSize: '15px',
  },

  tagline: {
    fontSize: '10px',
    color: '#738078',
    marginTop: '2px',
  },

  status: {
    fontSize: '13px',
    color: '#4c5c51',
    display: 'flex',
    alignItems: 'center',
    gap: '7px',
  },

  statusDot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    background: '#48a868',
  },

  container: {
    width: 'min(900px, 90%)',
    margin: '0 auto',
    padding: '70px 0',
  },

  hero: {
    textAlign: 'center',
    marginBottom: '42px',
  },

  eyebrow: {
    fontSize: '11px',
    fontWeight: '800',
    letterSpacing: '2px',
    color: '#4f8062',
    marginBottom: '15px',
  },

  title: {
    fontSize: 'clamp(42px, 7vw, 70px)',
    lineHeight: '1.02',
    letterSpacing: '-3px',
    margin: '0',
    fontWeight: '850',
  },

  gradientText: {
    color: '#2f7650',
  },

  subtitle: {
    maxWidth: '600px',
    margin: '22px auto 0',
    color: '#647168',
    fontSize: '17px',
    lineHeight: '1.7',
  },

  languageCard: {
    background: 'rgba(255,255,255,0.9)',
    border: '1px solid rgba(24,35,28,0.08)',
    borderRadius: '20px',
    padding: '20px 24px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '20px',
    marginBottom: '18px',
    boxShadow: '0 10px 35px rgba(30,50,38,0.06)',
  },

  smallLabel: {
    fontSize: '10px',
    fontWeight: '800',
    letterSpacing: '1.5px',
    color: '#64806d',
    marginBottom: '5px',
  },

  languageDescription: {
    fontSize: '13px',
    color: '#69756d',
  },

  select: {
    border: '1px solid #dce5df',
    borderRadius: '12px',
    padding: '12px 15px',
    background: 'white',
    fontSize: '14px',
    color: '#26372d',
    cursor: 'pointer',
  },

  chatCard: {
    background: 'white',
    borderRadius: '25px',
    border: '1px solid rgba(24,35,28,0.08)',
    boxShadow: '0 20px 60px rgba(30,50,38,0.09)',
    overflow: 'hidden',
  },

  chatHeader: {
    padding: '20px 24px',
    display: 'flex',
    alignItems: 'center',
    gap: '13px',
    borderBottom: '1px solid #edf1ee',
  },

  hostAvatar: {
    width: '42px',
    height: '42px',
    borderRadius: '14px',
    background: '#173d2a',
    color: 'white',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: '800',
  },

  hostName: {
    fontWeight: '750',
    fontSize: '15px',
  },

  online: {
    fontSize: '11px',
    color: '#758178',
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
    marginTop: '3px',
  },

  onlineDot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    background: '#49a96a',
  },

  chatBody: {
    minHeight: '350px',
    padding: '25px',
    background: '#fbfcfb',
  },

  aiMessage: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
    marginBottom: '18px',
  },

  aiAvatar: {
    minWidth: '30px',
    height: '30px',
    borderRadius: '10px',
    background: '#dcebe1',
    color: '#28573c',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '11px',
    fontWeight: '800',
  },

  bubble: {
    background: '#edf4ef',
    padding: '13px 16px',
    borderRadius: '5px 16px 16px 16px',
    maxWidth: '75%',
    fontSize: '14px',
    lineHeight: '1.55',
  },

  userMessage: {
    display: 'flex',
    justifyContent: 'flex-end',
    marginBottom: '18px',
  },

  userBubble: {
    background: '#173d2a',
    color: 'white',
    padding: '13px 16px',
    borderRadius: '16px 5px 16px 16px',
    maxWidth: '75%',
    fontSize: '14px',
    lineHeight: '1.55',
  },

  exampleBox: {
    padding: '18px',
    border: '1px dashed #cddbd1',
    borderRadius: '16px',
    marginTop: '30px',
  },

  exampleTitle: {
    fontSize: '11px',
    fontWeight: '800',
    color: '#708078',
    marginBottom: '10px',
    textTransform: 'uppercase',
    letterSpacing: '1px',
  },

  exampleButton: {
    border: '1px solid #dce6df',
    background: 'white',
    padding: '9px 12px',
    borderRadius: '10px',
    marginRight: '8px',
    marginBottom: '8px',
    cursor: 'pointer',
    fontSize: '12px',
    color: '#415248',
  },

  inputArea: {
    display: 'flex',
    gap: '10px',
    padding: '18px',
    borderTop: '1px solid #edf1ee',
  },

  input: {
    flex: 1,
    border: '1px solid #dce4de',
    borderRadius: '13px',
    padding: '14px',
    fontSize: '14px',
    outline: 'none',
  },

  sendButton: {
    border: 'none',
    background: '#173d2a',
    color: 'white',
    padding: '0 20px',
    borderRadius: '13px',
    fontWeight: '700',
    cursor: 'pointer',
  },

  aiNotice: {
    textAlign: 'center',
    padding: '0 0 16px',
    color: '#89938c',
    fontSize: '10px',
  },

  analysisCard: {
    marginTop: '12px',
    padding: '12px',
    borderRadius: '10px',
    background: 'rgba(255,255,255,0.65)',
    border: '1px solid rgba(23,61,42,0.14)',
    color: '#26372d',
  },

  analysisLine: {
    fontSize: '12px',
    lineHeight: '1.5',
    marginBottom: '6px',
  },

  warningText: {
    fontSize: '12px',
    lineHeight: '1.5',
    marginBottom: '6px',
    color: '#8a5a00',
    fontWeight: '700',
  },

  errorText: {
    color: '#9f1d1d',
    fontSize: '12px',
    padding: '0 20px 12px',
    textAlign: 'center',
  },

  feedbackSection: {
    marginTop: '35px',
    background: '#173d2a',
    color: 'white',
    borderRadius: '25px',
    padding: '32px',
    boxShadow: '0 20px 50px rgba(23,61,42,0.15)',
  },

  feedbackPrompt: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '30px',
  },

  feedbackTitle: {
    fontSize: '25px',
    margin: '5px 0 8px',
  },

  feedbackText: {
    color: '#c4d3ca',
    fontSize: '13px',
    lineHeight: '1.6',
    maxWidth: '540px',
    margin: 0,
  },

  feedbackButton: {
    background: 'white',
    color: '#173d2a',
    border: 'none',
    borderRadius: '12px',
    padding: '13px 18px',
    fontWeight: '750',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },

  stars: {
    display: 'flex',
    gap: '5px',
    margin: '20px 0',
  },

  starButton: {
    border: 'none',
    background: 'transparent',
    color: '#f5c451',
    fontSize: '32px',
    cursor: 'pointer',
    padding: '0',
  },

  textarea: {
    width: '100%',
    minHeight: '110px',
    boxSizing: 'border-box',
    resize: 'vertical',
    borderRadius: '13px',
    border: 'none',
    padding: '14px',
    fontFamily: 'inherit',
    fontSize: '13px',
    marginBottom: '15px',
    outline: 'none',
  },

  thankYou: {
    textAlign: 'center',
    padding: '15px',
  },

  feedbackInsight: {
    margin: '20px auto 0',
    maxWidth: '620px',
    padding: '16px',
    borderRadius: '14px',
    background: 'rgba(255,255,255,0.1)',
    lineHeight: '1.6',
    textAlign: 'left',
  },

  checkCircle: {
    width: '50px',
    height: '50px',
    borderRadius: '50%',
    background: '#5b9872',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    margin: '0 auto 15px',
    fontSize: '22px',
    fontWeight: '800',
  },

  footer: {
    width: 'min(900px, 90%)',
    margin: '0 auto',
    padding: '0 0 35px',
    display: 'flex',
    justifyContent: 'space-between',
    color: '#849087',
    fontSize: '11px',
  },
};
