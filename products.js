
const db = require("./database");

function getProducts(includeInactive = false) {

    if (includeInactive) {
        return db.prepare(`
            SELECT * FROM products
            ORDER BY category, name
        `).all();
    }

    return db.prepare(`
        SELECT * FROM products
        WHERE active = 1
        ORDER BY category, name
    `).all();
}

function getProduct(id) {

    return db.prepare(`
        SELECT * FROM products
        WHERE id = ?
    `).get(id);
}

function validateProduct(data) {

    const { name, price, category } = data || {};

    if (typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 100) {

        throw new Error("Invalid product name.");
    }

    if (!Number.isSafeInteger(price) ||
        price < 0 ||
        price > 1000000) {

        throw new Error("Invalid product price.");
    }

    if (typeof category !== "string" ||
        !category.trim()) {

        throw new Error("Invalid category.");
    }

    const existingCategory = db.prepare(`
        SELECT name FROM categories
        WHERE name = ? COLLATE NOCASE
    `).get(category.trim());

    if (!existingCategory) {
        throw new Error("Category does not exist.");
    }

    return {
        name: name.trim(),
        price,
        category: existingCategory.name
    };
}

function createProduct(data) {

    const product = validateProduct(data);

    const result = db.prepare(`
        INSERT INTO products (
            name,
            price,
            category,
            active
        )
        VALUES (?, ?, ?, 1)
    `).run(
        product.name,
        product.price,
        product.category
    );

    return getProduct(Number(result.lastInsertRowid));
}

function updateProduct(id, data) {

    if (!getProduct(id)) {
        throw new Error("Product not found.");
    }

    const product = validateProduct(data);

    db.prepare(`
        UPDATE products
        SET name = ?,
            price = ?,
            category = ?
        WHERE id = ?
    `).run(
        product.name,
        product.price,
        product.category,
        id
    );

    return getProduct(id);
}

function setProductActive(id, active) {

    if (typeof active !== "boolean") {
        throw new Error("Invalid product status.");
    }

    if (!getProduct(id)) {
        throw new Error("Product not found.");
    }

    db.prepare(`
        UPDATE products
        SET active = ?
        WHERE id = ?
    `).run(active ? 1 : 0, id);

    return getProduct(id);
}

function getCategories() {

    return db.prepare(`
        SELECT * FROM categories
        ORDER BY name COLLATE NOCASE
    `).all();
}

function validateCategoryName(name) {

    if (typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 50) {

        throw new Error("Invalid category name.");
    }

    if (name.trim().toLowerCase() === "all") {
        throw new Error("All is a reserved category name.");
    }

    return name.trim();
}

function createCategory(data) {

    const name = validateCategoryName(data?.name);

    const existing = db.prepare(`
        SELECT id FROM categories
        WHERE name = ? COLLATE NOCASE
    `).get(name);

    if (existing) {
        throw new Error("Category already exists.");
    }

    const result = db.prepare(`
        INSERT INTO categories (name)
        VALUES (?)
    `).run(name);

    return {
        id: Number(result.lastInsertRowid),
        name
    };
}

function updateCategory(id, data) {

    const name = validateCategoryName(data?.name);

    db.exec("BEGIN IMMEDIATE");

    try {

        const category = db.prepare(`
            SELECT * FROM categories
            WHERE id = ?
        `).get(id);

        if (!category) {
            throw new Error("Category not found.");
        }

        const duplicate = db.prepare(`
            SELECT id FROM categories
            WHERE name = ? COLLATE NOCASE
            AND id != ?
        `).get(name, id);

        if (duplicate) {
            throw new Error("Category already exists.");
        }

        db.prepare(`
            UPDATE categories
            SET name = ?
            WHERE id = ?
        `).run(name, id);

        db.prepare(`
            UPDATE products
            SET category = ?
            WHERE category = ? COLLATE NOCASE
        `).run(name, category.name);

        db.exec("COMMIT");

        return { id, name };

    } catch (error) {

        db.exec("ROLLBACK");

        throw error;
    }
}

module.exports = {
    getProducts,
    getProduct,
    createProduct,
    updateProduct,
    setProductActive,
    getCategories,
    createCategory,
    updateCategory
};
