
/* =====================================================
   RESTAURANT PRO — FINAL JAVASCRIPT
   SUPABASE | AUTH | CRUD | ADMIN | REPORTS
===================================================== */

// =====================================================
// 1. SUPABASE CONFIGURATION
// =====================================================

const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_PUBLISHABLE_KEY";

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

let currentUser = null;
let currentProfile = null;
let salesChart = null;
let modalConfig = null;
let cache = {
    foods: [],
    orders: [],
    tables: [],
    stock: [],
    employees: [],
    transactions: [],
    profiles: []
};

const $ = id => document.getElementById(id);

const money = value =>
    Number(value || 0).toLocaleString("uz-UZ") + " so'm";

const today = () => new Date().toISOString().slice(0, 10);

function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function toast(message, error = false) {
    const element = $("toast");
    element.textContent = message;
    element.classList.toggle("error", error);
    element.classList.add("show");

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
        element.classList.remove("show");
    }, 3000);
}

function showError(error) {
    console.error(error);
    toast(error.message || "Xatolik yuz berdi!", true);
}

function isAdmin() {
    return currentProfile?.role === "admin";
}

function canManage() {
    return ["admin", "manager"].includes(currentProfile?.role);
}

function requireManager() {
    if (!canManage()) {
        toast("Bu amal uchun ruxsatingiz yo'q!", true);
        return false;
    }
    return true;
}

function statusClass(status) {
    return {
        "Yangi": "status-yangi",
        "Tayyorlanmoqda": "status-jarayon",
        "Tayyor": "status-tayyor",
        "Yetkazildi": "status-yetkazildi",
        "Bekor qilindi": "status-bekor"
    }[status] || "";
}

function badge(status) {
    return `<span class="status ${statusClass(status)}">${safe(status)}</span>`;
}

function empty(message) {
    return `<div class="empty-state">${safe(message)}</div>`;
}

function localDate(date) {
    return new Date(date).toLocaleDateString("uz-UZ");
}

function getErrorMessage(error) {
    return error?.message || "Noma'lum xatolik";
}


// =====================================================
// 2. DATABASE REQUESTS
// =====================================================

async function getAll(table, options = {}) {
    let query = db.from(table).select("*");

    if (options.order) {
        query = query.order(options.order, {
            ascending: options.ascending ?? false
        });
    }

    const { data, error } = await query;

    if (error) throw error;

    return data || [];
}

async function insertRow(table, values) {
    const { data, error } = await db
        .from(table)
        .insert(values)
        .select()
        .single();

    if (error) throw error;

    return data;
}

async function updateRow(table, id, values) {
    const { data, error } = await db
        .from(table)
        .update(values)
        .eq("id", id)
        .select()
        .single();

    if (error) throw error;

    return data;
}

async function deleteRow(table, id) {
    const { error } = await db
        .from(table)
        .delete()
        .eq("id", id);

    if (error) throw error;
}


// =====================================================
// 3. ADMIN AUTHENTICATION
// =====================================================

$("loginForm").addEventListener("submit", async event => {
    event.preventDefault();

    const button = event.submitter;

    const login = $("loginEmail").value.trim();
    const password = $("loginPassword").value;

    button.disabled = true;
    button.textContent = "Tekshirilmoqda...";

    try {
        if (login !== "sanjarbek" || password !== "202") {
            throw new Error("Login yoki parol noto‘g‘ri!");
        }

        currentUser = {
            id: "local-admin",
            email: "sanjarbek"
        };

        currentProfile = {
            full_name: "Sanjarbek",
            role: "admin"
        };

        sessionStorage.setItem(
            "restaurantProAdmin",
            "true"
        );

        await openApplication();

        $("authMessage").textContent = "";

    } catch (error) {
        $("authMessage").textContent = error.message;
    } finally {
        button.disabled = false;

        button.innerHTML = `
            <i class="fa-solid fa-right-to-bracket"></i>
            Tizimga kirish
        `;
    }
});

async function logout() {
    sessionStorage.removeItem("restaurantProAdmin");

    currentUser = null;
    currentProfile = null;

    $("app").classList.add("hidden");
    $("authScreen").classList.remove("hidden");

    $("loginPassword").value = "";
}

$("logoutBtn").addEventListener("click", logout);


// =====================================================
// 4. APPLICATION START
// =====================================================

async function openApplication() {
    $("authScreen").classList.add("hidden");
    $("app").classList.remove("hidden");

    $("profileName").textContent =
        currentProfile.full_name || currentUser.email;

    $("profileRole").textContent =
        currentProfile.role;

    $("profileAvatar").textContent =
        (currentProfile.full_name || "A")[0].toUpperCase();

    $("topAvatar").textContent =
        (currentProfile.full_name || "A")[0].toUpperCase();

    document.querySelectorAll(".admin-only").forEach(element => {
        element.style.display = isAdmin() ? "flex" : "none";
    });

    document.querySelectorAll(".admin-action").forEach(element => {
        element.style.display = canManage() ? "inline-flex" : "none";
    });

    updateDate();

    await loadAllData();

    showPage("dashboard");

    toast("Tizimga muvaffaqiyatli kirdingiz!");
}

async function checkSession() {
    const { data, error } = await db.auth.getSession();

    if (error) return showError(error);

    if (!data.session) return;

    currentUser = data.session.user;

    try {
        await loadProfile();
        await openApplication();
    } catch (error) {
        showError(error);
    }
}


// =====================================================
// 5. LOAD ALL DATA
// =====================================================

async function loadAllData() {
    try {
        const [
            foods,
            orders,
            tables,
            stock,
            employees,
            transactions
        ] = await Promise.all([
            getAll("menu_items", { order: "created_at" }),
            getAll("orders", { order: "created_at" }),
            getAll("restaurant_tables", { order: "table_number", ascending: true }),
            getAll("inventory", { order: "name", ascending: true }),
            getAll("employees", { order: "created_at" }),
            getAll("transactions", { order: "created_at" })
        ]);

        cache.foods = foods;
        cache.orders = orders;
        cache.tables = tables;
        cache.stock = stock;
        cache.employees = employees;
        cache.transactions = transactions;

        renderAll();

    } catch (error) {
        showError(error);
    }
}

