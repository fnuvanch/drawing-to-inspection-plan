import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { useAuth } from "./auth";
import ControlPlanPage from "./pages/ControlPlanPage";
import DashboardPage from "./pages/DashboardPage";
import DrawingDetailPage from "./pages/DrawingDetailPage";
import GagesPage from "./pages/GagesPage";
import LoginPage from "./pages/LoginPage";
import ReviewQueuePage from "./pages/ReviewQueuePage";
import UploadPage from "./pages/UploadPage";

function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <p className="p-8 text-sm text-slate-600">Checking session…</p>;
  if (!user) return <Navigate to="/login" replace />;
  return <Layout />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/upload" element={<UploadPage />} />
        <Route path="/drawings/:id" element={<DrawingDetailPage />} />
        <Route path="/review" element={<ReviewQueuePage />} />
        <Route path="/gages" element={<GagesPage />} />
        <Route path="/plans" element={<ControlPlanPage />} />
        <Route path="/plans/:id" element={<ControlPlanPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
