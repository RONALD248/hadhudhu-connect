import { Suspense, lazy } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { InstallPromptBanner } from "@/components/pwa/InstallPromptBanner";

// Public pages — keep eager for fast first paint
import Landing from "./pages/Landing";
import Login from "./pages/auth/Login";
import NotFound from "./pages/NotFound";

// Lazy-loaded routes (code-split)
const Register = lazy(() => import("./pages/auth/Register"));
const ForgotPassword = lazy(() => import("./pages/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/auth/ResetPassword"));
const Install = lazy(() => import("./pages/Install"));

const DashboardLayout = lazy(() =>
  import("./components/layout/DashboardLayout").then((m) => ({ default: m.DashboardLayout }))
);
const Dashboard = lazy(() => import("./pages/dashboard/Dashboard"));
const Members = lazy(() => import("./pages/dashboard/Members"));
const Contributions = lazy(() => import("./pages/dashboard/Contributions"));
const Reports = lazy(() => import("./pages/dashboard/Reports"));
const Settings = lazy(() => import("./pages/dashboard/Settings"));
const UserManagement = lazy(() => import("./pages/dashboard/UserManagement"));
const ActivityLogs = lazy(() => import("./pages/dashboard/ActivityLogs"));
const Departments = lazy(() => import("./pages/dashboard/Departments"));
const Events = lazy(() => import("./pages/dashboard/Events"));
const PaymentCategories = lazy(() => import("./pages/dashboard/PaymentCategories"));
const Secretariat = lazy(() => import("./pages/dashboard/Secretariat"));
const Attendance = lazy(() => import("./pages/dashboard/Attendance"));
const Pledges = lazy(() => import("./pages/dashboard/Pledges"));
const Treasury = lazy(() => import("./pages/dashboard/Treasury"));
const DataManagement = lazy(() => import("./pages/dashboard/DataManagement"));


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15 * 1000,
      gcTime: 5 * 60 * 1000,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: 1,
    },
  },
});


const RouteFallback = () => (
  <div className="flex min-h-[50vh] items-center justify-center">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        {/* <Toaster /> */}
        {/* <Sonner /> */}
        <InstallPromptBanner />

        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<Landing />} />
              <Route path="/install" element={<Install />} />
              <Route path="/auth/login" element={<Login />} />
              <Route path="/auth/register" element={<Register />} />
              <Route path="/auth/forgot-password" element={<ForgotPassword />} />
              <Route path="/auth/reset-password" element={<ResetPassword />} />

              {/* Protected Dashboard Routes */}
              <Route path="/dashboard" element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }>
                <Route index element={<Dashboard />} />
                <Route path="treasury" element={<Treasury />} />
                <Route path="data-management" element={<DataManagement />} />

                <Route path="members" element={<Members />} />
                <Route path="contributions" element={<Contributions />} />
                <Route path="reports" element={<Reports />} />
                <Route path="settings" element={<Settings />} />
                <Route path="categories" element={<PaymentCategories />} />
                <Route path="departments" element={<Departments />} />
                <Route path="secretariat" element={<Secretariat />} />
                <Route path="events" element={<Events />} />
                <Route path="attendance" element={<Attendance />} />
                <Route path="pledges" element={<Pledges />} />
                <Route path="users" element={<UserManagement />} />
                <Route path="activity-logs" element={<ActivityLogs />} />
                <Route path="profile" element={<Settings />} />
              </Route>

              {/* Catch-all */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