async function refreshData() {
    $("refreshBtn").disabled = true;

    try {
        await loadAllData();
        toast("Ma'lumotlar yangilandi!");
    } catch (error) {
        showError(error);
    } finally {
        $("refreshBtn").disabled = false;
    }
}

$("refreshBtn").addEventListener("click", refreshData);


// =====================================================
// 6. NAVIGATION
// =====================================================

const pageNames = {
    dashboard: ["Dashboard", "Restoran boshqaruv markazi"],
    orders: ["Buyurtmalar", "Mijozlar buyurtmalari"],
    kitchen: ["Oshxona", "Oshpazlar boshqaruv ekrani"],
    menu: ["Taomlar menyusi", "Taomlar va ichimliklar"],
    tables: ["Stollar", "Stollar boshqaruvi"],
    warehouse: ["Ombor", "Mahsulotlar nazorati"],
    employees: ["Xodimlar", "Restoran jamoasi"],
    finance: ["Moliya", "Kirim va chiqimlar"],
    reports: ["Hisobotlar", "Savdo statistikasi"],
    admin: ["Admin panel", "Foydalanuvchilar va ruxsatlar"],
    settings: ["Sozlamalar", "Restoran ma'lumotlari"]
};

function showPage(page) {
    if (page === "admin" && !isAdmin()) {
        toast("Faqat administrator kira oladi!", true);
        return;
    }

    document.querySelectorAll(".page").forEach(item =>
        item.classList.remove("active")
    );

    document.querySelectorAll(".nav-link").forEach(item =>
        item.classList.remove("active")
    );

    const target = $(page);

    if (!target) return;

    target.classList.add("active");

    const nav = document.querySelector(
        `.nav-link[data-page="${page}"]`
    );

    if (nav) nav.classList.add("active");

    $("pageTitle").textContent = pageNames[page][0];
    $("pageSubtitle").textContent = pageNames[page][1];

    $("sidebar").classList.remove("open");

    if (page === "settings") loadSettings();
    if (page === "reports") runReport();
    if (page === "admin") loadProfiles();
}

document.querySelectorAll(".nav-link").forEach(button => {
    button.addEventListener("click", () =>
        showPage(button.dataset.page)
    );
});

document.querySelectorAll("[data-goto]").forEach(button => {
    button.addEventListener("click", () =>
        showPage(button.dataset.goto)
    );
});

$("menuToggle").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
});


// =====================================================
// 7. DASHBOARD
// =====================================================

function renderDashboard() {
    const daily = cache.orders.filter(order =>
        String(order.created_at).slice(0, 10) === today()
    );

    const valid = daily.filter(order =>
        order.status !== "Bekor qilindi"
    );

    const revenue = valid
        .filter(order => order.status === "Yetkazildi")
        .reduce((sum, order) => sum + Number(order.total), 0);

    $("statOrders").textContent = daily.length;
    $("statRevenue").textContent = money(revenue);
    $("statActive").textContent = daily.filter(order =>
        ["Yangi", "Tayyorlanmoqda"].includes(order.status)
    ).length;

    $("statTables").textContent = cache.tables.filter(table =>
        table.status === "Bo‘sh"
    ).length;

    $("orderCount").textContent = cache.orders.filter(order =>
        ["Yangi", "Tayyorlanmoqda"].includes(order.status)
    ).length;

    $("recentOrders").innerHTML = [...daily].reverse().slice(0, 7)
        .map(order => `
            <tr>
                <td>#${order.id}</td>
                <td>${safe(order.customer_name || "Noma'lum")}</td>
                <td>${money(order.total)}</td>
                <td>${badge(order.status)}</td>
            </tr>
        `).join("") || `
            <tr><td colspan="4">Bugun buyurtmalar yo‘q.</td></tr>
        `;

    const statuses = [
        "Yangi",
        "Tayyorlanmoqda",
        "Tayyor",
        "Yetkazildi",
        "Bekor qilindi"
    ];

    const colors = [
        "#25a5ff",
        "#ffad42",
        "#20c997",
        "#a78bfa",
        "#ff5b68"
    ];

    $("statusSummary").innerHTML = statuses.map((status, i) => {
        const count = daily.filter(order =>
            order.status === status
        ).length;

        const percent = daily.length
            ? count / daily.length * 100
            : 0;

        return `
            <div class="summary-item">
                <div class="summary-info">
                    <span>${status}</span>
                    <strong>${count}</strong>
                </div>
                <div class="progress">
                    <div class="progress-bar"
                        style="width:${percent}%;background:${colors[i]}">
                    </div>
                </div>
            </div>
        `;
    }).join("");

    renderSalesChart();
}

function renderSalesChart() {
    const labels = [];
    const values = [];

    for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);

        const key = date.toISOString().slice(0, 10);

        labels.push(date.toLocaleDateString("uz-UZ", {
            day: "numeric",
            month: "short"
        }));

        const total = cache.orders
            .filter(order =>
                String(order.created_at).slice(0, 10) === key &&
                order.status === "Yetkazildi"
            )
            .reduce((sum, order) =>
                sum + Number(order.total), 0
            );

        values.push(total);
    }

    const canvas = $("salesChart");

    if (salesChart) salesChart.destroy();

    salesChart = new Chart(canvas, {
        type: "line",
        data: {
            labels,
            datasets: [{
                label: "Savdo (so'm)",
                data: values,
                borderColor: "#25a5ff",
                backgroundColor: "rgba(37,165,255,.12)",
                fill: true,
                tension: .35
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: "#91a4bb" }
                }
            },
            scales: {
                x: {
                    ticks: { color: "#91a4bb" },
                    grid: { color: "#263d59" }
                },
                y: {
                    ticks: { color: "#91a4bb" },
                    grid: { color: "#263d59" },
                    beginAtZero: true
                }
            }
        }
    });
}


