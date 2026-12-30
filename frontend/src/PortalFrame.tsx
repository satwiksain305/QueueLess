import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";

export function PortalFrame({
  children,
  title,
  back = "/",
}: {
  children: React.ReactNode;
  title: string;
  back?: string;
}) {
  return (
    <main id="main-content" className="portal-page" tabIndex={-1}>
      <div className="portal-wrap">
        <Link className="portal-back" to={back}>
          <ArrowLeft size={16} /> queueless.
        </Link>
        <p className="eyebrow">{title}</p>
        {children}
      </div>
    </main>
  );
}
