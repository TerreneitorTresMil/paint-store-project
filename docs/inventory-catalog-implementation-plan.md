# Implementation Plan: Catalog, Distributors, Inventory Purchases & Stock Management

## Goal Description

Implement the **Catalog, Suppliers, and Inventory Intake** backend modules in `backend/` (`Express 5` + `Prisma 7` + `Neon PostgreSQL`), building directly on top of the existing authentication, RBAC (`authenticate`, `authorize`), validation (`validate`), and error-handling (`AppError`, `errorHandler`) foundation, while strictly respecting the existing `backend/prisma/schema.prisma` models:

- **`brand`** — Paint and tool brands master data.
- **`distributor`** — Suppliers/distributors master data (including unique `RIF`).
- **`product`** — Master catalog of paints, bases, and tools (barcode lookup, brand relation, `type`, `measurement`, `current_selling_price`, and `sale_stock`).
- **`inventory_purchase`** — Purchase order header linked to a `distributor` with server-computed `total`.
- **`inventory_batch`** — Purchase line-item/lot detail (`unitary_price`, `product_intake`, `available_quantity`) linked to `inventory_purchase` and `product`.

At the end of this phase, the backend will provide:

1. Full CRUD and search/pagination APIs for **`brand`**, **`distributor`**, and **`product`** (including barcode lookup via `/api/products/barcode/:bar_code`).
2. Atomic **Inventory Purchase Registration** (`POST /api/inventory-purchases`) inside `prisma.$transaction`, creating the `inventory_purchase` header, all `inventory_batch` detail rows (`available_quantity = product_intake`), computing `total` server-side, and **automatically incrementing `product.sale_stock`**.
3. **Batch inspection and stock adjustments** (`inventory_batch`) plus dedicated admin endpoints to adjust `product.current_selling_price` and `product.sale_stock` independently from physical warehouse inventory (`SUM(inventory_batch.available_quantity)`), keeping stock invariants consistent.
4. Upgraded **Express 5–safe validation middlewares** (`validateBody`, `validateParams`, `validateQuery`), extended Prisma error translation (`P2002`, `P2003`, `P2025`), and reusable pagination/inventory utilities.

---

## User Review Required

> [!IMPORTANT]
> **Role Permissions (`administrador` vs `vendedor` vs `cliente`)**
> Based on the existing `rol` table (`cliente`, `vendedor`, `administrador`), this plan assigns permissions as follows:
> - **Public read (`GET`)**: `/api/brands` and `/api/products` (storefront catalog, omitting internal `unitary_price` / supplier purchase costs).
> - **Staff read (`administrador` + `vendedor`)**: `/api/distributors`, `/api/inventory-purchases`, and `/api/inventory-batches`.
> - **Admin write (`administrador` only)**: All `POST`, `PATCH`, `PUT`, and `DELETE` endpoints across brands, distributors, products, price/`sale_stock` adjustments, inventory purchases, and batch adjustments.
>
> Confirm before implementation whether `vendedor` should also be allowed to register `POST /api/inventory-purchases`.

> [!NOTE]
> **`product.sale_stock` vs Warehouse Stock (`inventory_batch.available_quantity`)**
> Per the project proposal, `sale_stock` represents units exposed/available for sale (which can differ from total warehouse stock).
> - When an `inventory_purchase` is created, `product.sale_stock` is **automatically incremented** by `product_intake` (safely treating `NULL` as `0` if legacy rows exist).
> - When an admin adjusts `inventory_batch.available_quantity` (e.g., damaged stock or audit correction) or reverses an unconsumed purchase, `product.sale_stock` is adjusted by the same delta inside the same transaction.
> - An admin can also manually adjust `product.sale_stock` via `PATCH /api/products/:id/sale-stock` (capped at `<= SUM(inventory_batch.available_quantity)` by default so overselling cannot exceed physical stock, unless `allow_override` is explicitly added).
> - Product responses will expose both `sale_stock` and computed `warehouse_stock` (`SUM(inventory_batch.available_quantity)`).

