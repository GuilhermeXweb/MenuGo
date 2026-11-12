import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";

if (process.env.TEST_MONGODB_URI) {
  process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
}

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI or TEST_MONGODB_URI must be set to run API integration tests.");
}

process.env.SESSION_SECRET ??= "integration-test-secret-that-is-longer-than-thirty-two-characters";

const [{ app }, database, models] = await Promise.all([
  import("../dist/app.js"),
  import("../dist/database.js"),
  import("../dist/models.js"),
]);

await database.connectDatabase();

test("authenticated restaurant workflows, tenant isolation, and idempotent orders", async () => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const createdRestaurantIds = [];
  let cookies;

  async function request(path, options = {}, cookie) {
    const headers = new Headers(options.headers);
    if (cookie) headers.set("Cookie", cookie);
    if (options.body && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    return fetch(`${baseUrl}${path}`, { ...options, headers });
  }

  async function register(slug) {
    const response = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        restaurantName: `Test Restaurant ${suffix}`,
        slug,
        ownerName: "Test Owner",
        email: `owner-${suffix}@example.test`,
        password: "A-strong-password-123",
      }),
    });
    assert.equal(response.status, 201);
    assert.match(response.headers.get("set-cookie") ?? "", /^menugo_session=/);
    const body = await response.json();
    assert.equal("passwordHash" in body.data.user, false);
    return {
      body,
      cookie: response.headers.get("set-cookie").split(";")[0],
    };
  }

  try {
    const health = await request("/health");
    assert.equal(health.status, 200);
    const ready = await request("/ready");
    assert.equal(ready.status, 200);

    const unauthenticated = await request("/api/categories");
    assert.equal(unauthenticated.status, 401);

    const first = await register(`test-${suffix}-one`);
    const second = await register(`test-${suffix}-two`);
    const firstRestaurantId = first.body.data.restaurant.id;
    const secondRestaurantId = second.body.data.restaurant.id;
    createdRestaurantIds.push(firstRestaurantId, secondRestaurantId);
    cookies = first.cookie;

    const firstUser = await models.UserModel.findOne({ restaurantId: firstRestaurantId })
      .select("+passwordHash");
    const secondUser = await models.UserModel.findOne({ restaurantId: secondRestaurantId });
    assert.ok(firstUser);
    assert.ok(secondUser);
    assert.notEqual(firstUser.passwordHash, "A-strong-password-123");

    const me = await request("/api/auth/me", {}, cookies);
    assert.equal(me.status, 200);
    assert.equal((await me.json()).data.restaurant.id, firstRestaurantId);

    const categoryResponse = await request(
      "/api/categories",
      { method: "POST", body: JSON.stringify({ name: `Meals ${suffix}` }) },
      cookies,
    );
    assert.equal(categoryResponse.status, 201);
    const category = (await categoryResponse.json()).data;

    const productResponse = await request(
      "/api/products",
      {
        method: "POST",
        body: JSON.stringify({
          categoryId: category.id,
          name: "Test Dish",
          priceCents: 1590,
        }),
      },
      cookies,
    );
    assert.equal(productResponse.status, 201);
    const product = (await productResponse.json()).data;

    const tableResponse = await request(
      "/api/tables",
      { method: "POST", body: JSON.stringify({ name: `Table ${suffix}` }) },
      cookies,
    );
    assert.equal(tableResponse.status, 201);
    const table = (await tableResponse.json()).data;

    const crossRestaurantCategory = await request("/api/categories", {}, second.cookie);
    assert.deepEqual((await crossRestaurantCategory.json()).data, []);

    const crossRestaurantUpdate = await request(
      `/api/categories/${category.id}`,
      { method: "PATCH", body: JSON.stringify({ name: "Stolen category" }) },
      second.cookie,
    );
    assert.equal(crossRestaurantUpdate.status, 404);

    const foreignCategory = await request(
      "/api/products",
      {
        method: "POST",
        body: JSON.stringify({
          categoryId: category.id,
          name: "Invalid Cross-Restaurant Dish",
          priceCents: 100,
        }),
      },
      second.cookie,
    );
    assert.equal(foreignCategory.status, 400);

    const orderPayload = {
      tableId: table.id,
      items: [{ productId: product.id, quantity: 2, note: "No onion" }],
    };
    const idempotencyKey = `order-${suffix}`;
    const orderResponse = await request("/api/public/orders", {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(orderPayload),
    });
    assert.equal(orderResponse.status, 201);
    const orderBody = await orderResponse.json();
    assert.equal(orderBody.data.totalCents, 3180);
    assert.equal(orderBody.data.items[0].productName, "Test Dish");
    assert.equal(orderBody.data.items[0].unitPriceCents, 1590);
    assert.equal(orderBody.data.items[0].note, "No onion");
    assert.equal(orderBody.data.statusHistory.length, 1);
    assert.ok(orderBody.data.publicNumber > 0);

    await models.ProductModel.findByIdAndUpdate(product.id, {
      name: "Renamed Dish",
      priceCents: 2990,
    });

    const duplicateResponse = await request("/api/public/orders", {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(orderPayload),
    });
    assert.equal(duplicateResponse.status, 200);
    const duplicateBody = await duplicateResponse.json();
    assert.equal(duplicateBody.duplicate, true);
    assert.equal(duplicateBody.data.id, orderBody.data.id);
    assert.equal(duplicateBody.data.items[0].productName, "Test Dish");
    assert.equal(duplicateBody.data.items[0].unitPriceCents, 1590);

    const reusedKeyResponse = await request("/api/public/orders", {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({
        ...orderPayload,
        items: [{ productId: product.id, quantity: 1 }],
      }),
    });
    assert.equal(reusedKeyResponse.status, 409);

    const unavailableResponse = await request("/api/public/orders", {
      method: "POST",
      headers: { "Idempotency-Key": `unavailable-${suffix}` },
      body: JSON.stringify({
        tableId: table.id,
        items: [{ productId: "0123456789abcdef01234567", quantity: 1 }],
      }),
    });
    assert.equal(unavailableResponse.status, 409);

    const missingKeyResponse = await request("/api/public/orders", {
      method: "POST",
      body: JSON.stringify(orderPayload),
    });
    assert.equal(missingKeyResponse.status, 400);

    const loginResponse = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        restaurantSlug: `test-${suffix}-one`,
        email: `owner-${suffix}@example.test`,
        password: "incorrect-password",
      }),
    });
    assert.equal(loginResponse.status, 401);

    const validLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        restaurantSlug: `test-${suffix}-one`,
        email: `owner-${suffix}@example.test`,
        password: "A-strong-password-123",
      }),
    });
    assert.equal(validLogin.status, 200);
    const validLoginCookie = validLogin.headers.get("set-cookie").split(";")[0];
    const logoutResponse = await request(
      "/api/auth/logout",
      { method: "POST" },
      validLoginCookie,
    );
    assert.equal(logoutResponse.status, 204);
    const revokedSessionAccess = await request("/api/auth/me", {}, validLoginCookie);
    assert.equal(revokedSessionAccess.status, 401);

    const logoutFirst = await request(
      "/api/auth/logout",
      { method: "POST" },
      first.cookie,
    );
    assert.equal(logoutFirst.status, 204);
    cookies = undefined;

    await models.UserModel.updateOne(
      { _id: secondUser._id },
      { $set: { role: "KITCHEN" } },
    );
    const kitchenLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        restaurantSlug: `test-${suffix}-two`,
        email: `owner-${suffix}@example.test`,
        password: "A-strong-password-123",
      }),
    });
    assert.equal(kitchenLogin.status, 200);
    const kitchenCategories = await request(
      "/api/categories",
      {},
      kitchenLogin.headers.get("set-cookie").split(";")[0],
    );
    assert.equal(kitchenCategories.status, 403);
  } finally {
    if (cookies) {
      await request("/api/auth/logout", { method: "POST" }, cookies);
    }
    const restaurantFilter = { restaurantId: { $in: createdRestaurantIds } };
    const users = await models.UserModel.find(restaurantFilter).select("_id");
    const userIds = users.map((user) => user._id);
    await Promise.all([
      models.UserSessionModel.deleteMany({ userId: { $in: userIds } }),
      models.OrderModel.deleteMany(restaurantFilter),
      models.OrderSequenceModel.deleteMany(restaurantFilter),
      models.ProductModel.deleteMany(restaurantFilter),
      models.CategoryModel.deleteMany(restaurantFilter),
      models.DiningTableModel.deleteMany(restaurantFilter),
      models.UserModel.deleteMany(restaurantFilter),
      models.RestaurantModel.deleteMany({ _id: { $in: createdRestaurantIds } }),
    ]);
    server.close();
    await once(server, "close").catch(() => undefined);
    await database.disconnectDatabase();
  }
});
