
const db = require("./database");

function getRefund(id) {

    const refund = db.prepare(`
        SELECT *
        FROM refunds
        WHERE id = ?
    `).get(id);

    if (!refund) return null;

    const items = db.prepare(`
        SELECT
            ri.*,
            ti.product_name,
            ti.unit_price
        FROM refund_items ri
        JOIN transaction_items ti
            ON ti.id = ri.transaction_item_id
        WHERE ri.refund_id = ?
        ORDER BY ri.id
    `).all(id);

    return { ...refund, items };
}

function getRefundableTransaction(id) {

    const transaction = db.prepare(`
        SELECT *
        FROM transactions
        WHERE id = ?
    `).get(id);

    if (!transaction) {
        throw new Error("Transaction not found.");
    }

    const items = db.prepare(`
        SELECT
            ti.*,

            COALESCE((
                SELECT SUM(ri.quantity)
                FROM refund_items ri
                WHERE ri.transaction_item_id = ti.id
            ), 0) AS refunded_quantity,

            EXISTS(
                SELECT 1
                FROM inventory_movements m
                JOIN products p ON p.id = m.product_id
                WHERE m.transaction_id = ti.transaction_id
                AND m.product_id = ti.product_id
                AND m.movement_type = 'Sale'
                AND p.track_stock = 1
            ) AS can_restock

        FROM transaction_items ti
        WHERE ti.transaction_id = ?
        ORDER BY ti.id
    `).all(id).map(item => ({
        ...item,
        remaining_quantity:
            item.quantity - item.refunded_quantity
    }));

    const refunds = db.prepare(`
        SELECT
            id,
            refund_type,
            reason,
            subtotal,
            tax,
            total,
            rounding_adjustment,
            amount_due,
            created_at
        FROM refunds
        WHERE transaction_id = ?
        ORDER BY id DESC
    `).all(id);

    let status = "Completed";

    if (refunds.some(r => r.refund_type === "Void")) {

        status = "Voided";

    } else if (items.every(i => i.remaining_quantity === 0)) {

        status = "Refunded";

    } else if (refunds.length > 0) {

        status = "Partially Refunded";
    }

    const refundedAmount = refunds.reduce(
        (sum, r) => sum + r.amount_due, 0
    );

    return {
        id: transaction.id,
        subtotal: transaction.subtotal,
        tax: transaction.tax,
        total: transaction.total,
        amount_due: transaction.amount_due,
        payment_method: transaction.payment_method,
        created_at: transaction.created_at,
        items,
        refunds,
        status,
        refundedAmount,
        remainingAmount:
            transaction.amount_due - refundedAmount
    };
}

function restoreStock(transactionId, item, quantity, refundId) {

    const product = db.prepare(`
        SELECT *
        FROM products
        WHERE id = ?
    `).get(item.product_id);

    if (!item.can_restock ||
        !product ||
        !product.track_stock) {

        throw new Error(
            `Cannot restore inventory for ${item.product_name}.`
        );
    }

    const previousStock = product.stock_quantity;

    const newStock = previousStock + quantity;

    if (newStock > 1000000) {
        throw new Error("Stock limit exceeded.");
    }

    db.prepare(`
        UPDATE products
        SET stock_quantity = ?
        WHERE id = ?
    `).run(newStock, product.id);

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
        VALUES (?, ?, 'Refund', ?, ?, ?, ?, ?)
    `).run(
        product.id,
        transactionId,
        quantity,
        previousStock,
        newStock,
        `Refund #${refundId}`,
        new Date().toISOString()
    );
}

