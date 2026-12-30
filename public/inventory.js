
let inventory = [];

let selectedProductId = null;

let isSaving = false;

async function apiRequest(url, method = "GET", data) {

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
        throw new Error(result.error || "Request failed.");
    }

    return result;
}

async function loadInventory() {

    const message =
        document.getElementById("inventory-message");

    message.textContent = "Loading inventory...";

    try {

        inventory = await apiRequest(
            "/api/admin/inventory"
        );

        renderInventory();

        updateInventoryStatistics();

        message.textContent = "";

        return true;

    } catch (error) {

        message.textContent = error.message;

        return false;
    }
}

function getStockStatus(product) {

    if (!product.track_stock) {
        return "Untracked";
    }

    if (product.stock_quantity === 0) {
        return "Out of Stock";
    }

    if (product.stock_quantity <= product.low_stock_threshold) {
        return "Low Stock";
    }

    return "In Stock";
}

function updateInventoryStatistics() {

    const tracked = inventory.filter(p => p.track_stock);

    document.getElementById("tracked-count").textContent =
        tracked.length;

    document.getElementById("total-units").textContent =
        tracked.reduce((sum, p) => sum + p.stock_quantity, 0);

    document.getElementById("low-stock-count").textContent =
        tracked.filter(p => getStockStatus(p) === "Low Stock").length;

    document.getElementById("out-of-stock-count").textContent =
        tracked.filter(p => p.stock_quantity === 0).length;
}

function getFilteredInventory() {

    const search = document
        .getElementById("inventory-search")
        .value.trim().toLowerCase();

    const filter = document
        .getElementById("inventory-filter")
        .value;

    return inventory.filter(product => {

        const matchesSearch =
            product.name.toLowerCase().includes(search) ||
            product.category.toLowerCase().includes(search) ||
            String(product.id).includes(search);

        if (!matchesSearch) return false;

        const status = getStockStatus(product);

        switch (filter) {

            case "Tracked":
                return product.track_stock === 1;

            case "Untracked":
                return product.track_stock === 0;

            case "Low":
                return status === "Low Stock";

            case "Out":
                return status === "Out of Stock";

            default:
                return true;
        }
    });
}

function createCell(value) {

    const cell = document.createElement("td");

    cell.textContent = value;

    return cell;
}

function createActionButton(text, action, className = "") {

    const button = document.createElement("button");

    button.textContent = text;

    button.className = "small-button " + className;

    button.onclick = action;

    return button;
}

function renderInventory() {

    const tableBody =
        document.getElementById("inventory-table-body");

    tableBody.replaceChildren();

    const filtered = getFilteredInventory();

    filtered.forEach(product => {

        const row = document.createElement("tr");

        const status = getStockStatus(product);

        row.append(
            createCell(
                product.name +
                (product.active ? "" : " (Inactive)")
            ),
            createCell(product.category),
            createCell(
                product.track_stock
                    ? product.stock_quantity
                    : "—"
            ),
            createCell(
                product.track_stock
                    ? product.low_stock_threshold
                    : "—"
            )
        );

        const statusCell = document.createElement("td");

        const statusLabel = document.createElement("span");

        statusLabel.textContent = status;

        const statusClasses = {
            "In Stock": "status-active",
            "Untracked": "status-inactive",
            "Low Stock": "status-low",
            "Out of Stock": "status-out"
        };

        statusLabel.className = statusClasses[status];

        statusCell.appendChild(statusLabel);

        row.appendChild(statusCell);

        const actions = document.createElement("td");

        actions.className = "product-actions";

        actions.appendChild(
            createActionButton(
                "Settings",
                () => openInventorySettings(product.id)
            )
        );

        if (product.track_stock) {

            actions.appendChild(
                createActionButton(
                    "Adjust Stock",
                    () => openStockAdjustment(product.id),
                    "checkout-btn"
                )
            );
        }

        actions.appendChild(
            createActionButton(
                "History",
                () => openMovements(product.id),
                "secondary-btn"
            )
        );

        row.appendChild(actions);

        tableBody.appendChild(row);
    });

    if (filtered.length === 0) {

        const row = document.createElement("tr");

        const cell = createCell("No matching products.");

        cell.colSpan = 6;

        row.appendChild(cell);

        tableBody.appendChild(row);
    }
}

function openInventorySettings(id) {

    if (isSaving) return;

    const product = inventory.find(p => p.id === id);

    if (!product) return;

    selectedProductId = id;

    document.getElementById("settings-product-name")
        .textContent = product.name;

    document.getElementById("track-stock")
        .checked = Boolean(product.track_stock);

    document.getElementById("opening-stock")
        .value = "";

    document.getElementById("low-stock-threshold")
        .value = product.low_stock_threshold;

    document.getElementById("settings-message")
        .textContent = "";

    updateSettingsFields();

    document.getElementById(
        "inventory-settings-dialog"
    ).showModal();
}

function updateSettingsFields() {

    const product = inventory.find(
        p => p.id === selectedProductId
    );

    if (!product) return;

    const enabled =
        document.getElementById("track-stock").checked;

    const showOpening =
        enabled && !product.track_stock;

    document.getElementById("opening-stock-section")
        .hidden = !showOpening;

    document.getElementById("opening-stock")
        .required = showOpening;
}

function setFormDisabled(form, disabled) {

    form.querySelectorAll(
        "input, select, textarea, button"
    ).forEach(control => {

        control.disabled = disabled;
    });
}

