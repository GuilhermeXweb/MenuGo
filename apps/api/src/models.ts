import mongoose from "mongoose";
import {
  model,
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";

export const UserRole = {
  OWNER: "OWNER",
  MANAGER: "MANAGER",
  KITCHEN: "KITCHEN",
  SERVER: "SERVER",
} as const;

export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const OrderStatus = {
  RECEIVED: "RECEIVED",
  PREPARING: "PREPARING",
  READY: "READY",
  DELIVERED: "DELIVERED",
  CANCELLED: "CANCELLED",
} as const;

const commonOptions = {
  timestamps: true,
  toJSON: {
    virtuals: true,
    transform: (_document: unknown, result: Record<string, unknown>) => {
      result.id = String(result._id);
      delete result._id;
      delete result.__v;
      return result;
    },
  },
};

const restaurantSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, maxlength: 2000 },
    logoUrl: { type: String, maxlength: 2048 },
    phone: { type: String, maxlength: 30 },
    email: { type: String, maxlength: 254 },
    receivingOrders: { type: Boolean, default: true },
    menuMessage: { type: String, maxlength: 500, default: "" },
    estimatedPreparationMinutes: { type: Number, min: 1, max: 180, default: null },
  },
  commonOptions,
);
restaurantSchema.index({ slug: 1 }, { unique: true });

const userSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: "Restaurant", required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(UserRole), default: UserRole.OWNER },
    active: { type: Boolean, default: true },
  },
  commonOptions,
);
userSchema.index({ restaurantId: 1, email: 1 }, { unique: true });
userSchema.index({ email: 1 }, { unique: true, name: "email_unique" });
userSchema.index({ restaurantId: 1, role: 1 });

const userSessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    expiresAt: { type: Date, required: true },
  },
  { ...commonOptions, versionKey: false },
);
userSessionSchema.index({ userId: 1, expiresAt: 1 });
userSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const categorySchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: "Restaurant", required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0, min: 0, max: 10000 },
  },
  commonOptions,
);
categorySchema.index({ restaurantId: 1, name: 1 }, { unique: true });
categorySchema.index({ restaurantId: 1, active: 1, sortOrder: 1 });

const productSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: "Restaurant", required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, maxlength: 1000 },
    priceCents: { type: Number, required: true, min: 0, max: 100_000_000 },
    sortOrder: { type: Number, default: 0, min: 0, max: 10000 },
    imageUrl: { type: String, maxlength: 2048 },
    active: { type: Boolean, default: true },
    available: { type: Boolean, default: true },
  },
  commonOptions,
);
productSchema.index({ restaurantId: 1, categoryId: 1, active: 1, available: 1, sortOrder: 1 });

const diningTableSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: "Restaurant", required: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    accountGroupId: { type: Schema.Types.ObjectId, ref: "DiningTable", default: null },
    active: { type: Boolean, default: true },
    accountClosedAt: { type: Date, default: null },
    accountClosures: {
      type: [
        new Schema(
          {
            closedAt: { type: Date, required: true },
            closedById: { type: Schema.Types.ObjectId, ref: "User", required: true },
            closedByName: { type: String, required: true, maxlength: 100 },
            orderCount: { type: Number, required: true, min: 0 },
            totalCents: { type: Number, required: true, min: 0 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  commonOptions,
);
diningTableSchema.index({ restaurantId: 1, name: 1 }, { unique: true });
diningTableSchema.index({ restaurantId: 1, active: 1 });
diningTableSchema.index({ restaurantId: 1, accountGroupId: 1, active: 1 });

const orderItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true },
    unitPriceCents: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1, max: 99 },
    note: { type: String, maxlength: 300 },
  },
  { _id: false },
);

