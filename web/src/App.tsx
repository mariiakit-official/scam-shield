import { Toaster } from "@/components/ui/toaster"
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import { useEffect, useRef } from 'react';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import ScrollToTop from './components/ScrollToTop';
import { LanguageProvider, useLanguage } from '@/lib/LanguageContext';
import Layout from '@/components/Layout';
import Home from '@/pages/Home';
import Investigate from '@/pages/Investigate';
import History from '@/pages/History';
import Recovery from "@/pages/Recovery";
import Learn from '@/pages/Learn';
import About from '@/pages/About';
import Settings from '@/pages/Settings';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import InviteAccept from '@/pages/InviteAccept';
import BusinessLayout from '@/pages/business/BusinessLayout';
import BusinessDashboard from '@/pages/business/BusinessDashboard';
import BusinessInvestigate from '@/pages/business/BusinessInvestigate';
import BusinessInvestigations from '@/pages/business/BusinessInvestigations';
import BusinessInvestigationDetail from '@/pages/business/BusinessInvestigationDetail';
import BusinessBulk from '@/pages/business/BusinessBulk';
import BusinessCases from '@/pages/business/BusinessCases';
import BusinessCaseDetail from '@/pages/business/BusinessCaseDetail';
import BusinessTeam from '@/pages/business/BusinessTeam';
import BusinessReports from '@/pages/business/BusinessReports';
import BusinessSettings from '@/pages/business/BusinessSettings';
import BusinessOnboard from '@/pages/business/BusinessOnboard';
import DevOutbox from '@/pages/DevOutbox';
import Accessibility from '@/pages/Accessibility';
import KeyboardShortcuts from '@/components/KeyboardShortcuts';
import PageTitle from '@/components/PageTitle';
import WelcomeIntro from '@/components/WelcomeIntro';
import FeedbackResults from '@/pages/FeedbackResults';
import ReaderBar from '@/components/ReaderBar';

// Keeps UI language in sync with the account preference without losing in-progress work
// (language lives in context; pages keep their own state when it changes).
function LanguageSync() {
  const { user, isAuthenticated, updateProfile } = useAuth();
  const { lang, changeLang } = useLanguage();
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (isAuthenticated && user && loadedFor.current !== user.id) {
      loadedFor.current = user.id;
      if (user.preferred_language && user.preferred_language !== lang) changeLang(user.preferred_language);
    }
  }, [isAuthenticated, user, lang, changeLang]);
  useEffect(() => {
    if (isAuthenticated && user && loadedFor.current === user.id && user.preferred_language !== lang) {
      updateProfile({ preferred_language: lang }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);
  return null;
}

function MotionPreference() {
  useEffect(() => {
    try {
      document.documentElement.classList.toggle('reduce-motion', localStorage.getItem('scamshield.reducedMotion') === '1');
    } catch { /* ignore */ }
  }, []);
  return null;
}

const AuthenticatedApp = () => {
  const { isLoadingAuth, authChecked } = useAuth();

  if (isLoadingAuth && !authChecked) {
    return (
      <div className="fixed inset-0 flex items-center justify-center" role="status" aria-label="Loading">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full motion-safe:animate-spin"></div>
      </div>
    );
  }

  return (
    <>
      <LanguageSync />
      <MotionPreference />
      <PageTitle />
      <WelcomeIntro />
      <KeyboardShortcuts />
      <ReaderBar />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/dev/outbox" element={<DevOutbox />} />
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/investigate" element={<Investigate />} />
          <Route path="/history" element={<History />} />
          <Route path="/learn" element={<Learn />} />
          <Route path="/recovery" element={<Recovery />} />
          <Route path="/about" element={<About />} />
          <Route path="/accessibility" element={<Accessibility />} />
          <Route path="/feedback" element={<FeedbackResults />} />
          <Route path="/invite" element={<InviteAccept />} />
          <Route path="/business" element={<BusinessLayout />}>
            <Route index element={<BusinessDashboard />} />
            <Route path="new" element={<BusinessOnboard />} />
            <Route path="investigate" element={<BusinessInvestigate />} />
            <Route path="investigations" element={<BusinessInvestigations />} />
            <Route path="investigations/:id" element={<BusinessInvestigationDetail />} />
            <Route path="bulk" element={<BusinessBulk />} />
            <Route path="cases" element={<BusinessCases />} />
            <Route path="cases/:id" element={<BusinessCaseDetail />} />
            <Route path="reports" element={<BusinessReports />} />
            <Route path="team" element={<BusinessTeam />} />
            <Route path="settings" element={<BusinessSettings />} />
          </Route>
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </>
  );
};

function App() {
  return (
    <AuthProvider>
      <LanguageProvider>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </LanguageProvider>
    </AuthProvider>
  )
}

export default App