// =====================================================
// 8. ORDERS
// =====================================================

async function renderOrders() {
    const search = $("orderSearch").value.toLowerCase();
    const filter = $("orderFilter").value;

    const filtered = [...cache.orders].filter(order => {
        const matches =
            String(order.id).includes(search) ||
            (order.customer_name || "").toLowerCase().includes(search) ||
            (order.phone || "").toLowerCase().includes(search);

        return matches &&
            (filter === "all" || order.status === filter);
    });

    $("ordersTable").innerHTML = filtered.map(order => `
        <tr>
            <td>#${order.id}</td>
            <td>${safe(order.customer_name || "Noma'lum")}</td>
            <td>${safe(order.phone || "—")}</td>
            <td>${safe(order.order_type)} ${order.table_id ? "" : ""}</td>
            <td>${Number(order.total_items || 0)} ta mahsulot</td>
            <td>${money(order.total)}</td>
            <td>
                <select class="action-select"
                    onchange="changeOrderStatus(${order.id},this.value)">
                    ${["Yangi","Tayyorlanmoqda","Tayyor","Yetkazildi","Bekor qilindi"]
                        .map(s => `<option ${s === order.status ? "selected" : ""}>${s}</option>`)
                        .join("")}
                </select>
            </td>
            <td>
                <button class="action-button"
                    onclick="viewOrder(${order.id})" title="Ko‘rish">
                    <i class="fa-solid fa-eye"></i>
                </button>
                <button class="action-button danger"
                    onclick="removeOrder(${order.id})" title="O‘chirish">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        </tr>
    `).join("") || `<tr><td colspan="8">Buyurtmalar topilmadi.</td></tr>`;
}

$("orderSearch").addEventListener("input", renderOrders);
$("orderFilter").addEventListener("change", renderOrders);

async function changeOrderStatus(id, status) {
    try {
        const { error } = await db.rpc("change_order_status", {
            p_order_id: id,
            p_status: status
        });

        if (error) throw error;

        await loadAllData();
        toast("Buyurtma holati yangilandi!");

    } catch (error) {
        showError(error);
        await loadAllData();
    }
}

async function removeOrder(id) {
    if (!canManage()) return toast("Ruxsat yo‘q!", true);

    if (!confirm("Buyurtmani o‘chirmoqchimisiz?")) return;

    try {
        await deleteRow("orders", id);
        await loadAllData();
        toast("Buyurtma o‘chirildi!");
    } catch (error) {
        showError(error);
    }
}

async function viewOrder(id) {
    const { data, error } = await db
        .from("orders")
        .select("*, order_items(*)")
        .eq("id", id)
        .single();

    if (error) return showError(error);

    const items = data.order_items || [];

    $("modalTitle").textContent = `Buyurtma #${data.id}`;
    $("modalSubtitle").textContent = data.customer_name || "Noma'lum mijoz";

    $("modalFields").innerHTML = `
        <div class="notice">
            Telefon: ${safe(data.phone || "Kiritilmagan")}<br>
            Holat: ${safe(data.status)}<br>
            Sana: ${localDate(data.created_at)}
        </div>
        ${items.map(item => `
            <div class="form-field">
                ${safe(item.food_name)} × ${item.quantity}
                <strong>${money(item.price * item.quantity)}</strong>
            </div>
        `).join("")}
        <h3>Jami: ${money(data.total)}</h3>
    `;

    $("modalSubmit").classList.add("hidden");
    openModal();
}


// =====================================================
// 9. NEW ORDER
// =====================================================

function newOrder() {
    const availableFoods = cache.foods.filter(food => food.is_available);

    if (!availableFoods.length) {
        return toast("Menyuda faol taomlar yo‘q!", true);
    }

    const options = availableFoods.map(food => `
        <option value="${food.id}">
            ${safe(food.name)} — ${money(food.price)}
        </option>
    `).join("");

    $("modalTitle").textContent = "Yangi buyurtma";
    $("modalSubtitle").textContent = "Mijoz va taomlarni kiriting.";

    $("modalFields").innerHTML = `
        <div class="form-field">
            <label>Mijoz ismi (ixtiyoriy)</label>
            <input id="fCustomer" placeholder="Noma'lum mijoz">
        </div>
        <div class="form-field">
            <label>Telefon (ixtiyoriy)</label>
            <input id="fPhone" placeholder="+998...">
        </div>
        <div class="form-field">
            <label>Buyurtma turi</label>
            <select id="fOrderType">
                <option value="Stolda">Stolda</option>
                <option value="Olib ketish">Olib ketish</option>
                <option value="Yetkazib berish">Yetkazib berish</option>
            </select>
        </div>
        <div class="form-field" id="tableField">
            <label>Stol</label>
            <select id="fTable">
                <option value="">Stol tanlang</option>
                ${cache.tables.filter(t => t.status === "Bo‘sh").map(t =>
                    `<option value="${t.id}">Stol ${t.table_number}</option>`
                ).join("")}
            </select>
        </div>
        <div class="form-field">
            <label>Taomlar</label>
            <div id="orderFoodRows">
                ${availableFoods.map(food => `
                    <div class="food-selection-item">
                        <span>${safe(food.name)}</span>
                        <strong>${money(food.price)}</strong>
                        <input type="number" min="0" max="99" value="0"
                            class="order-qty" data-food="${food.id}">
                    </div>
                `).join("")}
            </div>
        </div>
        <div class="form-field">
            <label>Izoh</label>
            <textarea id="fNote" placeholder="Qo‘shimcha izoh"></textarea>
        </div>
        <div class="form-total">
            <strong>Umumiy summa:</strong>
            <strong id="fTotal">0 so'm</strong>
        </div>
    `;

    $("modalSubmit").classList.remove("hidden");
    $("modalSubmit").textContent = "Buyurtmani saqlash";

    modalConfig = saveOrder;

    document.querySelectorAll(".order-qty").forEach(input =>
        input.addEventListener("input", calculateNewOrder)
    );

    $("fOrderType").addEventListener("change", () => {
        $("tableField").style.display =
            $("fOrderType").value === "Stolda" ? "block" : "none";
    });

    openModal();
}

