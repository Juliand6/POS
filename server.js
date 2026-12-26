
const express = require("express");
const path = require("path");
const db = require("./database");

const app = express();
const PORT = 3000;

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

app.listen(PORT, "127.0.0.1", () => {
    console.log(`POS server running at http://localhost:${PORT}`);
});
