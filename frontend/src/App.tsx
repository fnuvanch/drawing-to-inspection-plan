import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { Skeleton } from "./components/ui";
import { useAuth } from "./auth";
import AskPlanPage from "./pages/AskPlanPage";
import ControlPlanPage from "./pages/ControlPlanPage";
import DashboardPage from "./pages/DashboardPage";
import DrawingDetailPage from "./pages/DrawingDetailPage";
import FloorInspectPage from "./pages/FloorInspectPage";
import GagesPage from "./pages/GagesPage";
import LoginPage from "./pages/LoginPage";
import ReviewQueuePage from "./pages/ReviewQueuePage";
import SettingsPage from "./pages/SettingsPage";
import UploadPage from "./pages/UploadPage";

function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="mx-auto max-w-app px-6 py-10">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="mt-6 h-40 w-full" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Layout />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/floor" element={<FloorInspectPage />} />
      <Route path="/inspect" element={<FloorInspectPage />} />
      <Route path="/ask" element={<AskPlanPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/upload" element={<UploadPage />} />
        <Route path="/drawings/:id" element={<DrawingDetailPage />} />
        <Route path="/review" element={<ReviewQueuePage />} />
        <Route path="/gages" element={<GagesPage />} />
        <Route path="/plans" element={<ControlPlanPage />} />
        <Route path="/plans/:id" element={<ControlPlanPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
