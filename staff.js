const loginPanel = document.querySelector("#login-panel");
const loginForm = document.querySelector("#login-form");
const loginButton = document.querySelector("#login-button");
const loginNotice = document.querySelector("#login-notice");
const dashboard = document.querySelector("#dashboard");
const dashboardNotice = document.querySelector("#dashboard-notice");
const ordersList = document.querySelector("#orders-list");
const searchInput = document.querySelector("#order-search");
const statusFilter = document.querySelector("#status-filter");
const refreshButton = document.querySelector("#refresh-orders");
const notificationButton = document.querySelector("#enable-notifications");
const signoutButton = document.querySelector("#signout-button");
const menuItemsForm = document.querySelector("#menu-items-form");
const menuSubmitButton = document.querySelector("#menu-submit");
const menuFormNotice = document.querySelector("#menu-form-notice");
const menuListNotice = document.querySelector("#menu-list-notice");
const managedMenuList = document.querySelector("#managed-menu-list");
const refreshMenuItemsButton = document.querySelector("#refresh-menu-items");
const loginView = document.querySelector("#login-view");
const forgotPasswordView = document.querySelector("#forgot-password-view");
const recoveryView = document.querySelector("#recovery-view");
const forgotPasswordButton = document.querySelector("#forgot-password-button");
const backToLoginButton = document.querySelector("#back-to-login-button");
const forgotPasswordForm = document.querySelector("#forgot-password-form");
const forgotPasswordSubmit = document.querySelector("#forgot-password-submit");
const forgotPasswordNotice = document.querySelector("#forgot-password-notice");
const recoveryForm = document.querySelector("#recovery-form");
const recoverySubmit = document.querySelector("#recovery-submit");
const recoveryNotice = document.querySelector("#recovery-notice");
const config = window.AVESH_SUPABASE_CONFIG;
const photoBucket = "menu-photos";
const restaurantLocation = { latitude: 41.3651378, longitude: 60.6049612 };
const deliveryRatePerKm = 5000;

const hasSupabaseConfig =
  typeof config?.url === "string" &&
  config.url.startsWith("https://") &&
  typeof config.anonKey === "string" &&
  config.anonKey.length > 0;

const supabaseClient =
  hasSupabaseConfig && window.supabase?.createClient
    ? window.supabase.createClient(config.url, config.anonKey)
    : null;

const orderStatuses = [
  { value: "new", label: "Yangi" },
  { value: "accepted", label: "Qabul qilindi" },
  { value: "preparing", label: "Tayyorlanmoqda" },
  { value: "delivered", label: "Yetkazildi" },
  { value: "cancelled", label: "Bekor qilindi" },
];

let orders = [];
let menuItems = [];
let recoveryMode = false;
let knownOrderIds = new Set();
let orderFeedInitialized = false;
let orderPollInterval = null;
let orderPollInProgress = false;
let orderPollingError = false;

function showNotice(element, message, isError) {
  element.textContent = message;
  element.classList.toggle("is-error", Boolean(isError));
}

