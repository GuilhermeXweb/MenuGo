import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";

if (process.env.TEST_MONGODB_URI) {
  process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
}

process.env.NODE_ENV = "production";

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

  async function register(email) {
    const response = await request("/api/auth/register", {
      method: "POST",
      headers: { Forwarded: "for=203.0.113.1;proto=https;host=example.test" },
      body: JSON.stringify({
        restaurantName: `Test Restaurant ${suffix}`,
        ownerName: "Test Owner",
        email,
        password: "A-strong-password-123",
      }),
    });
    assert.equal(response.status, 201);
    const setCookie = response.headers.get("set-cookie") ?? "";
    assert.match(setCookie, /^menugo_session=/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    assert.match(setCookie, /Secure/i);
    const body = await response.json();
    assert.equal("passwordHash" in body.data.user, false);
    return {
      body,
      cookie: response.headers.get("set-cookie").split(";")[0],
    };
    const pausedOrderResponse = await request(
      "/api/restaurant",
      { method: "PATCH", body: JSON.stringify({ receivingOrders: false }) },
      cookies,
    );
    assert.equal(pausedOrderResponse.status, 200);
    const pausedOrderAttempt = await request("/api/public/orders", {
      method: "POST",
      headers: { "Idempotency-Key": `paused-${suffix}` },
      body: JSON.stringify(orderPayload),
    });
    assert.equal(pausedOrderAttempt.status, 409);
    assert.equal((await pausedOrderAttempt.json()).error.code, "ORDERS_PAUSED");
    const resumedOrders = await request(
      "/api/restaurant",
      { method: "PATCH", body: JSON.stringify({ receivingOrders: true }) },
      cookies,
    );
    assert.equal(resumedOrders.status, 200);
  }

  try {
    const health = await request("/health");
    assert.equal(health.status, 200);
    assert.equal(health.headers.get("x-powered-by"), null);
    assert.equal(health.headers.get("x-content-type-options"), "nosniff");
    assert.equal(health.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
    const contentSecurityPolicy = health.headers.get("content-security-policy") ?? "";
    assert.match(contentSecurityPolicy, /img-src 'self' data: https:/);
    assert.match(contentSecurityPolicy, /object-src 'none'/);
    const ready = await request("/ready");
    assert.equal(ready.status, 200);

    const unauthenticated = await request("/api/categories");
    assert.equal(unauthenticated.status, 401);
    const unauthenticatedMutation = await request("/api/categories", {
      method: "POST",
      body: JSON.stringify({ name: "Unauthorized category" }),
    });
    assert.equal(unauthenticatedMutation.status, 401);

    const first = await register(`owner-${suffix}-one@example.test`);
    const firstRestaurantId = first.body.data.restaurant.id;
    const firstRestaurantSlug = first.body.data.restaurant.slug;
    createdRestaurantIds.push(firstRestaurantId);
    const second = await register(`owner-${suffix}-two@example.test`);
    const secondRestaurantId = second.body.data.restaurant.id;
    createdRestaurantIds.push(secondRestaurantId);
    assert.equal(firstRestaurantSlug, `test-restaurant-${suffix}`);
    assert.equal(second.body.data.restaurant.slug, `test-restaurant-${suffix}-2`);
    const duplicateEmailRegistration = await request("/api/auth/register", {
      method: "POST",
      headers: { Forwarded: "for=203.0.113.1;proto=https;host=example.test" },
      body: JSON.stringify({
        restaurantName: `Duplicate Test Restaurant ${suffix}`,
        ownerName: "Duplicate Owner",
        email: `owner-${suffix}-one@example.test`,
        password: "A-strong-password-123",
      }),
    });
    assert.equal(duplicateEmailRegistration.status, 409);
    assert.equal((await duplicateEmailRegistration.json()).error.code, "EMAIL_ALREADY_REGISTERED");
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

    const restaurantResponse = await request("/api/restaurant", {}, cookies);
    assert.equal(restaurantResponse.status, 200);
    const restaurant = (await restaurantResponse.json()).data;
    assert.equal(restaurant.slug, firstRestaurantSlug);
    assert.equal(restaurant.receivingOrders, true);

    const restaurantUpdate = await request(
      "/api/restaurant",
      {
        method: "PATCH",
        body: JSON.stringify({
          name: "Updated Test Restaurant",
          description: "Updated description",
          logoUrl: null,
          email: null,
          receivingOrders: false,
          menuMessage: "Welcome",
          estimatedPreparationMinutes: 25,
        }),
      },
      cookies,
    );
    assert.equal(restaurantUpdate.status, 200);
    const updatedRestaurant = (await restaurantUpdate.json()).data;
    assert.equal(updatedRestaurant.name, "Updated Test Restaurant");
    assert.equal(updatedRestaurant.menuMessage, "Welcome");
    assert.equal(updatedRestaurant.receivingOrders, false);
    assert.equal(updatedRestaurant.estimatedPreparationMinutes, 25);
    const resumeRestaurant = await request(
      "/api/restaurant",
      {
        method: "PATCH",
        body: JSON.stringify({ receivingOrders: true }),
      },
      cookies,
    );
    assert.equal(resumeRestaurant.status, 200);

    const secondRestaurantProfile = await request("/api/restaurant", {}, second.cookie);
    assert.equal(
      (await secondRestaurantProfile.json()).data.id,
      secondRestaurantId,
    );

    const categoryResponse = await request(
      "/api/categories",
      { method: "POST", body: JSON.stringify({ name: `Meals ${suffix}` }) },
      cookies,
    );
    assert.equal(categoryResponse.status, 201);
    let category = (await categoryResponse.json()).data;

    const categoryUpdate = await request(
      `/api/categories/${category.id}`,
      { method: "PATCH", body: JSON.stringify({ name: `Updated Meals ${suffix}` }) },
      cookies,
    );
    assert.equal(categoryUpdate.status, 200);
    category = (await categoryUpdate.json()).data;
    assert.equal(category.name, `Updated Meals ${suffix}`);

    const deactivateCategory = await request(
      `/api/categories/${category.id}`,
      { method: "PATCH", body: JSON.stringify({ active: false }) },
      cookies,
    );
    assert.equal(deactivateCategory.status, 200);
    assert.equal((await deactivateCategory.json()).data.active, false);
    const activateCategory = await request(
      `/api/categories/${category.id}`,
      { method: "PATCH", body: JSON.stringify({ active: true }) },
      cookies,
    );
    assert.equal(activateCategory.status, 200);
    assert.equal((await activateCategory.json()).data.active, true);

    const secondCategoryResponse = await request(
      "/api/categories",
      { method: "POST", body: JSON.stringify({ name: `Desserts ${suffix}` }) },
      cookies,
    );
    assert.equal(secondCategoryResponse.status, 201);
    const secondCategory = (await secondCategoryResponse.json()).data;
    const reorderedCategories = await request(
      "/api/categories/order",
      {
        method: "PATCH",
        body: JSON.stringify({ ids: [secondCategory.id, category.id] }),
      },
      cookies,
    );
    assert.equal(reorderedCategories.status, 200);
    assert.equal((await reorderedCategories.json()).data[0].id, secondCategory.id);
    const partialCategoryOrder = await request(
      "/api/categories/order",
      { method: "PATCH", body: JSON.stringify({ ids: [category.id] }) },
      cookies,
    );
    assert.equal(partialCategoryOrder.status, 400);
    await request(
      "/api/categories/order",
      {
        method: "PATCH",
        body: JSON.stringify({ ids: [category.id, secondCategory.id] }),
      },
      cookies,
    );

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
    const secondProductResponse = await request(
      "/api/products",
      {
        method: "POST",
        body: JSON.stringify({
          categoryId: category.id,
          name: "Second Test Dish",
          priceCents: 500,
        }),
      },
      cookies,
    );
    assert.equal(secondProductResponse.status, 201);
    const secondProduct = (await secondProductResponse.json()).data;
    const reorderedProducts = await request(
      "/api/products/order",
      {
        method: "PATCH",
        body: JSON.stringify({
          categoryId: category.id,
          ids: [secondProduct.id, product.id],
        }),
      },
      cookies,
    );
    assert.equal(reorderedProducts.status, 200);
    assert.equal((await reorderedProducts.json()).data[0].id, secondProduct.id);
    const partialProductOrder = await request(
      "/api/products/order",
      {
        method: "PATCH",
        body: JSON.stringify({ categoryId: category.id, ids: [product.id] }),
      },
      cookies,
    );
    assert.equal(partialProductOrder.status, 400);
    await request(
      "/api/products/order",
      {
        method: "PATCH",
        body: JSON.stringify({
          categoryId: category.id,
          ids: [product.id, secondProduct.id],
        }),
      },
      cookies,
    );
    const moveProductToCategory = await request(
      `/api/products/${secondProduct.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ categoryId: secondCategory.id }),
      },
      cookies,
    );
    assert.equal(moveProductToCategory.status, 200);
    assert.equal((await moveProductToCategory.json()).data.sortOrder, 0);
    const moveProductBack = await request(
      `/api/products/${secondProduct.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ categoryId: category.id }),
      },
      cookies,
    );
    assert.equal(moveProductBack.status, 200);
    assert.equal((await moveProductBack.json()).data.sortOrder, 1);
    const deleteCategoryWithProducts = await request(
      `/api/categories/${category.id}`,
      { method: "DELETE" },
      cookies,
    );
    assert.equal(deleteCategoryWithProducts.status, 409);
    assert.equal(
      (await deleteCategoryWithProducts.json()).error.code,
      "CATEGORY_NOT_EMPTY",
    );
    const deleteForeignCategory = await request(
      `/api/categories/${category.id}`,
      { method: "DELETE" },
      second.cookie,
    );
    assert.equal(deleteForeignCategory.status, 404);
    const deleteEmptyCategory = await request(
      `/api/categories/${secondCategory.id}`,
      { method: "DELETE" },
      cookies,
    );
    assert.equal(deleteEmptyCategory.status, 204);
    const remainingCategories = await request("/api/categories", {}, cookies);
    assert.deepEqual(
      (await remainingCategories.json()).data.map((item) => item.id),
      [category.id],
    );

    const tableResponse = await request(
      "/api/tables",
      { method: "POST", body: JSON.stringify({ name: `Table ${suffix}` }) },
      cookies,
    );
    assert.equal(tableResponse.status, 201);
    let table = (await tableResponse.json()).data;
    const tableUpdate = await request(
      `/api/tables/${table.id}`,
      { method: "PATCH", body: JSON.stringify({ name: "=2+2" }) },
      cookies,
    );
    assert.equal(tableUpdate.status, 200);
    table = (await tableUpdate.json()).data;
    assert.equal(table.name, "=2+2");

    const emptyTableResponse = await request(
      "/api/tables",
      { method: "POST", body: JSON.stringify({ name: `Empty table ${suffix}` }) },
      cookies,
    );
    assert.equal(emptyTableResponse.status, 201);
    const emptyTable = (await emptyTableResponse.json()).data;
    const deleteForeignTable = await request(
      `/api/tables/${emptyTable.id}`,
      { method: "DELETE" },
      second.cookie,
    );
    assert.equal(deleteForeignTable.status, 404);
    const deleteEmptyTable = await request(
      `/api/tables/${emptyTable.id}`,
      { method: "DELETE" },
      cookies,
    );
    assert.equal(deleteEmptyTable.status, 204);
    const deleteMissingTable = await request(
      `/api/tables/${emptyTable.id}`,
      { method: "DELETE" },
      cookies,
    );
    assert.equal(deleteMissingTable.status, 404);

    const publicMenuResponse = await request(
      `/api/public/menu/${firstRestaurantSlug}/${table.id}`,
    );
    assert.equal(publicMenuResponse.status, 200);
    const publicMenu = (await publicMenuResponse.json()).data;
    assert.equal(publicMenu.restaurant.name, "Updated Test Restaurant");
    assert.equal(publicMenu.table.id, table.id);
    assert.equal(publicMenu.categories[0].products[0].id, product.id);

    const menuForForeignTable = await request(
      `/api/public/menu/${firstRestaurantSlug}/${"0123456789abcdef01234567"}`,
    );
    assert.equal(menuForForeignTable.status, 404);
    const invalidTableId = await request(
      `/api/public/menu/${firstRestaurantSlug}/not-an-id`,
    );
    assert.equal(invalidTableId.status, 400);
    const invalidCategoryId = await request(
      "/api/categories/not-an-id",
      { method: "PATCH", body: JSON.stringify({ name: "Invalid ID" }) },
      cookies,
    );
    assert.equal(invalidCategoryId.status, 400);
    assert.equal("stack" in (await invalidCategoryId.json()), false);

    const crossRestaurantCategory = await request("/api/categories", {}, second.cookie);
    assert.deepEqual((await crossRestaurantCategory.json()).data, []);

    const crossRestaurantUpdate = await request(
      `/api/categories/${category.id}`,
      { method: "PATCH", body: JSON.stringify({ name: "Stolen category" }) },
      second.cookie,
    );
    assert.equal(crossRestaurantUpdate.status, 404);
    const crossRestaurantProductDelete = await request(
      `/api/products/${product.id}`,
      { method: "DELETE" },
      second.cookie,
    );
    assert.equal(crossRestaurantProductDelete.status, 404);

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
      items: [
        {
          productId: product.id,
          quantity: 1,
          note: "No onion",
          expectedPriceCents: product.priceCents,
        },
        {
          productId: product.id,
          quantity: 1,
          note: "Extra sauce",
          expectedPriceCents: product.priceCents,
        },
      ],
    };
    const idempotencyKey = `order-${suffix}`;
    const stalePriceResponse = await request("/api/public/orders", {
      method: "POST",
      headers: { "Idempotency-Key": `stale-price-${suffix}` },
      body: JSON.stringify({
        ...orderPayload,
        items: [{ ...orderPayload.items[0], expectedPriceCents: product.priceCents + 1 }],
      }),
    });
    assert.equal(stalePriceResponse.status, 409);
    assert.equal((await stalePriceResponse.json()).error.code, "PRICE_CHANGED");

    const orderResponse = await request("/api/public/orders", {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(orderPayload),
    });
    assert.equal(orderResponse.status, 201);
    const orderBody = await orderResponse.json();
    const deleteTableWithOrder = await request(
      `/api/tables/${table.id}`,
      { method: "DELETE" },
      cookies,
    );
    assert.equal(deleteTableWithOrder.status, 409);
    assert.equal((await deleteTableWithOrder.json()).error.code, "TABLE_HAS_HISTORY");
    assert.equal(orderBody.data.totalCents, 3180);
    assert.equal(orderBody.data.estimatedPreparationMinutes, 25);
    assert.equal(orderBody.data.items[0].productName, "Test Dish");
    assert.equal(orderBody.data.items[0].unitPriceCents, 1590);
    assert.equal(orderBody.data.items[0].note, "No onion");
    assert.equal(orderBody.data.items[1].note, "Extra sauce");
    assert.equal(orderBody.data.statusHistory.length, 1);
    assert.ok(orderBody.data.publicNumber > 0);
    assert.equal("idempotencyKey" in orderBody.data, false);
    assert.equal("idempotencyHash" in orderBody.data, false);
    assert.equal("restaurantId" in orderBody.data, false);
    assert.equal("productId" in orderBody.data.items[0], false);

    const trackingResponse = await request(
      `/api/public/orders/${orderBody.data.trackingToken}`,
    );
    assert.equal(trackingResponse.status, 200);
    const trackedOrder = (await trackingResponse.json()).data;
    assert.equal(trackedOrder.publicNumber, orderBody.data.publicNumber);
    assert.equal(trackedOrder.estimatedPreparationMinutes, 25);
    assert.equal(trackedOrder.table.name, table.name);
    assert.equal(trackedOrder.items[0].productName, "Test Dish");
    assert.equal(trackedOrder.statusHistory[0].status, "RECEIVED");
    assert.equal(trackedOrder.status, "RECEIVED");
    assert.equal("idempotencyKey" in trackedOrder, false);

    const accountsResponse = await request("/api/tables/accounts", {}, cookies);
    assert.equal(accountsResponse.status, 200);
    const accounts = (await accountsResponse.json()).data;
    const openAccount = accounts.find((account) => account.tableId === table.id);
    assert.equal(openAccount.orderCount, 1);
    assert.equal(openAccount.totalCents, 3180);
    const csvResponse = await request(
      `/api/dashboard/orders.csv?date=${new Date().toISOString().slice(0, 10)}`,
      {},
      cookies,
    );
    assert.equal(csvResponse.status, 200);
    assert.match(csvResponse.headers.get("content-type"), /text\/csv/);
    assert.match(csvResponse.headers.get("content-disposition"), /pedidos-/);
    const csv = await csvResponse.text();
    assert.match(csv, /'=2\+2/);
    assert.match(csv, /Pedido.*Mesa.*Status.*Total/);
    const receivedCsvResponse = await request(
      `/api/dashboard/orders.csv?date=${new Date().toISOString().slice(0, 10)}&status=RECEIVED`,
      {},
      cookies,
    );
    assert.equal((await receivedCsvResponse.text()).split("\r\n").length, 2);
    const foreignCsvResponse = await request(
      `/api/dashboard/orders.csv?date=${new Date().toISOString().slice(0, 10)}`,
      {},
      second.cookie,
    );
    assert.equal(foreignCsvResponse.status, 200);
    assert.equal((await foreignCsvResponse.text()).split("\r\n").length, 1);
    const invalidExportStatus = await request(
      "/api/dashboard/orders.csv?status=INVALID",
      {},
      cookies,
    );
    assert.equal(invalidExportStatus.status, 400);

    const closeAccountResponse = await request(
      `/api/tables/${table.id}/close-account`,
      { method: "POST" },
      cookies,
    );
    assert.equal(closeAccountResponse.status, 200);
    const closedAccount = (await closeAccountResponse.json()).data;
    assert.equal(closedAccount.totalCents, 3180);
    assert.match(closedAccount.notice, /não comprova pagamento/i);
    const emptyAccountResponse = await request("/api/tables/accounts", {}, cookies);
    const emptyAccount = (await emptyAccountResponse.json()).data.find(
      (account) => account.tableId === table.id,
    );
    assert.equal(emptyAccount.orderCount, 0);
    const invalidTrackingToken = await request("/api/public/orders/not-a-token");
    assert.equal(invalidTrackingToken.status, 400);
    const invalidKitchenOrderId = await request(
      "/api/kitchen/orders/not-an-id",
      {},
      cookies,
    );
    assert.equal(invalidKitchenOrderId.status, 400);

    const dashboardResponse = await request(
      `/api/dashboard?date=${new Date().toISOString().slice(0, 10)}`,
      {},
      cookies,
    );
    assert.equal(dashboardResponse.status, 200);
    const dashboard = (await dashboardResponse.json()).data;
    assert.equal(dashboard.metrics.ordersToday, 1);
    assert.equal(dashboard.metrics.ordersInProgress, 1);
    assert.equal(dashboard.metrics.ordersReady, 0);
    assert.equal(dashboard.metrics.orderValueCents, 3180);
    assert.equal(dashboard.recentOrders[0].tableName, table.name);
    assert.equal("idempotencyKey" in dashboard.recentOrders[0], false);

    const otherDashboard = await request(
      `/api/dashboard?date=${new Date().toISOString().slice(0, 10)}`,
      {},
      second.cookie,
    );
    assert.equal((await otherDashboard.json()).data.metrics.ordersToday, 0);

    const invalidDashboardDate = await request(
      "/api/dashboard?date=not-a-date",
      {},
      cookies,
    );
    assert.equal(invalidDashboardDate.status, 400);

    await models.OrderModel.findByIdAndUpdate(orderBody.data.id, {
      status: "CANCELLED",
    });
    const cancelledDashboard = await request(
      `/api/dashboard?date=${new Date().toISOString().slice(0, 10)}`,
      {},
      cookies,
    );
    const cancelledMetrics = (await cancelledDashboard.json()).data.metrics;
    assert.equal(cancelledMetrics.ordersToday, 1);
    assert.equal(cancelledMetrics.ordersInProgress, 0);
    assert.equal(cancelledMetrics.orderValueCents, 0);

    const kitchenOrderResponse = await request("/api/public/orders", {
      method: "POST",
      headers: { "Idempotency-Key": `kitchen-${suffix}` },
      body: JSON.stringify(orderPayload),
    });
    assert.equal(kitchenOrderResponse.status, 201);
    const kitchenOrder = (await kitchenOrderResponse.json()).data;

    const kitchenQueueResponse = await request(
      `/api/kitchen/orders?status=active&date=${new Date().toISOString().slice(0, 10)}`,
      {},
      cookies,
    );
    assert.equal(kitchenQueueResponse.status, 200);
    const kitchenQueue = (await kitchenQueueResponse.json()).data;
    assert.deepEqual(
      kitchenQueue.map((order) => order.id),
      [kitchenOrder.id],
    );

    const foreignKitchenQueue = await request("/api/kitchen/orders", {}, second.cookie);
    assert.equal(foreignKitchenQueue.status, 200);
    assert.deepEqual((await foreignKitchenQueue.json()).data, []);
    const foreignKitchenOrder = await request(
      `/api/kitchen/orders/${kitchenOrder.id}`,
      {},
      second.cookie,
    );
    assert.equal(foreignKitchenOrder.status, 404);

    const kitchenDetails = await request(
      `/api/kitchen/orders/${kitchenOrder.id}`,
      {},
      cookies,
    );
    assert.equal(kitchenDetails.status, 200);
    assert.equal((await kitchenDetails.json()).data.statusHistory[0].status, "RECEIVED");

    await models.UserModel.updateOne(
      { _id: firstUser._id },
      { $set: { role: "KITCHEN" } },
    );
    const preparingResponse = await request(
      `/api/kitchen/orders/${kitchenOrder.id}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "PREPARING" }) },
      cookies,
    );
    assert.equal(preparingResponse.status, 200);
    const preparingOrder = (await preparingResponse.json()).data;
    assert.equal(preparingOrder.status, "PREPARING");
    assert.equal(preparingOrder.statusHistory.at(-1).actorName, "Test Owner");

    const readyResponse = await request(
      `/api/kitchen/orders/${kitchenOrder.id}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "READY" }) },
      cookies,
    );
    assert.equal(readyResponse.status, 200);
    const readyOrder = (await readyResponse.json()).data;
    assert.equal(readyOrder.status, "READY");
    const kitchenCannotDeliver = await request(
      `/api/kitchen/orders/${kitchenOrder.id}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "DELIVERED" }) },
      cookies,
    );
    assert.equal(kitchenCannotDeliver.status, 403);

    await models.UserModel.updateOne(
      { _id: firstUser._id },
      { $set: { role: "SERVER" } },
    );
    const serverAccounts = await request("/api/tables/accounts", {}, cookies);
    assert.equal(serverAccounts.status, 200);
    const serverCsv = await request("/api/dashboard/orders.csv", {}, cookies);
    assert.equal(serverCsv.status, 403);
    const serverCannotPrepare = await request(
      `/api/kitchen/orders/${kitchenOrder.id}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "PREPARING" }) },
      cookies,
    );
    assert.equal(serverCannotPrepare.status, 403);
    const deliveredResponse = await request(
      `/api/kitchen/orders/${kitchenOrder.id}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "DELIVERED" }) },
      cookies,
    );
    assert.equal(deliveredResponse.status, 200);
    assert.equal((await deliveredResponse.json()).data.status, "DELIVERED");
    const serverAccountClose = await request(
      `/api/tables/${table.id}/close-account`,
      { method: "POST" },
      cookies,
    );
    assert.equal(serverAccountClose.status, 200);
    const deliveredTracking = await request(
      `/api/public/orders/${kitchenOrder.trackingToken}`,
    );
    assert.equal(deliveredTracking.status, 200);
    const deliveredTrackingOrder = (await deliveredTracking.json()).data;
    assert.equal(deliveredTrackingOrder.status, "DELIVERED");
    assert.deepEqual(
      deliveredTrackingOrder.statusHistory.map((entry) => entry.status),
      ["RECEIVED", "PREPARING", "READY", "DELIVERED"],
    );

    const cancelledOrderResponse = await request("/api/public/orders", {
      method: "POST",
      headers: { "Idempotency-Key": `cancel-${suffix}` },
      body: JSON.stringify(orderPayload),
    });
    assert.equal(cancelledOrderResponse.status, 201);
    const cancelledOrder = (await cancelledOrderResponse.json()).data;
    await models.UserModel.updateOne(
      { _id: firstUser._id },
      { $set: { role: "MANAGER" } },
    );
    const missingCancelReason = await request(
      `/api/kitchen/orders/${cancelledOrder.id}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "CANCELLED" }) },
      cookies,
    );
    assert.equal(missingCancelReason.status, 400);
    const cancelResponse = await request(
      `/api/kitchen/orders/${cancelledOrder.id}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status: "CANCELLED", reason: "Customer requested" }),
      },
      cookies,
    );
    assert.equal(cancelResponse.status, 200);
    const cancelledOrderDetails = (await cancelResponse.json()).data;
    assert.equal(cancelledOrderDetails.status, "CANCELLED");
    assert.equal(cancelledOrderDetails.statusHistory.at(-1).reason, "Customer requested");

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

    const unavailableProductUpdate = await request(
      `/api/products/${product.id}`,
      { method: "PATCH", body: JSON.stringify({ available: false }) },
      cookies,
    );
    assert.equal(unavailableProductUpdate.status, 200);
    const unavailableProductOrder = await request("/api/public/orders", {
      method: "POST",
      headers: { "Idempotency-Key": `unavailable-product-${suffix}` },
      body: JSON.stringify(orderPayload),
    });
    assert.equal(unavailableProductOrder.status, 409);
    assert.equal((await unavailableProductOrder.json()).error.code, "PRODUCT_UNAVAILABLE");

    const deactivateTable = await request(
      `/api/tables/${table.id}`,
      { method: "PATCH", body: JSON.stringify({ active: false }) },
      cookies,
    );
    assert.equal(deactivateTable.status, 200);
    const menuForDisabledTable = await request(
      `/api/public/menu/${firstRestaurantSlug}/${table.id}`,
    );
    assert.equal(menuForDisabledTable.status, 404);
    const orderForDisabledTable = await request("/api/public/orders", {
      method: "POST",
      headers: { "Idempotency-Key": `disabled-table-${suffix}` },
      body: JSON.stringify(orderPayload),
    });
    assert.equal(orderForDisabledTable.status, 400);
    assert.equal((await orderForDisabledTable.json()).error.code, "INVALID_TABLE");

    const deleteProductResponse = await request(
      `/api/products/${product.id}`,
      { method: "DELETE" },
      cookies,
    );
    assert.equal(deleteProductResponse.status, 204);
    const productsAfterDelete = await request("/api/products", {}, cookies);
    assert.equal(
      (await productsAfterDelete.json()).data.some((item) => item.id === product.id),
      false,
    );
    const preservedOrderTracking = await request(
      `/api/public/orders/${orderBody.data.trackingToken}`,
    );
    assert.equal(preservedOrderTracking.status, 200);
    const preservedOrder = (await preservedOrderTracking.json()).data;
    assert.equal(preservedOrder.items[0].productName, "Test Dish");
    assert.equal(preservedOrder.items[0].unitPriceCents, 1590);
    const deleteMissingProduct = await request(
      `/api/products/${product.id}`,
      { method: "DELETE" },
      cookies,
    );
    assert.equal(deleteMissingProduct.status, 404);

    const loginResponse = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: `owner-${suffix}-one@example.test`,
        password: "incorrect-password",
      }),
    });
    assert.equal(loginResponse.status, 401);

    const validLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: `owner-${suffix}-one@example.test`,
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

    const expiringLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: `owner-${suffix}-one@example.test`,
        password: "A-strong-password-123",
      }),
    });
    assert.equal(expiringLogin.status, 200);
    const expiringLoginCookie = expiringLogin.headers.get("set-cookie").split(";")[0];
    const latestSession = await models.UserSessionModel.findOne({
      userId: firstUser._id,
    }).sort({ expiresAt: -1 });
    assert.ok(latestSession);
    await models.UserSessionModel.updateOne(
      { _id: latestSession._id },
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );
    const expiredSessionAccess = await request(
      "/api/auth/me",
      {},
      expiringLoginCookie,
    );
    assert.equal(expiredSessionAccess.status, 401);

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
        email: `owner-${suffix}-two@example.test`,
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

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const failedLogin = await request("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: `owner-${suffix}-one@example.test`,
          password: "incorrect-password",
        }),
      });
      assert.equal(failedLogin.status, 401);
    }

    const rateLimitedLogin = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: `owner-${suffix}-one@example.test`,
        password: "incorrect-password",
      }),
    });
    assert.equal(rateLimitedLogin.status, 429);
    assert.equal((await rateLimitedLogin.json()).error.code, "RATE_LIMITED");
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
