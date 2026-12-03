"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  CircularProgress,
  TextField,
} from "@mui/material";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  apiFetch,
  errorMessage,
  formatDate,
  formatMoney,
  readableStatus,
  type DocumentRecord,
  type Invoice,
  type Organization,
  type ReviewRecord,
} from "@/lib/api";
import { useOrganizationId } from "./workspace-shell";
import styles from "./dashboard.module.css";

type InvoiceResponse = { invoices: Invoice[]; pagination: { total: number } };
type DocumentResponse = {
  documents: DocumentRecord[];
  pagination: { total: number };
};
type ReviewResponse = {
  reviews: ReviewRecord[];
  pagination: { total: number };
};

const workspaceSchema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters").max(120),
});

type WorkspaceForm = z.infer<typeof workspaceSchema>;

export function Dashboard() {
  const { organizationId, ready, hasOrganizations, loadError } =
    useOrganizationId();
  const enabled = Boolean(organizationId);
  const invoicesQuery = useQuery({
    queryKey: ["invoices", organizationId, "recent"],
    queryFn: () =>
      apiFetch<InvoiceResponse>("/invoices?limit=6&offset=0"),
    enabled,
  });
  const documentsQuery = useQuery({
    queryKey: ["documents", organizationId, "count"],
    queryFn: () => apiFetch<DocumentResponse>("/documents?limit=1&offset=0"),
    enabled,
  });
  const reviewsQuery = useQuery({
    queryKey: ["reviews", organizationId, "pending-count"],
    queryFn: () =>
      apiFetch<ReviewResponse>(
        "/reviews?status=PENDING_REVIEW&limit=1&offset=0",
      ),
    enabled,
  });

  if (loadError) {
    return <ErrorState message={loadError} />;
  }

  if (!ready) {
    return <LoadingState />;
  }

  if (!hasOrganizations) {
    return <CreateWorkspace />;
  }

  const queries = [invoicesQuery, documentsQuery, reviewsQuery];
  const failedQuery = queries.find((query) => query.isError);
  if (failedQuery) {
    return <ErrorState message={errorMessage(failedQuery.error)} />;
  }

  const loading = queries.some((query) => query.isPending);

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>FINANCE OPERATIONS / OVERVIEW</p>
          <h1>Invoice operations</h1>
          <p className={styles.lede}>
            Documents, validation and review decisions in one accountable
            workflow.
          </p>
        </div>
        <Button
          component={Link}
          href="/app/documents"
          variant="contained"
          className={styles.primaryAction}
        >
          Add documents
        </Button>
      </header>

      <section className={styles.workflow} aria-label="Invoice workflow">
        <div className={styles.workflowIntro}>
          <span className={styles.workflowMark} aria-hidden="true">
            01
          </span>
          <div>
            <h2>One clear trail</h2>
            <p>Every invoice moves through the same reviewable steps.</p>
          </div>
        </div>
        <ol className={styles.workflowSteps}>
          <li>
            <span>01</span>
            <strong>Capture</strong>
          </li>
          <li>
            <span>02</span>
            <strong>Validate</strong>
          </li>
          <li>
            <span>03</span>
            <strong>Review</strong>
          </li>
          <li>
            <span>04</span>
            <strong>Reconcile</strong>
          </li>
        </ol>
      </section>

      <section className={styles.metrics} aria-label="Workspace totals">
        <Metric
          label="Invoices"
          value={invoicesQuery.data?.pagination.total}
          detail="Invoices recorded in this workspace"
          loading={loading}
        />
        <Metric
          label="Documents"
          value={documentsQuery.data?.pagination.total}
          detail="Source files received"
          loading={loading}
        />
        <Metric
          label="Awaiting review"
          value={reviewsQuery.data?.pagination.total}
          detail="Items requiring a decision"
          loading={loading}
          emphasis
        />
      </section>

      <section className={styles.recentSection}>
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>LATEST RECORDS</p>
            <h2>Recent invoices</h2>
          </div>
          <Button component={Link} href="/app/invoices" variant="text">
            All invoices <span aria-hidden="true">→</span>
          </Button>
        </div>
        {loading ? (
          <LoadingState compact />
        ) : (
          <InvoiceTable invoices={invoicesQuery.data?.invoices ?? []} />
        )}
      </section>
    </div>
  );
}

