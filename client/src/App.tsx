import { Navigate, Route, Routes } from "react-router-dom";
import { RefreshProvider } from "@/lib/router";
import { CommandLayout, OfficerLayout, OrganiserLayout } from "@/components/layouts";
import { HomeRedirect, RequireCapability, RequireOfficer, RequireSession } from "@/components/guards";

// ---- Public / citizen surfaces --------------------------------------------
import HomePage from "@/pages/public/home";
import LoginPage from "@/pages/public/login";
import DeniedPage from "@/pages/public/denied";
import HostPage from "@/pages/public/host";
import PublicPandalPage from "@/pages/public/pandal";
import ReportPage from "@/pages/public/report";
import ReportStartPage from "@/pages/public/report-start";
import HelpPage from "@/pages/public/help";
import ImmersionPassPage from "@/pages/public/immersion-pass";
import FeedbackPage from "@/pages/public/feedback";
import TrackLookupPage from "@/pages/public/track-lookup";
import TrackPage from "@/pages/public/track";

// ---- Command centre --------------------------------------------------------
import DashboardPage from "@/pages/command/dashboard";
import MapPage from "@/pages/command/map";
import PandalsPage from "@/pages/command/pandals";
import Pandal360Page from "@/pages/command/pandal-detail";
import ApplicationReviewPage from "@/pages/command/application-review";
import ApprovalsPage from "@/pages/command/approvals";
import ComplaintsPage from "@/pages/command/complaints";
import ComplaintDetailPage from "@/pages/command/complaint-detail";
import InspectionsPage from "@/pages/command/inspections";
import InspectionDetailPage from "@/pages/command/inspection-detail";
import RiskPage from "@/pages/command/risk";
import TrafficPage from "@/pages/command/traffic";
import ImmersionPage from "@/pages/command/immersion";
import ImmersionDetailPage from "@/pages/command/immersion-detail";
import AnalyticsPage from "@/pages/command/analytics";
import AuditLogPage from "@/pages/command/audit-logs";
import UsersPage from "@/pages/command/users";

// ---- Field app -------------------------------------------------------------
import OfficerHomePage from "@/pages/officer/home";
import NearbyPage from "@/pages/officer/nearby";
import OfficerComplaintsPage from "@/pages/officer/complaints";
import FieldComplaintPage from "@/pages/officer/complaint-detail";
import FieldInspectionsPage from "@/pages/officer/inspections";
import NewInspectionPage from "@/pages/officer/inspection-new";

// ---- Organiser portal ------------------------------------------------------
import OrganiserHomePage from "@/pages/organiser/home";
import OrganiserApplicationPage from "@/pages/organiser/application";
import OrganiserImmersionPage from "@/pages/organiser/immersion";

/**
 * The whole console, as routes.
 *
 * Three shells sit behind guards — command centre, field app and organiser
 * portal — and everything above them is the citizen surface, reachable with no
 * session at all. `RefreshProvider` keys the tree so `router.refresh()` from an
 * action button remounts the current screen and its data reloads.
 */