> [!WARNING]
> **Prisma `volume_measurement` Enum Mapping**
> In `backend/prisma/schema.prisma`, `volume_measurement` defines keys `quarter_gallon`, `one_gallon`, `two_gallons`, `four_gallons` mapped to PostgreSQL values `"1/4 gallon"`, `"1 gallon"`, `"2 gallons"`, `"4 gallons"`.
> Prisma Client JS expects and returns the **enum keys** (`one_gallon`, etc.). The utility helper in `inventory.utils.js` will accept both formats on input (normalizing `"1 gallon"` -> `"one_gallon"`) and return a consistent enum key plus optional display label.

---

## Architecture & Atomic Purchase Flow

```mermaid
sequenceDiagram
    participant Client as Admin Client (Postman / React)
    participant Router as Express Router (/api/inventory-purchases)
    participant MW as Middlewares (authenticate / authorize / validate)
    participant Service as inventoryPurchase.service.js
    participant DB as Neon PostgreSQL (Prisma $transaction)

    Client->>Router: POST /api/inventory-purchases (Bearer token + items[])
    Router->>MW: authenticate -> authorize('administrador') -> validateBody(createPurchaseSchema)
    MW->>Service: createInventoryPurchase(validatedData)
    Service->>DB: Begin prisma.$transaction
    DB-->>Service: Verify distributor_id exists (404 if missing)
    DB-->>Service: Fetch all referenced product_ids (404 if any missing)
    Service->>Service: Compute server total = SUM(unitary_price * product_intake)
    Service->>Service: Aggregate intakeByProduct Map<product_id, totalIntake>
    Service->>DB: Create inventory_purchase header (total, date_time, distributor_id)
    Service->>DB: Create inventory_batch rows (available_quantity = product_intake)
    loop For each unique product_id in intakeByProduct
        Service->>DB: Update product.sale_stock = (current ?? 0) + totalIntake
    end
    DB-->>Service: Commit transaction & return purchase + batches + updated stock
    Service-->>Client: 201 Created { status: "ok", data: { purchase } }
```

---

## Proposed Changes

### 1. Middlewares (`backend/src/middlewares/`)

#### [MODIFY] `backend/src/middlewares/validate.middleware.js`
- Keep `validate(schema)` working identically for existing `auth.routes.js`.
- Add Express 5–safe validation factories:
  - `validateBody(schema)`: validates `req.body` and assigns `req.body = result.data`.
  - `validateParams(schema)`: validates `req.params` and assigns `req.validatedParams = result.data` (avoids mutating `req.params` directly where restricted).
  - `validateQuery(schema)`: validates `req.query` and assigns `req.validatedQuery = result.data`.
  > **Why:** In Express 5 (`express@^5.1.0`), `req.query` is a getter-only property on `IncomingMessage`, so `req.query = result.data` throws a `TypeError` at runtime. Storing parsed query params on `req.validatedQuery` keeps controllers clean and crash-free.

#### [MODIFY] `backend/src/middlewares/errorHandler.js`
- Extend Prisma error translation alongside existing `P2002`:
  - `P2002` (unique constraint, e.g., `distributor.RIF`, `product.bar_code`) -> `409 Conflict` with target field details.
  - `P2003` (foreign key constraint failure on insert/update/delete, e.g., deleting a `brand` or `distributor` with dependent rows) -> `409 Conflict` (`"Operation blocked by related records"`).
  - `P2025` (record not found on update/delete) -> `404 Not Found`.

---

### 2. Utilities & Zod Validators (`backend/src/utils/`)

#### [NEW] `backend/src/utils/pagination.js`
- `parsePagination(query)`: parses `page` (default `1`), `limit` (default `20`, max `100`), returning `{ page, limit, skip }`.
- `buildPaginatedResponse(items, total, { page, limit })`: returns standardized `{ items, pagination: { total, page, limit, totalPages } }`.

