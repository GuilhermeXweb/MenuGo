import assert from "node:assert/strict";
import test from "node:test";
import {
  createOrderSchema,
  productSchema,
  registerSchema,
} from "../dist/validation.js";

test("restaurant registration normalizes email and accepts a valid public slug", () => {
  const result = registerSchema.safeParse({
    restaurantName: "MenuGo Demo",
    slug: "menugo-demo",
    ownerName: "Owner Name",
    email: "OWNER@EXAMPLE.COM",
    password: "a-secure-password",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.email, "owner@example.com");
  }
});

test("registration rejects malformed slugs and short passwords", () => {
  const result = registerSchema.safeParse({
    restaurantName: "MenuGo Demo",
    slug: "MenuGo Demo!",
    ownerName: "Owner Name",
    email: "owner@example.com",
    password: "short",
  });

  assert.equal(result.success, false);
});

test("order validation requires distinct product IDs and bounded quantities", () => {
  const repeatedProduct = createOrderSchema.safeParse({
    tableId: "00000000-0000-4000-8000-000000000001",
    items: [
      { productId: "00000000-0000-4000-8000-000000000002", quantity: 1 },
      { productId: "00000000-0000-4000-8000-000000000002", quantity: 2 },
    ],
  });
  const excessiveQuantity = createOrderSchema.safeParse({
    tableId: "00000000-0000-4000-8000-000000000001",
    items: [{ productId: "00000000-0000-4000-8000-000000000002", quantity: 100 }],
  });

  assert.equal(repeatedProduct.success, false);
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
