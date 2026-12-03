"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, TextField } from "@mui/material";
import { useForm } from "react-hook-form";
import { useState } from "react";
import { z } from "zod";
import {
  apiFetch,
  errorMessage,
  formatDate,
  readableStatus,
} from "@/lib/api";
import { LoadingState, PageHeading } from "./dashboard";
import { useOrganizationId } from "./workspace-shell";
import styles from "./finance-pages.module.css";

const endpointSchema = z.object({
  url: z.string().trim().url("Enter a valid endpoint URL."),
});

type EndpointForm = z.infer<typeof endpointSchema>;

interface Endpoint {
  id: string;
  url: string;
  enabled: boolean;
  createdAt: string;
}

interface Delivery {
  id: string;
  endpointId: string;
  eventId: string;
  eventType: string;
  status: string;
  attempts: number;
  httpStatus: number | null;
  lastError: string | null;
  createdAt: string;
  deliveredAt: string | null;
}

interface CreatedEndpoint {
  endpoint: Endpoint;
  signing_secret: string;
}

interface DeliveryList {
  deliveries: Delivery[];
  pagination: { total: number; limit: number; offset: number };
}

export function Webhooks() {
  const { organizationId, preview, ready, hasOrganizations, loadError } =
    useOrganizationId();
  const queryClient = useQueryClient();
  const [created, setCreated] = useState<CreatedEndpoint | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EndpointForm>({
    resolver: zodResolver(endpointSchema),
    defaultValues: { url: "" },
  });

  const endpointsQuery = useQuery({
    queryKey: ["webhook-endpoints", organizationId],
    queryFn: () => apiFetch<{ endpoints: Endpoint[] }>("/webhooks/endpoints"),
    enabled: Boolean(organizationId),
  });
  const deliveriesQuery = useQuery({
    queryKey: ["webhook-deliveries", organizationId],
    queryFn: () =>
      apiFetch<DeliveryList>("/webhooks/deliveries?limit=20&offset=0"),
    enabled: Boolean(organizationId),
  });

  const createMutation = useMutation({
    mutationFn: (values: EndpointForm) =>
      apiFetch<CreatedEndpoint>("/webhooks/endpoints", {
        method: "POST",
        body: JSON.stringify(values),
      }),
    onSuccess: async (result) => {
      setCreated(result);
      setCopyMessage(null);
      reset();
      await queryClient.invalidateQueries({
        queryKey: ["webhook-endpoints", organizationId],
      });
    },
  });

  const copySecret = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.signing_secret);
      setCopyMessage("Signing secret copied.");
    } catch {
      setCopyMessage("Clipboard access failed. Select and copy the secret manually.");
    }
  };

  const endpoints = endpointsQuery.data?.endpoints ?? [];
  const endpointNames = new Map(endpoints.map((endpoint) => [endpoint.id, endpoint.url]));

  return (
    <div className={styles.page}>
      <PageHeading
        eyebrow="INTEGRATIONS / EVENT DELIVERY"
        title="Webhooks"
        description="Send LedgerAI event notifications to your systems and monitor recent delivery attempts."
      />

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2>Register an endpoint</h2>
        </div>
        <div className={styles.panelBody}>
          {preview && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Sample preview is read-only. Sign in to register a webhook.
            </Alert>
          )}
          <form
            className={styles.form}
            onSubmit={handleSubmit((values) => createMutation.mutate(values))}
          >
            <TextField
              label="Endpoint URL"
              placeholder="https://example.com/webhooks/ledgerai"
              fullWidth
              {...register("url")}
              error={Boolean(errors.url)}
              helperText={errors.url?.message ?? "The signing secret is shown only once."}
            />
            {createMutation.isError && (
              <Alert severity="error">
                {errorMessage(createMutation.error)}
              </Alert>
            )}
            <div className={styles.formActions}>
              <Button
                type="submit"
                variant="contained"
                disabled={
                  preview ||
                  !organizationId ||
                  createMutation.isPending
                }
              >
                {createMutation.isPending ? "Registering…" : "Register endpoint"}
              </Button>
            </div>
          </form>
          {created && (
            <div className={styles.secretBox} role="status" style={{ marginTop: 16 }}>
              <strong>Copy this signing secret now</strong>
              <code>{created.signing_secret}</code>
              <p className={styles.secretNote}>
                LedgerAI will not show this secret again. Store it securely in your
                integration configuration.
              </p>
              <div className={styles.formActions}>
                <Button size="small" variant="outlined" onClick={copySecret}>
                  Copy secret
                </Button>
                {copyMessage && <span className={styles.helper}>{copyMessage}</span>}
              </div>
            </div>
          )}
        </div>
      </section>

      {loadError ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {loadError}
        </Alert>
      ) : !ready ? (
        <LoadingState />
      ) : !hasOrganizations ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          Create a workspace before configuring webhook delivery.
        </Alert>
      ) : (
        <>
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Endpoints</h2>
              <span className={styles.pill}>{endpoints.length} registered</span>
            </div>
            {endpointsQuery.isPending ? (
              <LoadingState compact />
            ) : endpointsQuery.isError ? (
              <Alert severity="error" sx={{ m: 2 }}>
                Could not load endpoints: {errorMessage(endpointsQuery.error)}
              </Alert>
            ) : endpoints.length === 0 ? (
              <div className={styles.empty}>
                <h3>No endpoints registered</h3>
                <p>Register an endpoint to receive event notifications.</p>
              </div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">URL</th>
                      <th scope="col">Status</th>
                      <th scope="col">Added</th>
                    </tr>
                  </thead>
                  <tbody>
                    {endpoints.map((endpoint) => (
                      <tr key={endpoint.id}>
                        <td className={styles.strong}>{endpoint.url}</td>
                        <td>
                          <span
                            className={`${styles.pill} ${endpoint.enabled ? styles.pillSuccess : styles.pillError}`}
                          >
                            {endpoint.enabled ? "Enabled" : "Disabled"}
                          </span>
                        </td>
                        <td>{formatDate(endpoint.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Recent deliveries</h2>
              <span className={styles.pill}>
                {deliveriesQuery.data?.pagination.total ?? "—"} total
              </span>
            </div>
            {deliveriesQuery.isPending ? (
              <LoadingState compact />
            ) : deliveriesQuery.isError ? (
              <Alert severity="error" sx={{ m: 2 }}>
                Could not load delivery history: {errorMessage(deliveriesQuery.error)}
              </Alert>
            ) : deliveriesQuery.data.deliveries.length === 0 ? (
              <div className={styles.empty}>
                <h3>No deliveries recorded</h3>
                <p>Delivery attempts will appear here when an event is sent.</p>
              </div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Event</th>
                      <th scope="col">Endpoint</th>
                      <th scope="col">Status</th>
                      <th scope="col">Attempts</th>
                      <th scope="col">Last response</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deliveriesQuery.data.deliveries.map((delivery) => (
                      <tr key={delivery.id}>
                        <td>
                          <span className={styles.strong}>{delivery.eventType}</span>
                          <span className={styles.subtle}>{formatDate(delivery.createdAt)}</span>
                        </td>
                        <td>
                          {endpointNames.get(delivery.endpointId) ??
                            delivery.endpointId.slice(0, 8)}
                        </td>
                        <td>
                          <DeliveryStatus status={delivery.status} />
                          {delivery.lastError && (
                            <span className={styles.subtle}>{delivery.lastError}</span>
                          )}
                        </td>
                        <td>{delivery.attempts}</td>
                        <td>
                          {delivery.httpStatus ?? "—"}
                          {delivery.deliveredAt && (
                            <span className={styles.subtle}>
                              Delivered {formatDate(delivery.deliveredAt)}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function DeliveryStatus({ status }: { status: string }) {
  const tone =
    status === "DELIVERED"
      ? styles.pillSuccess
      : status === "FAILED"
        ? styles.pillError
        : styles.pillWarning;
  return (
    <span className={`${styles.pill} ${tone}`}>
      {readableStatus(status)}
    </span>
  );
}
