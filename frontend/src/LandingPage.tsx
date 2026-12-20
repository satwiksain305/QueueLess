import {
  Activity,
  ArrowDown,
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bell,
  CalendarClock,
  CarFront,
  Check,
  Clock3,
  Coffee,
  HeartPulse,
  Monitor,
  Plus,
  QrCode,
  Scissors,
  Smartphone,
  Ticket,
  UsersRound,
} from "lucide-react";
import { QueueDemo } from "./demo/QueueDemo";
import { ActionLink, Card } from "./ui";

const onboarding = [
  {
    Icon: QrCode,
    title: "Share your queue",
    body: "Put a QR code at your entrance or send a link before customers arrive.",
  },
  {
    Icon: Ticket,
    title: "Let people join",
    body: "They open the queue in their browser and get a token with an idea of when to come back.",
  },
  {
    Icon: Bell,
    title: "Call the next turn",
    body: "Your team keeps the line moving. Customers see their turn on their phone or on QueueCast.",
  },
];

const industries = [
  {
    Icon: Coffee,
    title: "Cafés & restaurants",
    body: "Let guests step out while they wait for a table.",
  },
  {
    Icon: HeartPulse,
    title: "Clinics & wellness",
    body: "Give visitors a clearer idea of when to approach reception.",
  },
  {
    Icon: Scissors,
    title: "Salons & studios",
    body: "Manage walk-ins while your team focuses on the person in the chair.",
  },
  {
    Icon: CarFront,
    title: "Service centres",
    body: "Call the next token without crowding the counter.",
  },
];

const questions = [
  {
    question: "Do customers need an app or account?",
    answer:
      "No. They can scan a QR code or open the queue link in their browser and join without registering.",
  },
  {
    question: "How does Smart Arrival work?",
    answer:
      "It uses queue movement and an early-arrival buffer to suggest when to head over. The recommendation can change as the line moves.",
  },
  {
    question: "What happens if someone is running late?",
    answer:
      "They can ask for a FlexTurn when the business enables it. If the business approves, the ticket moves to the back of the current queue and keeps its original number.",
  },
  {
    question: "Can customers follow the queue on a shared screen?",
    answer:
      "Yes. QueueCast is a full-screen browser display for the current token. It’s designed for a TV or monitor near the counter.",
  },
  {
    question: "Will the demo affect a real queue?",
    answer:
      "The simulation runs in the current page. Refreshing or resetting it restores the sample queue.",
  },
];

function Features() {
  return (
    <section
      className="container section-block"
      id="features"
      aria-labelledby="features-title"
      tabIndex={-1}
    >
      <div className="section-heading">
        <p className="eyebrow">The product</p>
        <h2 id="features-title">A better way to wait.</h2>
        <p>Give people their time back. Keep every turn in order.</p>
      </div>
      <div className="feature-grid">
        <Card className="feature feature--arrival">
          <div className="feature-copy">
            <span className="feature-icon">
              <CalendarClock aria-hidden="true" />
            </span>
            <h3>Smart Arrival</h3>
            <p>A suggested arrival window that adjusts as the queue moves.</p>
          </div>
          <div className="feature-arrival-graphic" aria-hidden="true">
            <Clock3 size={18} />
            <div>
              <span>Suggested arrival</span>
              <strong>12:10 – 12:15</strong>
            </div>
            <div className="arrival-track">
              <i />
              <i />
              <i />
            </div>
          </div>
        </Card>
        <Card className="feature feature--install">
          <div className="feature-copy">
            <span className="feature-icon">
              <QrCode aria-hidden="true" />
            </span>
            <h3>Zero Install</h3>
            <p>Scan or tap a link and join in the browser. No account needed.</p>
          </div>
          <div className="scan-graphic" aria-hidden="true">
            <QrCode size={48} strokeWidth={1.55} />
            <ArrowRight size={20} />
            <Smartphone size={39} strokeWidth={1.55} />
          </div>
        </Card>
        <Card className="feature feature--pulse">
          <div className="feature-copy">
            <span className="feature-icon">
              <Activity aria-hidden="true" />
            </span>
            <h3>Queue Pulse</h3>
            <p>See the line moving and know when it’s taking longer.</p>
          </div>
          <div className="pulse-graphic" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        </Card>
        <Card className="feature feature--flex">
          <div className="feature-copy">
            <span className="feature-icon">
              <ArrowDownUp aria-hidden="true" />
            </span>
            <h3>FlexTurn</h3>
            <p>Running late? Ask to move back with the business’s approval.</p>
          </div>
          <div className="flex-graphic" aria-hidden="true">
            <span>B-024</span>
            <ArrowRight size={17} />
            <span>Back of queue</span>
          </div>
        </Card>
        <Card className="feature feature--cast">
          <div className="feature-copy">
            <span className="feature-icon">
              <Monitor aria-hidden="true" />
            </span>
            <h3>QueueCast</h3>
            <p>Put the current token on a shared screen near the counter.</p>
          </div>
          <div className="cast-graphic" aria-hidden="true">
            <span>Now serving</span>
            <strong>B-021</strong>
          </div>
        </Card>
      </div>
    </section>
  );
}

