
const express = require("express");
const path = require("path");
const db = require("./database");

const {
    saveTransaction,
    getTransaction,
    getTransactions
} = require("./transactions");

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "32kb" }));

app.use(express.static(path.join(__dirname, "public")));

app.get("/api/products", (req, res) => {

    try {

        const products = db.prepare(`
            SELECT * FROM products
            ORDER BY id
        `).all();

        res.json(products);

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

app.listen(PORT, "127.0.0.1", () => {
    console.log(`POS server running at http://localhost:${PORT}`);
});
