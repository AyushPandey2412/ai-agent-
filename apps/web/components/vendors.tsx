"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, TextField } from "@mui/material";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  apiFetch,
  errorMessage,
  formatDate,
} from "@/lib/api";
import { LoadingState, PageHeading } from "./dashboard";
import { useOrganizationId } from "./workspace-shell";
import styles from "./finance-pages.module.css";

const vendorSchema = z.object({
  name: z.string().trim().min(1, "Enter a vendor name.").max(255),
  gstin: z
    .string()
    .trim()
    .max(15, "GSTIN must be 15 characters.")
    .refine((value) => !value || value.length === 15, {
      message: "GSTIN must be 15 characters.",
    }),
  address: z.string().trim().max(1000, "Address is too long."),
});

type VendorForm = z.infer<typeof vendorSchema>;

interface Vendor {
  id: string;
  normalizedName: string;
  gstin: string | null;
  address: string | null;
  createdAt: string;
}

interface VendorList {
  vendors: Vendor[];
  pagination: { total: number; limit: number; offset: number };
}

export function Vendors() {
  const { organizationId, preview, ready, hasOrganizations, loadError } =
    useOrganizationId();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<VendorForm>({
    resolver: zodResolver(vendorSchema),
    defaultValues: { name: "", gstin: "", address: "" },
  });

  const vendorsQuery = useQuery({
    queryKey: ["vendors", organizationId],
    queryFn: () => apiFetch<VendorList>("/vendors?limit=100&offset=0"),
    enabled: Boolean(organizationId),
  });
  const createMutation = useMutation({
    mutationFn: (values: VendorForm) => {
      const { gstin, address, ...required } = values;
      return apiFetch<{ vendor: Vendor }>("/vendors", {
        method: "POST",
        body: JSON.stringify({
          ...required,
          ...(gstin ? { gstin } : {}),
          ...(address ? { address } : {}),
        }),
      });
    },
    onSuccess: async () => {
      reset();
      await queryClient.invalidateQueries({ queryKey: ["vendors", organizationId] });
    },
  });

  return (
    <div className={styles.page}>
      <PageHeading
        eyebrow="MASTER DATA / COUNTERPARTIES"
        title="Vendors"
        description="Keep supplier names, GSTINs and addresses organized for consistent invoice operations."
      />

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2>Add a vendor</h2>
        </div>
        <div className={styles.panelBody}>
          {preview && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Sample preview is read-only. Sign in to create vendors.
            </Alert>
          )}
          <form
            className={styles.form}
            onSubmit={handleSubmit((values) => createMutation.mutate(values))}
          >
            <div className={styles.formGrid}>
              <TextField
                label="Vendor name"
                fullWidth
                {...register("name")}
                error={Boolean(errors.name)}
                helperText={errors.name?.message}
              />
              <TextField
                label="GSTIN (optional)"
                fullWidth
                inputProps={{ maxLength: 15, style: { textTransform: "uppercase" } }}
                {...register("gstin")}
                error={Boolean(errors.gstin)}
                helperText={errors.gstin?.message ?? "15 characters"}
              />
              <TextField
                label="Address (optional)"
                fullWidth
                className={styles.fullWidth}
                multiline
                minRows={2}
                {...register("address")}
                error={Boolean(errors.address)}
                helperText={errors.address?.message}
              />
            </div>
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
                {createMutation.isPending ? "Saving…" : "Add vendor"}
              </Button>
            </div>
          </form>
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2>Vendor directory</h2>
          <span className={styles.pill}>
            {vendorsQuery.data?.pagination.total ?? "—"} records
          </span>
        </div>
        {loadError ? (
          <Alert severity="error" sx={{ m: 2 }}>
            {loadError}
          </Alert>
        ) : !ready ? (
          <LoadingState compact />
        ) : !hasOrganizations ? (
          <Alert severity="info" sx={{ m: 2 }}>
            Create a workspace before managing vendors.
          </Alert>
        ) : vendorsQuery.isPending ? (
          <LoadingState compact />
        ) : vendorsQuery.isError ? (
          <Alert severity="error" sx={{ m: 2 }}>
            Could not load vendors: {errorMessage(vendorsQuery.error)}
          </Alert>
        ) : vendorsQuery.data.vendors.length === 0 ? (
          <div className={styles.empty}>
            <h3>No vendors yet</h3>
            <p>Add a vendor to make supplier records easier to recognize.</p>
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Vendor</th>
                  <th scope="col">GSTIN</th>
                  <th scope="col">Address</th>
                  <th scope="col">Added</th>
                </tr>
              </thead>
              <tbody>
                {vendorsQuery.data.vendors.map((vendor) => (
                  <tr key={vendor.id}>
                    <td className={styles.strong}>{vendor.normalizedName}</td>
                    <td>{vendor.gstin || "—"}</td>
                    <td>{vendor.address || "—"}</td>
                    <td>{formatDate(vendor.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
