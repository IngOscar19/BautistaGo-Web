/// <reference types="cypress" />

export interface MockProduct {
  id: string;
  name: string;
  description: string;
  price: number;
  pricingType: "BY_WEIGHT_KG" | "BY_WEIGHT_G" | "BY_PIECE";
  category: string;
  imageUrl: string | null;
  isAvailable: boolean;
  deletedAt: string | null;
}

export interface MockOrder {
  id: string;
  orderNumber: string;
  orderType: "COUNTER" | "DINE_IN" | "DELIVERY";
  customerId: string | null;
  deliveryAddress: string | null;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
  status:
    | "PENDING_KITCHEN"
    | "IN_PREPARATION"
    | "READY_FOR_PICKUP"
    | "OUT_FOR_DELIVERY"
    | "DELIVERED"
    | "CANCELLED";
  items: {
    productId: string;
    quantity: number;
    unitPriceSnapshot: number;
    subtotal: number;
    notes?: string | null;
    pricingTypeSnapshot: "BY_WEIGHT_KG" | "BY_WEIGHT_G" | "BY_PIECE";
  }[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  driverId: string | null;
  version: number;
  createdAt: string;
}

declare global {
  namespace Cypress {
    interface Chainable {
      loginKitchenSession(): Chainable<void>;
      mockKitchenApi(options?: {
        orders?: MockOrder[];
        products?: MockProduct[];
      }): Chainable<void>;
    }
  }
}

export const DEFAULT_PRODUCTS: MockProduct[] = [
  {
    id: "prod-carnitas-kg",
    name: "Carnitas de Cerdo (por kg)",
    description: "Carnitas tradicionales estilo Michoacán",
    price: 289,
    pricingType: "BY_WEIGHT_KG",
    category: "Carnitas",
    imageUrl: null,
    isAvailable: true,
    deletedAt: null,
  },
  {
    id: "prod-taco",
    name: "Taco de Carnitas",
    description: "Taco en tortilla recién hecha",
    price: 28,
    pricingType: "BY_PIECE",
    category: "Tacos",
    imageUrl: null,
    isAvailable: true,
    deletedAt: null,
  },
];

export const DEFAULT_ORDERS: MockOrder[] = [
  {
    id: "ord-pending-1",
    orderNumber: "BG-101",
    orderType: "DELIVERY",
    customerId: "cust-1",
    deliveryAddress: "Calle Hidalgo #45, Centro, San Miguel de Allende",
    status: "PENDING_KITCHEN",
    items: [
      {
        productId: "prod-carnitas-kg",
        quantity: 1,
        unitPriceSnapshot: 289,
        subtotal: 289,
        notes: "Surtida · Con salsas",
        pricingTypeSnapshot: "BY_WEIGHT_KG",
      },
    ],
    subtotal: 289,
    deliveryFee: 25,
    total: 314,
    driverId: null,
    version: 1,
    createdAt: new Date(Date.now() - 3 * 60000).toISOString(),
  },
  {
    id: "ord-prep-1",
    orderNumber: "BG-102",
    orderType: "COUNTER",
    customerId: "cust-2",
    deliveryAddress: null,
    status: "IN_PREPARATION",
    items: [
      {
        productId: "prod-taco",
        quantity: 4,
        unitPriceSnapshot: 28,
        subtotal: 112,
        notes: "Sin cebolla",
        pricingTypeSnapshot: "BY_PIECE",
      },
    ],
    subtotal: 112,
    deliveryFee: 0,
    total: 112,
    driverId: null,
    version: 1,
    createdAt: new Date(Date.now() - 8 * 60000).toISOString(),
  },
];

Cypress.Commands.add("loginKitchenSession", () => {
  cy.window().then((win) => {
    win.localStorage.setItem(
      "bautistago-kitchen-auth",
      JSON.stringify({
        state: {
          user: {
            id: "kitchen-1",
            name: "Ana López",
            email: "ana.cocina@bautistago.mx",
            role: "KITCHEN_OPERATOR",
          },
          tokens: {
            accessToken: "mock-kitchen-access-token",
            refreshToken: "mock-kitchen-refresh-token",
          },
        },
        version: 0,
      })
    );
  });
});

Cypress.Commands.add("mockKitchenApi", (options = {}) => {
  let orders = structuredClone(options.orders ?? DEFAULT_ORDERS);
  let products = structuredClone(options.products ?? DEFAULT_PRODUCTS);

  cy.intercept("GET", "**/api/products*", (req) => {
    req.reply({ statusCode: 200, body: products });
  }).as("getProducts");

  cy.intercept("GET", "**/api/orders/status/*", (req) => {
    const status = req.url.split("/").pop()?.split("?")[0];
    req.reply({
      statusCode: 200,
      body: orders.filter((o) => o.status === status),
    });
  }).as("getActiveOrders");

  cy.intercept("GET", "**/api/orders?*", (req) => {
    req.reply({
      statusCode: 200,
      body: { data: orders, total: orders.length, page: 1, totalPages: 1 },
    });
  }).as("getOrdersHistory");

  const NEXT_STATUS: Record<string, MockOrder["status"]> = {
    PENDING_KITCHEN: "IN_PREPARATION",
    IN_PREPARATION: "READY_FOR_PICKUP",
    READY_FOR_PICKUP: "OUT_FOR_DELIVERY",
    OUT_FOR_DELIVERY: "DELIVERED",
  };

  cy.intercept("PATCH", "**/api/orders/*/status", (req) => {
    const id = req.url.split("/").slice(-2, -1)[0];
    orders = orders.map((o) =>
      o.id === id
        ? { ...o, status: req.body?.status ?? NEXT_STATUS[o.status] ?? o.status, version: o.version + 1 }
        : o
    );
    const updated = orders.find((o) => o.id === id);
    req.reply({ statusCode: 200, body: updated });
  }).as("patchOrderStatus");

  cy.intercept("POST", "**/api/orders/*/cancel", (req) => {
    const id = req.url.split("/").slice(-2, -1)[0];
    orders = orders.filter((o) => o.id !== id);
    req.reply({ statusCode: 200, body: { id, status: "CANCELLED" } });
  }).as("cancelOrder");

  cy.intercept("PATCH", "**/api/products/*/availability", (req) => {
    const id = req.url.split("/").slice(-2, -1)[0];
    const isAvailable = Boolean(req.body?.isAvailable);
    products = products.map((p) => (p.id === id ? { ...p, isAvailable } : p));
    const updated = products.find((p) => p.id === id);
    req.reply({ statusCode: 200, body: updated });
  }).as("patchAvailability");
});
