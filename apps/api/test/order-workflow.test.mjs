import assert from "node:assert/strict";
import test from "node:test";
import {
  canRoleRequestOrderStatus,
  canTransitionOrderStatus,
} from "../dist/order-workflow.js";

test("kitchen users can start and finish preparation but not deliver or cancel", () => {
  assert.equal(canTransitionOrderStatus("RECEIVED", "PREPARING", "KITCHEN"), true);
  assert.equal(canTransitionOrderStatus("PREPARING", "READY", "KITCHEN"), true);
  assert.equal(canRoleRequestOrderStatus("KITCHEN", "DELIVERED"), false);
  assert.equal(canRoleRequestOrderStatus("KITCHEN", "CANCELLED"), false);
});

test("servers can deliver ready orders but cannot skip workflow steps", () => {
  assert.equal(canTransitionOrderStatus("READY", "DELIVERED", "SERVER"), true);
  assert.equal(canTransitionOrderStatus("RECEIVED", "DELIVERED", "SERVER"), false);
  assert.equal(canRoleRequestOrderStatus("SERVER", "PREPARING"), false);
});

test("managers can cancel active orders but completed orders are final", () => {
  assert.equal(canTransitionOrderStatus("RECEIVED", "CANCELLED", "MANAGER"), true);
  assert.equal(canTransitionOrderStatus("READY", "CANCELLED", "OWNER"), true);
  assert.equal(canTransitionOrderStatus("DELIVERED", "CANCELLED", "OWNER"), false);
});