#### [NEW] `backend/src/utils/inventory.utils.js`
- `VOLUME_MEASUREMENT_TO_PRISMA` & `VOLUME_MEASUREMENT_LABELS`: bidirectional mapping between `"1/4 gallon"`, `"1 gallon"`, `"2 gallons"`, `"4 gallons"` and Prisma enum keys `quarter_gallon`, `one_gallon`, `two_gallons`, `four_gallons`.
- `roundCurrency(amount)`: rounds floating-point totals to 2 decimal places (`Math.round((amount + Number.EPSILON) * 100) / 100`).
- `calculatePurchaseTotal(items)`: computes `SUM(item.unitary_price * item.product_intake)` rounded via `roundCurrency`.
- `groupIntakeByProduct(items)`: returns a `Map<number, number>` summing `product_intake` per `product_id` (handles purchases with multiple batch lines for the same product).

#### [NEW] `backend/src/utils/common.validators.js`
- `idParamSchema`: coerces `:id` to positive integer (`z.coerce.number().int().positive()`).
- `paginationQuerySchema`: shared `page`, `limit`, `search` query validation.

#### [NEW] `backend/src/utils/brand.validators.js`
- `createBrandSchema`: `name` (trimmed string, 2–50 chars per `VarChar(50)`).
- `updateBrandSchema`: `name` (2–50 chars).
- `listBrandsQuerySchema`: extends `paginationQuerySchema` with optional `include_product_count` boolean.

#### [NEW] `backend/src/utils/distributor.validators.js`
- `createDistributorSchema`:
  - `name` (trimmed string, 2–100 chars per `VarChar(100)`).
  - `RIF` (trimmed string, uppercase normalized, 3–20 chars per `VarChar(20)`).
  - `phone_number` (optional/nullable string, max 20 chars; empty string `""` -> `null`).
  - `email` (optional/nullable lowercase email, max 100 chars; empty string `""` -> `null`).
  - `address` (trimmed string, 5–70 chars per `VarChar(70)`).
- `updateDistributorSchema`: partial version of `createDistributorSchema` requiring at least one field.
- `listDistributorsQuerySchema`: `page`, `limit`, `search` (matches `name`, `RIF`, or `email`).

#### [NEW] `backend/src/utils/product.validators.js`
- `createProductSchema`:
  - `bar_code` (optional/nullable trimmed string, max 50 chars; empty string `""` -> `null` to prevent unique constraint collision).
  - `name` (trimmed string, 2–100 chars per `VarChar(100)`).
  - `brand_id` (optional/nullable positive integer).
  - `type` (optional/nullable enum: `'painting' | 'tool' | 'base'`).
  - `measurement` (optional/nullable enum supporting both Prisma keys and `"1 gallon"`-style strings, normalized to Prisma keys).
  - `current_selling_price` (number `> 0`, finite).
  - `sale_stock` (optional non-negative integer, default `0`).
- `updateProductSchema`: partial master data update (`bar_code`, `name`, `brand_id`, `type`, `measurement`, `current_selling_price`), requiring at least one field.
- `updateSaleStockSchema`: `sale_stock` (integer `>= 0`).
- `listProductsQuerySchema`: `page`, `limit`, `search` (`name` or `bar_code`), `brand_id`, `type`, `measurement`, `in_stock_only` (`boolean`), `min_price`, `max_price`, `sort_by` (`name | current_selling_price | sale_stock | created_at`), `sort_order` (`asc | desc`).
- `barcodeParamSchema`: `bar_code` (trimmed string, 1–50 chars).

#### [NEW] `backend/src/utils/inventoryPurchase.validators.js`
- `purchaseBatchItemSchema`:
  - `product_id` (positive integer).
  - `unitary_price` (number `> 0`, finite).
  - `product_intake` (integer `>= 1`).
- `createInventoryPurchaseSchema`:
  - `distributor_id` (positive integer).
  - `date_time` (optional ISO-8601 datetime string coerced to `Date`, defaults to `new Date()`).
  - `items` (non-empty array of `purchaseBatchItemSchema`, min 1 item).