function formatPrice(value) {
  return `${new Intl.NumberFormat("uz-UZ", {
    maximumFractionDigits: 0,
  }).format(Number(value))} so‘m`;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("uz-UZ", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getDeliveryDetails(order) {
  const latitude = Number(order.customer_latitude);
  const longitude = Number(order.customer_longitude);
  const hasLocation =
    order.customer_latitude !== null &&
    order.customer_latitude !== undefined &&
    order.customer_longitude !== null &&
    order.customer_longitude !== undefined &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180;

  if (!hasLocation) {
    return { distance: 0, fee: 0 };
  }

  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(latitude - restaurantLocation.latitude);
  const longitudeDelta = toRadians(longitude - restaurantLocation.longitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(restaurantLocation.latitude)) *
      Math.cos(toRadians(latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  const distance = 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, haversine)));

  return { distance, fee: Math.round(distance * deliveryRatePerKm) };
}

function createTextElement(tagName, className, value) {
  const element = document.createElement(tagName);
  element.className = className;
  element.textContent = value;
  return element;
}

function createOrderCard(order, index) {
  const card = document.createElement("article");
  card.className = "order-card";

  const top = document.createElement("div");
  top.className = "order-top";
  const heading = document.createElement("div");
  heading.className = "order-heading";
  heading.append(
    createTextElement("span", "order-number", String(index + 1).padStart(2, "0")),
  );
  const nameBlock = document.createElement("div");
  nameBlock.append(
    createTextElement("h2", "", order.customer_name),
    createTextElement("span", "order-date", formatDate(order.created_at)),
  );
  heading.append(nameBlock);
  top.append(heading);

  const meta = document.createElement("div");
  meta.className = "order-meta";
  const phone = document.createElement("span");
  phone.append("Telefon: ", createTextElement("strong", "", order.customer_phone));
  const item = document.createElement("span");
  item.append(
    "Taom: ",
    createTextElement("strong", "", `${order.item_name} × ${order.quantity}`),
  );
  const delivery = document.createElement("span");
  const distance = Number(order.delivery_distance_km);
  delivery.append(
    "Yetkazish: ",
    createTextElement(
      "strong",
      "",
      distance > 0
        ? `${distance.toFixed(2)} km — ${formatPrice(order.delivery_fee)}`
        : "GPS belgilanmagan — manzil bo‘yicha",
    ),
  );
  const payment = document.createElement("span");
  payment.append(
    "To‘lov: ",
    createTextElement(
      "strong",
      "",
      order.payment_status === "test_only"
        ? "Karta — sinov, haqiqiy to‘lov emas"
        : "Naqd pul (yetkazilganda)",
    ),
  );
  meta.append(phone, item, delivery, payment);

  const address = document.createElement("p");
  address.className = "order-address";
  address.append("Manzil: ", createTextElement("strong", "", order.delivery_address));

  const latitude = Number(order.customer_latitude);
  const longitude = Number(order.customer_longitude);
  const hasLocation =
    order.customer_latitude !== null &&
    order.customer_latitude !== undefined &&
    order.customer_longitude !== null &&
    order.customer_longitude !== undefined &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180;
  const navigation = document.createElement("p");
  navigation.className = "order-navigation";
  if (hasLocation) {
    const navigationLink = document.createElement("a");
    navigationLink.className = "order-navigation-link";
    navigationLink.href = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
    navigationLink.target = "_blank";
    navigationLink.rel = "noopener noreferrer";
    navigationLink.textContent = "Google Maps’da yo‘lni ochish";
    navigation.append(navigationLink);
  }

  const bottom = document.createElement("div");
  bottom.className = "order-bottom";
  bottom.append(createTextElement("span", "order-total", formatPrice(order.total_price)));

  const statusLabel = document.createElement("label");
  statusLabel.className = "status-control";
  statusLabel.append("Holatini o‘zgartirish");
  const select = document.createElement("select");
  select.setAttribute("aria-label", `${order.customer_name} buyurtmasi holati`);
  select.dataset.orderId = order.id;

  for (const status of orderStatuses) {
    const option = new Option(status.label, status.value);
    option.selected = status.value === order.status;
    select.add(option);
  }

  statusLabel.append(select);
  bottom.append(statusLabel);
  if (order.status !== "cancelled") {
    const removeButton = document.createElement("button");
    removeButton.className = "remove-order-button";
    removeButton.type = "button";
    removeButton.textContent = "Olib tashlash";
    removeButton.setAttribute(
      "aria-label",
      `${order.customer_name} buyurtmasini faol ro‘yxatdan olib tashlash`,
    );
    removeButton.dataset.removeOrderId = order.id;
    bottom.append(removeButton);
  }
  card.append(top, meta, address);
  if (hasLocation) {
    card.append(navigation);
  }
  card.append(bottom);
  return card;
}

function renderOrders() {
  const query = searchInput.value.trim().toLocaleLowerCase();
  const selectedStatus = statusFilter.value;
  const filteredOrders = orders.filter((order) => {
    const matchesQuery =
      !query ||
      order.customer_name.toLocaleLowerCase().includes(query) ||
      order.customer_phone.toLocaleLowerCase().includes(query);
    const matchesStatus =
      selectedStatus === "all" ||
      (selectedStatus === "active"
        ? order.status !== "cancelled"
        : order.status === selectedStatus);
    return matchesQuery && matchesStatus;
  });

  if (filteredOrders.length === 0) {
    const emptyState = document.createElement("p");
    emptyState.className = "empty-state";
    emptyState.textContent =
      orders.length === 0
        ? "Hozircha buyurtmalar yo‘q."
        : selectedStatus === "active" && orders.every((order) => order.status === "cancelled")
          ? "Faol buyurtmalar yo‘q. Bekor qilinganlarni tegishli filtrdan ko‘ring."
        : "Tanlangan qidiruvga mos buyurtma topilmadi.";
    ordersList.replaceChildren(emptyState);
    return;
  }

  ordersList.replaceChildren(...filteredOrders.map(createOrderCard));
}

async function loadOrders({ silent = false } = {}) {
  if (!silent) {
    refreshButton.disabled = true;
    showNotice(dashboardNotice, "Buyurtmalar yuklanmoqda…", false);
  }

  try {
    let { data, error } = await supabaseClient
      .from("orders")
      .select(
        "id, customer_name, customer_phone, delivery_address, customer_latitude, customer_longitude, item_name, delivery_distance_km, delivery_fee, total_price, quantity, payment_method, payment_status, status, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      if (error.code === "42703" || error.code === "PGRST204") {
        const legacyResult = await supabaseClient
          .from("orders")
          .select(
            "id, customer_name, customer_phone, delivery_address, customer_latitude, customer_longitude, item_name, total_price, quantity, payment_method, payment_status, status, created_at",
          )
          .order("created_at", { ascending: false })
          .limit(100);

        if (legacyResult.error) {
          throw legacyResult.error;
        }

        data = legacyResult.data.map((order) => {
          const delivery = getDeliveryDetails(order);
          return {
            ...order,
            delivery_distance_km: delivery.distance,
            delivery_fee: delivery.fee,
            total_price: Number(order.total_price) + delivery.fee,
          };
        });

        orders = data;
        renderOrders();
        if (!silent) {
          showNotice(
            dashboardNotice,
            `${orders.length} ta buyurtma ko‘rsatilyapti. Yetkazish haqini bazada saqlash uchun supabase-setup.sql faylini ishga tushiring.`,
            false,
          );
        }
        return true;
      }
      if (error.code === "42501") {
        throw new Error(
          "Supabase’da taomni olib tashlash ruxsatlari sozlanmagan. supabase-setup.sql faylini SQL Editor’da qayta ishga tushiring.",
        );
      }
      throw error;
    }

    orders = data;
    renderOrders();
    if (!silent) {
      showNotice(
        dashboardNotice,
        orders.length > 0 ? `${orders.length} ta oxirgi buyurtma ko‘rsatilyapti.` : "",
        false,
      );
    }
    return true;
  } catch (error) {
    if (!silent || !orderPollingError) {
      showNotice(dashboardNotice, `Buyurtmalarni yuklab bo‘lmadi: ${error.message}`, true);
    }
    orderPollingError = true;
    return false;
  } finally {
    if (!silent) {
      refreshButton.disabled = false;
    }
  }
}