function Metric({
  label,
  value,
  detail,
  loading,
  emphasis = false,
}: {
  label: string;
  value?: number;
  detail: string;
  loading: boolean;
  emphasis?: boolean;
}) {
  return (
    <div className={`${styles.metric}${emphasis ? ` ${styles.metricEmphasis}` : ""}`}>
      <div className={styles.metricTop}>
        <span>{label}</span>
        {emphasis && <span className={styles.metricDot} aria-hidden="true" />}
      </div>
      <strong>{loading ? "—" : (value ?? 0).toLocaleString("en-IN")}</strong>
      <p>{detail}</p>
    </div>
  );
}

export function InvoiceTable({ invoices }: { invoices: Invoice[] }) {
  if (!invoices.length) {
    return (
      <div className={styles.emptyState}>
        <h3>No invoices yet</h3>
        <p>Upload an invoice document to start the extraction workflow.</p>
        <Button component={Link} href="/app/documents" variant="outlined">
          Upload a document
        </Button>
      </div>
    );
  }

  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Invoice</th>
            <th scope="col">Date</th>
            <th scope="col">Total</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr key={invoice.id}>
              <td>
                <span className={styles.primaryCell}>
                  {invoice.invoiceNumber || "Unnumbered invoice"}
                </span>
                <span className={styles.secondaryCell}>
                  Ref. {invoice.id.slice(0, 8).toUpperCase()}
                </span>
              </td>
              <td>{formatDate(invoice.invoiceDate)}</td>
              <td className={styles.amount}>
                {formatMoney(invoice.totalMinor, invoice.currency)}
              </td>
              <td>
                <Status status={invoice.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Status({ status }: { status: string }) {
  const tone = status.toLowerCase().includes("failed")
    ? styles.statusFailed
    : status.toLowerCase().includes("review") ||
        status.toLowerCase().includes("pending")
      ? styles.statusReview
      : status.toLowerCase().includes("validated") ||
          status.toLowerCase().includes("approved") ||
          status.toLowerCase().includes("ready")
        ? styles.statusReady
        : styles.statusNeutral;
  return (
    <span className={`${styles.status} ${tone}`}>
      <span className={styles.statusDot} aria-hidden="true" />
      {readableStatus(status)}
    </span>
  );
}

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <header className={styles.pageHeader}>
      <div>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1>{title}</h1>
        <p className={styles.lede}>{description}</p>
      </div>
      {action}
    </header>
  );
}

export function LoadingState({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`${styles.feedback}${compact ? ` ${styles.feedbackCompact}` : ""}`}
      role="status"
    >
      <CircularProgress size={20} />
      <span>Loading workspace records…</span>
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <Alert severity="error">
      {message}
      {message.toLowerCase().includes("sign in") ||
      message.toLowerCase().includes("token") ? (
        <> <Link href="/login">Sign in again</Link>.</>
      ) : null}
    </Alert>
  );
}

function CreateWorkspace() {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<WorkspaceForm>({
    resolver: zodResolver(workspaceSchema),
    defaultValues: { name: "" },
  });
  const createMutation = useMutation({
    mutationFn: (values: WorkspaceForm) =>
      apiFetch<{ organization: Organization }>("/organizations", {
        method: "POST",
        body: JSON.stringify(values),
      }),
    onSuccess: async ({ organization }) => {
      window.localStorage.setItem("ledgerai.organization", organization.id);
      await queryClient.invalidateQueries({ queryKey: ["organizations"] });
    },
  });

  return (
    <section className={styles.setupPage}>
      <p className={styles.eyebrow}>FIRST STEP</p>
      <h1>Create your workspace</h1>
      <p className={styles.lede}>
        Your invoices, documents and review decisions will be kept together
        here.
      </p>
      <form
        className={styles.workspaceForm}
        onSubmit={handleSubmit((values) => createMutation.mutate(values))}
      >
        {createMutation.isError && (
          <Alert severity="error">{errorMessage(createMutation.error)}</Alert>
        )}
        <TextField
          label="Workspace name"
          autoComplete="organization"
          fullWidth
          {...register("name")}
          error={Boolean(errors.name)}
          helperText={errors.name?.message}
        />
        <Button
          type="submit"
          variant="contained"
          disabled={createMutation.isPending}
        >
          {createMutation.isPending ? "Creating…" : "Create workspace"}
        </Button>
      </form>
    </section>
  );
}
