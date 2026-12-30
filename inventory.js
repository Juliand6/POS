
const db = require("./database");

const MAX_STOCK = 1000000;

function getInventory() {

    return db.prepare(`
        SELECT
            id,
            name,
            category,
            price,
            active,
            track_stock,
            stock_quantity,
            low_stock_threshold
        FROM products
        ORDER BY category, name
    `).all();
}

function getInventoryProduct(id) {

    const product = db.prepare(`
        SELECT * FROM products
        WHERE id = ?
    `).get(id);

    if (!product) {
        throw new Error("Product not found.");
    }

    return product;
}

function recordMovement(
    productId,
    transactionId,
    type,
    previousStock,
    newStock,
    note = ""
) {

    db.prepare(`
        INSERT INTO inventory_movements (
            product_id,
            transaction_id,
            movement_type,
            quantity_change,
            previous_stock,
            new_stock,
            note,
            created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        productId,
        transactionId,
        type,
        newStock - previousStock,
        previousStock,
        newStock,
        note,
        new Date().toISOString()
    );
}

function updateInventorySettings(id, data) {

    const {
        trackStock,
        lowStockThreshold,
        openingStock
    } = data || {};

    if (typeof trackStock !== "boolean") {
        throw new Error("Invalid tracking setting.");
    }

    if (!Number.isSafeInteger(lowStockThreshold) ||
        lowStockThreshold < 0 ||
        lowStockThreshold > MAX_STOCK) {

        throw new Error("Invalid low-stock threshold.");
    }

    db.exec("BEGIN IMMEDIATE");

    try {

        const product = getInventoryProduct(id);

        let stock = product.stock_quantity;

        // Require an actual stock count when enabling tracking.
        if (trackStock && !product.track_stock) {

            if (!Number.isSafeInteger(openingStock) ||
                openingStock < 0 ||
                openingStock > MAX_STOCK) {

                throw new Error("Enter a valid opening stock quantity.");
            }

            stock = openingStock;

            recordMovement(
                id,
                null,
                "Opening",
                product.stock_quantity,
                stock,
                "Inventory tracking enabled"
            );
        }

        db.prepare(`
            UPDATE products
            SET track_stock = ?,
                stock_quantity = ?,
                low_stock_threshold = ?
            WHERE id = ?
        `).run(
            trackStock ? 1 : 0,
            stock,
            lowStockThreshold,
            id
        );

        const updated = getInventoryProduct(id);

        db.exec("COMMIT");

        return updated;

    } catch (error) {

        db.exec("ROLLBACK");
        throw error;
    }
}

function adjustStock(id, data) {

    const { type, quantity, note } = data || {};

    if (!["Restock", "Adjustment"].includes(type)) {
        throw new Error("Invalid movement type.");
    }

    if (!Number.isSafeInteger(quantity) ||
        quantity === 0 ||
        Math.abs(quantity) > MAX_STOCK) {

        throw new Error("Invalid stock quantity.");
    }

    if (type === "Restock" && quantity < 0) {
        throw new Error("Restock quantity must be positive.");
    }

    if (typeof note !== "string" ||
        !note.trim() ||
        note.trim().length > 300) {

        throw new Error("Enter a valid reason for the adjustment.");
    }

    db.exec("BEGIN IMMEDIATE");

    try {

        const product = getInventoryProduct(id);

        if (!product.track_stock) {
            throw new Error("Inventory tracking is disabled.");
        }

        const previousStock = product.stock_quantity;

        const newStock = previousStock + quantity;

        if (newStock < 0 || newStock > MAX_STOCK) {
            throw new Error("Resulting stock quantity is invalid.");
        }

        db.prepare(`
            UPDATE products
            SET stock_quantity = ?
            WHERE id = ?
        `).run(newStock, id);

        recordMovement(
            id,
            null,
            type,
            previousStock,
            newStock,
            note.trim()
        );

        const updated = getInventoryProduct(id);

        db.exec("COMMIT");

        return updated;

    } catch (error) {

        db.exec("ROLLBACK");
        throw error;
    }
}

function deductSaleStock(transactionId, items) {

    // Called inside the existing checkout database transaction.
    // Do not start or commit another transaction here.

    for (const item of items) {

        const product = getInventoryProduct(item.id);

        if (!product.track_stock) {
            continue;
        }

        const previousStock = product.stock_quantity;

        if (previousStock < item.quantity) {

            throw new Error(
                `Insufficient stock for ${product.name}. ` +
                `Available: ${previousStock}.`
            );
        }

        const newStock = previousStock - item.quantity;

        db.prepare(`
            UPDATE products
            SET stock_quantity = ?
            WHERE id = ?
        `).run(newStock, product.id);

        recordMovement(
            product.id,
            transactionId,
            "Sale",
            previousStock,
            newStock,
            `Transaction #${transactionId}`
        );
    }
}

function getInventoryMovements(productId = null) {

    const query = `
        SELECT
            m.id,
            m.product_id,
            p.name AS product_name,
            m.transaction_id,
            m.movement_type,
            m.quantity_change,
            m.previous_stock,
            m.new_stock,
            m.note,
            m.created_at
        FROM inventory_movements m
        JOIN products p
            ON m.product_id = p.id
    `;

    if (productId !== null) {

        return db.prepare(`
            ${query}
            WHERE m.product_id = ?
            ORDER BY m.id DESC
            LIMIT 100
        `).all(productId);
    }

    return db.prepare(`
        ${query}
        ORDER BY m.id DESC
        LIMIT 100
    `).all();
}

module.exports = {
    getInventory,
    updateInventorySettings,
    adjustStock,
    deductSaleStock,
    getInventoryMovements
};
