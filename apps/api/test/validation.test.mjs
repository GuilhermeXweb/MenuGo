import assert from "node:assert/strict";
import test from "node:test";
import {
  createOrderSchema,
  dashboardQuerySchema,
  loginSchema,
  productSchema,
  publicMenuParamsSchema,
  registerSchema,
  restaurantSettingsSchema,
  trackingParamsSchema,
} from "../dist/validation.js";

test("restaurant registration does not require a public slug and normalizes email", () => {
  const result = registerSchema.safeParse({
    restaurantName: "MenuGo Demo",
    ownerName: "Owner Name",
    email: "OWNER@EXAMPLE.COM",
    password: "a-secure-password",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.email, "owner@example.com");
  }
});

test("registration rejects short passwords", () => {
  const result = registerSchema.safeParse({
    restaurantName: "MenuGo Demo",
    ownerName: "Owner Name",
    email: "owner@example.com",
    password: "short",
  });

  assert.equal(result.success, false);
});

test("login accepts email and password without a restaurant identifier", () => {
  const result = loginSchema.safeParse({
    email: "OWNER@EXAMPLE.COM",
    password: "a-secure-password",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.email, "owner@example.com");
  }
});

test("order validation supports notes on separate lines and bounds quantities", () => {
  const repeatedProduct = createOrderSchema.safeParse({
    tableId: "000000000000000000000001",
    items: [
      { productId: "0123456789abcdef01234567", quantity: 1, note: "Sem cebola" },
      { productId: "0123456789abcdef01234567", quantity: 2, note: "Com cebola" },
    ],
  });
  const excessiveQuantity = createOrderSchema.safeParse({
    tableId: "0123456789abcdef01234567",
    items: [{ productId: "abcdefabcdefabcdefabcdef", quantity: 100 }],
  });

  assert.equal(repeatedProduct.success, true);
  assert.equal(excessiveQuantity.success, false);
});

test("product prices must be non-negative integer cents", () => {
  const valid = productSchema.safeParse({
    categoryId: "0123456789abcdef01234567",
    name: "Prato",
    priceCents: 1590,
  });
  const invalid = productSchema.safeParse({
    categoryId: "0123456789abcdef01234567",
    name: "Prato",
    priceCents: 15.9,
  });

  assert.equal(valid.success, true);
  assert.equal(invalid.success, false);
});

test("restaurant settings accept nullable public details and reject invalid URLs", () => {
  const valid = restaurantSettingsSchema.safeParse({
    name: "MenuGo Demo",
    logoUrl: null,
    email: null,
    receivingOrders: false,
    menuMessage: "Bem-vindo!",
  });
  const invalid = restaurantSettingsSchema.safeParse({
    name: "MenuGo Demo",
    logoUrl: "not-a-url",
  });
  const invalidEstimate = restaurantSettingsSchema.safeParse({
    name: "MenuGo Demo",
    estimatedPreparationMinutes: 181,
  });

  assert.equal(valid.success, true);
  assert.equal(invalid.success, false);
  assert.equal(invalidEstimate.success, false);
});

test("dashboard accepts an ISO date filter and rejects malformed dates", () => {
  assert.equal(dashboardQuerySchema.safeParse({ date: "2026-11-12" }).success, true);
  assert.equal(dashboardQuerySchema.safeParse({ date: "12/11/2026" }).success, false);
});

test("public menu and tracking routes validate their identifiers", () => {
  assert.equal(
    publicMenuParamsSchema.safeParse({
      slug: "menu-go",
      tableId: "0123456789abcdef01234567",
    }).success,
    true,
  );
  assert.equal(
    trackingParamsSchema.safeParse({
      trackingToken: "a0b1c2d3-e4f5-4a6b-8c9d-0e1f2a3b4c5d",
    }).success,
    true,
  );
  assert.equal(
    trackingParamsSchema.safeParse({ trackingToken: "short" }).success,
    false,
  );
});
