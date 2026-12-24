import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "../components/Navbar";
import EmailCard from "../components/EmailCard";
import { cancelEmail, getAllEmails, type Email } from "../api/emails";
import { errorMessage } from "../api/client";

const sections = [
  { status: "SCHEDULED", title: "Scheduled", color: "text-amber-700" },
  { status: "PROCESSING", title: "Processing", color: "text-blue-700" },
  { status: "SENT", title: "Sent", color: "text-green-700" },
  { status: "FAILED", title: "Failed", color: "text-red-700" },
  { status: "CANCELLED", title: "Cancelled", color: "text-gray-600" },
] as const;

function Dashboard() {
  const { state } = useLocation();
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  function refresh() {
    setLoading(true);
    setError("");
    setRefreshKey((current) => current + 1);
  }

  useEffect(() => {
    let active = true;
    let timer: number;

    async function loadEmails() {
      try {
        const data = await getAllEmails();
        if (!active) return;

        setEmails(data);
        const pending = data.some(
          (email) => email.status === "SCHEDULED" || email.status === "PROCESSING"
        );
        if (pending) timer = window.setTimeout(loadEmails, 15000);
      } catch (error) {
        if (active) setError(errorMessage(error, "Failed to load emails."));
      } finally {
        if (active) setLoading(false);
      }
    }

    loadEmails();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [refreshKey]);

  async function handleCancel(id: number) {
    if (!window.confirm("Cancel this scheduled email?")) return;

    setCancellingId(id);
    try {
      await cancelEmail(id);
      refresh();
    } catch (error) {
      setError(errorMessage(error, "Failed to cancel email."));
    } finally {
      setCancellingId(null);
    }
  }

  const groups = sections.map((section) => ({
    ...section,
    items: emails.filter((email) => email.status === section.status),
  }));

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
            <p className="mt-1 text-gray-500">
              Track your emails and cancel pending deliveries.
            </p>
          </div>
          <button
            onClick={refresh}
            disabled={loading}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {state?.scheduledJob && refreshKey === 0 && (
          <p
            role="status"
            className="mb-6 rounded-lg bg-green-50 p-4 text-sm text-green-800"
          >
            Email scheduled successfully. Job ID: {state.scheduledJob}
          </p>
        )}

        {error && (
          <p role="alert" className="mb-6 rounded-lg bg-red-50 p-4 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {groups.map(({ status, title, color, items }) => (
            <div
              key={status}
              className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100"
            >
              <p className={`text-sm font-medium ${color}`}>{title}</p>
              <p className="mt-2 text-3xl font-bold text-gray-900">{items.length}</p>
            </div>
          ))}
        </div>

        {!loading && !error && emails.length === 0 && (
          <p className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-gray-600">
            No emails yet. Choose Compose to schedule your first email.
          </p>
        )}

        {groups.map(
          ({ status, title, items }) =>
            items.length > 0 && (
              <section key={status} className="mb-8">
                <h2 className="mb-4 text-xl font-bold text-gray-900">{title} Emails</h2>
                <div className="grid gap-5 md:grid-cols-2">
                  {items.map((email) => (
                    <EmailCard
                      key={email.id}
                      email={email}
                      onCancel={handleCancel}
                      cancelling={cancellingId === email.id}
                    />
                  ))}
                </div>
              </section>
            )
        )}
      </main>
    </div>
  );
}

export default Dashboard;