function calculateNewOrder() {
    const total = [...document.querySelectorAll(".order-qty")]
        .reduce((sum, input) => {
            const food = cache.foods.find(f =>
                f.id === Number(input.dataset.food)
            );

            return sum + (food?.price || 0) *
                Math.max(0, Number(input.value) || 0);
        }, 0);

    $("fTotal").textContent = money(total);
}

async function saveOrder() {
    const items = [...document.querySelectorAll(".order-qty")]
        .map(input => {
            const food = cache.foods.find(f =>
                f.id === Number(input.dataset.food)
            );

            return {
                food,
                quantity: Math.max(0, Math.min(99, Number(input.value) || 0))
            };
        })
        .filter(item => item.food && item.quantity > 0);

    if (!items.length) throw new Error("Kamida bitta taom tanlang!");

    const type = $("fOrderType").value;
    const tableId = $("fTable").value || null;

    if (type === "Stolda" && !tableId) {
        throw new Error("Bo‘sh stolni tanlang!");
    }

    const total = items.reduce((sum, item) =>
        sum + item.food.price * item.quantity, 0
    );

    const { data: order, error } = await db
        .from("orders")
        .insert({
            customer_name: $("fCustomer").value.trim() || "Noma'lum mijoz",
            phone: $("fPhone").value.trim() || null,
            order_type: type,
            table_id: type === "Stolda" ? tableId : null,
            total,
            total_items: items.reduce((sum, item) => sum + item.quantity, 0),
            note: $("fNote").value.trim(),
            status: "Yangi",
            created_by: currentUser.id
        })
        .select()
        .single();

    if (error) throw error;

    const rows = items.map(item => ({
        order_id: order.id,
        food_id: item.food.id,
        food_name: item.food.name,
        quantity: item.quantity,
        price: item.food.price
    }));

    const { error: itemError } = await db
        .from("order_items")
        .insert(rows);

    if (itemError) {
        await db.from("orders").delete().eq("id", order.id);
        throw itemError;
    }

    await loadAllData();
    closeModal();
    toast("Buyurtma saqlandi!");
}


// =====================================================
// 10. KITCHEN
// =====================================================

function renderKitchen() {
    const active = cache.orders.filter(order =>
        ["Yangi", "Tayyorlanmoqda", "Tayyor"].includes(order.status)
    );

    $("kitchenGrid").innerHTML = active.map(order => `
        <div class="kitchen-card">
            <h3>Buyurtma #${order.id}</h3>
            <p>${safe(order.customer_name || "Noma'lum mijoz")}</p>
            <p>${safe(order.order_type)}</p>
            <p>${localDate(order.created_at)}</p>
            ${badge(order.status)}
            <div class="kitchen-food">${Number(order.total_items)} ta mahsulot</div>
            <strong>${money(order.total)}</strong>
            ${order.status === "Yangi" ? `
                <button class="primary-button"
                    onclick="changeOrderStatus(${order.id},'Tayyorlanmoqda')">
                    <i class="fa-solid fa-fire"></i> Tayyorlash
                </button>` : ""}
            ${order.status === "Tayyorlanmoqda" ? `
                <button class="primary-button"
                    onclick="changeOrderStatus(${order.id},'Tayyor')">
                    <i class="fa-solid fa-check"></i> Tayyor bo‘ldi
                </button>` : ""}
            ${order.status === "Tayyor" ? `
                <button class="primary-button"
                    onclick="changeOrderStatus(${order.id},'Yetkazildi')">
                    <i class="fa-solid fa-bell"></i> Topshirildi
                </button>` : ""}
        </div>
    `).join("") || empty("Faol buyurtmalar yo‘q.");
}


// =====================================================
// 11. MENU
// =====================================================

function renderFoods() {
    const search = $("foodSearch").value.toLowerCase();
    const category = $("foodCategoryFilter").value;

    const foods = cache.foods.filter(food =>
        food.name.toLowerCase().includes(search) &&
        (category === "all" || food.category === category)
    );

    $("foodGrid").innerHTML = foods.map(food => `
        <div class="food-card">
            <img src="${safe(food.image || "")}"
                alt="${safe(food.name)}"
                onerror="this.style.display='none'">
            <div class="food-info">
                <h3>${safe(food.name)}</h3>
                <p>${safe(food.category)} · ${food.is_available ? "Faol" : "Yopiq"}</p>
                <div class="food-price">${money(food.price)}</div>
                <button class="action-button"
                    onclick="editFood(${food.id})" title="Tahrirlash">
                    <i class="fa-solid fa-pen"></i>
                </button>
                <button class="action-button danger"
                    onclick="removeFood(${food.id})" title="O‘chirish">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        </div>
    `).join("") || empty("Taomlar topilmadi.");
}

$("foodSearch").addEventListener("input", renderFoods);
$("foodCategoryFilter").addEventListener("change", renderFoods);

