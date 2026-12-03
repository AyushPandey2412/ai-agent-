"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, TextField } from "@mui/material";
import {
  apiFetch,
  errorMessage,
  formatDate,
  type ReviewRecord,
} from "@/lib/api";
import { ErrorState, LoadingState, PageHeading } from "./dashboard";
import { useOrganizationId } from "./workspace-shell";
import styles from "./records.module.css";

interface ReviewResponse {
  reviews: ReviewRecord[];
  pagination: { total: number };
}

type ReviewAction = {
  id: string;
  action: "approve" | "reject";
  reason?: string;
};

export function ReviewQueue() {
  const { organizationId, ready, hasOrganizations, loadError, preview } =
    useOrganizationId();
  const queryClient = useQueryClient();
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const reviewsQuery = useQuery({
    queryKey: ["reviews", organizationId, "queue"],
    queryFn: () =>
      apiFetch<ReviewResponse>(
        "/reviews?status=PENDING_REVIEW&limit=100&offset=0",
      ),
    enabled: Boolean(organizationId),
  });
  const actionMutation = useMutation({
    mutationFn: ({ id, action, reason: note }: ReviewAction) =>
      apiFetch(`/reviews/${id}/${action}`, {
        method: "POST",
        body:
          action === "approve"
            ? JSON.stringify({ note: "Approved from the review queue" })
            : JSON.stringify({ reason: note }),
      }),
    onSuccess: async () => {
      setRejectingId(null);
      setReason("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["reviews", organizationId] }),
        queryClient.invalidateQueries({ queryKey: ["invoices", organizationId] }),
        queryClient.invalidateQueries({ queryKey: ["documents", organizationId] }),
      ]);
    },
  });

  const submitReject = (id: string) => {
    if (reason.trim().length < 3) return;
    actionMutation.mutate({ id, action: "reject", reason: reason.trim() });
  };

  return (
    <div className={styles.page}>
      <PageHeading
        eyebrow="CONTROL / HUMAN REVIEW"
        title="Review queue"
        description="Resolve extraction or validation exceptions before invoices move forward."
      />
      {actionMutation.isError && (
        <Alert className={styles.feedback} severity="error">
          {errorMessage(actionMutation.error)}
        </Alert>
      )}
      {preview && (
        <Alert className={styles.feedback} severity="info">
          Sample decisions cannot be saved. Sign in to process live review tasks.
        </Alert>
      )}
      {loadError ? (
        <ErrorState message={loadError} />
      ) : !ready ? (
        <LoadingState />
      ) : !hasOrganizations ? (
        <ErrorState message="Create a workspace from the overview before reviewing invoices." />
      ) : reviewsQuery.isError ? (
        <ErrorState message={errorMessage(reviewsQuery.error)} />
      ) : reviewsQuery.isPending ? (
        <LoadingState />
      ) : (
        <section className={styles.panel} aria-label="Invoices awaiting review">
          {reviewsQuery.data.reviews.length ? (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Review task</th>
                    <th scope="col">Reason flags</th>
                    <th scope="col">Created</th>
                    <th scope="col">Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {reviewsQuery.data.reviews.map((review) => (
                    <tr key={review.id}>
                      <td>
                        <span className={styles.strong}>
                          Invoice {review.invoiceId.slice(0, 8).toUpperCase()}
                        </span>
                        <span className={styles.subtle}>
                          Task {review.id.slice(0, 8).toUpperCase()}
                        </span>
                      </td>
                      <td>
                        {review.reasonCodes.length ? (
                          <div className={styles.reviewReasons}>
                            {review.reasonCodes.map((code) => (
                              <span key={code} className={styles.reason}>
                                {code.replaceAll("_", " ").toLowerCase()}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className={styles.subtle}>No reason details</span>
                        )}
                      </td>
                      <td>{formatDate(review.createdAt)}</td>
                      <td>
                        {rejectingId === review.id ? (
                          <div className={styles.reviewActions}>
                            <div className={styles.rejectForm}>
                              <TextField
                                size="small"
                                label="Reason for rejection"
                                value={reason}
                                onChange={(event) => setReason(event.target.value)}
                                inputProps={{ maxLength: 500 }}
                                error={Boolean(reason) && reason.trim().length < 3}
                                helperText={
                                  Boolean(reason) && reason.trim().length < 3
                                    ? "Enter at least 3 characters"
                                    : undefined
                                }
                              />
                              <Button
                                size="small"
                                color="error"
                                disabled={
                                  reason.trim().length < 3 ||
                                  actionMutation.isPending
                                }
                                onClick={() => submitReject(review.id)}
                              >
                                Confirm
                              </Button>
                              <Button
                                size="small"
                                onClick={() => {
                                  setRejectingId(null);
                                  setReason("");
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className={styles.reviewActions}>
                            <Button
                              size="small"
                              variant="contained"
                              disabled={preview || actionMutation.isPending}
                              onClick={() =>
                                actionMutation.mutate({
                                  id: review.id,
                                  action: "approve",
                                })
                              }
                            >
                              Approve
                            </Button>
                            <Button
                              size="small"
                              color="error"
                              disabled={preview || actionMutation.isPending}
                              onClick={() => {
                                setRejectingId(review.id);
                                setReason("");
                                actionMutation.reset();
                              }}
                            >
                              Reject
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={styles.empty}>
              <h2>Nothing needs a decision</h2>
              <p>New review tasks appear here when an invoice needs attention.</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