- `listInventoryPurchasesQuerySchema`: `page`, `limit`, `distributor_id`, `from_date`, `to_date`.

#### [NEW] `backend/src/utils/inventoryBatch.validators.js`
- `adjustInventoryBatchSchema`:
  - `available_quantity` (integer `>= 0`).
- `listInventoryBatchesQuerySchema`: `page`, `limit`, `product_id`, `purchase_id`, `distributor_id`, `in_stock_only`.

---

### 3. Services (`backend/src/services/`)

#### [NEW] `backend/src/services/brand.service.js`
- `createBrand({ name })`: checks case-insensitive duplicate `brand.name` (`409 Conflict`), creates row with `created_at: new Date()`.
- `listBrands(query)`: paginated list ordered by `name`, including `_count.product`.
- `getBrandById(id)`: fetches brand with product count (`404` if not found).
- `updateBrand(id, { name })`: verifies existence (`404`), checks duplicate name excluding self (`409`), sets `updated_at: new Date()`.
- `deleteBrand(id)`: verifies existence (`404`), checks `product.count({ where: { brand_id: id } })` (`409 Conflict` if > 0), deletes brand.

#### [NEW] `backend/src/services/distributor.service.js`
- `createDistributor(data)`: creates distributor with normalized `RIF`, `created_at: new Date()`; Prisma `P2002` catches duplicate `RIF`.
- `listDistributors(query)`: paginated list with search across `name`, `RIF`, `email`.
- `getDistributorById(id)`: fetches distributor with `_count.inventory_purchase` (`404` if missing).
- `updateDistributor(id, data)`: verifies existence (`404`), updates changed fields + `updated_at: new Date()`.
- `deleteDistributor(id)`: verifies existence (`404`), blocks deletion with `409 Conflict` if `inventory_purchase` records exist.

#### [NEW] `backend/src/services/product.service.js`
- Helper `formatProduct(product, warehouseStock)`: attaches `brand`, `measurement_label`, `sale_stock: product.sale_stock ?? 0`, and computed `warehouse_stock`.
- Helper `getWarehouseStockMap(productIds)`: runs `prisma.inventory_batch.groupBy({ by: ['product_id'], where: { product_id: { in: productIds } }, _sum: { available_quantity: true } })` to avoid N+1 queries on product listings.
- `createProduct(data)`:
  - If `brand_id` is provided, verifies `brand` exists (`404`).
  - Forces `sale_stock: data.sale_stock ?? 0` and `created_at: new Date()`.
- `listProducts(query)`: supports filtering by `search`, `brand_id`, `type`, `measurement`, `in_stock_only` (`sale_stock > 0`), price range, sorting, and pagination. Enriches each item with `brand` and `warehouse_stock`.
- `getProductById(id)` & `getProductByBarcode(barCode)`: returns product with `brand`, `sale_stock`, and `warehouse_stock` (`404` if not found).
- `updateProduct(id, data)`: verifies product exists (`404`) and new `brand_id` exists if provided (`404`), updates fields + `updated_at: new Date()`.
- `updateProductSaleStock(id, { sale_stock })`:
  - Verifies product exists (`404`).
  - Sums `inventory_batch.available_quantity` for `product_id = id`.
  - Validates `sale_stock <= warehouseStock` (`400 Bad Request` if `sale_stock` exceeds physical batch stock, protecting against overselling).
  - Updates `product.sale_stock` and `updated_at: new Date()`.
- `deleteProduct(id)`: verifies product exists (`404`), checks references in `inventory_batch`, `cart_item`, `sale_detail`, and `recipe_detail` (`409 Conflict` if any exist), then deletes.