const orderStatusHistorySchema = new Schema(
  {
    status: { type: String, enum: Object.values(OrderStatus), required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User" },
    actorName: { type: String, maxlength: 100 },
    reason: { type: String, maxlength: 500 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: "Restaurant", required: true },
    tableId: { type: Schema.Types.ObjectId, ref: "DiningTable", required: true },
    tableName: { type: String, required: true },
    publicNumber: { type: Number, required: true },
    trackingToken: { type: String, required: true },
    idempotencyKey: { type: String, required: true },
    idempotencyHash: { type: String, required: true },
    status: {
      type: String,
      enum: Object.values(OrderStatus),
      default: OrderStatus.RECEIVED,
    },
    totalCents: { type: Number, required: true, min: 0 },
    estimatedPreparationMinutes: { type: Number, min: 1, max: 180, default: null },
    items: { type: [orderItemSchema], required: true },
    statusHistory: { type: [orderStatusHistorySchema], required: true },
  },
  commonOptions,
);
orderSchema.index({ restaurantId: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ restaurantId: 1, createdAt: -1 });
orderSchema.index({ restaurantId: 1, status: 1, createdAt: 1 });
orderSchema.index({ tableId: 1, createdAt: -1 });
orderSchema.index({ trackingToken: 1 }, { unique: true });
orderSchema.index({ restaurantId: 1, publicNumber: 1 }, { unique: true });

const orderSequenceSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: "Restaurant", required: true },
    value: { type: Number, required: true, default: 0 },
  },
  { timestamps: false },
);
orderSequenceSchema.index({ restaurantId: 1 }, { unique: true });

const tableMergeRequestSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: "Restaurant", required: true },
    sourceTableId: { type: Schema.Types.ObjectId, ref: "DiningTable", required: true },
    targetTableId: { type: Schema.Types.ObjectId, ref: "DiningTable", required: true },
    sourceTableName: { type: String, required: true, maxlength: 40 },
    targetTableName: { type: String, required: true, maxlength: 40 },
    status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING" },
    resolvedAt: { type: Date, default: null },
    resolvedById: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true },
);
tableMergeRequestSchema.index({ restaurantId: 1, status: 1, createdAt: -1 });

type ModelFor<T extends Schema> = Model<InferSchemaType<T>>;

export const RestaurantModel: ModelFor<typeof restaurantSchema> =
  (mongoose.models.Restaurant as ModelFor<typeof restaurantSchema> | undefined) ??
  model<InferSchemaType<typeof restaurantSchema>>("Restaurant", restaurantSchema);
export const UserModel: ModelFor<typeof userSchema> =
  (mongoose.models.User as ModelFor<typeof userSchema> | undefined) ??
  model<InferSchemaType<typeof userSchema>>("User", userSchema);
export const UserSessionModel: ModelFor<typeof userSessionSchema> =
  (mongoose.models.UserSession as ModelFor<typeof userSessionSchema> | undefined) ??
  model<InferSchemaType<typeof userSessionSchema>>("UserSession", userSessionSchema);
export const CategoryModel: ModelFor<typeof categorySchema> =
  (mongoose.models.Category as ModelFor<typeof categorySchema> | undefined) ??
  model<InferSchemaType<typeof categorySchema>>("Category", categorySchema);
export const ProductModel: ModelFor<typeof productSchema> =
  (mongoose.models.Product as ModelFor<typeof productSchema> | undefined) ??
  model<InferSchemaType<typeof productSchema>>("Product", productSchema);
export const DiningTableModel: ModelFor<typeof diningTableSchema> =
  (mongoose.models.DiningTable as ModelFor<typeof diningTableSchema> | undefined) ??
  model<InferSchemaType<typeof diningTableSchema>>("DiningTable", diningTableSchema);
export const OrderModel: ModelFor<typeof orderSchema> =
  (mongoose.models.Order as ModelFor<typeof orderSchema> | undefined) ??
  model<InferSchemaType<typeof orderSchema>>("Order", orderSchema);
export const OrderSequenceModel: ModelFor<typeof orderSequenceSchema> =
  (mongoose.models.OrderSequence as ModelFor<typeof orderSequenceSchema> | undefined) ??
  model<InferSchemaType<typeof orderSequenceSchema>>("OrderSequence", orderSequenceSchema);
export const TableMergeRequestModel: ModelFor<typeof tableMergeRequestSchema> =
  (mongoose.models.TableMergeRequest as ModelFor<typeof tableMergeRequestSchema> | undefined) ??
  model<InferSchemaType<typeof tableMergeRequestSchema>>("TableMergeRequest", tableMergeRequestSchema);
