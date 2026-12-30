
const transactionId = Number(
    new URLSearchParams(window.location.search).get("id")
);

let transaction = null;
let isSaving = false;
let pendingRefund = null;

const storageKey = `pending-refund-${transactionId}`;

const form = document.getElementById("refund-form");

const message = document.getElementById("refund-message");

function money(cents) {
    return `$${(cents / 100).toFixed(2)}`;
}

function cell(value) {

    const element = document.createElement("td");

    element.textContent = value;

    return element;
}

async function request(url, method = "GET", data) {

    const options = {
        method,
        cache: "no-store",
        headers: {
            "Content-Type": "application/json"
        }
    };

    if (data !== undefined) {
        options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);

    const result = await response.json();

    if (!response.ok) {

        const error = new Error(
            result.error || "Request failed."
        );

        error.status = response.status;

        throw error;
    }

    return result;
}

async function loadTransaction() {

    if (!Number.isSafeInteger(transactionId) ||
        transactionId <= 0) {

        message.textContent = "Invalid transaction ID.";

        return;
    }

    try {

        transaction = await request(
            `/api/transactions/${transactionId}/refundable`
        );

        document.getElementById("refund-title")
            .textContent = `Transaction #${transaction.id}`;

        document.getElementById("refund-status")
            .textContent = `Status: ${transaction.status}`;

        document.getElementById("original-amount")
            .textContent = money(transaction.amount_due);

        document.getElementById("already-refunded")
            .textContent = money(transaction.refundedAmount);

        document.getElementById("remaining-amount")
            .textContent = money(transaction.remainingAmount);

        document.getElementById("refund-payment-method")
            .textContent = transaction.payment_method;

        renderItems();

        renderHistory();

        const complete = ["Refunded", "Voided"]
            .includes(transaction.status);

        form.hidden = complete && !pendingRefund;

        document.querySelector(
            '#refund-type option[value="Void"]'
        ).disabled = transaction.refunds.length > 0;

        document.getElementById("refund-type").value =
            "Refund";

        updatePreview();

        if (pendingRefund) {

            restorePendingForm();

            lockPendingRefund();
        }

    } catch (error) {

        message.textContent = error.message;
    }
}

function renderItems() {

    const body = document.getElementById("refund-items");

    body.replaceChildren();

    transaction.items.forEach(item => {

        const row = document.createElement("tr");

        row.append(
            cell(item.product_name),
            cell(item.quantity),
            cell(item.refunded_quantity),
            cell(item.remaining_quantity)
        );

        const quantityCell = document.createElement("td");

        const quantity = document.createElement("input");

        quantity.type = "number";
        quantity.min = "0";
        quantity.max = item.remaining_quantity;
        quantity.step = "1";
        quantity.value = "0";

        quantity.className = "refund-quantity";

        quantity.dataset.id = item.id;

        quantity.disabled = item.remaining_quantity === 0;

        quantity.addEventListener("input", updatePreview);

        quantityCell.appendChild(quantity);

        const stockCell = document.createElement("td");

        const restock = document.createElement("input");

        restock.type = "checkbox";

        restock.id = `restock-${item.id}`;

        restock.disabled =
            !item.can_restock ||
            item.remaining_quantity === 0;

        restock.setAttribute(
            "aria-label",
            `Restore ${item.product_name} to inventory`
        );

        stockCell.appendChild(restock);

        row.append(quantityCell, stockCell);

        body.appendChild(row);
    });
}

function getSelectedItems() {

    return Array.from(
        document.querySelectorAll(".refund-quantity")
    ).map(input => {

        const id = Number(input.dataset.id);

        return {
            id,
            quantity: Number(input.value),
            restock: document
                .getElementById(`restock-${id}`).checked
        };

    }).filter(item => item.quantity > 0);
}

function selectAll() {

    if (isSaving || pendingRefund) return;

    document.querySelectorAll(".refund-quantity")
        .forEach(input => {

            input.value = input.max;
        });

    updatePreview();
}

function updatePreview() {

    if (!transaction || pendingRefund) return;

    const selected = getSelectedItems();

    const type = document.getElementById("refund-type").value;

    const subtotal = selected.reduce((sum, item) => {

        const original = transaction.items.find(
            i => i.id === item.id
        );

        return sum + original.unit_price * item.quantity;

    }, 0);

    const valid = Array.from(
        document.querySelectorAll(".refund-quantity")
    ).every(input => {

        const value = Number(input.value);

        return input.value !== "" &&
            Number.isSafeInteger(value) &&
            value >= 0 &&
            value <= Number(input.max);
    });

    const full = transaction.items.every(item => {

        const match = selected.find(i => i.id === item.id);

        return item.remaining_quantity ===
            (match ? match.quantity : 0);
    });

    const previousSubtotal = transaction.refunds.reduce(
        (sum, r) => sum + r.subtotal, 0
    );

    const previousTax = transaction.refunds.reduce(
        (sum, r) => sum + r.tax, 0
    );

    const cumulativeSubtotal =
        previousSubtotal + subtotal;

    const cumulativeTax = full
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

    const cumulativeDue = full
        ? transaction.amount_due
        : transaction.payment_method === "Cash"
            ? Math.round(cumulativeTotal / 5) * 5
            : cumulativeTotal;

    const amount =
        cumulativeDue - transaction.refundedAmount;

    const rounding = amount - total;

    document.getElementById("refund-subtotal")
        .textContent = money(subtotal);

    document.getElementById("refund-tax")
        .textContent = money(tax);

    document.getElementById("refund-rounding")
        .textContent = money(rounding);

    document.getElementById("refund-total")
        .textContent = money(amount);

    document.getElementById("confirm-refund-btn")
        .disabled =
            !valid ||
            selected.length === 0 ||
            (type === "Void" && !full) ||
            isSaving;

    return { amount, valid };
}

