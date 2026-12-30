
let products = [];
let categories = [];
let editingProductId = null;
let isSaving = false;

function formatMoney(cents) {
    return `$${(cents / 100).toFixed(2)}`;
}

async function apiRequest(url, method = "GET", data) {

    const options = {
        method,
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
        throw new Error(
            result.error || "Request failed."
        );
    }

    return result;
}

async function loadManagementData() {

    const message =
        document.getElementById("management-message");

    message.textContent = "Loading products...";

    try {

        const results = await Promise.all([
            apiRequest("/api/admin/products"),
            apiRequest("/api/categories")
        ]);

        products = results[0];
        categories = results[1];

        renderCategoryOptions();
        renderProductTable();
        renderCategoryList();
        updateStatistics();

        message.textContent = "";

        return true;

    } catch (error) {

        message.textContent = error.message;

        return false;
    }
}

function updateStatistics() {

    document.getElementById("product-count").textContent =
        products.length;

    document.getElementById("active-count").textContent =
        products.filter(product => product.active === 1).length;

    document.getElementById("category-count").textContent =
        categories.length;
}

function renderCategoryOptions() {

    const filter =
        document.getElementById("category-filter");

    const productSelect =
        document.getElementById("product-category");

    const previousFilter = filter.value;

    filter.replaceChildren(
        new Option("All Categories", "All")
    );

    productSelect.replaceChildren();

    categories.forEach(category => {

        filter.appendChild(
            new Option(category.name, category.name)
        );

        productSelect.appendChild(
            new Option(category.name, category.name)
        );
    });

    if (categories.some(c => c.name === previousFilter)) {
        filter.value = previousFilter;
    }
}

function getFilteredProducts() {

    const search = document
        .getElementById("product-search")
        .value.trim().toLowerCase();

    const category = document
        .getElementById("category-filter")
        .value;

    const status = document
        .getElementById("status-filter")
        .value;

    return products.filter(product => {

        const matchesSearch =
            product.name.toLowerCase().includes(search) ||
            String(product.id).includes(search);

        const matchesCategory =
            category === "All" ||
            product.category === category;

        const matchesStatus =
            status === "All" ||
            (status === "Active" && product.active === 1) ||
            (status === "Inactive" && product.active === 0);

        return matchesSearch &&
               matchesCategory &&
               matchesStatus;
    });
}

function renderProductTable() {

    const tableBody =
        document.getElementById("product-table-body");

    tableBody.replaceChildren();

    const filtered = getFilteredProducts();

    filtered.forEach(product => {

        const row = document.createElement("tr");

        const values = [
            product.id,
            product.name,
            product.category,
            formatMoney(product.price)
        ];

        values.forEach(value => {

            const cell = document.createElement("td");

            cell.textContent = value;

            row.appendChild(cell);
        });

        const statusCell = document.createElement("td");

        const status = document.createElement("span");

        status.className = product.active
            ? "status-active"
            : "status-inactive";

        status.textContent = product.active
            ? "Active"
            : "Inactive";

        statusCell.appendChild(status);

        row.appendChild(statusCell);

        const actions = document.createElement("td");

        actions.className = "product-actions";

        const editButton = document.createElement("button");

        editButton.textContent = "Edit";
        editButton.className = "small-button";

        editButton.onclick = () => {
            openProductForm(product.id);
        };

        const statusButton = document.createElement("button");

        statusButton.textContent = product.active
            ? "Deactivate"
            : "Activate";

        statusButton.className = product.active
            ? "small-button remove-btn"
            : "small-button checkout-btn";

        statusButton.onclick = () => {
            toggleProductStatus(product.id);
        };

        actions.append(editButton, statusButton);

        row.appendChild(actions);

        tableBody.appendChild(row);
    });

    if (filtered.length === 0) {

        const row = document.createElement("tr");

        const cell = document.createElement("td");

        cell.colSpan = 6;
        cell.textContent = "No matching products.";

        row.appendChild(cell);

        tableBody.appendChild(row);
    }
}

function openProductForm(id = null) {

    if (isSaving) return;

    if (categories.length === 0) {
        alert("Create a category first.");
        return;
    }

    editingProductId = id;

    const form = document.getElementById("product-form");

    form.reset();

    document.getElementById(
        "product-form-message"
    ).textContent = "";

    document.getElementById(
        "product-dialog-title"
    ).textContent = id === null
        ? "Add Product"
        : "Edit Product";

    if (id !== null) {

        const product =
            products.find(product => product.id === id);

        if (!product) return;

        document.getElementById("product-name").value =
            product.name;

        document.getElementById("product-price").value =
            (product.price / 100).toFixed(2);

        document.getElementById("product-category").value =
            product.category;
    }

    document.getElementById(
        "product-dialog"
    ).showModal();
}

