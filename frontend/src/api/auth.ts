import apiClient from "./client";

interface Credentials {
  email: string;
  password: string;
}

export async function registerUser(data: Credentials) {
  const response = await apiClient.post("/auth/register", data);
  return response.data;
}

export async function loginUser(data: Credentials) {
  const response = await apiClient.post("/auth/login", data);
  return response.data;
}