function restorePendingForm() {

    document.getElementById("refund-type").value =
        pendingRefund.type;

    document.getElementById("refund-reason").value =
        pendingRefund.reason;

    pendingRefund.items.forEach(item => {

        const input = document.querySelector(
            `.refund-quantity[data-id="${item.id}"]`
        );

        const restock = document.getElementById(
            `restock-${item.id}`
        );

        if (input) input.value = item.quantity;

        if (restock) restock.checked = item.restock;
    });

    message.textContent =
        "An unresolved refund request was recovered. " +
        "Retry it without returning payment again.";
}

function lockPendingRefund() {

    form.querySelectorAll(
        "input, textarea, select, button"
    ).forEach(element => {

        element.disabled = true;
    });

    const button =
        document.getElementById("confirm-refund-btn");

    button.disabled = isSaving;

    button.textContent = isSaving
        ? "Saving..."
        : "Retry Original Refund";
}

function unlockForm() {

    form.querySelectorAll(
        "input, textarea, select, button"
    ).forEach(element => {

        element.disabled = false;
    });

    renderItems();

    document.getElementById("confirm-refund-btn")
        .textContent = "Confirm Test Refund";

    updatePreview();
}

async function submitRefund(event) {

    event.preventDefault();

    if (isSaving) return;

    if (!pendingRefund) {

        const preview = updatePreview();

        const items = getSelectedItems();

        const reason = document
            .getElementById("refund-reason")
            .value.trim();

        const type = document
            .getElementById("refund-type")
            .value;

        if (!preview?.valid ||
            items.length === 0 ||
            !reason) {

            message.textContent =
                "Select valid quantities and enter a reason.";

            return;
        }

        if (!confirm(
            `Record a simulated ${type.toLowerCase()} of ` +
            `${money(preview.amount)}?`
        )) return;

        pendingRefund = {
            requestId: crypto.randomUUID(),
            type,
            reason,
            items
        };

        try {

            localStorage.setItem(
                storageKey,
                JSON.stringify(pendingRefund)
            );

        } catch (error) {

            pendingRefund = null;

            message.textContent =
                "Unable to store refund recovery data.";

            return;
        }
    }

    isSaving = true;

    lockPendingRefund();

    message.textContent = "Saving refund...";

    try {

        const result = await request(
            `/api/transactions/${transactionId}/refunds`,
            "POST",
            pendingRefund
        );

        localStorage.removeItem(storageKey);

        pendingRefund = null;

        message.textContent =
            `Test refund #${result.refund.id} saved. ` +
            `Amount: ${money(result.refund.amount_due)}.`;

        isSaving = false;

        form.reset();

        unlockForm();

        await loadTransaction();

    } catch (error) {

        if (error.status === 400) {

            localStorage.removeItem(storageKey);

            pendingRefund = null;

            isSaving = false;

            unlockForm();

            message.textContent = error.message;

            await loadTransaction();

        } else {

            message.textContent =
                "Refund status uncertain. Retry the original " +
                "request. Do not return payment again.";
        }

    } finally {

        isSaving = false;

        if (pendingRefund) {

            lockPendingRefund();
        }
    }
}

function renderHistory() {

    const body = document.getElementById("refund-history");

    body.replaceChildren();

    transaction.refunds.forEach(refund => {

        const row = document.createElement("tr");

        row.append(
            cell(`#${refund.id}`),
            cell(new Date(refund.created_at).toLocaleString(
                "en-CA",
                { timeZone: "America/Toronto" }
            )),
            cell(refund.refund_type),
            cell(refund.reason),
            cell(money(refund.amount_due))
        );

        const action = document.createElement("td");

        const button = document.createElement("button");

        button.textContent = "Print";
        button.className = "small-button";

        button.onclick = () => {

            window.open(
                `/refund-receipt.html?id=${refund.id}`,
                "_blank",
                "width=450,height=700"
            );
        };

        action.appendChild(button);

        row.appendChild(action);

        body.appendChild(row);
    });

    if (transaction.refunds.length === 0) {

        const row = document.createElement("tr");

        const empty = cell("No refunds recorded.");

        empty.colSpan = 6;

        row.appendChild(empty);

        body.appendChild(row);
    }
}

document.getElementById("select-all-btn")
    .addEventListener("click", selectAll);

document.getElementById("refund-type")
    .addEventListener("change", event => {

        if (event.target.value === "Void") {
            selectAll();
        }

        updatePreview();
    });

form.addEventListener("submit", submitRefund);

// Keep pending requests recoverable after a page refresh.
try {

    pendingRefund = JSON.parse(
        localStorage.getItem(storageKey) || "null"
    );

    loadTransaction();

} catch (error) {

    message.textContent =
        "Unable to recover pending refund information.";
}

