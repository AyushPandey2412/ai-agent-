import type { Sequelize } from "sequelize";
import { initInvoiceItemModel, InvoiceItem } from "./models/invoice-item.model.js";
import { initInvoiceModel, Invoice } from "./models/invoice.model.js";
import {
  initOrganizationMemberModel,
  OrganizationMember,
} from "./models/organization-member.model.js";
import {
  initOrganizationModel,
  Organization,
} from "./models/organization.model.js";
import { initUserModel, User } from "./models/user.model.js";
import { initVendorModel, Vendor } from "./models/vendor.model.js";

/**
 * Initializes all Sequelize models and registers their associations.
 */
export function initDatabaseModels(sequelize: Sequelize): void {
  initUserModel(sequelize);
  initOrganizationModel(sequelize);
  initOrganizationMemberModel(sequelize);
  initVendorModel(sequelize);
  initInvoiceModel(sequelize);
  initInvoiceItemModel(sequelize);

  Organization.hasMany(OrganizationMember, {
    foreignKey: "organizationId",
    as: "members",
  });
  OrganizationMember.belongsTo(Organization, {
    foreignKey: "organizationId",
    as: "organization",
  });

  User.hasMany(OrganizationMember, {
    foreignKey: "userId",
    as: "memberships",
  });
  OrganizationMember.belongsTo(User, {
    foreignKey: "userId",
    as: "user",
  });

  Organization.hasMany(Vendor, {
    foreignKey: "organizationId",
    as: "vendors",
  });
  Vendor.belongsTo(Organization, {
    foreignKey: "organizationId",
    as: "organization",
  });

  Organization.hasMany(Invoice, {
    foreignKey: "organizationId",
    as: "invoices",
  });
  Invoice.belongsTo(Organization, {
    foreignKey: "organizationId",
    as: "organization",
  });

  Vendor.hasMany(Invoice, {
    foreignKey: "vendorId",
    as: "invoices",
  });
  Invoice.belongsTo(Vendor, {
    foreignKey: "vendorId",
    as: "vendor",
  });

  Invoice.hasMany(InvoiceItem, {
    foreignKey: "invoiceId",
    as: "items",
  });
  InvoiceItem.belongsTo(Invoice, {
    foreignKey: "invoiceId",
    as: "invoice",
  });
}
