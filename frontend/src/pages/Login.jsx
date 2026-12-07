import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { HiOutlineEnvelope, HiOutlineLockClosed, HiOutlineSparkles } from "react-icons/hi2";
import { demoLogin, loginUser } from "../services/auth.js";
import { getApiErrorMessage, warmUpServer } from "../services/api.js";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [slowWake, setSlowWake] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || "/dashboard";
  const isBusy = loading || demoLoading;

  useEffect(() => {
    warmUpServer();
  }, []);

  useEffect(() => {
    if (!isBusy) {
      setSlowWake(false);
      return;
    }
    const timer = setTimeout(() => setSlowWake(true), 3500);
    return () => clearTimeout(timer);
  }, [isBusy]);

  if (localStorage.getItem("token")) {
    return <Navigate to="/dashboard" replace />;
  }

  const completeAuth = (data, fallbackMessage) => {
    localStorage.setItem("token", data.token);
    if (data.user) {
      localStorage.setItem("user", JSON.stringify(data.user));
    }
    toast.success(data.message || fallbackMessage);
    navigate(from, { replace: true });
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.warning("Please enter email and password.");
      return;
    }
    setLoading(true);
    try {
      const res = await loginUser({ email: email.trim(), password });
      completeAuth(res.data, "Welcome back!");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Login failed. Try again."));
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setDemoLoading(true);
    try {
      const res = await demoLogin();
      completeAuth(res.data, "Signed in to recruiter demo!");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Demo login failed. Try again."));
    } finally {
      setDemoLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 pl-11 text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500";

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="glass rounded-3xl p-8 shadow-xl shadow-slate-200/50 dark:shadow-none">
          <div className="mb-8 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome back
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Sign in to manage your applications and resume analysis.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div className="relative">
              <HiOutlineEnvelope className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                className={inputClass}
                type="email"
                autoComplete="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="relative">
              <HiOutlineLockClosed className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                className={inputClass}
                type="password"
                autoComplete="current-password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button
              type="submit"
              disabled={isBusy}
              className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Or explore instantly
            </span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
          </div>

          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={isBusy}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100/80 disabled:cursor-not-allowed disabled:opacity-60 dark:border-indigo-500/30 dark:bg-indigo-950/40 dark:text-indigo-200 dark:hover:bg-indigo-950/70"
          >
            <HiOutlineSparkles className="h-4 w-4" />
            {demoLoading ? "Starting demo session…" : "One-Click Recruiter Demo"}
          </button>
          <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">
            Instant access with pre-populated jobs &amp; ATS analytics — no registration needed.
          </p>

          {slowWake && (
            <p className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-2 text-center text-xs text-indigo-800 dark:border-indigo-800/60 dark:bg-indigo-950/50 dark:text-indigo-200">
              Waking up the backend server (free-tier cold start can take 15–30 seconds)…
            </p>
          )}

          <p className="mt-8 text-center text-sm text-slate-600 dark:text-slate-400">
            No account?{" "}
            <Link
              to="/register"
              className="font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              Create one
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default Login;
