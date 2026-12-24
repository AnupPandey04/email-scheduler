import axios from "axios";

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function errorMessage(error: unknown, fallback: string) {
  if (!axios.isAxiosError(error)) return fallback;

  if (error.response?.status === 401 && error.config?.url?.startsWith("/emails")) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.replace("/login");
  }

  return error.response?.data?.message || fallback;
}

export default apiClient;