function announceNewOrder(order) {
  const message = `Yangi buyurtma: ${order.item_name} x ${order.quantity}`;
  showNotice(dashboardNotice, message, false);

  if ("Notification" in window && Notification.permission === "granted") {
    new Notification("Avesh Food - yangi buyurtma", { body: message });
  }
}

async function checkForNewOrders() {
  if (
    !supabaseClient ||
    dashboard.hidden ||
    document.visibilityState !== "visible" ||
    orderPollInProgress
  ) {
    return;
  }

  orderPollInProgress = true;
  try {
    if (!orderFeedInitialized) {
      const loaded = await loadOrders({ silent: true });
      if (loaded) {
        knownOrderIds = new Set(orders.map((order) => order.id));
        orderFeedInitialized = true;
      }
      return;
    }

    const { data: latestOrder, error } = await supabaseClient
      .from("orders")
      .select("id")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (orderPollingError) {
      orderPollingError = false;
      showNotice(dashboardNotice, "Buyurtmalar bilan aloqa tiklandi.", false);
    }

    if (latestOrder && !knownOrderIds.has(latestOrder.id)) {
      const loaded = await loadOrders({ silent: true });
      if (!loaded) {
        return;
      }

      const newOrders = orders.filter((order) => !knownOrderIds.has(order.id)).reverse();
      knownOrderIds = new Set(orders.map((order) => order.id));
      newOrders.forEach(announceNewOrder);
    }
  } catch (error) {
    if (!orderPollingError) {
      showNotice(dashboardNotice, `Yangi buyurtmalarni tekshirib bo‘lmadi: ${error.message}`, true);
    }
    orderPollingError = true;
  } finally {
    orderPollInProgress = false;
  }
}

