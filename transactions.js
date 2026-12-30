
const db = require("./database");
const { processCheckout } = require("./checkout");
const { deductSaleStock } = require("./inventory");

function saveTransaction(data) {

    const requestId = data?.requestId;

    if (typeof requestId !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(requestId)) {

        throw new Error("Invalid checkout request ID.");
    }

    const requestData = JSON.stringify({
        items: data.items,
        paymentMethod: data.paymentMethod,
        cashReceived: data.cashReceived,
        expectedAmountDue: data.expectedAmountDue
    });

    db.exec("BEGIN IMMEDIATE");

    try {

        const existing = db.prepare(`
            SELECT id, request_data
            FROM transactions
            WHERE request_id = ?
        `).get(requestId);

        if (existing) {

            if (existing.request_data !== requestData) {
                throw new Error(
                    "Request ID has already been used for another order."
                );
            }

            const previous = getTransaction(existing.id);

            db.exec("COMMIT");

            return {
                transaction: previous,
                duplicate: true
            };
        }

        const transaction = processCheckout(data);

        const result = db.prepare(`
            INSERT INTO transactions (
                request_id,
                request_data,
                subtotal,
                tax,
                total,
                rounding_adjustment,
                amount_due,
                payment_method,
                cash_received,
                change_due,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            requestId,
            requestData,
            transaction.subtotal,
            transaction.tax,
            transaction.total,
            transaction.roundingAdjustment,
            transaction.amountDue,
            transaction.paymentMethod,
            transaction.cashReceived,
            transaction.change,
            transaction.createdAt
        );

        const transactionId = Number(result.lastInsertRowid);

        const insertItem = db.prepare(`
            INSERT INTO transaction_items (
                transaction_id,
                product_id,
                product_name,
                unit_price,
                quantity,
                line_total
            )
            VALUES (?, ?, ?, ?, ?, ?)
        `);

        for (const item of transaction.items) {

            insertItem.run(
                transactionId,
                item.id,
                item.name,
                item.price,
                item.quantity,
                item.lineTotal
            );
        }

 deductSaleStock(transactionId, transaction.items);

const saved = getTransaction(transactionId);

db.exec("COMMIT");

        return {
            transaction: saved,
            duplicate: false
        };

    } catch (error) {

        db.exec("ROLLBACK");

        throw error;
    }
}


function getTransaction(id) {

    const transaction = db.prepare(`
        SELECT
            id,
            subtotal,
            tax,
            total,
            rounding_adjustment AS roundingAdjustment,
            amount_due AS amountDue,
            payment_method AS paymentMethod,
            cash_received AS cashReceived,
            change_due AS change,
            created_at AS createdAt
        FROM transactions
        WHERE id = ?
    `).get(id);

    if (!transaction) {
        return null;
    }

    const items = db.prepare(`
        SELECT
            product_id AS id,
            product_name AS name,
            unit_price AS price,
            quantity,
            line_total AS lineTotal
        FROM transaction_items
        WHERE transaction_id = ?
        ORDER BY id
    `).all(id);

    return {
        ...transaction,
        items
    };
}


function getTransactions() {

    return db.prepare(`
        SELECT
            t.id,
            t.subtotal,
            t.tax,
            t.total,
            t.amount_due AS amountDue,
            t.payment_method AS paymentMethod,
            t.created_at AS createdAt,

            COALESCE((
                SELECT SUM(r.amount_due)
                FROM refunds r
                WHERE r.transaction_id = t.id
            ), 0) AS refundedAmount,

            CASE

                WHEN EXISTS (
                    SELECT 1 FROM refunds r
                    WHERE r.transaction_id = t.id
                    AND r.refund_type = 'Void'
                )
                THEN 'Voided'

                WHEN NOT EXISTS (
                    SELECT 1 FROM transaction_items ti
                    WHERE ti.transaction_id = t.id
                    AND ti.quantity > COALESCE((
                        SELECT SUM(ri.quantity)
                        FROM refund_items ri
                        WHERE ri.transaction_item_id = ti.id
                    ), 0)
                )
                THEN 'Refunded'

                WHEN EXISTS (
                    SELECT 1 FROM refunds r
                    WHERE r.transaction_id = t.id
                )
                THEN 'Partially Refunded'

                ELSE 'Completed'

            END AS status

        FROM transactions t
        ORDER BY t.id DESC
        LIMIT 100
    `).all();
}


module.exports = {
    saveTransaction,
    getTransaction,
    getTransactions
};