function foodForm(food = null) {
    $("modalTitle").textContent = food ? "Taomni tahrirlash" : "Yangi taom";
    $("modalSubtitle").textContent = "Menyu ma'lumotlarini kiriting.";

    $("modalFields").innerHTML = `
        <div class="form-field">
            <label>Taom nomi</label>
            <input id="fName" required value="${safe(food?.name || "")}">
        </div>
        <div class="form-field">
            <label>Kategoriya</label>
            <select id="fCategory">
                ${["Milliy taomlar","Sho‘rvalar","Salatlar","Ichimliklar","Fast food"]
                    .map(c => `<option ${food?.category === c ? "selected" : ""}>${c}</option>`)
                    .join("")}
            </select>
        </div>
        <div class="form-field">
            <label>Narx</label>
            <input id="fPrice" type="number" min="1" required value="${food?.price || ""}">
        </div>
        <div class="form-field">
            <label>Rasm URL</label>
            <input id="fImage" type="url" value="${safe(food?.image || "")}">
        </div>
        <div class="form-field">
            <label>Retsept: ombor mahsulotlari</label>
            <p class="muted-note">Har bir buyurtma uchun sarflanadigan masalliq miqdorini kiriting.</p>
            ${cache.stock.map(stock => {
                const existing = (food?.recipe || []).find(r =>
                    Number(r.inventory_id) === stock.id
                );
                return `
                    <div class="food-selection-item">
                        <span>${safe(stock.name)} (${safe(stock.unit)})</span>
                        <input class="recipe-qty" type="number" min="0" step="0.001"
                            data-stock="${stock.id}" value="${existing?.quantity || 0}">
                    </div>
                `;
            }).join("")}
        </div>
        <label class="check-row">
            <input id="fAvailable" type="checkbox" ${food?.is_available !== false ? "checked" : ""}>
            Menyuda faol
        </label>
    `;

    $("modalSubmit").classList.remove("hidden");
    $("modalSubmit").textContent = "Saqlash";

    modalConfig = async () => {
        const name = $("fName").value.trim();
        const price = Number($("fPrice").value);

        if (!name || price <= 0) {
            throw new Error("Taom nomi va narxini to‘g‘ri kiriting!");
        }

        const recipe = [...document.querySelectorAll(".recipe-qty")]
            .map(input => ({
                inventory_id: Number(input.dataset.stock),
                quantity: Number(input.value) || 0
            }))
            .filter(item => item.quantity > 0);

        const values = {
            name,
            category: $("fCategory").value,
            price,
            image: $("fImage").value.trim() || null,
            is_available: $("fAvailable").checked,
            recipe
        };

        if (food) {
            await updateRow("menu_items", food.id, values);
        } else {
            await insertRow("menu_items", values);
        }

        await loadAllData();
        closeModal();
        toast("Menyu saqlandi!");
    };

    openModal();
}

function editFood(id) {
    const food = cache.foods.find(item => item.id === id);
    if (food) foodForm(food);
}

async function removeFood(id) {
    if (!requireManager()) return;
    if (!confirm("Taomni o‘chirmoqchimisiz?")) return;

    try {
        await deleteRow("menu_items", id);
        await loadAllData();
        toast("Taom o‘chirildi!");
    } catch (error) {
        showError(error);
    }
}


// =====================================================
// 12. TABLE MANAGEMENT
// =====================================================

function renderTables() {
    $("tablesGrid").innerHTML = cache.tables.map(table => `
        <div class="restaurant-table ${table.status === "Band" ? "busy" : "free"}">
            <h3>Stol ${table.table_number}</h3>
            <span class="status ${table.status === "Band" ? "status-busy" : "status-free"}">
                ${safe(table.status)}
            </span>
            <p>${table.capacity} kishilik</p>
            ${canManage() ? `
                <button class="action-button danger"
                    onclick="removeTable(${table.id})">
                    <i class="fa-solid fa-trash"></i>
                </button>
            ` : ""}
        </div>
    `).join("") || empty("Stollar mavjud emas.");
}

async function addTable() {
    $("modalTitle").textContent = "Yangi stol";
    $("modalSubtitle").textContent = "Stol raqami va sig‘imini kiriting.";

    $("modalFields").innerHTML = `
        <div class="form-field">
            <label>Stol raqami</label>
            <input type="number" id="fTableNumber" min="1" required>
        </div>
        <div class="form-field">
            <label>Sig‘imi (kishi)</label>
            <input type="number" id="fCapacity" min="1" value="4" required>
        </div>
    `;

    modalConfig = async () => {
        await insertRow("restaurant_tables", {
            table_number: Number($("fTableNumber").value),
            capacity: Number($("fCapacity").value),
            status: "Bo‘sh"
        });

        await loadAllData();
        closeModal();
        toast("Stol qo‘shildi!");
    };

    openModal();
}

async function removeTable(id) {
    if (!requireManager()) return;
    if (!confirm("Stolni o‘chirmoqchimisiz?")) return;

    try {
        await deleteRow("restaurant_tables", id);
        await loadAllData();
        toast("Stol o‘chirildi!");
    } catch (error) {
        showError(error);
    }
}


// =====================================================
// 13. WAREHOUSE / INVENTORY
// =====================================================

