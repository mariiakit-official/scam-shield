import { Link, useLocation } from "react-router-dom";
import { useLanguage } from "@/lib/LanguageContext";

export default function PageNotFound() {
  const location = useLocation();
  const { t } = useLanguage();
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="space-y-2">
          <h1 className="text-7xl font-light text-slate-300">404</h1>
          <div className="h-0.5 w-16 bg-slate-200 mx-auto"></div>
        </div>
        <p className="text-slate-600 leading-relaxed">
          <span className="font-medium text-slate-700">{location.pathname}</span>
        </p>
        <Link to="/" className="inline-flex items-center px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50">
          {t("common.back")}
        </Link>
      </div>
    </div>
  );
}
