import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import { DemoPage } from "./DemoPage";
import { LandingPage } from "./LandingPage";
import { SiteLayout } from "./SiteLayout";
import { SessionProvider } from "./auth/SessionContext";
import { ActionLink } from "./ui";
import "./styles.css";

const DevelopmentPage = lazy(() =>
  import("./DevelopmentPage").then((module) => ({ default: module.DevelopmentPage })),
);
const RequireOwner = lazy(() =>
  import("./auth/RequireOwner").then((module) => ({ default: module.RequireOwner })),
);

const AuthPage = lazy(() =>
  import("./PortalPages").then((module) => ({ default: module.AuthPage })),
);
const CustomerJoinPage = lazy(() =>
  import("./LiveQueue").then((module) => ({ default: module.CustomerJoinPage })),
);
const CustomerTicketPage = lazy(() =>
  import("./SamplePages").then((module) => ({ default: module.CustomerTicketPage })),
);
const LegalPage = lazy(() =>
  import("./PortalPages").then((module) => ({ default: module.LegalPage })),
);
const OnboardingPage = lazy(() =>
  import("./PortalPages").then((module) => ({ default: module.OnboardingPage })),
);
const PortalShell = lazy(() =>
  import("./PortalPages").then((module) => ({ default: module.PortalShell })),
);
const QueueCastPage = lazy(() =>
  import("./LiveQueue").then((module) => ({ default: module.QueueCastPage })),
);
const SettingsPage = lazy(() =>
  import("./PortalPages").then((module) => ({ default: module.SettingsPage })),
);
const AnalyticsPage = lazy(() =>
  import("./OwnerQueues").then((module) => ({ default: module.AnalyticsPage })),
);
const QueueConfigPage = lazy(() =>
  import("./OwnerQueues").then((module) => ({ default: module.QueueConfigPage })),
);
const QueueCreatePage = lazy(() =>
  import("./OwnerQueues").then((module) => ({ default: module.QueueCreatePage })),
);
const QueueListPage = lazy(() =>
  import("./OwnerQueues").then((module) => ({ default: module.QueueListPage })),
);
const QueueManagePage = lazy(() =>
  import("./OwnerQueues").then((module) => ({ default: module.QueueManagePage })),
);
const LiveTicket = lazy(() =>
  import("./LiveQueue").then((module) => ({ default: module.LiveTicket })),
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <Suspense
          fallback={
            <p role="status" className="container">
              Loading page...
            </p>
          }
        >
          <Routes>
            <Route element={<SiteLayout />}>
              <Route index element={<LandingPage />} />
              <Route path="demo" element={<DemoPage />} />
              <Route path="login" element={<AuthPage />} />
              <Route path="register" element={<AuthPage register />} />
              <Route path="privacy" element={<LegalPage kind="privacy" />} />
              <Route path="terms" element={<LegalPage kind="terms" />} />
              <Route element={<RequireOwner />}>
                <Route path="app/onboarding" element={<OnboardingPage />} />
                <Route path="app" element={<PortalShell />}>
                  <Route index element={<QueueListPage overview />} />
                  <Route path="queues" element={<QueueListPage />} />
                  <Route path="queues/new" element={<QueueCreatePage />} />
                  <Route path="queues/:queueId/settings" element={<QueueConfigPage />} />
                  <Route path="queues/:queueId" element={<QueueManagePage />} />
                  <Route path="analytics" element={<AnalyticsPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>
              </Route>
              <Route
                path="*"
                element={
                  <main id="main-content" className="container section-block" tabIndex={-1}>
                    <h1>Page not found</h1>
                    <ActionLink to="/">Back to QueueLess</ActionLink>
                  </main>
                }
              />
            </Route>
            <Route path="/dev/status" element={<DevelopmentPage />} />
            <Route path="/ticket/:ticketId" element={<LiveTicket />} />
            <Route path="/q/:joinCode" element={<CustomerJoinPage />} />
            <Route path="/t/:queueId/:ticketId" element={<CustomerTicketPage />} />
            <Route path="/cast/:castCode" element={<QueueCastPage />} />
          </Routes>
        </Suspense>
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
