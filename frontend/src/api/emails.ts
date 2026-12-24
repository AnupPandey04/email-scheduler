import apiClient from "./client";

export interface ScheduleEmailData {
  recipient: string;
  subject: string;
  body: string;
  scheduledAt: string;
}

export interface Email extends ScheduleEmailData {
  id: number;
  status: "SCHEDULED" | "PROCESSING" | "SENT" | "FAILED" | "CANCELLED";
  sentAt: string | null;
}

export async function scheduleEmail(data: ScheduleEmailData) {
  const response = await apiClient.post("/emails", data);
  return response.data;
}

export async function cancelEmail(id: number) {
  const response = await apiClient.delete(`/emails/${id}`);
  return response.data;
}

export async function getAllEmails(): Promise<Email[]> {
  const response = await apiClient.get("/emails/all");
  return response.data.data;
}
