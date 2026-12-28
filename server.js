
const express = require("express");
const path = require("path");
const db = require("./database");
const { processCheckout } = require("./checkout");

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
            error: "Failed to retrieve products"
        });
    }
});

app.post("/api/checkout", (req, res) => {

    try {

        const transaction = processCheckout(req.body);

        console.log("Validated test transaction:", transaction);

        res.status(200).json({
            success: true,
            simulation: true,
            transaction
        });

    } catch (error) {

        if (error.code) {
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

app.listen(PORT, "127.0.0.1", () => {
    console.log(`POS server running at http://localhost:${PORT}`);
});