function stopOrderPolling() {
  if (orderPollInterval !== null) {
    window.clearInterval(orderPollInterval);
    orderPollInterval = null;
  }
  orderFeedInitialized = false;
  knownOrderIds.clear();
}

function startOrderPolling() {
  if (orderPollInterval !== null) {
    window.clearInterval(orderPollInterval);
  }
  orderPollInterval = window.setInterval(checkForNewOrders, 1000);
}

function createManagedMenuItemCard(item) {
  const card = document.createElement("article");
  card.className = "managed-menu-item";
  card.dataset.menuItemId = item.id;

  const image = document.createElement("img");
  image.className = "managed-menu-image";
  image.src = supabaseClient.storage.from(photoBucket).getPublicUrl(item.image_path).data.publicUrl;
  image.alt = `${item.name} taomi rasmi`;
  image.loading = "lazy";
  image.decoding = "async";

  const info = document.createElement("div");
  info.className = "managed-menu-info";
  info.append(
    createTextElement("h4", "", item.name),
    createTextElement("p", "", formatPrice(item.price)),
    createTextElement("p", "managed-menu-category-label", item.category || "Boshqa taomlar"),
  );

  const controls = document.createElement("div");
  controls.className = "managed-menu-controls";
  const priceInput = document.createElement("input");
  priceInput.className = "managed-menu-price";
  priceInput.type = "number";
  priceInput.min = "0.01";
  priceInput.max = "9999999999.99";
  priceInput.step = "0.01";
  priceInput.value = String(Number(item.price));
  priceInput.dataset.menuPrice = item.id;
  priceInput.setAttribute("aria-label", `${item.name} yangi narxi`);

  const categoryInput = document.createElement("input");
  categoryInput.className = "managed-menu-category";
  categoryInput.type = "text";
  categoryInput.setAttribute("list", "menu-categories");
  categoryInput.minLength = 1;
  categoryInput.maxLength = 50;
  categoryInput.required = true;
  categoryInput.value = item.category || "Boshqa taomlar";
  categoryInput.dataset.menuCategory = item.id;
  categoryInput.setAttribute("aria-label", `${item.name} turkumi`);

  const saveButton = document.createElement("button");
  saveButton.className = "secondary-button";
  saveButton.type = "button";
  saveButton.dataset.menuAction = "save-price";
  saveButton.dataset.menuItemId = item.id;
  saveButton.textContent = "Saqlash";

  const removeButton = document.createElement("button");
  removeButton.className = "danger-button";
  removeButton.type = "button";
  removeButton.dataset.menuAction = "delete-item";
  removeButton.dataset.menuItemId = item.id;
  removeButton.textContent = "Butunlay o‘chirish";

  controls.append(categoryInput, priceInput, saveButton, removeButton);
  card.append(image, info, controls);
  return card;
}

function renderManagedMenuItems() {
  if (menuItems.length === 0) {
    const emptyState = document.createElement("p");
    emptyState.className = "empty-state";
    emptyState.textContent = "Mijozlarga ko‘rinadigan taomlar hozircha yo‘q.";
    managedMenuList.replaceChildren(emptyState);
    return;
  }

  managedMenuList.replaceChildren(...menuItems.map(createManagedMenuItemCard));
}

async function loadManagedMenuItems() {
  refreshMenuItemsButton.disabled = true;
  showNotice(menuListNotice, "Menyu yuklanmoqda…", false);

  try {
    let { data, error } = await supabaseClient
      .from("menu_items")
      .select("id, name, category, price, image_path")
      .eq("is_available", true)
      .order("created_at", { ascending: false });

    let categorySchemaMissing = false;
    if (error) {
      if (error.code !== "42703" && error.code !== "PGRST204") {
        throw error;
      }

      const legacyResult = await supabaseClient
        .from("menu_items")
        .select("id, name, price, image_path")
        .eq("is_available", true)
        .order("created_at", { ascending: false });

      if (legacyResult.error) {
        throw legacyResult.error;
      }

      data = legacyResult.data.map((item) => ({
        ...item,
        category: "Boshqa taomlar",
      }));
      categorySchemaMissing = true;
    }

    menuItems = data;
    renderManagedMenuItems();
    showNotice(
      menuListNotice,
      categorySchemaMissing
        ? "Turkumlarni saqlash uchun Supabase SQL Editor’da supabase-setup.sql faylini ishga tushiring."
        : "",
      false,
    );
  } catch (error) {
    showNotice(menuListNotice, `Menyudagi taomlarni yuklab bo‘lmadi: ${error.message}`, true);
  } finally {
    refreshMenuItemsButton.disabled = false;
  }
}

