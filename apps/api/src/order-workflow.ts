import { OrderStatus, UserRole } from "./models.js";

type OrderStatusValue = (typeof OrderStatus)[keyof typeof OrderStatus];
type UserRoleValue = (typeof UserRole)[keyof typeof UserRole];

const transitions: Record<OrderStatusValue, readonly OrderStatusValue[]> = {
  [OrderStatus.RECEIVED]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  [OrderStatus.PREPARING]: [OrderStatus.READY, OrderStatus.CANCELLED],
  [OrderStatus.READY]: [OrderStatus.DELIVERED, OrderStatus.CANCELLED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.CANCELLED]: [],
};

const rolesByTarget: Record<OrderStatusValue, readonly UserRoleValue[]> = {
  [OrderStatus.RECEIVED]: [],
  [OrderStatus.PREPARING]: [UserRole.OWNER, UserRole.MANAGER, UserRole.KITCHEN],
  [OrderStatus.READY]: [UserRole.OWNER, UserRole.MANAGER, UserRole.KITCHEN],
  [OrderStatus.DELIVERED]: [UserRole.OWNER, UserRole.MANAGER, UserRole.SERVER],
  [OrderStatus.CANCELLED]: [UserRole.OWNER, UserRole.MANAGER],
};

export function canRoleRequestOrderStatus(
  role: UserRoleValue,
  status: OrderStatusValue,
): boolean {
  return rolesByTarget[status].includes(role);
}

export function canTransitionOrderStatus(
  current: OrderStatusValue,
  next: OrderStatusValue,
  role: UserRoleValue,
): boolean {
  return transitions[current].includes(next) && canRoleRequestOrderStatus(role, next);
}
