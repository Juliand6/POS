
const { DatabaseSync } = require("node:sqlite");
const path = require("path");

// Connect to the database
const db = new DatabaseSync(
    path.join(__dirname, "pos.db")
);

db.exec("PRAGMA foreign_keys = ON");

// Create the products table
db.exec(`
    CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        price INTEGER NOT NULL CHECK(price >= 0),
        category TEXT NOT NULL
    ) STRICT
`);

// Check if the products table is empty
const productCount = db.prepare(
    "SELECT COUNT(*) AS count FROM products"
).get();

// Insert initial products
if (productCount.count === 0) {

    const products = [
        { id: 1, name: "Pizza", price: 500, category: "Food" },
        { id: 2, name: "Hot Dog", price: 400, category: "Food" },
        { id: 3, name: "Fries", price: 550, category: "Food" },
        { id: 4, name: "Pop", price: 300, category: "Drinks" },
        { id: 5, name: "Water", price: 200, category: "Drinks" },
        { id: 6, name: "Chips", price: 250, category: "Snacks" },
        { id: 7, name: "Chocolate Bar", price: 250, category: "Snacks" }
    ];

    const insertProduct = db.prepare(`
        INSERT INTO products (id, name, price, category)
        VALUES (?, ?, ?, ?)
    `);

    db.exec("BEGIN");

    try {
        products.forEach(product => {
            insertProduct.run(
                product.id,
                product.name,
                product.price,
                product.category
            );
        });

        db.exec("COMMIT");
        console.log("Initial products added to database");

    } catch (error) {
        db.exec("ROLLBACK");
        throw error;
    }
}

module.exports = db;