refreshMenuItemsButton.addEventListener("click", loadManagedMenuItems);

managedMenuList.addEventListener("click", async (event) => {
  const actionButton = event.target.closest("button[data-menu-action]");
  if (!actionButton) {
    return;
  }

  const item = menuItems.find((menuItem) => menuItem.id === actionButton.dataset.menuItemId);
  const card = actionButton.closest(".managed-menu-item");
  const priceInput = card?.querySelector("[data-menu-price]");
  const categoryInput = card?.querySelector("[data-menu-category]");
  if (!item || !card || !priceInput || !categoryInput) {
    return;
  }

  if (actionButton.dataset.menuAction === "delete-item") {
    if (
      !window.confirm(
        `${item.name} va unga bog‘liq barcha buyurtmalar tarixini bazadan butunlay o‘chirasizmi? Bu amalni qaytarib bo‘lmaydi.`,
      )
    ) {
      return;
    }

    card.querySelectorAll("button, input").forEach((control) => {
      control.disabled = true;
    });
    showNotice(menuListNotice, `${item.name} va buyurtmalari o‘chirilmoqda…`, false);

    try {
      const { count, error } = await supabaseClient
        .from("menu_items")
        .delete({ count: "exact" })
        .eq("id", item.id);

      if (error) {
        if (error.code === "42501") {
          throw new Error(
            `Supabase ruxsatni rad etdi: ${error.message} Yangilangan supabase-setup.sql faylini ishga tushiring.`,
          );
        }
        if (error.code === "23503") {
          throw new Error(
            "Buyurtmalar bilan bog‘liq eski tashqi kalit saqlanib qolgan. Yangilangan supabase-setup.sql faylini aynan shu Supabase loyihasida to‘liq ishga tushiring.",
          );
        }
        throw error;
      }

      if (count === 0) {
        throw new Error("Taom topilmadi yoki o‘chirishga ruxsat yo‘q.");
      }

      menuItems = menuItems.filter((menuItem) => menuItem.id !== item.id);
      renderManagedMenuItems();

      const { error: imageError } = await supabaseClient.storage
        .from(photoBucket)
        .remove([item.image_path]);

      if (imageError) {
        showNotice(
          menuListNotice,
          `${item.name} va buyurtmalari o‘chirildi, lekin rasmi storage’dan o‘chirilmadi: ${imageError.message}`,
          true,
        );
        return;
      }

      showNotice(menuListNotice, `${item.name} va unga bog‘liq buyurtmalar tarixi o‘chirildi.`, false);
    } catch (error) {
      card.querySelectorAll("button, input").forEach((control) => {
        control.disabled = false;
      });
      showNotice(menuListNotice, `Taomni o‘chirib bo‘lmadi: ${error.message}`, true);
    }
    return;
  }

  const price = Number(priceInput.value);
  const category = categoryInput.value.trim();
  if (!Number.isFinite(price) || price <= 0) {
    showNotice(menuListNotice, "Narxni tekshiring.", true);
    priceInput.focus();
    return;
  }
  if (category.length === 0 || category.length > 50) {
    showNotice(menuListNotice, "Turkum nomi 1–50 ta belgi bo‘lishi kerak.", true);
    categoryInput.focus();
    return;
  }

  card.querySelectorAll("button, input").forEach((control) => {
    control.disabled = true;
  });
  showNotice(menuListNotice, "Taom ma’lumotlari saqlanmoqda…", false);

  try {
    const { data, error } = await supabaseClient
      .from("menu_items")
      .update({ price, category })
      .eq("id", item.id)
      .select("id, price, category")
      .maybeSingle();

    if (error) {
      if (error.code === "42703" || error.code === "PGRST204") {
        throw new Error(
          "Turkumlarni admin panelida saqlash uchun Supabase SQL Editor’da yangilangan supabase-setup.sql faylini ishga tushiring.",
        );
      }
      if (error.code === "42501") {
        throw new Error(
          `Turkum va narxni o‘zgartirishga ruxsat yo‘q: ${error.message} Yangilangan supabase-setup.sql faylini ishga tushiring.`,
        );
      }
      throw error;
    }

    if (!data) {
      throw new Error("Narxni o‘zgartirishga ruxsat yo‘q yoki taom topilmadi.");
    }

    item.price = data.price;
    item.category = data.category;
    renderManagedMenuItems();
    showNotice(menuListNotice, `${item.name} ma’lumotlari yangilandi.`, false);
  } catch (error) {
    card.querySelectorAll("button, input").forEach((control) => {
      control.disabled = false;
    });
    showNotice(menuListNotice, `Narxni saqlab bo‘lmadi: ${error.message}`, true);
  }
});