function renderStock() {
    $("stockCount").textContent = cache.stock.length;

    const low = cache.stock.filter(item =>
        Number(item.quantity) <= Number(item.min_quantity)
    );

    $("lowStockCount").textContent = low.length;

    $("stockTable").innerHTML = cache.stock.map(item => {
        const isLow = Number(item.quantity) <= Number(item.min_quantity);

        return `
            <tr>
                <td>${safe(item.name)}</td>
                <td>${safe(item.category || "—")}</td>
                <td>${item.quantity} ${safe(item.unit)}</td>
                <td>${item.min_quantity} ${safe(item.unit)}</td>
                <td>${isLow
                    ? '<span class="status status-bekor">Kam qolgan</span>'
                    : '<span class="status status-tayyor">Yetarli</span>'}</td>
                <td>
                    <button class="action-button"
                        onclick="stockMovement(${item.id},'in')">
                        <i class="fa-solid fa-plus"></i>
                    </button>
                    <button class="action-button"
                        onclick="stockMovement(${item.id},'out')">
                        <i class="fa-solid fa-minus"></i>
                    </button>
                    <button class="action-button"
                        onclick="editStock(${item.id})">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button class="action-button danger"
                        onclick="removeStock(${item.id})">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join("") || `<tr><td colspan="6">Ombor bo‘sh.</td></tr>`;
}

function stockForm(item = null) {
    $("modalTitle").textContent = item ? "Mahsulotni tahrirlash" : "Omborga mahsulot qo‘shish";
    $("modalSubtitle").textContent = "Mahsulot ma'lumotlari.";

    $("modalFields").innerHTML = `
        <div class="form-field">
            <label>Mahsulot nomi</label>
            <input id="fStockName" required value="${safe(item?.name || "")}">
        </div>
        <div class="form-field">
            <label>Kategoriya</label>
            <input id="fStockCategory" value="${safe(item?.category || "")}">
        </div>
        <div class="form-field">
            <label>O‘lchov birligi</label>
            <select id="fStockUnit">
                ${["kg","g","litr","ml","dona","quti","pachka"].map(u =>
                    `<option ${item?.unit === u ? "selected" : ""}>${u}</option>`
                ).join("")}
            </select>
        </div>
        <div class="form-field">
            <label>Joriy qoldiq</label>
            <input id="fStockQuantity" type="number" min="0" step="0.001"
                value="${item?.quantity ?? 0}">
        </div>
        <div class="form-field">
            <label>Minimal qoldiq</label>
            <input id="fStockMin" type="number" min="0" step="0.001"
                value="${item?.min_quantity ?? 1}">
        </div>
        <div class="form-field">
            <label>Birlik tannarxi (so‘m)</label>
            <input id="fStockCost" type="number" min="0"
                value="${item?.unit_cost ?? 0}">
        </div>
    `;

    modalConfig = async () => {
        const values = {
            name: $("fStockName").value.trim(),
            category: $("fStockCategory").value.trim(),
            unit: $("fStockUnit").value,
            quantity: Number($("fStockQuantity").value),
            min_quantity: Number($("fStockMin").value),
            unit_cost: Number($("fStockCost").value)
        };

        if (!values.name || values.quantity < 0 || values.min_quantity < 0) {
            throw new Error("Mahsulot ma'lumotlarini tekshiring!");
        }

        if (item) {
            await updateRow("inventory", item.id, values);
        } else {
            await insertRow("inventory", values);
        }

        await loadAllData();
        closeModal();
        toast("Ombor ma'lumotlari saqlandi!");
    };

    openModal();
}

function editStock(id) {
    const item = cache.stock.find(s => s.id === id);
    if (item) stockForm(item);
}

async function removeStock(id) {
    if (!requireManager()) return;
    if (!confirm("Mahsulotni o‘chirmoqchimisiz?")) return;

    try {
        await deleteRow("inventory", id);
        await loadAllData();
        toast("Mahsulot o‘chirildi!");
    } catch (error) {
        showError(error);
    }
}

async function stockMovement(id, direction) {
    const item = cache.stock.find(s => s.id === id);
    if (!item) return;

    $("modalTitle").textContent =
        direction === "in" ? "Mahsulot kirimi" : "Mahsulot chiqimi";

    $("modalSubtitle").textContent = item.name;

    $("modalFields").innerHTML = `
        <div class="form-field">
            <label>Miqdor (${safe(item.unit)})</label>
            <input type="number" id="fMovementQty" min="0.001" step="0.001" required>
        </div>
        <div class="form-field">
            <label>Izoh</label>
            <input id="fMovementNote" placeholder="Sabab">
        </div>
    `;

    modalConfig = async () => {
        const quantity = Number($("fMovementQty").value);

        if (!quantity || quantity <= 0) {
            throw new Error("Miqdorni to‘g‘ri kiriting!");
        }

        const newQuantity = direction === "in"
            ? Number(item.quantity) + quantity
            : Number(item.quantity) - quantity;

        if (newQuantity < 0) {
            throw new Error("Omborda yetarli mahsulot yo‘q!");
        }

        const { error } = await db.rpc("adjust_inventory", {
            p_inventory_id: id,
            p_quantity: quantity,
            p_direction: direction,
            p_note: $("fMovementNote").value.trim() || null
        });

        if (error) throw error;

        await loadAllData();
        closeModal();
        toast("Ombor harakati saqlandi!");
    };

    openModal();
}


// =====================================================
// 14. EMPLOYEES
// =====================================================

function renderEmployees() {
    $("employeesTable").innerHTML = cache.employees.map(employee => `
        <tr>
            <td>${safe(employee.full_name)}</td>
            <td>${safe(employee.phone || "—")}</td>
            <td>${safe(employee.position)}</td>
            <td>${money(employee.salary)}</td>
            <td>${safe(employee.status)}</td>
            <td>
                <button class="action-button"
                    onclick="editEmployee(${employee.id})">
                    <i class="fa-solid fa-pen"></i>
                </button>
                <button class="action-button danger"
                    onclick="removeEmployee(${employee.id})">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        </tr>
    `).join("") || `<tr><td colspan="6">Xodimlar yo‘q.</td></tr>`;
}

function employeeForm(employee = null) {
    $("modalTitle").textContent = employee ? "Xodimni tahrirlash" : "Yangi xodim";

    $("modalFields").innerHTML = `
        <div class="form-field">
            <label>To‘liq ism</label>
            <input id="fEmployeeName" required value="${safe(employee?.full_name || "")}">
        </div>
        <div class="form-field">
            <label>Telefon</label>
            <input id="fEmployeePhone" value="${safe(employee?.phone || "")}">
        </div>
        <div class="form-field">
            <label>Lavozim</label>
            <select id="fPosition">
                ${["Oshpaz","Kassir","Ofitsiant","Menejer","Tozalovchi","Boshqa"].map(p =>
                    `<option ${employee?.position === p ? "selected" : ""}>${p}</option>`
                ).join("")}
            </select>
        </div>
        <div class="form-field">
            <label>Oylik maosh</label>
            <input id="fSalary" type="number" min="0" value="${employee?.salary || 0}">
        </div>
        <div class="form-field">
            <label>Holat</label>
            <select id="fEmployeeStatus">
                <option ${employee?.status === "Faol" ? "selected" : ""}>Faol</option>
                <option ${employee?.status === "Nofaol" ? "selected" : ""}>Nofaol</option>
            </select>
        </div>
    `;

    modalConfig = async () => {
        const values = {
            full_name: $("fEmployeeName").value.trim(),
            phone: $("fEmployeePhone").value.trim() || null,
            position: $("fPosition").value,
            salary: Number($("fSalary").value) || 0,
            status: $("fEmployeeStatus").value
        };

        if (!values.full_name) throw new Error("Xodim ismini kiriting!");

        if (employee) {
            await updateRow("employees", employee.id, values);
        } else {
            await insertRow("employees", values);
        }

        await loadAllData();
        closeModal();
        toast("Xodim ma'lumotlari saqlandi!");
    };

    openModal();
}

function editEmployee(id) {
    if (!requireManager()) return;
    const employee = cache.employees.find(e => e.id === id);
    if (employee) employeeForm(employee);
}

async function removeEmployee(id) {
    if (!requireManager()) return;
    if (!confirm("Xodimni o‘chirmoqchimisiz?")) return;

    try {
        await deleteRow("employees", id);
        await loadAllData();
        toast("Xodim o‘chirildi!");
    } catch (error) {
        showError(error);
    }
}


// =====================================================
// 15. FINANCE
// =====================================================

function renderFinance() {
    const income = cache.transactions
        .filter(t => t.type === "Kirim")
        .reduce((sum, t) => sum + Number(t.amount), 0);

    const expense = cache.transactions
        .filter(t => t.type === "Chiqim")
        .reduce((sum, t) => sum + Number(t.amount), 0);

    $("financeIncome").textContent = money(income);
    $("financeExpense").textContent = money(expense);
    $("financeBalance").textContent = money(income - expense);
    $("financeCount").textContent = cache.transactions.length;

    $("financeTable").innerHTML = [...cache.transactions].reverse()
        .map(t => `
            <tr>
                <td>${localDate(t.created_at)}</td>
                <td>${safe(t.type)}</td>
                <td>${safe(t.description || "—")}</td>
                <td>${money(t.amount)}</td>
                <td>
                    <button class="action-button danger"
                        onclick="removeTransaction(${t.id})">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </td>
            </tr>
        `).join("") || `<tr><td colspan="5">Operatsiyalar mavjud emas.</td></tr>`;
}

function transactionForm() {
    $("modalTitle").textContent = "Yangi moliyaviy operatsiya";

    $("modalFields").innerHTML = `
        <div class="form-field">
            <label>Operatsiya turi</label>
            <select id="fTransactionType">
                <option>Kirim</option>
                <option>Chiqim</option>
            </select>
        </div>
        <div class="form-field">
            <label>Summa</label>
            <input id="fTransactionAmount" type="number" min="1" required>
        </div>
        <div class="form-field">
            <label>Kategoriya</label>
            <input id="fTransactionCategory" placeholder="Masalan: Ijara, mahsulot">
        </div>
        <div class="form-field">
            <label>Izoh</label>
            <textarea id="fTransactionDescription"></textarea>
        </div>
    `;

    modalConfig = async () => {
        const amount = Number($("fTransactionAmount").value);

        if (amount <= 0) throw new Error("Summani to‘g‘ri kiriting!");

        await insertRow("transactions", {
            type: $("fTransactionType").value,
            amount,
            category: $("fTransactionCategory").value.trim() || null,
            description: $("fTransactionDescription").value.trim(),
            created_by: currentUser.id
        });

        await loadAllData();
        closeModal();
        toast("Operatsiya saqlandi!");
    };

    openModal();
}

async function removeTransaction(id) {
    if (!requireManager()) return;
    if (!confirm("Operatsiyani o‘chirmoqchimisiz?")) return;

    try {
        await deleteRow("transactions", id);
        await loadAllData();
        toast("Operatsiya o‘chirildi!");
    } catch (error) {
        showError(error);
    }
}


// =====================================================
// 16. REPORTS
// =====================================================

function runReport() {
    const from = $("reportFrom").value || "2000-01-01";
    const to = $("reportTo").value || "2999-12-31";

    const orders = cache.orders.filter(order => {
        const date = String(order.created_at).slice(0, 10);
        return date >= from &&
            date <= to &&
            order.status === "Yetkazildi";
    });

    const transactions = cache.transactions.filter(t => {
        const date = String(t.created_at).slice(0, 10);
        return date >= from && date <= to && t.type === "Chiqim";
    });

    const revenue = orders.reduce((sum, order) =>
        sum + Number(order.total), 0);

    const expenses = transactions.reduce((sum, t) =>
        sum + Number(t.amount), 0);

    $("reportOrders").textContent = orders.length;
    $("reportRevenue").textContent = money(revenue);
    $("reportAverage").textContent =
        money(orders.length ? revenue / orders.length : 0);
    $("reportExpenses").textContent = money(expenses);

    const grouped = {};

    orders.forEach(order => {
        const date = String(order.created_at).slice(0, 10);

        if (!grouped[date]) {
            grouped[date] = { count: 0, total: 0 };
        }

        grouped[date].count++;
        grouped[date].total += Number(order.total);
    });

    $("reportTable").innerHTML = Object.entries(grouped)
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([date, data]) => `
            <tr>
                <td>${date}</td>
                <td>${data.count}</td>
                <td>${money(data.total)}</td>
            </tr>
        `).join("") || `<tr><td colspan="3">Hisobot ma'lumoti yo‘q.</td></tr>`;
}

$("runReport").addEventListener("click", runReport);

function exportReport() {
    const rows = [
        ["Sana", "Buyurtmalar", "Savdo"]
    ];

    const grouped = {};

    cache.orders.filter(o => o.status === "Yetkazildi")
        .forEach(order => {
            const date = String(order.created_at).slice(0, 10);
            if (!grouped[date]) grouped[date] = { count: 0, total: 0 };
            grouped[date].count++;
            grouped[date].total += Number(order.total);
        });

    Object.entries(grouped).forEach(([date, data]) => {
        rows.push([date, data.count, data.total]);
    });

    const csv = "\uFEFF" + rows.map(row =>
        row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(";")
    ).join("\n");

    const url = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8;" })
    );

    const link = document.createElement("a");
    link.href = url;
    link.download = "restaurant-report.csv";
    link.click();

    URL.revokeObjectURL(url);
}

$("exportReport").addEventListener("click", exportReport);


// =====================================================
// 17. ADMIN PANEL
// =====================================================

async function loadProfiles() {
    if (!isAdmin()) return;

    try {
        const { data, error } = await db
            .from("profiles")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) throw error;

        cache.profiles = data || [];

        $("usersTable").innerHTML = cache.profiles.map(profile => `
            <tr>
                <td>${safe(profile.full_name || "—")}</td>
                <td>${safe(profile.email || "—")}</td>
                <td>
                    <select class="action-select"
                        id="role-${profile.id}"
                        ${profile.id === currentUser.id ? "disabled" : ""}>
                        ${["admin","manager","cashier","chef","waiter"]
                            .map(role => `
                                <option value="${role}"
                                    ${profile.role === role ? "selected" : ""}>
                                    ${role}
                                </option>
                            `).join("")}
                    </select>
                </td>
                <td>
                    ${profile.id !== currentUser.id ? `
                        <button class="action-button"
                            onclick="changeUserRole('${profile.id}')">
                            <i class="fa-solid fa-floppy-disk"></i>
                        </button>
                    ` : "Joriy foydalanuvchi"}
                </td>
            </tr>
        `).join("");

    } catch (error) {
        showError(error);
    }
}

