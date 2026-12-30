
const db = require("./database");

const TAX_RATE = 0.13;

function validateOrder(items, paymentMethod) {

    if (!Array.isArray(items) || items.length === 0) {
        throw new Error("The cart is empty or invalid.");
    }

    if (items.length > 100) {
        throw new Error("Too many items in the order.");
    }

    const validMethods = ["Cash", "Debit", "Credit"];

    if (!validMethods.includes(paymentMethod)) {
        throw new Error("Invalid payment method.");
    }

    const seenIds = new Set();

    for (const item of items) {

        if (!item || !Number.isSafeInteger(item.id) || item.id <= 0) {
            throw new Error("Invalid product ID.");
        }

        if (!Number.isSafeInteger(item.quantity) ||
            item.quantity < 1 ||
            item.quantity > 100) {

            throw new Error("Invalid product quantity.");
        }

        if (seenIds.has(item.id)) {
            throw new Error("Duplicate product ID.");
        }

        seenIds.add(item.id);
    }
}


function buildOrder(items) {

    const orderItems = [];


const findProduct = db.prepare(`
    SELECT
        id,
        name,
        price,
        track_stock,
        stock_quantity
    FROM products
    WHERE id = ?
    AND active = 1
`);


    for (const item of items) {

        const product = findProduct.get(item.id);

       if (!product) {
    throw new Error(
        `Product ${item.id} is unavailable.`
    );
}

if (product.track_stock &&
    item.quantity > product.stock_quantity) {

    throw new Error(
        `Insufficient stock for ${product.name}. ` +
        `Available: ${product.stock_quantity}.`
    );
}


        const lineTotal = product.price * item.quantity;

        if (!Number.isSafeInteger(lineTotal)) {
            throw new Error("Invalid order value.");
        }

        orderItems.push({
            id: product.id,
            name: product.name,
            price: product.price,
            quantity: item.quantity,
            lineTotal: lineTotal
        });
    }

    return orderItems;
}


function processCheckout(data) {

    const {
        items,
        paymentMethod,
        cashReceived,
        expectedAmountDue
    } = data || {};

    validateOrder(items, paymentMethod);

    const orderItems = buildOrder(items);

    const subtotal = orderItems.reduce((sum, item) => {
        return sum + item.lineTotal;
    }, 0);

    if (!Number.isSafeInteger(subtotal) ||
        subtotal > 10000000) {

        throw new Error("Order value exceeds the allowed limit.");
    }

    const tax = Math.round(subtotal * TAX_RATE);

    const total = subtotal + tax;

    const amountDue = paymentMethod === "Cash"
        ? Math.round(total / 5) * 5
        : total;

    const roundingAdjustment = amountDue - total;

    if (expectedAmountDue !== amountDue) {
        throw new Error(
            "Order price has changed. Reload products and review the order."
        );
    }

    let received = null;
    let change = null;

    if (paymentMethod === "Cash") {

        if (!Number.isSafeInteger(cashReceived) ||
            cashReceived < 0 ||
            cashReceived % 5 !== 0) {

            throw new Error("Invalid cash amount.");
        }

        if (cashReceived < amountDue) {
            throw new Error("Insufficient cash received.");
        }

        received = cashReceived;

        change = received - amountDue;
    }

    return {
        items: orderItems,
        subtotal,
        tax,
        total,
        roundingAdjustment,
        amountDue,
        paymentMethod,
        cashReceived: received,
        change,
        createdAt: new Date().toISOString()
    };
}

module.exports = { processCheckout };