function saveRefund(transactionId, data) {

    const {
        requestId,
        type,
        reason,
        items
    } = data || {};

    if (typeof requestId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) {

        throw new Error("Invalid refund request ID.");
    }

    if (!["Refund", "Void"].includes(type)) {
        throw new Error("Invalid refund type.");
    }

    if (typeof reason !== "string" ||
        !reason.trim() ||
        reason.trim().length > 300) {

        throw new Error("A valid refund reason is required.");
    }

    if (!Array.isArray(items) ||
        items.length === 0 ||
        items.length > 100) {

        throw new Error("Select items to refund.");
    }

    const requestData = JSON.stringify({
        transactionId,
        type,
        reason: reason.trim(),
        items
    });

    db.exec("BEGIN IMMEDIATE");

    try {

        // Return the original refund if this request was
        // already successfully processed.
        const existing = db.prepare(`
            SELECT id, request_data
            FROM refunds
            WHERE request_id = ?
        `).get(requestId);

        if (existing) {

            if (existing.request_data !== requestData) {
                throw new Error(
                    "Refund request ID has already been used."
                );
            }

            const refund = getRefund(existing.id);

            db.exec("COMMIT");

            return { refund, duplicate: true };
        }

        const transaction =
            getRefundableTransaction(transactionId);

        if (["Refunded", "Voided"].includes(transaction.status)) {
            throw new Error("Transaction has already been reversed.");
        }

        if (type === "Void" && transaction.refunds.length > 0) {
            throw new Error(
                "A partially refunded transaction cannot be voided."
            );
        }

        const selectedItems = [];
        const seen = new Set();

        for (const requested of items) {

            if (!requested ||
                !Number.isSafeInteger(requested.id) ||
                !Number.isSafeInteger(requested.quantity) ||
                requested.quantity <= 0 ||
                typeof requested.restock !== "boolean" ||
                seen.has(requested.id)) {

                throw new Error("Invalid refund item.");
            }

            seen.add(requested.id);

            const original = transaction.items.find(
                item => item.id === requested.id
            );

            if (!original ||
                requested.quantity > original.remaining_quantity) {

                throw new Error(
                    "Refund quantity exceeds the remaining quantity."
                );
            }

            if (requested.restock && !original.can_restock) {
                throw new Error(
                    `Inventory cannot be restored for ${original.product_name}.`
                );
            }

            selectedItems.push({
                original,
                quantity: requested.quantity,
                restock: requested.restock,
                lineTotal:
                    original.unit_price * requested.quantity
            });
        }

        const fullyReversed = transaction.items.every(item => {

            const selected = selectedItems.find(
                s => s.original.id === item.id
            );

            return item.remaining_quantity ===
                (selected ? selected.quantity : 0);
        });

        if (type === "Void" && !fullyReversed) {
            throw new Error("A void must reverse the entire sale.");
        }

        // Calculate refund values using the original sale.
        const subtotal = selectedItems.reduce(
            (sum, item) => sum + item.lineTotal, 0
        );

        const previousSubtotal = transaction.refunds.reduce(
            (sum, refund) => sum + refund.subtotal, 0
        );

        const previousTax = transaction.refunds.reduce(
            (sum, refund) => sum + refund.tax, 0
        );

        const cumulativeSubtotal =
            previousSubtotal + subtotal;

        // Allocate the original tax proportionally.
        const cumulativeTax = fullyReversed
            ? transaction.tax
            : transaction.subtotal > 0
                ? Math.round(
                    transaction.tax *
                    cumulativeSubtotal /
                    transaction.subtotal
                )
                : 0;

        const tax = cumulativeTax - previousTax;

        const total = subtotal + tax;

        const cumulativeTotal =
            cumulativeSubtotal + cumulativeTax;

        const cumulativeDue = fullyReversed
            ? transaction.amount_due
            : transaction.payment_method === "Cash"
                ? Math.round(cumulativeTotal / 5) * 5
                : cumulativeTotal;

        const amountDue =
            cumulativeDue - transaction.refundedAmount;

        const roundingAdjustment = amountDue - total;

        if (amountDue < 0 ||
            amountDue > transaction.remainingAmount ||
            tax < 0) {

            throw new Error("Invalid refund amount.");
        }

        const result = db.prepare(`
            INSERT INTO refunds (
                transaction_id,
                request_id,
                request_data,
                refund_type,
                reason,
                subtotal,
                tax,
                total,
                rounding_adjustment,
                amount_due,
                payment_method,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            transactionId,
            requestId,
            requestData,
            type,
            reason.trim(),
            subtotal,
            tax,
            total,
            roundingAdjustment,
            amountDue,
            transaction.payment_method,
            new Date().toISOString()
        );

        const refundId = Number(result.lastInsertRowid);

        const insertItem = db.prepare(`
            INSERT INTO refund_items (
                refund_id,
                transaction_item_id,
                quantity,
                line_total,
                restock
            )
            VALUES (?, ?, ?, ?, ?)
        `);

        for (const item of selectedItems) {

            insertItem.run(
                refundId,
                item.original.id,
                item.quantity,
                item.lineTotal,
                item.restock ? 1 : 0
            );

            if (item.restock) {

                restoreStock(
                    transactionId,
                    item.original,
                    item.quantity,
                    refundId
                );
            }
        }

        const refund = getRefund(refundId);

        db.exec("COMMIT");

        return { refund, duplicate: false };

    } catch (error) {

        db.exec("ROLLBACK");

        throw error;
    }
}

module.exports = {
    getRefund,
    getRefundableTransaction,
    saveRefund
};
