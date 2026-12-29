
const BUSINESS_INFO = {
    name: "Bradford Underground Bowl",
    address: "51 Holland Street West",
    city: "Bradford, Ontario",
    phone: "905-551-2695",
    hstNumber: "",
    footer: "Thank you for your visit!"
};

function receiptMoney(cents) {
    return `$${(cents / 100).toFixed(2)}`;
}

function receiptDate(dateString) {

    return new Date(dateString).toLocaleString("en-CA", {
        timeZone: "America/Toronto"
    });
}

function receiptLine(label, value) {

    const row = document.createElement("div");
    row.className = "receipt-row";

    const left = document.createElement("span");
    left.textContent = label;

    const right = document.createElement("span");
    right.textContent = value;

    row.append(left, right);

    return row;
}

function receiptText(value, className = "") {

    const element = document.createElement("div");

    element.textContent = value;
    element.className = className;

    return element;
}

function generateReceipt(transaction) {

    const receipt = document.createElement("div");

    receipt.className = "thermal-receipt";

    // Business information
    receipt.appendChild(
        receiptText(BUSINESS_INFO.name, "receipt-heading")
    );

    if (BUSINESS_INFO.address) {
        receipt.appendChild(
            receiptText(BUSINESS_INFO.address, "receipt-center")
        );
    }

    receipt.appendChild(
        receiptText(BUSINESS_INFO.city, "receipt-center")
    );

    if (BUSINESS_INFO.phone) {
        receipt.appendChild(
            receiptText(BUSINESS_INFO.phone, "receipt-center")
        );
    }

    if (BUSINESS_INFO.hstNumber) {
        receipt.appendChild(
            receiptText(
                `HST: ${BUSINESS_INFO.hstNumber}`,
                "receipt-center"
            )
        );
    }

    receipt.appendChild(
        receiptText("TEST RECEIPT", "receipt-center")
    );

    receipt.appendChild(document.createElement("hr"));

    // Transaction information
    receipt.appendChild(
        receiptText(`Transaction #${transaction.id}`)
    );

    receipt.appendChild(
        receiptText(receiptDate(transaction.createdAt))
    );

    receipt.appendChild(document.createElement("hr"));

    // Purchased products
    transaction.items.forEach(item => {

        receipt.appendChild(
            receiptText(item.name, "receipt-product-name")
        );

        receipt.appendChild(
            receiptLine(
                `${item.quantity} x ${receiptMoney(item.price)}`,
                receiptMoney(item.lineTotal)
            )
        );
    });

    receipt.appendChild(document.createElement("hr"));

    // Order totals
    receipt.appendChild(
        receiptLine("Subtotal", receiptMoney(transaction.subtotal))
    );

    receipt.appendChild(
        receiptLine("Tax", receiptMoney(transaction.tax))
    );

    receipt.appendChild(
        receiptLine("Total", receiptMoney(transaction.total))
    );

    if (transaction.roundingAdjustment !== 0) {

        receipt.appendChild(
            receiptLine(
                "Cash Rounding",
                receiptMoney(transaction.roundingAdjustment)
            )
        );
    }

    const paidRow = receiptLine(
        "Amount Paid",
        receiptMoney(transaction.amountDue)
    );

    paidRow.classList.add("receipt-total");

    receipt.appendChild(paidRow);

    receipt.appendChild(document.createElement("hr"));

    // Payment information
    receipt.appendChild(
        receiptLine("Payment", transaction.paymentMethod)
    );

    if (transaction.paymentMethod === "Cash") {

        receipt.appendChild(
            receiptLine(
                "Cash Received",
                receiptMoney(transaction.cashReceived)
            )
        );

        receipt.appendChild(
            receiptLine(
                "Change",
                receiptMoney(transaction.change)
            )
        );
    }

    receipt.appendChild(document.createElement("hr"));

    // Footer
    receipt.appendChild(
        receiptText(BUSINESS_INFO.footer, "receipt-center")
    );

    return receipt;
}

async function loadPrintableReceipt() {

    const params = new URLSearchParams(window.location.search);

    const id = Number(params.get("id"));

    const autoPrint = params.get("autoPrint") === "true";

    const status = document.getElementById("receipt-status");

    const container =
        document.getElementById("printable-receipt");

    if (!Number.isSafeInteger(id) || id <= 0) {

        status.textContent = "Invalid transaction ID.";

        return;
    }

    try {

        const response = await fetch(`/api/transactions/${id}`);

        if (!response.ok) {
            throw new Error("Unable to load receipt.");
        }

        const transaction = await response.json();

        container.replaceChildren(
            generateReceipt(transaction)
        );

        document.title = `Receipt #${transaction.id}`;

        status.textContent = "";

        document.getElementById("print-btn").disabled = false;

        if (autoPrint) {

            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    window.print();
                });
            });
        }

    } catch (error) {

        console.error(error);

        status.textContent = error.message;
    }
}

// Only initialize when on the dedicated receipt page.
if (document.getElementById("printable-receipt")) {
    loadPrintableReceipt();
}