function getDishFromForm(formData) {
  const name = String(formData.get("dish-name")).trim();
  const category = String(formData.get("dish-category")).trim();
  const description = String(formData.get("dish-description")).trim();
  const price = Number(formData.get("dish-price"));
  const photo = formData.get("dish-photo");
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

  if (name.length < 2 || name.length > 100) {
    throw new Error("Taom nomi 2–100 ta belgi bo‘lishi kerak.");
  }

  if (category.length === 0 || category.length > 50) {
    throw new Error("Turkum nomi 1–50 ta belgi bo‘lishi kerak.");
  }

  if (!Number.isFinite(price) || price <= 0) {
    throw new Error(`${name}: narxini tekshiring.`);
  }

  if (!(photo instanceof File) || photo.size === 0) {
    throw new Error(`${name}: taom rasmini tanlang.`);
  }

  if (!allowedTypes.includes(photo.type) || photo.size > 5 * 1024 * 1024) {
    throw new Error(`${name}: JPEG, PNG yoki WebP rasm tanlang (5 MB gacha).`);
  }

  if (description.length > 500) {
    throw new Error(`${name}: tavsif 500 ta belgidan oshmasin.`);
  }

  return { name, category, description, price, photo };
}

menuItemsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showNotice(menuFormNotice, "", false);

  if (!supabaseClient) {
    showNotice(menuFormNotice, "Supabase sozlamalari yuklanmadi. Sahifani yangilang.", true);
    return;
  }

  let dishes;
  try {
    const formData = new FormData(menuItemsForm);
    dishes = [getDishFromForm(formData)];
  } catch (error) {
    showNotice(menuFormNotice, error.message, true);
    return;
  }

  menuSubmitButton.disabled = true;
  showNotice(menuFormNotice, "Rasmlar yuklanmoqda…", false);
  const uploadedPaths = [];

  try {
    for (const dish of dishes) {
      const safeFileName = dish.photo.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const imagePath = `${crypto.randomUUID()}-${safeFileName}`;
      const { error } = await supabaseClient.storage
        .from(photoBucket)
        .upload(imagePath, dish.photo, { contentType: dish.photo.type, upsert: false });

      if (error) {
        throw new Error(`${dish.name} rasmini yuklab bo‘lmadi: ${error.message}`);
      }

      uploadedPaths.push(imagePath);
      dish.imagePath = imagePath;
    }

    const { error } = await supabaseClient.from("menu_items").insert(
      dishes.map((dish) => ({
        name: dish.name,
        category: dish.category,
        description: dish.description,
        price: dish.price,
        image_path: dish.imagePath,
        is_available: true,
      })),
    );

    if (error) {
      if (error.code === "42703" || error.code === "PGRST204") {
        throw new Error(
          "Turkumlarni saqlash uchun Supabase SQL Editor’da yangilangan supabase-setup.sql faylini ishga tushiring.",
        );
      }
      throw new Error(`Taomlarni menyuga qo‘shib bo‘lmadi: ${error.message}`);
    }

    menuItemsForm.reset();
    menuItemsForm.querySelectorAll('input:not([type="file"]), textarea').forEach((field) => {
      field.value = "";
    });
    await loadManagedMenuItems();
    showNotice(
      menuFormNotice,
      "Taom menyuga qo‘shildi. Mijozlar sahifasini yangilang.",
      false,
    );
  } catch (error) {
    let cleanupMessage = "";

    if (uploadedPaths.length > 0) {
      try {
        const { error: cleanupError } = await supabaseClient.storage
          .from(photoBucket)
          .remove(uploadedPaths);

        if (cleanupError) {
          cleanupMessage = ` Yuklangan rasmlarni tozalab bo‘lmadi: ${cleanupError.message}`;
        }
      } catch (cleanupError) {
        cleanupMessage = ` Yuklangan rasmlarni tozalab bo‘lmadi: ${cleanupError.message}`;
      }
    }

    showNotice(menuFormNotice, `${error.message}${cleanupMessage}`, true);
  } finally {
    menuSubmitButton.disabled = false;
  }
});

