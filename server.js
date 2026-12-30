
const express = require("express");
const path = require("path");
const db = require("./database");
const {
    getProducts,
    createProduct,
    updateProduct,
    setProductActive,
    getCategories,
    createCategory,
    updateCategory
} = require("./products");

const {
    getInventory,
    updateInventorySettings,
    adjustStock,
    getInventoryMovements
} = require("./inventory");

const {
    saveTransaction,
    getTransaction,
    getTransactions
} = require("./transactions");

const {
    getRefund,
    getRefundableTransaction,
    saveRefund
} = require("./refunds");

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "32kb" }));

app.use(express.static(path.join(__dirname, "public")));


app.get("/api/products", (req, res) => {

    try {

        res.json(getProducts());

    } catch (error) {

        console.error(error);

        res.status(500).json({
            error: "Failed to retrieve products."
        });
    }
});


app.post("/api/checkout", (req, res) => {

    try {

        const result = saveTransaction(req.body);

        res.status(result.duplicate ? 200 : 201).json({
            success: true,
            simulation: true,
            duplicate: result.duplicate,
            transaction: result.transaction
        });

    } catch (error) {

        if (error.code || !(error.constructor === Error)) {

            console.error(error);

            return res.status(500).json({
                success: false,
                error: "An internal server error occurred."
            });
        }

        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

app.get("/api/transactions", (req, res) => {

    try {

        res.json(getTransactions());

    } catch (error) {

        console.error(error);

        res.status(500).json({
            error: "Failed to retrieve transactions."
        });
    }
});

app.get("/api/transactions/:id", (req, res) => {

    try {

        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {

            return res.status(400).json({
                error: "Invalid transaction ID."
            });
        }

        const transaction = getTransaction(id);

        if (!transaction) {

            return res.status(404).json({
                error: "Transaction not found."
            });
        }

        res.json(transaction);

    } catch (error) {

        console.error(error);

        res.status(500).json({
            error: "Failed to retrieve transaction."
        });
    }
});


function parseId(value) {

    const id = Number(value);

    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new Error("Invalid ID.");
    }

    return id;
}

function handleProductError(error, res) {

    if (error.code || error.constructor !== Error) {

        console.error(error);

        return res.status(500).json({
            error: "An internal server error occurred."
        });
    }

    res.status(400).json({
        error: error.message
    });
}

// Retrieve all products, including inactive products
app.get("/api/admin/products", (req, res) => {

    try {

        res.json(getProducts(true));

    } catch (error) {

        handleProductError(error, res);
    }
});

// Create product
app.post("/api/admin/products", (req, res) => {

    try {

        const product = createProduct(req.body);

        res.status(201).json(product);

    } catch (error) {

        handleProductError(error, res);
    }
});

// Update product
app.put("/api/admin/products/:id", (req, res) => {

    try {

        const id = parseId(req.params.id);

        res.json(updateProduct(id, req.body));

    } catch (error) {

        handleProductError(error, res);
    }
});

// Activate or deactivate product
app.patch("/api/admin/products/:id/status", (req, res) => {

    try {

        const id = parseId(req.params.id);

        res.json(
            setProductActive(id, req.body?.active)
        );

    } catch (error) {

        handleProductError(error, res);
    }
});

// Retrieve categories
app.get("/api/categories", (req, res) => {

    try {

        res.json(getCategories());

    } catch (error) {

        handleProductError(error, res);
    }
});

// Create category
app.post("/api/admin/categories", (req, res) => {

    try {

        res.status(201).json(
            createCategory(req.body)
        );

    } catch (error) {

        handleProductError(error, res);
    }
});

// Rename category
app.put("/api/admin/categories/:id", (req, res) => {

    try {

        const id = parseId(req.params.id);

        res.json(
            updateCategory(id, req.body)
        );

    } catch (error) {

        handleProductError(error, res);
    }
});


// Retrieve inventory
app.get("/api/admin/inventory", (req, res) => {

    try {

        res.json(getInventory());

    } catch (error) {

        handleProductError(error, res);
    }
});

// Configure inventory tracking
app.put("/api/admin/inventory/:id/settings", (req, res) => {

    try {

        const id = parseId(req.params.id);

        res.json(
            updateInventorySettings(id, req.body)
        );

    } catch (error) {

        handleProductError(error, res);
    }
});

// Restock or adjust inventory
app.post("/api/admin/inventory/:id/adjust", (req, res) => {

    try {

        const id = parseId(req.params.id);

        res.json(
            adjustStock(id, req.body)
        );

    } catch (error) {

        handleProductError(error, res);
    }
});

// Retrieve inventory movement history
app.get("/api/admin/inventory/movements", (req, res) => {

    try {

        const productId = req.query.productId === undefined
            ? null
            : parseId(req.query.productId);

        res.json(
            getInventoryMovements(productId)
        );

    } catch (error) {

        handleProductError(error, res);
    }
});


app.get("/api/transactions/:id/refundable", (req, res) => {

    try {

        const id = parseId(req.params.id);

        res.json(getRefundableTransaction(id));

    } catch (error) {

        handleProductError(error, res);
    }
});

app.post("/api/transactions/:id/refunds", (req, res) => {

    try {

        const id = parseId(req.params.id);

        const result = saveRefund(id, req.body);

        res.status(result.duplicate ? 200 : 201).json({
            success: true,
            simulation: true,
            duplicate: result.duplicate,
            refund: result.refund
        });

    } catch (error) {

        handleProductError(error, res);
    }
});

app.get("/api/refunds/:id", (req, res) => {

    try {

        const id = parseId(req.params.id);

        const refund = getRefund(id);

        if (!refund) {

            return res.status(404).json({
                error: "Refund not found."
            });
        }

        // Exclude internal request information.
        const { request_data, request_id, ...publicRefund } =
            refund;

        res.json(publicRefund);

    } catch (error) {

        handleProductError(error, res);
    }
});


app.listen(PORT, "127.0.0.1", () => {
    console.log(`POS server running at http://localhost:${PORT}`);
});
