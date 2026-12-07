import axios from "axios";

let apiURL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
if (!apiURL.endsWith("/api")) {
  apiURL = apiURL.replace(/\/$/, "") + "/api";
}

const API = axios.create({
  baseURL: apiURL,
  timeout: 45000,
});

let serverWarmedUp = false;

export function warmUpServer() {
  if (serverWarmedUp) return;
  serverWarmedUp = true;
  API.get("/health", { timeout: 30000 }).catch(() => {
    serverWarmedUp = false;
  });
}

export function getApiErrorMessage(err, fallback = "Something went wrong. Please try again.") {
  if (err?.code === "ECONNABORTED") {
    return "Request timed out — the server may still be waking up. Please try again.";
  }
  return err?.response?.data?.error || err?.response?.data?.message || err?.message || fallback;
}

API.interceptors.request.use((req) => {
  const token = localStorage.getItem("token");
  if (token) {
    req.headers.Authorization = `Bearer ${token}`;
  }
  return req;
});

API.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      if (window.location.pathname !== "/login") {
        window.location.assign("/login");
      }
    }
    return Promise.reject(error);
  }
);

export default API;
