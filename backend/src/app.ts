import cors from "cors";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { openApiSpec } from "./docs/openapi";
import { errorHandler } from "./middleware/error.middleware";
import { authRouter } from "./routes/auth.routes";
import { categoriesRouter } from "./routes/categories.routes";
import { healthRouter } from "./routes/health.routes";
import { productsRouter } from "./routes/products.routes";
import { suppliersRouter } from "./routes/suppliers.routes";
import { purchasesRouter } from "./routes/purchases.routes";
import { salesRouter } from "./routes/sales.routes";
import { dashboardRouter } from "./routes/dashboard.routes";
import { inventoryRouter } from "./routes/inventory.routes";
import { reportsRouter } from "./routes/reports.routes";
import { settingsRouter } from "./routes/settings.routes";
import { storesRouter } from "./routes/stores.routes";

export const app = express();

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      "script-src": ["'self'", "'unsafe-inline'"],
      "style-src": ["'self'", "'unsafe-inline'"],
    },
  },
}));
app.use(cors({ origin: env.FRONTEND_URL, allowedHeaders: ["Content-Type", "Authorization", "X-Store-Id"], methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] }));
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({ name: "Supermarket MIS API", version: "1.0.0" });
});

// Interactive API documentation. Keep this disabled in production unless explicitly needed.
if (env.NODE_ENV !== "production") {
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openApiSpec, {
    customSiteTitle: "Supermarket MIS API Docs",
    swaggerOptions: { persistAuthorization: true },
  }));
}

app.use(`${env.API_PREFIX}/health`, healthRouter);
app.use(`${env.API_PREFIX}/auth`, authRouter);
app.use(`${env.API_PREFIX}/products`, productsRouter);
app.use(`${env.API_PREFIX}/categories`, categoriesRouter);
app.use(`${env.API_PREFIX}/suppliers`, suppliersRouter);
app.use(`${env.API_PREFIX}/purchases`, purchasesRouter);
app.use(`${env.API_PREFIX}/sales`, salesRouter);
app.use(`${env.API_PREFIX}/dashboard`, dashboardRouter);
app.use(`${env.API_PREFIX}/inventory`, inventoryRouter);
app.use(`${env.API_PREFIX}/reports`, reportsRouter);
app.use(`${env.API_PREFIX}/settings`, settingsRouter);
app.use(`${env.API_PREFIX}/stores`, storesRouter);

app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

app.use(errorHandler);
