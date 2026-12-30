
async function loadRefundReceipt() {

    const id = Number(
        new URLSearchParams(
            window.location.search
        ).get("id")
    );

    const status =
        document.getElementById("receipt-status");

    if (!Number.isSafeInteger(id) || id <= 0) {

        status.textContent = "Invalid refund ID.";

        return;
    }

    try {

        const response = await fetch(`/api/refunds/${id}`);

        if (!response.ok) {
            throw new Error("Unable to retrieve refund.");
        }

        const refund = await response.json();

        const receipt = document.createElement("div");

        receipt.className = "thermal-receipt";

        receipt.append(
            receiptText(
                BUSINESS_INFO.name,
                "receipt-heading"
            ),
            receiptText(
                BUSINESS_INFO.city,
                "receipt-center"
            ),
            receiptText(
                refund.refund_type === "Void"
                    ? "TEST VOID RECEIPT"
                    : "TEST REFUND RECEIPT",
                "receipt-heading"
            ),
            document.createElement("hr"),
            receiptText(`Refund #${refund.id}`),
            receiptText(
                `Original Sale #${refund.transaction_id}`
            ),
            receiptText(receiptDate(refund.created_at)),
            document.createElement("hr")
        );

        refund.items.forEach(item => {

            receipt.append(
                receiptText(
                    item.product_name,
                    "receipt-product-name"
                ),
                receiptLine(
                    `${item.quantity} x ${receiptMoney(item.unit_price)}`,
                    receiptMoney(item.line_total)
                )
            );
        });

        receipt.append(
            document.createElement("hr"),
            receiptLine(
                "Subtotal",
                receiptMoney(refund.subtotal)
            ),
            receiptLine(
                "Tax",
                receiptMoney(refund.tax)
            )
        );

        if (refund.rounding_adjustment !== 0) {

            receipt.appendChild(
                receiptLine(
                    "Cash Rounding",
                    receiptMoney(refund.rounding_adjustment)
                )
            );
        }

        const total = receiptLine(
            "Refund Amount",
            receiptMoney(refund.amount_due)
        );

        total.classList.add("receipt-total");

        receipt.append(
            total,
            document.createElement("hr"),
            receiptLine(
                "Payment",
                refund.payment_method
            ),
            receiptText(`Reason: ${refund.reason}`),
            document.createElement("hr"),
            receiptText(
                "Simulated refund — no funds transferred",
                "receipt-center"
            )
        );

        document.getElementById("refund-receipt-content")
            .replaceChildren(receipt);

        document.title = `Refund #${refund.id}`;

        status.textContent = "";

        document.getElementById("print-btn")
            .disabled = false;

    } catch (error) {

        status.textContent = error.message;
    }
}

loadRefundReceipt();