async function showDashboard(user) {
  const { data, error } = await supabaseClient
    .from("staff_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    showNotice(loginNotice, `Xodimlik huquqini tekshirib bo‘lmadi: ${error.message}`, true);
    return;
  }

  if (!data) {
    await supabaseClient.auth.signOut();
    showNotice(loginNotice, "Bu hisob xodim sifatida ro‘yxatdan o‘tmagan.", true);
    return;
  }

  loginPanel.hidden = true;
  dashboard.hidden = false;
  loginNotice.textContent = "";
  const [ordersLoaded] = await Promise.all([loadOrders(), loadManagedMenuItems()]);
  if (ordersLoaded) {
    knownOrderIds = new Set(orders.map((order) => order.id));
    orderFeedInitialized = true;
  }
  startOrderPolling();
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showNotice(loginNotice, "", false);

  if (!supabaseClient) {
    const message = !hasSupabaseConfig
      ? "Kirishni yoqish uchun supabase-config.js faylida Supabase sozlamalarini kiriting."
      : "Supabase kutubxonasi yuklanmadi. Internet aloqasini tekshirib, sahifani qayta oching.";
    showNotice(loginNotice, message, true);
    return;
  }

  loginButton.disabled = true;
  const formData = new FormData(loginForm);

  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: String(formData.get("email")).trim(),
      password: String(formData.get("password")),
    });

    if (error) {
      throw error;
    }

    await showDashboard(data.user);
  } catch (error) {
    showNotice(loginNotice, `Tizimga kirib bo‘lmadi: ${error.message}`, true);
  } finally {
    loginButton.disabled = false;
  }
});

function showLoginView() {
  recoveryMode = false;
  loginView.hidden = false;
  forgotPasswordView.hidden = true;
  recoveryView.hidden = true;
  dashboard.hidden = true;
  loginPanel.hidden = false;
  window.history.replaceState({}, document.title, window.location.pathname);
}

forgotPasswordButton.addEventListener("click", () => {
  loginView.hidden = true;
  forgotPasswordView.hidden = false;
  showNotice(forgotPasswordNotice, "", false);
});

backToLoginButton.addEventListener("click", () => {
  forgotPasswordView.hidden = true;
  loginView.hidden = false;
  showNotice(loginNotice, "", false);
});

forgotPasswordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showNotice(forgotPasswordNotice, "", false);

  if (!supabaseClient) {
    showNotice(forgotPasswordNotice, "Supabase ulanishi mavjud emas.", true);
    return;
  }

  forgotPasswordSubmit.disabled = true;
  const email = String(new FormData(forgotPasswordForm).get("email")).trim();
  const redirectTo = `${window.location.origin}${window.location.pathname}`;

  try {
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) {
      throw error;
    }

    showNotice(
      forgotPasswordNotice,
      "Tiklash havolasi pochtangizga yuborildi. Pochtangizni tekshiring.",
      false,
    );
  } catch (error) {
    showNotice(forgotPasswordNotice, `Havola yuborilmadi: ${error.message}`, true);
  } finally {
    forgotPasswordSubmit.disabled = false;
  }
});

recoveryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showNotice(recoveryNotice, "", false);

  const formData = new FormData(recoveryForm);
  const password = String(formData.get("password"));
  const confirmPassword = String(formData.get("confirm-password"));

  if (password !== confirmPassword) {
    showNotice(recoveryNotice, "Parollar bir xil emas.", true);
    return;
  }

  recoverySubmit.disabled = true;

  try {
    const { error } = await supabaseClient.auth.updateUser({ password });
    if (error) {
      throw error;
    }

    await supabaseClient.auth.signOut();
    recoveryForm.reset();
    showLoginView();
    showNotice(loginNotice, "Parol muvaffaqiyatli yangilandi. Endi yangi parolingiz bilan kiring.", false);
  } catch (error) {
    showNotice(recoveryNotice, `Parolni yangilab bo‘lmadi: ${error.message}`, true);
  } finally {
    recoverySubmit.disabled = false;
  }
});

refreshButton.addEventListener("click", async () => {
  if (await loadOrders()) {
    knownOrderIds = new Set(orders.map((order) => order.id));
    orderFeedInitialized = true;
  }
});
searchInput.addEventListener("input", renderOrders);
statusFilter.addEventListener("change", renderOrders);

