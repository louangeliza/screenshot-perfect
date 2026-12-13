import { env } from "../config/env";

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Supermarket MIS API",
    version: "1.0.0",
    description: "API documentation and interactive testing for the Supermarket Management Information System.",
  },
  servers: [{ url: env.API_PREFIX, description: "Local API server" }],
  tags: [
    { name: "Health", description: "API and database status" },
    { name: "Authentication", description: "Login, account setup, and staff management" },
    { name: "Products", description: "Product and inventory catalog" },
    { name: "Categories", description: "Product category management" },
    { name: "Suppliers", description: "Supplier contact and account records" },
    { name: "Purchases", description: "Purchase orders and stock receiving" },
    { name: "Sales", description: "Checkout, transaction history, and refunds" },
    { name: "Dashboard", description: "Store overview, sales analytics, and inventory alerts" },
    { name: "Reports", description: "Date-filtered sales, product, inventory, and purchase reports" },
    { name: "Settings", description: "Store identity, currency, tax, receipt and alert preferences" },
    { name: "Stores", description: "Create and switch between store workspaces" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    schemas: {
      ApiError: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string", example: "Invalid email or password" },
        },
      },
      UserInput: {
        type: "object",
        required: ["name", "email", "password"],
        properties: {
          name: { type: "string", minLength: 2, maxLength: 100, example: "Store Administrator" },
          email: { type: "string", format: "email", example: "admin@example.com" },
          password: { type: "string", minLength: 12, maxLength: 128, example: "Use-A-Strong-Password-Here" },
        },
      },
      StaffInput: {
        allOf: [
          { $ref: "#/components/schemas/UserInput" },
          {
            type: "object",
            required: ["role"],
            properties: {
              role: { type: "string", enum: ["ADMINISTRATOR", "MANAGER", "CASHIER", "INVENTORY_STAFF"] },
            },
          },
        ],
      },
      LoginInput: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email", example: "admin@example.com" },
          password: { type: "string", example: "Your administrator password" },
        },
      },
      PublicUser: {
        type: "object",
        properties: {
          id: { type: "string", example: "cmxj2n0o700009kslejuydulo" },
          name: { type: "string", example: "Store Administrator" },
          email: { type: "string", format: "email", example: "admin@example.com" },
          role: { type: "string", enum: ["ADMINISTRATOR", "MANAGER", "CASHIER", "INVENTORY_STAFF"] },
          active: { type: "boolean", example: true },
          createdAt: { type: "string", format: "date-time" },
        },
      },
      AuthResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          message: { type: "string", example: "Login successful" },
          data: {
            type: "object",
            properties: {
              user: { $ref: "#/components/schemas/PublicUser" },
              token: { type: "string", description: "JWT access token. Use it with the Authorize button." },
            },
          },
        },
      },
      CategoryInput: {
        type: "object",
        required: ["name"],
        properties: { name: { type: "string", minLength: 1, maxLength: 100, example: "Grains & Rice" } },
      },
      SupplierInput: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string", example: "Kigali Wholesale Ltd" },
          contact: { type: "string", nullable: true, example: "Jean Claude" },
          email: { type: "string", format: "email", nullable: true, example: "orders@example.com" },
          phone: { type: "string", nullable: true, example: "+250788000000" },
          address: { type: "string", nullable: true, example: "Kigali, Rwanda" },
          notes: { type: "string", nullable: true },
        },
      },
      PurchaseInput: {
        type: "object",
        required: ["supplierId", "items"],
        properties: {
          supplierId: { type: "string" },
          notes: { type: "string", nullable: true },
          items: {
            type: "array", minItems: 1,
            items: {
              type: "object",
              required: ["productId", "quantity", "unitCost"],
              properties: {
                productId: { type: "string" },
                quantity: { type: "integer", minimum: 1, example: 50 },
                unitCost: { type: "number", minimum: 0, example: 1800 },
              },
            },
          },
        },
      },
      ReceivePurchaseInput: {
        type: "object",
        required: ["items"],
        properties: {
          items: {
            type: "array", minItems: 1,
            items: {
              type: "object",
              required: ["itemId", "quantity"],
              properties: {
                itemId: { type: "string", description: "PurchaseItem ID returned by the purchase endpoint" },
                quantity: { type: "integer", minimum: 1, example: 20 },
              },
            },
          },
        },
      },
      SaleInput: {
        type: "object",
        required: ["items", "payment"],
        properties: {
          items: { type: "array", minItems: 1, items: { type: "object", required: ["productId", "quantity"], properties: { productId: { type: "string" }, quantity: { type: "integer", minimum: 1, example: 2 } } } },
          discount: { type: "number", minimum: 0, default: 0, example: 0 },
          payment: { type: "string", enum: ["CASH", "MOBILE_MONEY", "CARD"] },
          tendered: { type: "number", minimum: 0, description: "Required for cash payments" },
        },
      },
      RefundInput: {
        type: "object", required: ["reason"],
        properties: { reason: { type: "string", minLength: 1, maxLength: 500, example: "Customer returned damaged packaging" } },
      },
      ProductInput: {
        type: "object",
        required: ["name", "sku", "cost", "price"],
        properties: {
          name: { type: "string", example: "Long-grain rice 1kg" },
          sku: { type: "string", example: "RICE-001" },
          barcode: { type: "string", nullable: true, example: "6001234567890" },
          description: { type: "string", nullable: true },
          cost: { type: "number", minimum: 0, example: 1800 },
          price: { type: "number", minimum: 0, example: 2200 },
          stock: { type: "integer", minimum: 0, default: 0, example: 40 },
          minimum: { type: "integer", minimum: 0, default: 0, example: 5 },
          unit: { type: "string", default: "piece", example: "bag" },
          expiry: { type: "string", format: "date-time", nullable: true },
          categoryId: { type: "string", nullable: true },
          image: { type: "string", nullable: true },
        },
      },
    },
  },
  paths: {
    "/health": {
      get: {
        tags: ["Health"],
        summary: "Check API and database health",
        responses: {
          "200": { description: "API and database are available" },
          "503": { description: "Database connection failed", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } },
        },
      },
    },
    "/auth/bootstrap": {
      post: {
        tags: ["Authentication"],
        summary: "Create the first administrator",
        description: "Only works while the database has no users. This endpoint is permanently closed after the first account is created.",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/UserInput" } } } },
        responses: {
          "201": { description: "Administrator created", content: { "application/json": { schema: { $ref: "#/components/schemas/AuthResponse" } } } },
          "400": { description: "Invalid administrator details" },
          "403": { description: "Initial setup has already been completed" },
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Log in",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/LoginInput" } } } },
        responses: {
          "200": { description: "Login successful; copy data.token into Authorize", content: { "application/json": { schema: { $ref: "#/components/schemas/AuthResponse" } } } },
          "400": { description: "Invalid request" },
          "401": { description: "Invalid credentials or inactive account" },
        },
      },
    },
    "/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get the currently authenticated user",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Current user details" },
          "401": { description: "Missing or invalid token" },
        },
      },
    },
    "/auth/users": {
      get: {
        tags: ["Authentication"],
        summary: "List staff accounts",
        description: "Administrator only. Returns employee accounts without password hashes.",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Employee accounts" }, "401": { description: "Missing or invalid token" }, "403": { description: "Administrator role required" } },
      },
      post: {
        tags: ["Authentication"],
        summary: "Create a staff account",
        description: "Administrator only.",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/StaffInput" } } } },
        responses: {
          "201": { description: "Staff account created" },
          "400": { description: "Invalid staff details" },
          "401": { description: "Missing or invalid token" },
          "403": { description: "Administrator role required" },
          "409": { description: "Email already exists" },
        },
      },
    },
    "/auth/users/{id}": {
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      patch: {
        tags: ["Authentication"],
        summary: "Update a staff account",
        description: "Administrator only. Supports name, email, role, active status and optional password updates. An active administrator account must always remain.",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { name: { type: "string", minLength: 2, maxLength: 100 }, email: { type: "string", format: "email" }, role: { type: "string", enum: ["ADMINISTRATOR", "MANAGER", "CASHIER", "INVENTORY_STAFF"] }, active: { type: "boolean" }, password: { type: "string", minLength: 12, maxLength: 128 } } } } } },
        responses: { "200": { description: "Staff account updated" }, "400": { description: "Invalid update or last administrator protection" }, "401": { description: "Missing or invalid token" }, "403": { description: "Administrator role required" }, "404": { description: "Employee not found" }, "409": { description: "Email already exists" } },
      },
    },
    "/categories": {
      get: {
        tags: ["Categories"],
        summary: "List categories",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Categories with product counts" }, "401": { description: "Missing or invalid token" } },
      },
      post: {
        tags: ["Categories"],
        summary: "Create a category",
        description: "Administrator, Manager, or Inventory Staff.",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/CategoryInput" } } } },
        responses: { "201": { description: "Category created" }, "400": { description: "Invalid category data" }, "401": { description: "Missing or invalid token" }, "403": { description: "Insufficient role permissions" }, "409": { description: "Category name already exists" } },
      },
    },
    "/categories/{id}": {
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      get: {
        tags: ["Categories"],
        summary: "Get a category",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Category details and product count" }, "401": { description: "Missing or invalid token" }, "404": { description: "Category not found" } },
      },
      patch: {
        tags: ["Categories"],
        summary: "Update a category",
        description: "Administrator, Manager, or Inventory Staff. Send a category name.",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string", minLength: 1, maxLength: 100, example: "Rice & Grains" },
                },
              },
            },
          },
        },
        responses: { "200": { description: "Category updated" }, "400": { description: "Invalid category data" }, "401": { description: "Missing or invalid token" }, "403": { description: "Insufficient role permissions" }, "404": { description: "Category not found" }, "409": { description: "Category name already exists" } },
      },
      delete: {
        tags: ["Categories"],
        summary: "Delete a category",
        description: "Administrator or Manager. Categories containing products cannot be deleted.",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Category deleted" }, "401": { description: "Missing or invalid token" }, "403": { description: "Insufficient role permissions" }, "404": { description: "Category not found" }, "409": { description: "Category still has products or its name conflicts" } },
      },
    },
    "/suppliers": {
      get: {
        tags: ["Suppliers"], summary: "List suppliers", security: [{ bearerAuth: [] }],
        parameters: [
          { name: "search", in: "query", schema: { type: "string" } },
          { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: { "200": { description: "Paginated suppliers and purchase counts" }, "401": { description: "Missing or invalid token" } },
      },
      post: {
        tags: ["Suppliers"], summary: "Create a supplier",
        description: "Administrator, Manager, or Inventory Staff.",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/SupplierInput" } } } },
        responses: { "201": { description: "Supplier created" }, "400": { description: "Invalid supplier data" }, "403": { description: "Insufficient role permissions" } },
      },
    },
    "/suppliers/{id}": {
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      get: {
        tags: ["Suppliers"], summary: "Get a supplier", security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Supplier details" }, "404": { description: "Supplier not found" } },
      },
      patch: {
        tags: ["Suppliers"], summary: "Update a supplier",
        description: "Administrator, Manager, or Inventory Staff.",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  contact: { type: "string", nullable: true },
                  email: { type: "string", format: "email", nullable: true },
                  phone: { type: "string", nullable: true },
                  address: { type: "string", nullable: true },
                  notes: { type: "string", nullable: true },
                },
              },
            },
          },
        },
        responses: { "200": { description: "Supplier updated" }, "400": { description: "Invalid supplier data" }, "404": { description: "Supplier not found" } },
      },
      delete: {
        tags: ["Suppliers"], summary: "Delete a supplier",
        description: "Administrator or Manager. Suppliers with purchase records cannot be deleted.",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Supplier deleted" }, "404": { description: "Supplier not found" }, "409": { description: "Supplier has purchase records" } },
      },
    },
    "/purchases": {
      get: {
        tags: ["Purchases"], summary: "List purchase orders", security: [{ bearerAuth: [] }],
        parameters: [
          { name: "status", in: "query", schema: { type: "string", enum: ["DRAFT", "PENDING", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"] } },
          { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: { "200": { description: "Paginated purchase orders" }, "401": { description: "Missing or invalid token" } },
      },
      post: {
        tags: ["Purchases"], summary: "Create a purchase order",
        description: "Creates a pending purchase order. Stock is not changed until items are received. Administrator, Manager, or Inventory Staff.",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/PurchaseInput" } } } },
        responses: { "201": { description: "Purchase order created" }, "400": { description: "Invalid supplier or product data" }, "403": { description: "Insufficient role permissions" } },
      },
    },
    "/purchases/{id}": {
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      get: {
        tags: ["Purchases"], summary: "Get a purchase order", security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Purchase order details, supplier, creator and line items" }, "404": { description: "Purchase not found" } },
      },
    },
    "/purchases/{id}/receive": {
      post: {
        tags: ["Purchases"], summary: "Record received stock",
        description: "Receive all or part of the remaining quantity. Updates product stock and creates stock movement records atomically. Administrator, Manager, or Inventory Staff.",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/ReceivePurchaseInput" } } } },
        responses: { "200": { description: "Receipt recorded" }, "400": { description: "Invalid receipt or item" }, "404": { description: "Purchase not found" }, "409": { description: "Over-receipt or purchase is closed" } },
      },
    },
    "/dashboard/overview": {
      get: {
        tags: ["Dashboard"],
        summary: "Get dashboard overview and analytics",
        description: "Returns sales metrics, comparison with the previous equivalent date range, daily revenue trend, payment breakdown, top products, inventory alerts, and recent sales. Dates use the Africa/Kigali timezone when supplied as YYYY-MM-DD. Refunded sales are excluded from completed-sale metrics.",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "from", in: "query", description: "Start date (YYYY-MM-DD); defaults to today in Kigali", schema: { type: "string", format: "date", example: "2026-12-11" } },
          { name: "to", in: "query", description: "End date (YYYY-MM-DD); defaults to from", schema: { type: "string", format: "date", example: "2026-12-11" } },
        ],
        responses: {
          "200": { description: "Dashboard metrics and analytics" },
          "400": { description: "Invalid date range or range longer than 366 days" },
          "401": { description: "Missing or invalid token" },
        },
      },
    },
    "/stores": {
      get: {
        tags: ["Stores"],
        summary: "List the authenticated user's stores",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Stores and the user's role in each store" }, "401": { description: "Missing or invalid token" } },
      },
      post: {
        tags: ["Stores"],
        summary: "Create a store workspace",
        description: "The authenticated user is automatically added as an Administrator of the new store.",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["name"], properties: { name: { type: "string", minLength: 2, maxLength: 150, example: "Downtown Supermarket" } } } } } },
        responses: { "201": { description: "Store created and creator assigned Administrator role" }, "400": { description: "Invalid store name" }, "401": { description: "Missing or invalid token" } },
      },
    },
    "/settings": {
      get: {
        tags: ["Settings"], summary: "Get store settings",
        description: "Available to authenticated users. Returns store identity, currency, tax, receipt and expiry alert preferences.",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Current store settings" }, "401": { description: "Missing or invalid token" } },
      },
      put: {
        tags: ["Settings"], summary: "Update store settings",
        description: "Administrator only.",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["name", "address", "phone", "currency", "taxRate", "receiptFooter", "showTax", "expiryDays"], properties: { name: { type: "string", minLength: 1, maxLength: 150 }, address: { type: "string", nullable: true }, phone: { type: "string", nullable: true }, currency: { type: "string", pattern: "^[A-Z]{3}$", example: "RWF" }, taxRate: { type: "number", minimum: 0, maximum: 100 }, receiptFooter: { type: "string", maxLength: 1000 }, showTax: { type: "boolean" }, expiryDays: { type: "integer", minimum: 1, maximum: 365 } } } } } },
        responses: { "200": { description: "Store settings updated" }, "400": { description: "Invalid settings" }, "401": { description: "Missing or invalid token" }, "403": { description: "Administrator role required" } },
      },
    },
    "/reports/overview": {
      get: {
        tags: ["Reports"],
        summary: "Get database-backed sales, purchase, product, and inventory reports",
        description: "Returns report metrics for the requested date range. Dates use Africa/Kigali (UTC+02:00). Sales metrics exclude fully refunded sales; refund totals are reported separately. Inventory valuation and alerts reflect current stock.",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "from", in: "query", required: true, description: "Start date (YYYY-MM-DD)", schema: { type: "string", format: "date", example: "2026-12-01" } },
          { name: "to", in: "query", required: true, description: "End date (YYYY-MM-DD)", schema: { type: "string", format: "date", example: "2026-12-12" } },
        ],
        responses: {
          "200": { description: "Sales, product performance, inventory valuation and purchase summaries" },
          "400": { description: "Invalid date range or range longer than 366 days" },
          "401": { description: "Missing or invalid token" },
        },
      },
    },
    "/sales": {
      get: {
        tags: ["Sales"], summary: "List sales", security: [{ bearerAuth: [] }],
        parameters: [
          { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
          { name: "payment", in: "query", schema: { type: "string", enum: ["CASH", "MOBILE_MONEY", "CARD"] } },
          { name: "cashierId", in: "query", schema: { type: "string" } },
          { name: "from", in: "query", schema: { type: "string", format: "date-time" } },
          { name: "to", in: "query", schema: { type: "string", format: "date-time" } },
          { name: "search", in: "query", schema: { type: "string" } },
        ],
        responses: { "200": { description: "Paginated sales with cashier and line items" }, "401": { description: "Missing or invalid token" } },
      },
      post: {
        tags: ["Sales"], summary: "Complete a checkout",
        description: "Administrator, Manager, or Cashier. Prices and costs are read from the database; stock is deducted atomically and a stock movement is recorded. Mobile money and card are recorded as payment methods but are not processed by a payment gateway.",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/SaleInput" } } } },
        responses: { "201": { description: "Sale completed and stock deducted" }, "400": { description: "Invalid sale, discount, or payment amount" }, "401": { description: "Missing or invalid token" }, "403": { description: "Insufficient role permissions" }, "409": { description: "Insufficient stock" } },
      },
    },
    "/sales/{id}": {
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      get: {
        tags: ["Sales"], summary: "Get a sale receipt", security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Sale, cashier, totals and line items" }, "404": { description: "Sale not found" } },
      },
    },
    "/sales/{id}/refund": {
      post: {
        tags: ["Sales"], summary: "Refund a sale",
        description: "Administrator or Manager only. Full refund; returns sold quantities to stock and records return movements. The reason is stored in movement notes.",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/RefundInput" } } } },
        responses: { "200": { description: "Sale refunded and stock returned" }, "400": { description: "Refund reason required" }, "403": { description: "Administrator or Manager role required" }, "404": { description: "Sale not found" }, "409": { description: "Sale already refunded" } },
      },
    },
    "/products": {
      get: {
        tags: ["Products"],
        summary: "List products",
        description: "Available to any authenticated user.",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
          { name: "search", in: "query", schema: { type: "string" } },
          { name: "categoryId", in: "query", schema: { type: "string" } },
          { name: "lowStock", in: "query", schema: { type: "boolean" } },
        ],
        responses: {
          "200": { description: "Paginated product list" },
          "401": { description: "Missing or invalid token" },
        },
      },
      post: {
        tags: ["Products"],
        summary: "Create a product",
        description: "Administrator, Manager, or Inventory Staff.",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/ProductInput" } } } },
        responses: {
          "201": { description: "Product created" },
          "400": { description: "Invalid product data" },
          "401": { description: "Missing or invalid token" },
          "403": { description: "Insufficient role permissions" },
        },
      },
    },
    "/products/{id}": {
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      get: {
        tags: ["Products"],
        summary: "Get a product",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Product details" },
          "401": { description: "Missing or invalid token" },
          "404": { description: "Product not found" },
        },
      },
      patch: {
        tags: ["Products"],
        summary: "Update a product",
        description: "Administrator, Manager, or Inventory Staff.",
        security: [{ bearerAuth: [] }],
        requestBody: { required: true, content: { "application/json": { schema: { allOf: [{ $ref: "#/components/schemas/ProductInput" }], description: "Send only the fields to update." } } } },
        responses: {
          "200": { description: "Product updated" },
          "400": { description: "Invalid product data" },
          "401": { description: "Missing or invalid token" },
          "403": { description: "Insufficient role permissions" },
          "404": { description: "Product not found" },
        },
      },
      delete: {
        tags: ["Products"],
        summary: "Archive a product",
        description: "Administrator or Manager. This is a soft archive, not a permanent delete.",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Product archived" },
          "401": { description: "Missing or invalid token" },
          "403": { description: "Insufficient role permissions" },
          "404": { description: "Product not found" },
        },
      },
    },
  },
} as const;
