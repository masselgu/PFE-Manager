import { ThemeProvider } from "next-themes";
import { useState, useCallback } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
import SignUp from "./pages/SignUp.tsx";
import ForgotPassword from "./pages/ForgotPassword.tsx";
import ResetPassword from "./pages/ResetPassword.tsx";
import TermsPage from "./pages/Terms.tsx";
import PrivacyPage from "./pages/Privacy.tsx";
import NotFound from "./pages/NotFound.tsx";
import DashboardPage from "./pages/dashboard.tsx";
import DepartmentsPage from "./pages/departments.tsx";
import FilieresPage from "./pages/filieres.tsx";
import TeamsPage from "./pages/teams.tsx";
import MyTeamsPage from "./pages/my-teams.tsx";
import TopicsPage from "./pages/topics.tsx";
import SubmissionsPage from "./pages/submissions.tsx";
import DefensesPage from "./pages/defenses.tsx";
import AnnouncementsPage from "./pages/announcements.tsx";
import MessagesPage from "./pages/messages.tsx";
import AnalyticsPage from "./pages/analytics.tsx";
import AcademicYearPage from "./pages/academic-year.tsx";
import ProfilePage from "./pages/profile.tsx";
import UsersPage from "./pages/users.tsx";
import AdminPage from "./pages/admin.tsx";
import { UserProvider } from "./context/UserContext.tsx";
import { SplashScreen } from "./components/pfe/SplashScreen.tsx";

const queryClient = new QueryClient();

const App = () => {
  const [showSplash, setShowSplash] = useState(true);
  const handleSplashDone = useCallback(() => setShowSplash(false), []);

  return (
    <>
      {showSplash && <SplashScreen onDone={handleSplashDone} />}
      <UserProvider>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem storageKey="pfe-theme">
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/sign-up" element={<SignUp />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/departments" element={<DepartmentsPage />} />
                <Route path="/filieres" element={<FilieresPage />} />
                <Route path="/teams" element={<TeamsPage />} />
                <Route path="/my-teams" element={<MyTeamsPage />} />
                <Route path="/topics" element={<TopicsPage />} />
                <Route path="/submissions" element={<SubmissionsPage />} />
                <Route path="/defenses" element={<DefensesPage />} />
                <Route path="/announcements" element={<AnnouncementsPage />} />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/academic-year" element={<AcademicYearPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/users" element={<UsersPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </BrowserRouter>
          </TooltipProvider>
        </QueryClientProvider>
        </ThemeProvider>
      </UserProvider>
    </>
  );
};

export default App;

