import { ArrowLeft } from "lucide-react";
import { QueueDemo } from "./demo/QueueDemo";
import { ActionLink } from "./ui";

export function DemoPage() {
  return (
    <main id="main-content" className="container hero standalone-demo" tabIndex={-1}>
      <div className="hero-copy">
        <p className="eyebrow">Interactive demo</p>
        <h1>
          Try a queue.
          <br />
          <span>Take a turn.</span>
        </h1>
        <p className="hero-intro">
          Join as a customer, then advance the line. Switch to Business to see who’s waiting and
          who’s at the counter.
        </p>
        <ActionLink to="/" variant="plain">
          <ArrowLeft size={17} aria-hidden="true" /> Back to QueueLess
        </ActionLink>
        <p className="hero-note">
          This sample queue runs in your browser and starts fresh on reload.
        </p>
      </div>
      <QueueDemo />
    </main>
  );
}
