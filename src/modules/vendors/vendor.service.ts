import { Vendor } from "../../database/models/vendor.model.js";
import { notFoundError } from "../../shared/errors.js";
import type { CreateVendorInput, ListVendorsQuery } from "./vendor.types.js";

export function normalizeVendorName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toUpperCase();
}

export class VendorService {
  async create(organizationId: string, input: CreateVendorInput) {
    return Vendor.create({
      organizationId,
      normalizedName: normalizeVendorName(input.name),
      gstin: input.gstin ?? null,
      address: input.address ?? null,
    });
  }

  async list(organizationId: string, query: ListVendorsQuery) {
    const { rows, count } = await Vendor.findAndCountAll({
      where: { organizationId },
      order: [["createdAt", "DESC"]],
      limit: query.limit,
      offset: query.offset,
    });
    return {
      vendors: rows,
      pagination: { total: count, limit: query.limit, offset: query.offset },
    };
  }

  async getById(organizationId: string, id: string) {
    const vendor = await Vendor.findOne({
      where: { id, organizationId },
    });
    if (!vendor) {
      throw notFoundError("Vendor not found");
    }
    return vendor;
  }
}
