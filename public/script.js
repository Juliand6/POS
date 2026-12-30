
let products = [];
let cart = [];

const TAX_RATE = 0.13;

let isProcessingPayment = false;
let selectedPayment = "Cash";
let pendingCheckout = null;


async function loadProducts() {

    try {

        const response = await fetch("/api/products", {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Failed to load products.");
        }

        products = await response.json();

        renderCategories();

        renderProducts();

        return true;

    } catch (error) {

        console.error(error);

        document.getElementById(
            "product-grid"
        ).textContent = "Unable to load products.";

        return false;
    }
}

async function refreshRegisterProducts() {

    if (isProcessingPayment || pendingCheckout) {
        alert("Resolve the current checkout first.");
        return;
    }

    if (cart.length > 0) {

        const confirmed = confirm(
            "Refreshing products will clear the current order. Continue?"
        );

        if (!confirmed) return;
    }

    const loaded = await loadProducts();

    if (loaded) {
        clearCart();
    }
}



function renderProducts(category = "All") {

    const productGrid =
        document.getElementById("product-grid");

    productGrid.replaceChildren();

    const filteredProducts = products.filter(product => {

        return category === "All" ||
            product.category === category;
    });

    filteredProducts.forEach(product => {

        const button = document.createElement("button");

        button.className = "register-product";

        const name = document.createElement("strong");

        name.textContent = product.name;

        const price = document.createElement("span");

        price.textContent = formatMoney(product.price);

        button.append(name, price);

        if (product.track_stock) {

            const stock = document.createElement("small");

            if (product.stock_quantity === 0) {

                stock.textContent = "Out of stock";

                button.disabled = true;

                button.classList.add("product-out-of-stock");

            } else if (
                product.stock_quantity <= product.low_stock_threshold
            ) {

                stock.textContent =
                    `Low stock: ${product.stock_quantity}`;

                stock.className = "register-low-stock";

            } else {

                stock.textContent =
                    `${product.stock_quantity} available`;
            }

            button.appendChild(stock);
        }

        button.onclick = () => addToCart(product.id);

        productGrid.appendChild(button);
    });

    if (filteredProducts.length === 0) {
        productGrid.textContent = "No available products.";
    }
}




function addToCart(id) {

    if (isProcessingPayment || pendingCheckout) return;

    const product = products.find(item => item.id === id);

    if (!product) return;

    const existingItem = cart.find(item => item.id === id);

    const currentQuantity = existingItem
        ? existingItem.quantity
        : 0;

    if (currentQuantity >= 100) {

        alert("Maximum quantity reached.");

        return;
    }

    if (product.track_stock &&
        currentQuantity + 1 > product.stock_quantity) {

        alert(`Insufficient stock for ${product.name}.`);

        return;
    }

    if (existingItem) {

        existingItem.quantity++;

    } else {

        cart.push({
            id: product.id,
            name: product.name,
            price: product.price,
            quantity: 1
        });
    }

    updateCart();
}




function changeQuantity(id, amount) {

    if (isProcessingPayment || pendingCheckout) return;

    if (amount === 1) {

        addToCart(id);

        return;
    }

    if (amount !== -1) return;

    const item = cart.find(item => item.id === id);

    if (!item) return;

    item.quantity--;

    if (item.quantity <= 0) {

        removeItem(id);

    } else {

        updateCart();
    }
}

function removeItem(id) {
    cart = cart.filter(item => item.id !== id);

    updateCart();
}

function clearCart() {
    cart = [];

    updateCart();
}



function updateCart() {

    const cartItems = document.getElementById("cart-items");

    cartItems.innerHTML = "";

    cart.forEach(item => {

        const li = document.createElement("li");

        const lineTotal = item.price * item.quantity;

        const container = document.createElement("div");
        container.className = "cart-item";

        const name = document.createElement("strong");
        name.textContent = item.name;

        const price = document.createElement("span");
        price.textContent = formatMoney(lineTotal);

        const controls = document.createElement("div");
        controls.className = "quantity-controls";

        const minusButton = document.createElement("button");
        minusButton.textContent = "-";
        minusButton.onclick = () => changeQuantity(item.id, -1);

        const quantity = document.createElement("span");
        quantity.textContent = item.quantity;

        const plusButton = document.createElement("button");
        plusButton.textContent = "+";
        plusButton.onclick = () => changeQuantity(item.id, 1);

        const removeButton = document.createElement("button");
        removeButton.textContent = "Remove";
        removeButton.className = "remove-btn";
        removeButton.onclick = () => removeItem(item.id);

        controls.append(
            minusButton,
            quantity,
            plusButton,
            removeButton
        );

        container.append(name, price, controls);

        li.appendChild(container);

        cartItems.appendChild(li);

    });

    const totals = calculateTotals();

    document.getElementById("subtotal").textContent =
        (totals.subtotal / 100).toFixed(2);

    document.getElementById("tax").textContent =
        (totals.tax / 100).toFixed(2);

    document.getElementById("total").textContent =
        (totals.total / 100).toFixed(2);

    document.getElementById("checkout-btn").disabled =
        cart.length === 0;
}

function formatMoney(cents) {
    return `$${(cents / 100).toFixed(2)}`;
}


function calculateTotals() {

    const subtotal = cart.reduce((sum, item) => {
        return sum + item.price * item.quantity;
    }, 0);

    const tax = Math.round(subtotal * TAX_RATE);

    const total = subtotal + tax;

    const cashTotal = Math.round(total / 5) * 5;

    return {
        subtotal,
        tax,
        total,
        cashTotal
    };
}


function openCheckout() {

    if (cart.length === 0) {
        return;
    }

    const totals = calculateTotals();

    document.getElementById("checkout-total").textContent =
        (totals.total / 100).toFixed(2);

    document.getElementById("cash-due").textContent =
        (totals.cashTotal / 100).toFixed(2);

    document.getElementById("cash-received").value = "";

    document.getElementById("checkout-dialog").showModal();

    selectPayment("Cash");
}

function closeCheckout() {

    if (isProcessingPayment || pendingCheckout) {
        return;
    }

    document.getElementById("checkout-dialog").close();
}


function selectPayment(method) {

    selectedPayment = method;

    document.getElementById("selected-payment").textContent =
        method;

    const cashSection = document.getElementById("cash-section");

    const paymentMessage = document.getElementById("payment-message");

    const confirmButton =
        document.getElementById("confirm-payment-btn");

    if (method === "Cash") {

        cashSection.style.display = "block";

        confirmButton.textContent = "Test Cash Payment";

        calculateChange();

    } else {

        cashSection.style.display = "none";

        paymentMessage.textContent =
            "Simulation only. Charge the external terminal in the real system.";

        confirmButton.textContent =
            "Simulate " + method + " Approval";

        confirmButton.disabled = false;
    }
}


function getCashReceived() {

    const value =
        document.getElementById("cash-received").value.trim();

    if (!/^\d+(\.\d{1,2})?$/.test(value)) {
        return null;
    }

    const [dollars, cents = ""] = value.split(".");

    const amount =
        Number(dollars) * 100 +
        Number(cents.padEnd(2, "0"));

    if (!Number.isSafeInteger(amount) || amount < 0) {
        return null;
    }

    return amount;
}

function calculateChange() {

    const totals = calculateTotals();

    const cashReceived = getCashReceived();

    const changeElement = document.getElementById("change");

    const paymentMessage = document.getElementById("payment-message");

    const confirmButton =
        document.getElementById("confirm-payment-btn");

    if (cashReceived === null ||
        cashReceived < totals.cashTotal ||
        cashReceived % 5 !== 0) {

        changeElement.textContent = "0.00";

        paymentMessage.textContent =
            "Enter sufficient cash in 5-cent increments.";

        confirmButton.disabled = true;

        return;
    }

    const change = cashReceived - totals.cashTotal;

    changeElement.textContent =
        (change / 100).toFixed(2);

    paymentMessage.textContent = "Sufficient cash received.";

    confirmButton.disabled = false;
}

function setCash(amount) {

    document.getElementById("cash-received").value = amount;

    calculateChange();
}





async function confirmPayment() {

    if (cart.length === 0 || isProcessingPayment) {
        return;
    }

    if (!pendingCheckout) {

        const totals = calculateTotals();

        const amountDue = selectedPayment === "Cash"
            ? totals.cashTotal
            : totals.total;

        const cashReceived = selectedPayment === "Cash"
            ? getCashReceived()
            : null;

        if (selectedPayment === "Cash" &&
            (cashReceived === null ||
             cashReceived < amountDue ||
             cashReceived % 5 !== 0)) {

            return;
        }

        pendingCheckout = {

            requestId: crypto.randomUUID(),

            items: cart.map(item => ({
                id: item.id,
                quantity: item.quantity
            })),

            paymentMethod: selectedPayment,

            cashReceived,

            expectedAmountDue: amountDue
        };
    }

    const dialog =
        document.getElementById("checkout-dialog");

    const paymentMessage =
        document.getElementById("payment-message");

    const confirmButton =
        document.getElementById("confirm-payment-btn");

    const controls =
        dialog.querySelectorAll("button, input");

    const shouldPrint =
        document.getElementById("auto-print-receipt").checked;

    let receiptWindow = null;

    // Open the window during the button click to avoid
    // browser popup restrictions after an asynchronous request.
    if (shouldPrint) {

        receiptWindow = window.open(
            "",
            "_blank",
            "width=450,height=700"
        );

        if (receiptWindow) {

            receiptWindow.document.body.textContent =
                "Waiting for transaction confirmation...";
        }
    }

    isProcessingPayment = true;

    controls.forEach(control => {
        control.disabled = true;
    });

    paymentMessage.textContent = "Saving transaction...";

    let savedTransaction = null;

    try {

        const response = await fetch("/api/checkout", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(pendingCheckout)
        });

        const result = await response.json();

        if (!response.ok || !result.success) {

            if (response.status === 400) {
                pendingCheckout = null;
            }

            throw new Error(
                result.error || "Checkout failed."
            );
        }

        savedTransaction = result.transaction;

        pendingCheckout = null;

    } catch (error) {

        console.error(error);

        if (receiptWindow && !receiptWindow.closed) {
            receiptWindow.close();
        }

        if (pendingCheckout) {

            paymentMessage.textContent =
                "Sale status uncertain. Retry the same checkout. " +
                "Do not collect payment again.";

        } else {

            alert("Checkout rejected: " + error.message);
        }

    } finally {

        isProcessingPayment = false;

        controls.forEach(control => {
            control.disabled = pendingCheckout !== null;
        });

        if (dialog.open && pendingCheckout) {

            confirmButton.disabled = false;

            confirmButton.textContent = "Retry Checkout";

        } else if (dialog.open) {

            selectPayment(selectedPayment);
        }
    }

    if (!savedTransaction) {
        return;
    }

    // The transaction is already saved.
    // Printing errors must not cause the sale to be retried.
    dialog.close();

    clearCart();

    loadProducts();

    if (shouldPrint && receiptWindow && !receiptWindow.closed) {

        try {

            receiptWindow.location.href =
                `/receipt.html?id=${savedTransaction.id}&autoPrint=true`;

        } catch (error) {

            console.error(error);

            alert(
                `Transaction #${savedTransaction.id} saved, ` +
                "but receipt printing could not be opened."
            );
        }

    } else {

        let message =
            `Test transaction #${savedTransaction.id} saved.\n` +
            `Amount: ${formatMoney(savedTransaction.amountDue)}`;

        if (shouldPrint) {

            message +=
                "\nPrinting window unavailable. " +
                "Reprint from transaction history.";
        }

        alert(message);
    }
}


function renderCategories() {

    const container =
        document.getElementById("category-buttons");

    container.replaceChildren();

    const categories = [
        "All",
        ...new Set(products.map(product => product.category))
    ];

    categories.forEach(category => {

        const button = document.createElement("button");

        button.textContent = category;

        button.onclick = () => {

            container.querySelectorAll("button")
                .forEach(button => {
                    button.classList.remove("active-category");
                });

            button.classList.add("active-category");

            renderProducts(category);
        };

        if (category === "All") {
            button.classList.add("active-category");
        }

        container.appendChild(button);
    });
}

window.addEventListener("beforeunload", event => {

    if (cart.length > 0 ||
        pendingCheckout ||
        isProcessingPayment) {

        event.preventDefault();

        event.returnValue = "";
    }
});

loadProducts();
updateCart();

document.getElementById("checkout-dialog")
    .addEventListener("cancel", event => {

        if (isProcessingPayment) {
            event.preventDefault();
        }
    });