export function App() {
  return (
    <RefreshProvider>
      {(nonce) => (
        <Routes key={nonce}>
          {/* ---------------- Citizen surfaces ---------------- */}
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/denied" element={<DeniedPage />} />
          <Route path="/host" element={<HostPage />} />
          <Route path="/pandal/:id" element={<PublicPandalPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/immersion/pass/:passCode" element={<ImmersionPassPage />} />
          <Route path="/report" element={<ReportStartPage />} />
          <Route path="/report/:pandalId" element={<ReportPage />} />
          <Route path="/feedback/:pandalId" element={<FeedbackPage />} />
          <Route path="/track" element={<TrackLookupPage />} />
          <Route path="/track/:complaintId" element={<TrackPage />} />

          {/* ---------------- Command centre ---------------- */}
          <Route
            element={
              <RequireOfficer>
                <CommandLayout />
              </RequireOfficer>
            }
          >
            <Route
              path="/dashboard"
              element={
                <RequireCapability capability="VIEW_COMMAND_CENTRE">
                  <DashboardPage />
                </RequireCapability>
              }
            />
            <Route
              path="/map"
              element={
                <RequireCapability capability="VIEW_ALL_PANDALS">
                  <MapPage />
                </RequireCapability>
              }
            />
            <Route
              path="/pandals"
              element={
                <RequireCapability capability="VIEW_ALL_PANDALS">
                  <PandalsPage />
                </RequireCapability>
              }
            />
            <Route
              path="/pandals/applications/:id"
              element={
                <RequireCapability capability="REVIEW_APPLICATION">
                  <ApplicationReviewPage />
                </RequireCapability>
              }
            />
            <Route
              path="/pandals/:id"
              element={
                <RequireCapability capability="VIEW_ALL_PANDALS">
                  <Pandal360Page />
                </RequireCapability>
              }
            />
            <Route
              path="/approvals"
              element={
                <RequireCapability capability="REVIEW_APPLICATION">
                  <ApprovalsPage />
                </RequireCapability>
              }
            />
            <Route
              path="/complaints"
              element={
                <RequireCapability capability="VIEW_COMPLAINTS">
                  <ComplaintsPage />
                </RequireCapability>
              }
            />
            <Route
              path="/complaints/:id"
              element={
                <RequireCapability capability="VIEW_COMPLAINTS">
                  <ComplaintDetailPage />
                </RequireCapability>
              }
            />
            <Route
              path="/inspections"
              element={
                <RequireCapability capability="VIEW_INSPECTIONS">
                  <InspectionsPage />
                </RequireCapability>
              }
            />
            {/* The console hands inspection work to the field surface, which owns it. */}
            <Route path="/inspections/new" element={<Navigate to="/officer/nearby" replace />} />
            <Route
              path="/inspections/:id"
              element={
                <RequireCapability capability="VIEW_INSPECTIONS">
                  <InspectionDetailPage />
                </RequireCapability>
              }
            />
            <Route
              path="/risk"
              element={
                <RequireCapability capability="VIEW_ALL_PANDALS">
                  <RiskPage />
                </RequireCapability>
              }
            />
            <Route
              path="/traffic"
              element={
                <RequireCapability capability="VIEW_TRAFFIC">
                  <TrafficPage />
                </RequireCapability>
              }
            />
            <Route
              path="/immersion"
              element={
                <RequireCapability capability="MANAGE_IMMERSION">
                  <ImmersionPage />
                </RequireCapability>
              }
            />
            <Route
              path="/immersion/:id"
              element={
                <RequireCapability capability="MANAGE_IMMERSION">
                  <ImmersionDetailPage />
                </RequireCapability>
              }
            />
            <Route
              path="/analytics"
              element={
                <RequireCapability capability="VIEW_ANALYTICS">
                  <AnalyticsPage />
                </RequireCapability>
              }
            />
            <Route
              path="/audit-logs"
              element={
                <RequireCapability capability="VIEW_AUDIT_LOG">
                  <AuditLogPage />
                </RequireCapability>
              }
            />
            <Route
              path="/users"
              element={
                <RequireCapability capability="MANAGE_USERS">
                  <UsersPage />
                </RequireCapability>
              }
            />
          </Route>

          {/* ---------------- Field app ---------------- */}
          <Route
            path="/officer"
            element={
              <RequireCapability capability="USE_FIELD_APP">
                <OfficerLayout />
              </RequireCapability>
            }
          >
            <Route index element={<OfficerHomePage />} />
            <Route path="nearby" element={<NearbyPage />} />
            <Route path="complaints" element={<OfficerComplaintsPage />} />
            <Route path="complaints/:id" element={<FieldComplaintPage />} />
            <Route path="inspections" element={<FieldInspectionsPage />} />
            <Route path="inspections/new" element={<NewInspectionPage />} />
          </Route>

          {/* ---------------- Organiser portal ---------------- */}
          <Route
            path="/organiser"
            element={
              <RequireCapability capability="USE_ORGANISER_PORTAL">
                <OrganiserLayout />
              </RequireCapability>
            }
          >
            <Route index element={<OrganiserHomePage />} />
            {/* The home screen already carries the pandal list, QR codes and status. */}
            <Route path="pandals" element={<Navigate to="/organiser" replace />} />
            <Route path="application" element={<OrganiserApplicationPage />} />
            <Route path="immersion" element={<OrganiserImmersionPage />} />
          </Route>

          {/* A signed-in user landing anywhere unknown goes to their own home. */}
          <Route
            path="*"
            element={
              <RequireSession>
                <HomeRedirect />
              </RequireSession>
            }
          />
        </Routes>
      )}
    </RefreshProvider>
  );
}
