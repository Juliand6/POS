
const express = require("express");
const path = require("path");

const app = express();
const PORT = 3000;

const products = [
    { id: 1, name: "Pizza", price: 500, category: "Food" },
    { id: 2, name: "Hot Dog", price: 400, category: "Food" },
    { id: 3, name: "Fries", price: 550, category: "Food" },
    { id: 4, name: "Pop", price: 300, category: "Drinks" },
    { id: 5, name: "Water", price: 200, category: "Drinks" },
    { id: 6, name: "Chips", price: 250, category: "Snacks" },
    { id: 7, name: "Chocolate Bar", price: 250, category: "Snacks" }
];

app.use(express.static(path.join(__dirname, "public")));

app.get("/api/products", (req, res) => {
    res.json(products);
});

app.listen(PORT, "127.0.0.1", () => {
    console.log(`POS server running at http://localhost:${PORT}`);
});
