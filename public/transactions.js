
let transactions = [];

async function loadTransactions() {

    const message =
        document.getElementById("history-message");

    message.textContent = "Loading transactions...";

    try {

        const response = await fetch("/api/transactions");

        if (!response.ok) {
            throw new Error("Unable to retrieve transactions.");
        }

        transactions = await response.json();

        renderTransactions();

        message.textContent =
            `Loaded ${transactions.length} recent transactions.`;

    } catch (error) {

        console.error(error);

        message.textContent = error.message;
    }
}


function formatMoney(cents) {

    return `$${(cents / 100).toFixed(2)}`;
}

function formatDate(dateString) {

    return new Date(dateString).toLocaleString("en-CA", {
        timeZone: "America/Toronto"
    });
}


function getFilteredTransactions() {

    const search = document
        .getElementById("transaction-search")
        .value.trim()
        .replace(/^#/, "");

    const paymentMethod = document
        .getElementById("payment-filter")
        .value;

    return transactions.filter(transaction => {

        const matchesSearch =
            String(transaction.id).includes(search);

        const matchesPayment =
            paymentMethod === "All" ||
            transaction.paymentMethod === paymentMethod;

        return matchesSearch && matchesPayment;
    });
}

function renderTransactions() {

    const tableBody =
        document.getElementById("transaction-table-body");

    tableBody.innerHTML = "";

    const filteredTransactions =
        getFilteredTransactions();

    filteredTransactions.forEach(transaction => {

        const row = document.createElement("tr");

        const values = [
            `#${transaction.id}`,
            formatDate(transaction.createdAt),
            transaction.paymentMethod,
            formatMoney(transaction.amountDue)
        ];

        values.forEach(value => {

            const cell = document.createElement("td");

            cell.textContent = value;

            row.appendChild(cell);
        });

        const actionCell = document.createElement("td");

        const viewButton = document.createElement("button");

        viewButton.textContent = "View";

        viewButton.className = "small-button";

        viewButton.onclick = () => {
            viewTransaction(transaction.id);
        };

        actionCell.appendChild(viewButton);

        row.appendChild(actionCell);

        tableBody.appendChild(row);
    });

    if (filteredTransactions.length === 0) {

        const row = document.createElement("tr");

        const cell = document.createElement("td");

        cell.colSpan = 5;

        cell.textContent = "No matching transactions.";

        row.appendChild(cell);

        tableBody.appendChild(row);
    }

    updateStatistics(filteredTransactions);
}

function updateStatistics(filteredTransactions) {

    const count = filteredTransactions.length;

    const totalSales = filteredTransactions.reduce(
        (sum, transaction) => {
            return sum + transaction.amountDue;
        },
        0
    );

    const averageSale = count > 0
        ? Math.round(totalSales / count)
        : 0;

    document.getElementById("total-sales").textContent =
        formatMoney(totalSales);

    document.getElementById("transaction-count").textContent =
        count;

    document.getElementById("average-sale").textContent =
        formatMoney(averageSale);
}

async function viewTransaction(id) {

    try {

        const response = await fetch(
            `/api/transactions/${id}`
        );

        if (!response.ok) {
            throw new Error("Unable to retrieve transaction.");
        }

        const transaction = await response.json();

        renderReceipt(transaction);

        document
            .getElementById("receipt-dialog")
            .showModal();

    } catch (error) {

        console.error(error);

        alert(error.message);
    }
}

function renderReceipt(transaction) {

    const receiptContent =
        document.getElementById("receipt-content");

    receiptContent.innerHTML = "";

    const lines = [];

    lines.push("BOWLING ALLEY POS");
    lines.push("TEST RECEIPT");
    lines.push("--------------------------------");
    lines.push(`Transaction #${transaction.id}`);
    lines.push(formatDate(transaction.createdAt));
    lines.push("--------------------------------");

    transaction.items.forEach(item => {

        lines.push(item.name);

        lines.push(
            `${item.quantity} x ${formatMoney(item.price)}` +
            ` = ${formatMoney(item.lineTotal)}`
        );
    });

    lines.push("--------------------------------");

    lines.push(
        `Subtotal: ${formatMoney(transaction.subtotal)}`
    );

    lines.push(
        `Tax: ${formatMoney(transaction.tax)}`
    );

    lines.push(
        `Total: ${formatMoney(transaction.total)}`
    );

    if (transaction.roundingAdjustment !== 0) {

        lines.push(
            `Rounding: ${formatMoney(
                transaction.roundingAdjustment
            )}`
        );
    }

    lines.push(
        `Amount Paid: ${formatMoney(transaction.amountDue)}`
    );

    lines.push("--------------------------------");

    lines.push(
        `Payment: ${transaction.paymentMethod}`
    );

    if (transaction.paymentMethod === "Cash") {

        lines.push(
            `Cash Received: ${formatMoney(
                transaction.cashReceived
            )}`
        );

        lines.push(
            `Change: ${formatMoney(transaction.change)}`
        );
    }

    lines.push("--------------------------------");
    lines.push("Thank you!");

    const receipt = document.createElement("pre");

    receipt.className = "receipt";

    receipt.textContent = lines.join("\n");

    receiptContent.appendChild(receipt);
}

function closeReceipt() {

    document.getElementById("receipt-dialog").close();
}

loadTransactions();