async function saveInventorySettings(event) {

    event.preventDefault();

    if (isSaving || selectedProductId === null) return;

    const form = event.currentTarget;

    const message =
        document.getElementById("settings-message");

    const trackStock =
        document.getElementById("track-stock").checked;

    const openingValue =
        document.getElementById("opening-stock").value;

    const thresholdValue =
        document.getElementById("low-stock-threshold").value;

    const data = {
        trackStock,
        lowStockThreshold: Number(thresholdValue),
        openingStock: openingValue === ""
            ? null
            : Number(openingValue)
    };

    isSaving = true;

    setFormDisabled(form, true);

    message.textContent = "Saving settings...";

    try {

        await apiRequest(
            `/api/admin/inventory/${selectedProductId}/settings`,
            "PUT",
            data
        );

        document.getElementById(
            "inventory-settings-dialog"
        ).close();

        selectedProductId = null;

        const refreshed = await loadInventory();

        if (refreshed) {

            document.getElementById("inventory-message")
                .textContent = "Inventory settings saved.";
        }

    } catch (error) {

        message.textContent = error.message;

    } finally {

        isSaving = false;

        setFormDisabled(form, false);
    }
}

function openStockAdjustment(id) {

    if (isSaving) return;

    const product = inventory.find(p => p.id === id);

    if (!product || !product.track_stock) return;

    selectedProductId = id;

    document.getElementById("stock-adjustment-form")
        .reset();

    document.getElementById("adjustment-product-name")
        .textContent = product.name;

    document.getElementById("adjustment-current-stock")
        .textContent = product.stock_quantity;

    document.getElementById("adjustment-message")
        .textContent = "";

    updateAdjustmentPreview();

    document.getElementById(
        "stock-adjustment-dialog"
    ).showModal();
}

function updateAdjustmentPreview() {

    const product = inventory.find(
        p => p.id === selectedProductId
    );

    if (!product) return;

    const type =
        document.getElementById("adjustment-type").value;

    const quantity = Number(
        document.getElementById("adjustment-quantity").value
    );

    const change = type === "Decrease"
        ? -quantity
        : quantity;

    const newStock = product.stock_quantity + change;

    document.getElementById("adjustment-new-stock")
        .textContent = newStock;

    document.getElementById("save-adjustment-btn")
        .disabled =
            !Number.isSafeInteger(quantity) ||
            quantity <= 0 ||
            newStock < 0 ||
            newStock > 1000000;
}

async function saveStockAdjustment(event) {

    event.preventDefault();

    if (isSaving || selectedProductId === null) return;

    const form = event.currentTarget;

    const message =
        document.getElementById("adjustment-message");

    const selectedType =
        document.getElementById("adjustment-type").value;

    const quantity = Number(
        document.getElementById("adjustment-quantity").value
    );

    const note = document
        .getElementById("adjustment-note")
        .value.trim();

    const data = {
        type: selectedType === "Restock"
            ? "Restock"
            : "Adjustment",

        quantity: selectedType === "Decrease"
            ? -quantity
            : quantity,

        note
    };

    isSaving = true;

    setFormDisabled(form, true);

    message.textContent = "Saving adjustment...";

    try {

        await apiRequest(
            `/api/admin/inventory/${selectedProductId}/adjust`,
            "POST",
            data
        );

        document.getElementById(
            "stock-adjustment-dialog"
        ).close();

        selectedProductId = null;

        const refreshed = await loadInventory();

        if (refreshed) {

            document.getElementById("inventory-message")
                .textContent = "Stock adjusted successfully.";
        }

    } catch (error) {

        message.textContent =
            error.message + " Refresh inventory before retrying.";

    } finally {

        isSaving = false;

        setFormDisabled(form, false);

        updateAdjustmentPreview();
    }
}

async function openMovements(productId = null) {

    if (isSaving) return;

    const dialog =
        document.getElementById("movements-dialog");

    const message =
        document.getElementById("movements-message");

    const tableBody =
        document.getElementById("movements-table-body");

    tableBody.replaceChildren();

    message.textContent = "Loading movements...";

    if (!dialog.open) {
        dialog.showModal();
    }

    try {

        const url = productId === null
            ? "/api/admin/inventory/movements"
            : `/api/admin/inventory/movements?productId=${productId}`;

        const movements = await apiRequest(url);

        movements.forEach(movement => {

            const row = document.createElement("tr");

            const date = new Date(
                movement.created_at
            ).toLocaleString("en-CA", {
                timeZone: "America/Toronto"
            });

            const change = movement.quantity_change;

            const changeCell = createCell(
                change > 0 ? `+${change}` : change
            );

            changeCell.className = change > 0
                ? "positive-stock"
                : change < 0
                    ? "negative-stock"
                    : "";

            row.append(
                createCell(date),
                createCell(movement.product_name),
                createCell(movement.movement_type),
                changeCell,
                createCell(movement.previous_stock),
                createCell(movement.new_stock),
                createCell(movement.note)
            );

            tableBody.appendChild(row);
        });

        message.textContent = movements.length
            ? `Showing ${movements.length} recent movements.`
            : "No inventory movements yet.";

    } catch (error) {

        message.textContent = error.message;
    }
}

function closeInventoryDialog(id) {

    if (isSaving) return;

    document.getElementById(id).close();

    selectedProductId = null;
}

document.getElementById("inventory-settings-form")
    .addEventListener("submit", saveInventorySettings);

document.getElementById("stock-adjustment-form")
    .addEventListener("submit", saveStockAdjustment);

document.querySelectorAll("dialog").forEach(dialog => {

    dialog.addEventListener("cancel", event => {

        if (isSaving) {
            event.preventDefault();
        }
    });
});

loadInventory();