async function changeUserRole(id) {
    if (!isAdmin()) return;

    const role = $(`role-${id}`).value;

    if (!confirm(`Foydalanuvchi rolini ${role} ga o‘zgartirasizmi?`)) {
        return;
    }

    try {
        const { error } = await db
            .from("profiles")
            .update({ role })
            .eq("id", id);

        if (error) throw error;

        await loadProfiles();
        toast("Foydalanuvchi roli yangilandi!");
    } catch (error) {
        showError(error);
    }
}

$("refreshUsers").addEventListener("click", loadProfiles);


// =====================================================
// 18. SETTINGS
// =====================================================

async function loadSettings() {
    try {
        const { data, error } = await db
            .from("restaurant_settings")
            .select("*")
            .eq("id", 1)
            .maybeSingle();

        if (error) throw error;

        $("settingName").value = data?.restaurant_name || "RESTAURANT PRO";
        $("settingPhone").value = data?.phone || "";
        $("settingAddress").value = data?.address || "";
        $("settingCurrency").value = data?.currency || "so'm";

    } catch (error) {
        showError(error);
    }
}

$("settingsForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!requireManager()) return;

    try {
        const values = {
            id: 1,
            restaurant_name: $("settingName").value.trim(),
            phone: $("settingPhone").value.trim(),
            address: $("settingAddress").value.trim(),
            currency: $("settingCurrency").value,
            updated_at: new Date().toISOString()
        };

        const { error } = await db
            .from("restaurant_settings")
            .upsert(values);

        if (error) throw error;

        toast("Sozlamalar saqlandi!");
    } catch (error) {
        showError(error);
    }
});