notificationButton.hidden =
  !("Notification" in window) || Notification.permission === "granted";
notificationButton.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    showNotice(dashboardNotice, "Bu brauzer bildirishnomalarni qo‘llab-quvvatlamaydi.", true);
    notificationButton.hidden = true;
    return;
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      notificationButton.hidden = true;
      showNotice(dashboardNotice, "Yangi buyurtmalar uchun bildirishnomalar yoqildi.", false);
    } else if (permission === "denied") {
      notificationButton.disabled = true;
      notificationButton.textContent = "Bildirishnoma bloklangan";
      showNotice(
        dashboardNotice,
        "Brauzer sozlamalaridan bildirishnomalarga ruxsat bering. Buyurtmalar panelda yangilanaveradi.",
        true,
      );
    }
  } catch (error) {
    showNotice(dashboardNotice, `Bildirishnomani yoqib bo‘lmadi: ${error.message}`, true);
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    checkForNewOrders();
  }
});

ordersList.addEventListener("change", async (event) => {
  const select = event.target.closest("select[data-order-id]");
  if (!select) {
    return;
  }

  const order = orders.find((item) => item.id === select.dataset.orderId);
  if (!order || order.status === select.value) {
    return;
  }

  select.disabled = true;
  const previousStatus = order.status;

  try {
    const { error } = await supabaseClient
      .from("orders")
      .update({ status: select.value })
      .eq("id", order.id);

    if (error) {
      throw error;
    }

    order.status = select.value;
    showNotice(dashboardNotice, "Buyurtma holati yangilandi.", false);
    renderOrders();
  } catch (error) {
    select.value = previousStatus;
    select.disabled = false;
    showNotice(dashboardNotice, `Holatni yangilab bo‘lmadi: ${error.message}`, true);
  }
});

ordersList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-remove-order-id]");
  if (!button) {
    return;
  }

  const order = orders.find((item) => item.id === button.dataset.removeOrderId);
  if (!order) {
    return;
  }

  const confirmed = window.confirm(
    `${order.customer_name} buyurtmasi faol ro‘yxatdan olib tashlansinmi? Buyurtma bekor qilinadi, lekin bazada saqlanadi.`,
  );
  if (!confirmed) {
    return;
  }

  button.disabled = true;
  try {
    const { data, error } = await supabaseClient
      .from("orders")
      .update({ status: "cancelled" })
      .eq("id", order.id)
      .select("id");

    if (error) {
      throw error;
    }
    if (!Array.isArray(data) || !data.some((item) => item.id === order.id)) {
      throw new Error("Buyurtma holati o‘zgarmadi. Supabase sozlamalarini tekshiring.");
    }

    order.status = "cancelled";
    renderOrders();
    showNotice(
      dashboardNotice,
      "Buyurtma bekor qilindi va faol ro‘yxatdan olib tashlandi. Bazada saqlandi.",
      false,
    );
  } catch (error) {
    button.disabled = false;
    showNotice(dashboardNotice, `Buyurtmani olib tashlab bo‘lmadi: ${error.message}`, true);
  }
});

signoutButton.addEventListener("click", async () => {
  signoutButton.disabled = true;

  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
      throw error;
    }

    stopOrderPolling();
    orders = [];
    ordersList.replaceChildren();
    dashboard.hidden = true;
    loginForm.reset();
    showLoginView();
    showNotice(loginNotice, "Hisobdan chiqdingiz.", false);
  } catch (error) {
    showNotice(dashboardNotice, `Hisobdan chiqib bo‘lmadi: ${error.message}`, true);
  } finally {
    signoutButton.disabled = false;
  }
});

if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") {
      recoveryMode = true;
      loginView.hidden = true;
      forgotPasswordView.hidden = true;
      recoveryView.hidden = false;
      dashboard.hidden = true;
      loginPanel.hidden = false;
      showNotice(recoveryNotice, "", false);
    }
  });
}

async function restoreSession() {
  if (!supabaseClient) {
    return;
  }

  const { data, error } = await supabaseClient.auth.getSession();
  if (error) {
    showNotice(loginNotice, `Sessiyani tekshirib bo‘lmadi: ${error.message}`, true);
    return;
  }

  if (data.session && !recoveryMode) {
    try {
      await showDashboard(data.session.user);
    } catch (restoreError) {
      showNotice(loginNotice, `Panelni ochib bo‘lmadi: ${restoreError.message}`, true);
    }
  }
}

restoreSession();