#### [NEW] `backend/src/services/inventoryPurchase.service.js`
- `createInventoryPurchase({ distributor_id, date_time, items })`:
  - Runs inside `prisma.$transaction(async (tx) => { ... })`:
    1. Verifies `distributor` exists (`404`).
    2. Extracts unique `productIds`, queries `tx.product.findMany`, and verifies every requested `product_id` exists (`404` listing missing IDs if any).
    3. Computes `total = calculatePurchaseTotal(items)`.
    4. Creates `tx.inventory_purchase` with `distributor_id`, `date_time: date_time ?? now`, `total`, `created_at: now`.
    5. Creates `tx.inventory_batch` records for each item with `purchase_id`, `product_id`, `unitary_price`, `product_intake`, `available_quantity: product_intake`, `created_at: now`.
    6. Computes `intakeByProduct = groupIntakeByProduct(items)` and updates each `product` atomically:
       - Sets `sale_stock: (existingProduct.sale_stock ?? 0) + addedQty` and `updated_at: now`.
       > **Note:** Explicitly handling `existingProduct.sale_stock ?? 0` ensures legacy rows where `sale_stock` might be `NULL` in PostgreSQL do not stay `NULL` on increment.
    7. Queries and returns the created `inventory_purchase` including `distributor` and `inventory_batch` (with `product.id`, `name`, `bar_code`, `sale_stock`).
- `listInventoryPurchases(query)`: paginated list with optional `distributor_id` and date range filters, including `distributor` info and batch count.
- `getInventoryPurchaseById(id)`: full purchase header + `distributor` + all `inventory_batch` rows + `product` summary (`404` if not found).
- `deleteInventoryPurchase(id)`:
  - Runs inside `prisma.$transaction`:
    1. Loads purchase with `inventory_batch` and each batch's `product`.
    2. Verifies every batch has `available_quantity === product_intake` (`409 Conflict` if any units were already consumed/adjusted).
    3. Verifies each affected `product` has `(product.sale_stock ?? 0) >= totalIntakeForProduct` (`409 Conflict` if `sale_stock` would become negative).
    4. Decrements `product.sale_stock` for each affected product, deletes all `inventory_batch` rows for `purchase_id`, and deletes the `inventory_purchase` header.

#### [NEW] `backend/src/services/inventoryBatch.service.js`
- `listInventoryBatches(query)`: paginated list filtered by `product_id`, `purchase_id`, `distributor_id`, `in_stock_only` (`available_quantity > 0`), ordered by `created_at DESC`.
- `getInventoryBatchById(id)`: returns batch with `product` and `inventory_purchase` + `distributor` (`404` if not found).
- `adjustInventoryBatch(id, { available_quantity })`:
  - Runs inside `prisma.$transaction`:
    1. Fetches batch + linked `product` (`404` if missing).
    2. Validates `available_quantity <= batch.product_intake` (`400 Bad Request` — available quantity in a lot cannot exceed its original intake).
    3. Computes `delta = available_quantity - batch.available_quantity`.
    4. If `delta === 0`, returns current batch without redundant writes.
    5. Checks `(batch.product.sale_stock ?? 0) + delta >= 0`; if negative, throws `409 Conflict` (`"Cannot reduce batch below current sale_stock"`).
    6. Updates `inventory_batch.available_quantity` and `product.sale_stock` (`(current ?? 0) + delta`) with `updated_at: new Date()`.

---

### 4. Controllers (`backend/src/controllers/`)

All controllers wrap async calls in `try/catch`, delegate business logic to services, forward errors via `next(error)`, and return the existing `{ status: 'ok', message, data }` envelope:

- [NEW] `backend/src/controllers/brand.controller.js`: `create`, `list`, `getById`, `update`, `remove`
- [NEW] `backend/src/controllers/distributor.controller.js`: `create`, `list`, `getById`, `update`, `remove`
- [NEW] `backend/src/controllers/product.controller.js`: `create`, `list`, `getById`, `getByBarcode`, `update`, `updateSaleStock`, `remove`
- [NEW] `backend/src/controllers/inventoryPurchase.controller.js`: `create`, `list`, `getById`, `remove`
- [NEW] `backend/src/controllers/inventoryBatch.controller.js`: `list`, `getById`, `adjust`

---

### 5. Routes & Express Integration (`backend/src/routes/`)

#### Endpoint & RBAC Matrix

