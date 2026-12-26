
let products = [];
let cart = [];

async function loadProducts() {
    try {
        const response = await fetch("/api/products");

        if (!response.ok) {
            throw new Error("Failed to load products");
        }

        products = await response.json();

        renderProducts();

    } catch (error) {
        console.error(error);
        document.getElementById("product-grid").textContent =
            "Unable to load products.";
    }
}

function renderProducts(category = "All") {
    const productGrid = document.getElementById("product-grid");

    productGrid.innerHTML = "";

    const filteredProducts = products.filter(product => {
        return category === "All" || product.category === category;
    });

    filteredProducts.forEach(product => {
        const button = document.createElement("button");

        button.textContent =
            `${product.name} - $${(product.price / 100).toFixed(2)}`;

        button.onclick = () => addToCart(product.id);

        productGrid.appendChild(button);
    });
}


function addToCart(id) {
    const product = products.find(item => item.id === id);

    if (!product) {
        return;
    }

    const existingItem = cart.find(item => item.id === id);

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
    const item = cart.find(item => item.id === id);

    if (!item) {
        return;
    }

    item.quantity += amount;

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
    const totalElement = document.getElementById("total");

    cartItems.innerHTML = "";

    let total = 0;

    cart.forEach(item => {
        const li = document.createElement("li");

        const lineTotal = item.price * item.quantity;

        li.innerHTML = `
            <div class="cart-item">
                <strong>${item.name}</strong>

                <span>$${(lineTotal / 100).toFixed(2)}</span>

                <div class="quantity-controls">
                    <button onclick="changeQuantity(${item.id}, -1)">-</button>

                    <span>${item.quantity}</span>

                    <button onclick="changeQuantity(${item.id}, 1)">+</button>

                    <button class="remove-btn"
                        onclick="removeItem(${item.id})">
                        Remove
                    </button>
                </div>
            </div>
        `;

        cartItems.appendChild(li);

        total += lineTotal;
    });

    totalElement.textContent = (total / 100).toFixed(2);
}

loadProducts();
updateCart();

