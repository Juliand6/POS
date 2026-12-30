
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

db.exec(`
    CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_id TEXT NOT NULL UNIQUE,
        request_data TEXT NOT NULL,
        subtotal INTEGER NOT NULL CHECK(subtotal >= 0),
        tax INTEGER NOT NULL CHECK(tax >= 0),
        total INTEGER NOT NULL,
        rounding_adjustment INTEGER NOT NULL,
        amount_due INTEGER NOT NULL,
        payment_method TEXT NOT NULL
            CHECK(payment_method IN ('Cash', 'Debit', 'Credit')),
        cash_received INTEGER,
        change_due INTEGER,
        created_at TEXT NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS transaction_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transaction_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        unit_price INTEGER NOT NULL CHECK(unit_price >= 0),
        quantity INTEGER NOT NULL CHECK(quantity > 0),
        line_total INTEGER NOT NULL,

        FOREIGN KEY (transaction_id)
            REFERENCES transactions(id),

        FOREIGN KEY (product_id)
            REFERENCES products(id)
    ) STRICT;

    CREATE INDEX IF NOT EXISTS idx_transaction_items
        ON transaction_items(transaction_id);
`);


// Product administration migration
const productColumns = db.prepare(
    "PRAGMA table_info(products)"
).all();

if (!productColumns.some(column => column.name === "active")) {

    db.exec(`
        ALTER TABLE products
        ADD COLUMN active INTEGER NOT NULL DEFAULT 1
        CHECK(active IN (0, 1))
    `);
}

// Categories table
db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE
    ) STRICT;

    CREATE INDEX IF NOT EXISTS idx_products_category
        ON products(category);
`);

// Import existing product categories
db.exec(`
    INSERT OR IGNORE INTO categories (name)
    SELECT DISTINCT category
    FROM products
`);


module.exports = db;
