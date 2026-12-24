import type { Email } from "../api/emails";

const statusColors = {
  SCHEDULED: "bg-yellow-100 text-yellow-700",
  PROCESSING: "bg-blue-100 text-blue-700",
  SENT: "bg-green-100 text-green-700",
  FAILED: "bg-red-100 text-red-700",
  CANCELLED: "bg-gray-100 text-gray-700",
};

interface EmailCardProps {
  email: Email;
  onCancel: (id: number) => void;
  cancelling: boolean;
}

function EmailCard({ email, onCancel, cancelling }: EmailCardProps) {
  const date = new Date(email.scheduledAt);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-gray-900">{email.subject}</h3>

          <p className="mt-1 break-all text-sm text-gray-500">To: {email.recipient}</p>
        </div>

        <span
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${statusColors[email.status]}`}
        >
          {email.status}
        </span>
      </div>

      <p className="mt-4 line-clamp-2 wrap-anywhere text-sm text-gray-600">{email.body}</p>

      <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
        <p className="text-xs text-gray-500">
          {email.status === "SENT" && email.sentAt
            ? `Sent ${new Date(email.sentAt).toLocaleString()}`
            : `Scheduled for ${date.toLocaleString()}`}
        </p>

        {email.status === "SCHEDULED" && (
          <button
            onClick={() => onCancel(email.id)}
            disabled={cancelling}
            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelling ? "Cancelling..." : "Cancel"}
          </button>
        )}
      </div>
    </div>
  );
}

export default EmailCard;
