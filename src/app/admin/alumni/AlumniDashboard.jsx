"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";

const PAGE_SIZE = 10;
const STAR = String.fromCharCode(9733);
const EMPTY_STATS = { total: 0, pending: 0, approved: 0, rejected: 0 };

function formatDate(value, includeTime = false) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-NG", {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(new Date(value));
}

function Stars({ rating }) {
  return (
    <span
      role="img"
      aria-label={`${rating} out of 5 stars`}
      className="whitespace-nowrap text-amber-500"
    >
      {STAR.repeat(rating)}
      <span className="text-slate-300">{STAR.repeat(5 - rating)}</span>
    </span>
  );
}

function StatusBadge({ submission }) {
  const label =
    submission.status === "approved" && submission.isVerified
      ? "Verified & approved"
      : submission.status === "approved"
        ? "Approval incomplete"
        : submission.status;
  const colors =
    submission.status === "approved" && submission.isVerified
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : submission.status === "rejected"
        ? "bg-rose-50 text-rose-700 ring-rose-200"
        : "bg-amber-50 text-amber-800 ring-amber-200";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold capitalize ring-1 ring-inset ${colors}`}
    >
      {label}
    </span>
  );
}

function StatCard({ label, value, accent, description }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-slate-600">{label}</p>
        <span className={`h-2.5 w-2.5 rounded-full ${accent}`} />
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{description}</p>
    </article>
  );
}

function TableSkeleton() {
  return Array.from({ length: 6 }, (_, index) => (
    <tr key={index} className="animate-pulse border-b border-slate-100">
      {Array.from({ length: 7 }, (_, cell) => (
        <td key={cell} className="px-5 py-5">
          <div className="h-4 rounded bg-slate-200" />
        </td>
      ))}
    </tr>
  ));
}

export default function AlumniDashboard() {
  const [submissions, setSubmissions] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [years, setYears] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [year, setYear] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [revokeStatus, setRevokeStatus] = useState("pending");
  const [submittingAction, setSubmittingAction] = useState(false);

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
      status,
      sort,
    });
    if (search.trim()) params.set("search", search.trim());
    if (year) params.set("year", year);

    try {
      const response = await fetch(`/api/admin/alumni?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "Unable to load alumni submissions.");
      setSubmissions(data.submissions || []);
      setStats(data.stats || EMPTY_STATS);
      setYears(data.years || []);
      setPagination(
        data.pagination || {
          page: 1,
          limit: PAGE_SIZE,
          total: 0,
          totalPages: 1,
        },
      );
    } catch (cause) {
      setError(cause.message || "Unable to load alumni submissions.");
    } finally {
      setLoading(false);
    }
  }, [page, search, sort, status, year]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  async function openDetails(id) {
    setDetailLoading(true);
    setSelected(null);
    try {
      const response = await fetch(`/api/admin/alumni/${id}`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "Unable to load submission details.");
      setSelected(data.submission);
    } catch (cause) {
      toast.error(cause.message || "Unable to load submission details.");
    } finally {
      setDetailLoading(false);
    }
  }

  function beginAction(action, submission) {
    setDialog({ action, submission });
    setRejectionReason("");
    setRevokeStatus("pending");
  }

  async function confirmAction() {
    if (!dialog) return;
    const { action, submission } = dialog;
    setSubmittingAction(true);
    try {
      const response = await fetch(`/api/admin/alumni/${submission._id}`, {
        method: action === "delete" ? "DELETE" : "PATCH",
        headers:
          action === "delete"
            ? undefined
            : { "Content-Type": "application/json" },
        body:
          action === "delete"
            ? undefined
            : JSON.stringify({ action, rejectionReason, revokeStatus }),
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "Unable to update this submission.");
      toast.success(data.message);
      if (["approve", "revoke", "delete"].includes(action)) {
        window.localStorage.setItem(
          "alumni-stories-updated",
          String(Date.now()),
        );
      }
      setDialog(null);
      if (selected?._id === submission._id) setSelected(null);
      await loadSubmissions();
    } catch (cause) {
      toast.error(cause.message || "Unable to update this submission.");
    } finally {
      setSubmittingAction(false);
    }
  }

  const detail = selected || (detailLoading ? {} : null);
  const actionLabel =
    dialog?.action === "approve"
      ? "Verify & Approve"
      : dialog?.action === "reject"
        ? "Reject Submission"
        : dialog?.action === "revoke"
          ? "Revoke Approval"
          : "Delete Submission";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-7 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-blue-700">
              Administration
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Alumni submissions
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Review, verify, publish, or remove alumni testimonials from one
              protected workspace.
            </p>
          </div>
          <button
            type="button"
            onClick={loadSubmissions}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-100"
          >
            Refresh dashboard
          </button>
        </header>

        <section
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          aria-label="Alumni submission statistics"
        >
          <StatCard
            label="Total Submissions"
            value={stats.total}
            accent="bg-blue-500"
            description="All stories received"
          />
          <StatCard
            label="Pending Reviews"
            value={stats.pending}
            accent="bg-amber-500"
            description="Waiting for moderation"
          />
          <StatCard
            label="Approved Testimonials"
            value={stats.approved}
            accent="bg-emerald-500"
            description="Eligible for public display"
          />
          <StatCard
            label="Rejected Submissions"
            value={stats.rejected}
            accent="bg-rose-500"
            description="Kept for audit history"
          />
        </section>

        <section
          className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          aria-label="Alumni submissions management"
        >
          <div className="border-b border-slate-200 p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Submission management
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {pagination.total} matching submission
                  {pagination.total === 1 ? "" : "s"}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:flex xl:flex-wrap">
                <label className="block sm:col-span-2 xl:w-64">
                  <span className="sr-only">Search alumni submissions</span>
                  <input
                    value={search}
                    onChange={(event) =>
                      updateFilter(setSearch, event.target.value)
                    }
                    placeholder="Search name or email"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none ring-blue-500 transition focus:ring-2"
                  />
                </label>
                <label>
                  <span className="sr-only">Filter by status</span>
                  <select
                    value={status}
                    onChange={(event) =>
                      updateFilter(setStatus, event.target.value)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="all">All statuses</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </label>
                <label>
                  <span className="sr-only">Filter by graduation year</span>
                  <select
                    value={year}
                    onChange={(event) =>
                      updateFilter(setYear, event.target.value)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="">All graduation years</option>
                    {years.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="sr-only">Sort submissions</span>
                  <select
                    value={sort}
                    onChange={(event) =>
                      updateFilter(setSort, event.target.value)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                  </select>
                </label>
              </div>
            </div>
          </div>

          {error && (
            <div
              className="m-5 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
              role="alert"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={loadSubmissions}
                className="font-bold underline"
              >
                Try again
              </button>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-bold">Alumni Name</th>
                  <th className="px-5 py-3.5 font-bold">Email Address</th>
                  <th className="px-5 py-3.5 font-bold">Graduation Year</th>
                  <th className="px-5 py-3.5 font-bold">Rating</th>
                  <th className="px-5 py-3.5 font-bold">Submission Date</th>
                  <th className="px-5 py-3.5 font-bold">Verification Status</th>
                  <th className="px-5 py-3.5 font-bold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeleton />
                ) : submissions.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-6 py-16 text-center">
                      <p className="text-lg font-bold text-slate-800">
                        No submissions found
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        Try changing the filters or search term.
                      </p>
                    </td>
                  </tr>
                ) : (
                  submissions.map((submission) => (
                    <tr
                      key={submission._id}
                      className="border-b border-slate-100 align-top transition hover:bg-slate-50"
                    >
                      <td className="px-5 py-4 font-bold text-slate-900">
                        {submission.fullName}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {submission.email}
                      </td>
                      <td className="px-5 py-4 text-slate-700">
                        {submission.graduationYear}
                      </td>
                      <td className="px-5 py-4">
                        <Stars rating={submission.rating} />
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-slate-600">
                        {formatDate(submission.createdAt)}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge submission={submission} />
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openDetails(submission._id)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                          >
                            View details
                          </button>
                          {!(
                            submission.status === "approved" &&
                            submission.isVerified
                          ) && (
                            <button
                              type="button"
                              onClick={() => beginAction("approve", submission)}
                              className="rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              Approve
                            </button>
                          )}
                          {submission.status === "approved" &&
                            submission.isVerified && (
                              <button
                                type="button"
                                onClick={() =>
                                  beginAction("revoke", submission)
                                }
                                className="rounded-md bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-amber-600"
                              >
                                Revoke
                              </button>
                            )}{" "}
                          {submission.status !== "rejected" && (
                            <button
                              type="button"
                              onClick={() => beginAction("reject", submission)}
                              className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                            >
                              Reject
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => beginAction("delete", submission)}
                            className="rounded-md px-2.5 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-200 hover:text-rose-700"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <p>
              Page {pagination.page} of {pagination.totalPages}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={loading || pagination.page <= 1}
                onClick={() => setPage((current) => current - 1)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={loading || pagination.page >= pagination.totalPages}
                onClick={() => setPage((current) => current + 1)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </div>

      {detail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Alumni submission details"
        >
          <section className="max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-xl bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl">
            <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white p-4 sm:p-5">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-blue-700">
                  Alumni submission
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-950 sm:text-2xl">
                  {detailLoading ? "Loading details..." : detail.fullName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="grid size-11 shrink-0 place-items-center rounded-lg text-2xl leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Close details"
              >
                &times;
              </button>
            </header>
            {detailLoading ? (
              <div className="animate-pulse space-y-4 p-6">
                <div className="h-28 rounded-xl bg-slate-200" />
                <div className="h-40 rounded-xl bg-slate-200" />
              </div>
            ) : (
              <div className="p-4 sm:p-6">
                <div className="grid gap-5 sm:grid-cols-[120px_1fr]">
                  {detail.photo ? (
                    <img
                      src={detail.photo}
                      alt="Alumni submission"
                      className="h-28 w-28 rounded-2xl object-cover ring-1 ring-slate-200"
                    />
                  ) : (
                    <div className="grid h-28 w-28 place-items-center rounded-2xl bg-blue-50 text-3xl font-bold text-blue-700">
                      {detail.fullName?.[0]}
                    </div>
                  )}
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Email address
                      </dt>
                      <dd className="mt-1 text-sm text-slate-800">
                        {detail.email}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Graduation year
                      </dt>
                      <dd className="mt-1 text-sm text-slate-800">
                        {detail.graduationYear}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Class attended
                      </dt>
                      <dd className="mt-1 text-sm text-slate-800">
                        {detail.classLevel || "Not provided"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Occupation
                      </dt>
                      <dd className="mt-1 text-sm text-slate-800">
                        {detail.occupation || "Not provided"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Rating
                      </dt>
                      <dd className="mt-1">
                        <Stars rating={detail.rating} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Submitted
                      </dt>
                      <dd className="mt-1 text-sm text-slate-800">
                        {formatDate(detail.createdAt, true)}
                      </dd>
                    </div>
                  </dl>
                </div>
                <div className="mt-6 rounded-xl bg-slate-50 p-5">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Full testimonial
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-800">
                    {detail.testimonial}
                  </p>
                </div>
                <dl className="mt-6 grid gap-4 rounded-xl border border-slate-200 p-5 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Public display consent
                    </dt>
                    <dd className="mt-1 font-semibold text-slate-800">
                      {detail.publicDisplayConsent
                        ? "Granted"
                        : "Name kept private"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Contact consent
                    </dt>
                    <dd className="mt-1 font-semibold text-slate-800">
                      {detail.contactConsent ? "Granted" : "Not granted"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Accuracy confirmation
                    </dt>
                    <dd className="mt-1 font-semibold text-slate-800">
                      {detail.accuracyConfirmed ? "Confirmed" : "Not confirmed"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Current verification status
                    </dt>
                    <dd className="mt-1">
                      <StatusBadge submission={detail} />
                    </dd>
                  </div>
                  {detail.rejectionReason && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Rejection reason
                      </dt>
                      <dd className="mt-1 text-sm text-slate-800">
                        {detail.rejectionReason}
                      </dd>
                    </div>
                  )}
                </dl>
                <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  {!(detail.status === "approved" && detail.isVerified) && (
                    <button
                      type="button"
                      onClick={() => beginAction("approve", detail)}
                      className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 sm:w-auto"
                    >
                      Verify & Approve
                    </button>
                  )}
                  {detail.status === "approved" && detail.isVerified && (
                    <button
                      type="button"
                      onClick={() => beginAction("revoke", detail)}
                      className="w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-600 sm:w-auto"
                    >
                      Revoke approval
                    </button>
                  )}
                  {detail.status !== "rejected" && (
                    <button
                      type="button"
                      onClick={() => beginAction("reject", detail)}
                      className="w-full rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 hover:bg-rose-100 sm:w-auto"
                    >
                      Reject Submission
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => beginAction("delete", detail)}
                    className="w-full rounded-lg px-4 py-2.5 text-sm font-bold text-rose-700 hover:bg-rose-50 sm:w-auto"
                  >
                    Delete permanently
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {dialog && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${actionLabel} confirmation`}
        >
          <section className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-blue-700">
              Confirm moderation action
            </p>
            <h2 className="mt-2 text-2xl font-bold text-slate-950">
              {actionLabel}
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              {dialog.action === "approve"
                ? "This will verify the submission, record your administrator account, and make the testimonial eligible for public display."
                : dialog.action === "delete"
                  ? "This permanently removes the submission. Any linked Cloudinary image will also be cleaned up when possible."
                  : dialog.action === "revoke"
                    ? "This immediately removes the testimonial from public display."
                    : "This keeps the submission for administrators but prevents it from being published."}
            </p>
            {["reject", "revoke"].includes(dialog.action) && (
              <label className="mt-5 block text-sm font-bold text-slate-700">
                {dialog.action === "revoke" && (
                  <select
                    value={revokeStatus}
                    onChange={(event) => setRevokeStatus(event.target.value)}
                    className="mb-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5"
                  >
                    <option value="pending">Return to pending review</option>
                    <option value="rejected">Mark as rejected</option>
                  </select>
                )}
                <span>
                  Rejection reason{" "}
                  <span className="font-normal text-slate-500">(optional)</span>
                </span>
                <textarea
                  value={rejectionReason}
                  onChange={(event) => setRejectionReason(event.target.value)}
                  maxLength="1000"
                  rows="4"
                  className="mt-2 w-full rounded-lg border border-slate-300 p-3 font-normal outline-none ring-blue-500 focus:ring-2"
                  placeholder="Add an internal reason for this decision"
                />
              </label>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={submittingAction}
                onClick={() => setDialog(null)}
                className="rounded-lg px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingAction}
                onClick={confirmAction}
                className={`rounded-lg px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60 ${dialog.action === "delete" || dialog.action === "reject" ? "bg-rose-600 hover:bg-rose-700" : "bg-blue-700 hover:bg-blue-800"}`}
              >
                {submittingAction ? "Saving..." : actionLabel}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