function closeProductForm() {

    if (isSaving) return;

    document.getElementById("product-dialog").close();

    editingProductId = null;
}

async function saveProduct(event) {

    event.preventDefault();

    if (isSaving) return;

    const message =
        document.getElementById("product-form-message");

    const name = document
        .getElementById("product-name")
        .value.trim();

    const priceInput = document
        .getElementById("product-price")
        .value.trim();

    const category = document
        .getElementById("product-category")
        .value;

    if (!/^\d+(\.\d{1,2})?$/.test(priceInput)) {

        message.textContent = "Enter a valid price.";

        return;
    }

    const [dollars, cents = ""] = priceInput.split(".");

    const price =
        Number(dollars) * 100 +
        Number(cents.padEnd(2, "0"));

    const data = {
        name,
        price,
        category
    };

    const controls = document
        .getElementById("product-form")
        .querySelectorAll("button, input, select");

    isSaving = true;

    controls.forEach(control => {
        control.disabled = true;
    });

    message.textContent = "Saving...";

    try {

        if (editingProductId === null) {

            await apiRequest(
                "/api/admin/products",
                "POST",
                data
            );

        } else {

            await apiRequest(
                `/api/admin/products/${editingProductId}`,
                "PUT",
                data
            );
        }

        document.getElementById("product-dialog").close();

        editingProductId = null;

        const refreshed = await loadManagementData();

        if (refreshed) {
            document.getElementById(
                "management-message"
            ).textContent = "Product saved successfully.";
        }

    } catch (error) {

        message.textContent = error.message;

    } finally {

        isSaving = false;

        controls.forEach(control => {
            control.disabled = false;
        });
    }
}

async function toggleProductStatus(id) {

    if (isSaving) return;

    const product = products.find(p => p.id === id);

    if (!product) return;

    const active = product.active === 0;

    const action = active ? "activate" : "deactivate";

    if (!confirm(`Are you sure you want to ${action} ${product.name}?`)) {
        return;
    }

    isSaving = true;

    try {

        await apiRequest(
            `/api/admin/products/${id}/status`,
            "PATCH",
            { active }
        );

        await loadManagementData();

    } catch (error) {

        alert(error.message);

    } finally {

        isSaving = false;
    }
}

function openCategories() {

    if (isSaving) return;

    document.getElementById(
        "category-message"
    ).textContent = "";

    renderCategoryList();

    document.getElementById(
        "categories-dialog"
    ).showModal();
}

function closeCategories() {

    if (isSaving) return;

    document.getElementById(
        "categories-dialog"
    ).close();
}

function renderCategoryList() {

    const list = document.getElementById("category-list");

    list.replaceChildren();

    categories.forEach(category => {

        const row = document.createElement("div");

        row.className = "category-row";

        const name = document.createElement("strong");

        name.textContent = category.name;

        const count = document.createElement("span");

        count.textContent =
            products.filter(product =>
                product.category === category.name
            ).length + " products";

        const edit = document.createElement("button");

        edit.textContent = "Rename";
        edit.className = "small-button";

        edit.onclick = () => renameCategory(category.id);

        row.append(name, count, edit);

        list.appendChild(row);
    });
}

async function addCategory(event) {

    event.preventDefault();

    if (isSaving) return;

    const input =
        document.getElementById("category-name");

    const message =
        document.getElementById("category-message");

    isSaving = true;

    try {

        await apiRequest(
            "/api/admin/categories",
            "POST",
            { name: input.value.trim() }
        );

        input.value = "";

        const refreshed = await loadManagementData();

        message.textContent = refreshed
            ? "Category added."
            : "Category saved. Refresh to see changes.";

    } catch (error) {

        message.textContent = error.message;

    } finally {

        isSaving = false;
    }
}

async function renameCategory(id) {

    if (isSaving) return;

    const category =
        categories.find(category => category.id === id);

    if (!category) return;

    const name = prompt(
        "Enter the new category name:",
        category.name
    );

    if (name === null || !name.trim()) return;

    isSaving = true;

    try {

        await apiRequest(
            `/api/admin/categories/${id}`,
            "PUT",
            { name: name.trim() }
        );

        await loadManagementData();

    } catch (error) {

        alert(error.message);

    } finally {

        isSaving = false;
    }
}

document.getElementById("product-form")
    .addEventListener("submit", saveProduct);

document.getElementById("category-form")
    .addEventListener("submit", addCategory);

document.querySelectorAll("dialog").forEach(dialog => {

    dialog.addEventListener("cancel", event => {

        if (isSaving) {
            event.preventDefault();
        }
    });
});

loadManagementData();