// =====================================================
// 19. MODAL MANAGEMENT
// =====================================================

function openModal() {
    $("mainModal").classList.add("show");
}

function closeModal() {
    $("mainModal").classList.remove("show");
    $("modalFields").innerHTML = "";
    $("modalSubmit").classList.remove("hidden");
    $("modalSubmit").textContent = "Saqlash";
    modalConfig = null;
}

$("closeModal").addEventListener("click", closeModal);

$("mainModal").addEventListener("click", event => {
    if (event.target === $("mainModal")) closeModal();
});

$("modalForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!modalConfig) return;

    $("modalSubmit").disabled = true;

    try {
        await modalConfig();
    } catch (error) {
        showError(error);
    } finally {
        $("modalSubmit").disabled = false;
    }
});


// =====================================================
// 20. ACTION BUTTONS
// =====================================================

document.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    switch (button.dataset.action) {
        case "new-order":
            newOrder();
            break;

        case "new-food":
            if (requireManager()) foodForm();
            break;

        case "new-table":
            if (requireManager()) addTable();
            break;

        case "new-stock":
            if (requireManager()) stockForm();
            break;

        case "new-employee":
            if (requireManager()) employeeForm();
            break;

        case "new-transaction":
            transactionForm();
            break;
    }
});


// =====================================================
// 21. RENDER ALL
// =====================================================

function renderAll() {
    renderDashboard();
    renderOrders();
    renderKitchen();
    renderFoods();
    renderTables();
    renderStock();
    renderEmployees();
    renderFinance();
    updateDate();
}

function updateDate() {
    $("currentDate").textContent =
        new Date().toLocaleDateString("uz-UZ", {
            day: "numeric",
            month: "long",
            year: "numeric"
        });
}


// =====================================================
// 22. INITIALIZATION
// =====================================================

async function init() {
    if (
        sessionStorage.getItem("restaurantProAdmin") === "true"
    ) {
        currentUser = {
            id: "local-admin",
            email: "sanjarbek"
        };

        currentProfile = {
            full_name: "Sanjarbek",
            role: "admin"
        };

        await openApplication();
    }
}

init();