export function LandingPage() {
  return (
    <main id="main-content" tabIndex={-1}>
      <section className="container hero" aria-labelledby="landing-title">
        <div className="hero-copy">
          <p className="hero-kicker">
            <Clock3 size={16} aria-hidden="true" /> Virtual queues for busy places
          </p>
          <h1 id="landing-title">
            Less waiting.
            <br />
            <span>More living.</span>
          </h1>
          <p className="hero-intro">
            Let customers join from their phone, go about their day, and come back when it’s their
            turn.
          </p>
          <div className="hero-actions">
            <ActionLink to="/demo">
              Try the interactive demo <ArrowUpRight size={19} aria-hidden="true" />
            </ActionLink>
            <ActionLink variant="plain" to="/#how-it-works">
              How it works <ArrowDown size={17} aria-hidden="true" />
            </ActionLink>
          </div>
          <p className="hero-note">No app to install. No customer account to create.</p>
        </div>
        <QueueDemo />
      </section>

      <Features />

      <section className="comparison-section" aria-labelledby="comparison-title">
        <div className="container comparison-layout">
          <div className="section-heading">
            <p className="eyebrow">The difference</p>
            <h2 id="comparison-title">
              Keep your place.
              <br />
              Get on with your day.
            </h2>
          </div>
          <Card className="comparison-card">
            <UsersRound size={24} aria-hidden="true" />
            <h3>Physical queue</h3>
            <ul>
              <li>Stand in line to hold your place.</li>
              <li>Ask someone how long it might take.</li>
              <li>Stay close enough to hear your turn.</li>
            </ul>
          </Card>
          <Card className="comparison-card comparison-card--virtual">
            <Smartphone size={24} aria-hidden="true" />
            <h3>Virtual queue</h3>
            <ul>
              <li>
                <Check size={17} aria-hidden="true" /> Keep your place with a browser ticket.
              </li>
              <li>
                <Check size={17} aria-hidden="true" /> See your position and arrival guidance.
              </li>
              <li>
                <Check size={17} aria-hidden="true" /> Check when your turn is called.
              </li>
            </ul>
          </Card>
        </div>
      </section>

      <section
        className="container section-block"
        id="how-it-works"
        aria-labelledby="onboarding-title"
        tabIndex={-1}
      >
        <div className="section-heading">
          <p className="eyebrow">How it works</p>
          <h2 id="onboarding-title">From scan to service.</h2>
        </div>
        <ol className="steps-grid">
          {onboarding.map(({ Icon, title, body }, index) => (
            <li key={title}>
              <div className="step-top">
                <span>0{index + 1}</span>
                <Icon size={28} aria-hidden="true" />
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        className="container section-block use-section"
        id="use-cases"
        aria-labelledby="use-title"
        tabIndex={-1}
      >
        <div className="section-heading">
          <p className="eyebrow">Use cases</p>
          <h2 id="use-title">For anywhere people line up.</h2>
        </div>
        <div className="industry-grid">
          {industries.map(({ Icon, title, body }) => (
            <Card className="industry-card" key={title}>
              <Icon size={25} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{body}</p>
            </Card>
          ))}
        </div>
      </section>

      <section
        className="container section-block faq-layout"
        id="faq"
        aria-labelledby="faq-title"
        tabIndex={-1}
      >
        <div className="section-heading">
          <p className="eyebrow">FAQ</p>
          <h2 id="faq-title">Good to know.</h2>
        </div>
        <div className="faq-list">
          {questions.map(({ question, answer }) => (
            <details key={question}>
              <summary>
                {question}
                <Plus size={19} aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="container cta-wrap" aria-labelledby="cta-title">
        <div className="final-cta">
          <div>
            <BadgeCheck size={26} aria-hidden="true" />
            <h2 id="cta-title">See what waiting could look like.</h2>
          </div>
          <ActionLink to="/demo">
            Try the demo <ArrowUpRight size={19} aria-hidden="true" />
          </ActionLink>
        </div>
      </section>
    </main>
  );
}