| Method | Route | Access | Middlewares | Controller |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/brands` | Public | `validateQuery(listBrandsQuerySchema)` | `brand.list` |
| `GET` | `/api/brands/:id` | Public | `validateParams(idParamSchema)` | `brand.getById` |
| `POST` | `/api/brands` | `administrador` | `authenticate`, `authorize('administrador')`, `validateBody(createBrandSchema)` | `brand.create` |
| `PATCH` | `/api/brands/:id` | `administrador` | `authenticate`, `authorize('administrador')`, `validateParams(idParamSchema)`, `validateBody(updateBrandSchema)` | `brand.update` |
| `DELETE` | `/api/brands/:id` | `administrador` | `authenticate`, `authorize('administrador')`, `validateParams(idParamSchema)` | `brand.remove` |
| `GET` | `/api/distributors` | `administrador`, `vendedor` | `authenticate`, `authorize('administrador', 'vendedor')`, `validateQuery(listDistributorsQuerySchema)` | `distributor.list` |
| `GET` | `/api/distributors/:id` | `administrador`, `vendedor` | `authenticate`, `authorize('administrador', 'vendedor')`, `validateParams(idParamSchema)` | `distributor.getById` |
| `POST` | `/api/distributors` | `administrador` | `authenticate`, `authorize('administrador')`, `validateBody(createDistributorSchema)` | `distributor.create` |
| `PATCH` | `/api/distributors/:id` | `administrador` | `authenticate`, `authorize('administrador')`, `validateParams(idParamSchema)`, `validateBody(updateDistributorSchema)` | `distributor.update` |
| `DELETE` | `/api/distributors/:id` | `administrador` | `authenticate`, `authorize('administrador')`, `validateParams(idParamSchema)` | `distributor.remove` |
| `GET` | `/api/products` | Public | `validateQuery(listProductsQuerySchema)` | `product.list` |
| `GET` | `/api/products/barcode/:bar_code` | Public | `validateParams(barcodeParamSchema)` | `product.getByBarcode` |
| `GET` | `/api/products/:id` | Public | `validateParams(idParamSchema)` | `product.getById` |
| `POST` | `/api/products` | `administrador` | `authenticate`, `authorize('administrador')`, `validateBody(createProductSchema)` | `product.create` |
| `PATCH` | `/api/products/:id` | `administrador` | `authenticate`, `authorize('administrador')`, `validateParams(idParamSchema)`, `validateBody(updateProductSchema)` | `product.update` |
| `PATCH` | `/api/products/:id/sale-stock` | `administrador` | `authenticate`, `authorize('administrador')`, `validateParams(idParamSchema)`, `validateBody(updateSaleStockSchema)` | `product.updateSaleStock` |
| `DELETE` | `/api/products/:id` | `administrador` | `authenticate`, `authorize('administrador')`, `validateParams(idParamSchema)` | `product.remove` |
| `GET` | `/api/inventory-purchases` | `administrador`, `vendedor` | `authenticate`, `authorize('administrador', 'vendedor')`, `validateQuery(listInventoryPurchasesQuerySchema)` | `inventoryPurchase.list` |
| `GET` | `/api/inventory-purchases/:id` | `administrador`, `vendedor` | `authenticate`, `authorize('administrador', 'vendedor')`, `validateParams(idParamSchema)` | `inventoryPurchase.getById` |
| `POST` | `/api/inventory-purchases` | `administrador`, `vendedor` | `authenticate`, `authorize('administrador', 'vendedor')`, `validateBody(createInventoryPurchaseSchema)` | `inventoryPurchase.create` |
| `DELETE` | `/api/inventory-purchases/:id` | `administrador` | `authenticate`, `authorize('administrador')`, `validateParams(idParamSchema)` | `inventoryPurchase.remove` |
| `GET` | `/api/inventory-batches` | `administrador`, `vendedor` | `authenticate`, `authorize('administrador', 'vendedor')`, `validateQuery(listInventoryBatchesQuerySchema)` | `inventoryBatch.list` |
| `GET` | `/api/inventory-batches/:id` | `administrador`, `vendedor` | `authenticate`, `authorize('administrador', 'vendedor')`, `validateParams(idParamSchema)` | `inventoryBatch.getById` |
| `PATCH` | `/api/inventory-batches/:id` | `administrador` | `authenticate`, `authorize('administrador')`, `validateParams(idParamSchema)`, `validateBody(adjustInventoryBatchSchema)` | `inventoryBatch.adjust` |

> **Routing Order Note:** In `product.routes.js`, `GET /barcode/:bar_code` **must** be registered before `GET /:id` so Express does not treat `"barcode"` as an `:id` parameter.

#### New & Modified Route Files
- [NEW] `backend/src/routes/brand.routes.js`
- [NEW] `backend/src/routes/distributor.routes.js`
- [NEW] `backend/src/routes/product.routes.js`
- [NEW] `backend/src/routes/inventoryPurchase.routes.js`
- [NEW] `backend/src/routes/inventoryBatch.routes.js`
- [MODIFY] `backend/src/routes/index.js` — mount `/brands`, `/distributors`, `/products`, `/inventory-purchases`, and `/inventory-batches`.

---

## Verification Plan

### 1. Automated / Local Verification (against Neon PostgreSQL)
Run the local backend (`npm --prefix backend run dev`) and execute an end-to-end verification script (cleaning up temporary test records afterward):

1. **RBAC & Auth Checks**:
   - Unauthenticated `POST /api/brands`, `GET /api/distributors`, `POST /api/inventory-purchases` -> `401 Unauthorized`.
   - `cliente` token on `POST /api/products` or `GET /api/inventory-purchases` -> `403 Forbidden`.
   - `vendedor` token on `GET /api/distributors` and `GET /api/inventory-purchases` -> `200 OK`; on `POST /api/inventory-purchases` -> `403 Forbidden`.
2. **Master Data CRUD & Constraints**:
   - Create `brand` -> `201 Created`; duplicate brand name -> `409 Conflict`.
   - Create `distributor` -> `201 Created`; duplicate `RIF` -> `409 Conflict`.
   - Create `product` linked to `brand_id` with `bar_code` -> `201 Created` with `sale_stock: 0`.
   - Lookup by `GET /api/products/barcode/:bar_code` -> `200 OK`.
   - Attempt to delete a `brand` with an existing `product` -> `409 Conflict`.
3. **Atomic Purchase & Automatic `sale_stock` Synchronization**:
   - Record `POST /api/inventory-purchases` with 2 batch items (including testing two items or single item with `product_intake = 10` at `unitary_price = 12.50`).
   - Verify response `201 Created` with server-computed `total = 125.00`, batch `available_quantity = 10`, and `product.sale_stock` incremented by `+10`.
   - Verify invalid `product_id` inside `items` rolls back the entire transaction (no orphan `inventory_purchase` header created, `404 Not Found`).
4. **Stock & Batch Adjustments**:
   - `PATCH /api/products/:id/sale-stock` with `sale_stock = 6` (`<= warehouse_stock` of `10`) -> `200 OK`.
   - `PATCH /api/products/:id/sale-stock` with `sale_stock = 999` (`> warehouse_stock`) -> `400 Bad Request`.
   - `PATCH /api/inventory-batches/:id` reducing `available_quantity` from `10` to `8` -> `200 OK` and `product.sale_stock` decremented by `2` atomically.
   - `DELETE /api/inventory-purchases/:id` after partial consumption/adjustment -> `409 Conflict`; on an untouched purchase -> `200 OK` and `product.sale_stock` reverted cleanly.

### 2. Manual Verification (Postman)
- Add folders in `postman/collections/Paint Store API/` for **Brands**, **Distributors**, **Products**, **Inventory Purchases**, and **Inventory Batches** reusing `{{baseUrl}}` and Bearer `{{token}}` from the existing collection.
- Verify list filters (`search`, `brand_id`, `type`, `in_stock_only`, `page`, `limit`) and barcode lookups against the live Render deployment after pushing.
