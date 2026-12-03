"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Alert, Button, MenuItem, TextField } from "@mui/material";
import { ApiError, errorMessage } from "@/lib/api";
import { LoadingState, PageHeading } from "./dashboard";
import { useOrganizationId } from "./workspace-shell";
import styles from "./finance-pages.module.css";

interface ReportFilters {
  status: string;
  from_date: string;
  to_date: string;
}

async function downloadReport(
  filters: ReportFilters,
  organizationId: string,
): Promise<void> {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.from_date) params.set("from_date", filters.from_date);
  if (filters.to_date) params.set("to_date", filters.to_date);

  const response = await fetch(
    `/api/v1/reports/invoices.csv?${params.toString()}`,
    {
      headers: { "x-organization-id": organizationId },
      credentials: "same-origin",
      cache: "no-store",
    },
  );
  const contentType = response.headers.get("content-type") ?? "text/csv";
  const body = await response.text();

  if (!response.ok) {
    let message = `Report export failed (${response.status})`;
    if (contentType.includes("application/json")) {
      try {
        const error: unknown = JSON.parse(body);
        if (
          typeof error === "object" &&
          error !== null &&
          "message" in error &&
          typeof error.message === "string"
        ) {
          message = error.message;
        }
      } catch {
        message = `Report export failed (${response.status})`;
      }
    }
    throw new ApiError(message, response.status);
  }

  const blob = new Blob([body], { type: contentType });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `ledgerai-invoices-${filters.from_date || "all"}-${filters.to_date || "all"}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function Reports() {
  const { organizationId, preview, ready, hasOrganizations, loadError } =
    useOrganizationId();
  const [filters, setFilters] = useState<ReportFilters>({
    status: "",
    from_date: "",
    to_date: "",
  });
  const [dateError, setDateError] = useState<string | null>(null);
  const exportMutation = useMutation({
    mutationFn: () => downloadReport(filters, organizationId),
  });

  const changeFilter = (key: keyof ReportFilters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setDateError(null);
  };

  const exportCsv = () => {
    if (
      filters.from_date &&
      filters.to_date &&
      filters.from_date > filters.to_date
    ) {
      setDateError("The start date must be on or before the end date.");
      return;
    }
    exportMutation.mutate();
  };

  return (
    <div className={styles.page}>
      <PageHeading
        eyebrow="FINANCE OPERATIONS / EXPORTS"
        title="Reports"
        description="Export invoice records as a CSV for your accounting and finance workflows."
      />

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2>Invoice export</h2>
        </div>
        <div className={styles.panelBody}>
          <div className={styles.filters}>
            <TextField
              select
              label="Invoice status"
              size="small"
              value={filters.status}
              onChange={(event) => changeFilter("status", event.target.value)}
            >
              <MenuItem value="">All statuses</MenuItem>
              <MenuItem value="VALIDATED">Validated</MenuItem>
              <MenuItem value="NEEDS_REVIEW">Needs review</MenuItem>
              <MenuItem value="READY_FOR_RECONCILIATION">
                Ready for reconciliation
              </MenuItem>
            </TextField>
            <TextField
              label="From date"
              type="date"
              size="small"
              value={filters.from_date}
              onChange={(event) => changeFilter("from_date", event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              label="To date"
              type="date"
              size="small"
              value={filters.to_date}
              onChange={(event) => changeFilter("to_date", event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <Button
              variant="contained"
              disabled={
                !organizationId ||
                !ready ||
                exportMutation.isPending
              }
              onClick={exportCsv}
            >
              {exportMutation.isPending
                ? "Preparing…"
                : preview
                  ? "Download sample CSV"
                  : "Download CSV"}
            </Button>
          </div>
          <p className={styles.helper}>
            The export respects the selected workspace. Dates are inclusive and
            use the invoice date.
          </p>
          {preview && (
            <Alert severity="info" sx={{ mt: 2 }}>
              Preview mode downloads a static sample export. Sign in to export live invoice data.
            </Alert>
          )}
          {dateError && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {dateError}
            </Alert>
          )}
          {exportMutation.isError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {errorMessage(exportMutation.error)}
            </Alert>
          )}
          {exportMutation.isSuccess && (
            <Alert severity="success" sx={{ mt: 2 }}>
              Your CSV download has started.
            </Alert>
          )}
          {loadError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {loadError}
            </Alert>
          )}
          {!ready && !loadError && <LoadingState compact />}
          {ready && !hasOrganizations && (
            <Alert severity="info" sx={{ mt: 2 }}>
              Create a workspace before exporting reports.
            </Alert>
          )}
        </div>
      </section>
    </div>
  );
}
