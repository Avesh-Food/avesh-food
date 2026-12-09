const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");

if (menuToggle && navLinks) {
  menuToggle.addEventListener("click", () => {
    const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isExpanded));
    navLinks.classList.toggle("is-open", !isExpanded);
  });

  navLinks.addEventListener("click", (event) => {
    const categoryLink = event.target.closest("a[data-menu-category-link]");
    if (categoryLink) {
      event.preventDefault();
      const panel = document.getElementById(categoryLink.dataset.menuCategoryLink);
      const toggle = panel?.previousElementSibling;

      if (panel && toggle) {
        if (toggle.getAttribute("aria-expanded") !== "true") {
          toggle.click();
        }
        panel.closest(".menu-category").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    if (event.target.closest("a, button")) {
      menuToggle.setAttribute("aria-expanded", "false");
      navLinks.classList.remove("is-open");
    }
  });
}

const menuGrid = document.querySelector("#menu-grid");

if (menuGrid) {
  initializeMenuPage();
}

function initializeMenuPage() {
  const menuStatus = document.querySelector("#menu-status");
  const orderForm = document.querySelector("#order-form");
  const orderItemSelect = document.querySelector("#order-item-select");
  const orderFormStatus = document.querySelector("#order-form-status");
  const orderSubmit = document.querySelector("#order-submit");
  const foodTotal = document.querySelector("#food-total");
  const deliveryTotal = document.querySelector("#delivery-total");
  const deliveryNote = document.querySelector("#delivery-note");
  const orderTotal = document.querySelector("#order-total");
  const locationButton = document.querySelector("#location-button");
  const locationStatus = document.querySelector("#location-status");
  const customerLatitude = document.querySelector("#customer-latitude");
  const customerLongitude = document.querySelector("#customer-longitude");
  const orderQuantity = orderForm.elements.namedItem("quantity");
  const config = window.AVESH_SUPABASE_CONFIG;
  const hasSupabaseConfig =
    typeof config?.url === "string" &&
    config.url.startsWith("https://") &&
    typeof config.anonKey === "string" &&
    config.anonKey.length > 0;
  const supabaseClient =
    hasSupabaseConfig && window.supabase?.createClient
      ? window.supabase.createClient(config.url, config.anonKey)
      : null;
  const photoBucket = "menu-photos";
  const restaurantLocation = { latitude: 41.3651378, longitude: 60.6049612 };
  const deliveryRatePerKm = 5000;
  let menuItems = [];

  function getBackendError() {
    if (!hasSupabaseConfig) {
      return "Menyu va buyurtmalarni yoqish uchun Supabase sozlamalarini kiriting.";
    }

    if (!window.supabase?.createClient) {
      return "Supabase kutubxonasi yuklanmadi. Internet aloqasini tekshirib, sahifani qayta oching.";
    }

    return "";
  }

  function formatPrice(value) {
    return `${new Intl.NumberFormat("uz-UZ", {
      maximumFractionDigits: 0,
    }).format(Number(value))} so‘m`;
  }

  function showMenuStatus(message) {
    menuStatus.textContent = message;
    menuStatus.hidden = message.length === 0;
  }

  function getDistanceInKm(latitude, longitude) {
    const toRadians = (degrees) => (degrees * Math.PI) / 180;
    const latitudeDelta = toRadians(latitude - restaurantLocation.latitude);
    const longitudeDelta = toRadians(longitude - restaurantLocation.longitude);
    const haversine =
      Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(toRadians(restaurantLocation.latitude)) *
        Math.cos(toRadians(latitude)) *
        Math.sin(longitudeDelta / 2) ** 2;

    return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, haversine)));
  }

  function updateOrderTotal() {
    const item = menuItems.find((menuItem) => menuItem.id === orderItemSelect.value);
    const quantity = Number(orderQuantity.value);
    const hasValidItems = item && Number.isInteger(quantity) && quantity > 0;
    const foodAmount = hasValidItems ? Number(item.price) * quantity : null;
    const latitude = Number(customerLatitude.value);
    const longitude = Number(customerLongitude.value);
    const hasLocation =
      customerLatitude.value !== "" &&
      customerLongitude.value !== "" &&
      Number.isFinite(latitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      Number.isFinite(longitude) &&
      longitude >= -180 &&
      longitude <= 180;

    foodTotal.textContent = foodAmount === null ? "—" : formatPrice(foodAmount);
    if (hasLocation) {
      const distance = getDistanceInKm(latitude, longitude);
      const deliveryFee = Math.round(distance * deliveryRatePerKm);
      deliveryTotal.textContent =
        `${distance.toFixed(2)} km × ${formatPrice(deliveryRatePerKm)} = ${formatPrice(deliveryFee)}`;
      deliveryNote.textContent =
        "Masofa restoran va GPS nuqtasi orasidagi to‘g‘ri chiziq bo‘yicha taxminan hisoblandi.";
      orderTotal.textContent =
        foodAmount === null ? "—" : formatPrice(foodAmount + deliveryFee);
      return;
    }

    deliveryTotal.textContent = "Joylashuv belgilanmagan";
    deliveryNote.textContent =
      "GPS joylashuvi ixtiyoriy. Belgilanmasa, yetkazib berish haqi manzil bo‘yicha kelishiladi.";
    orderTotal.textContent = foodAmount === null ? "—" : `${formatPrice(foodAmount)} + yetkazish`;
  }

  function populateOrderItems() {
    const selectedItemId = orderItemSelect.value;
    orderItemSelect.replaceChildren(new Option("Menyudan tanlang", ""));

    for (const item of menuItems) {
      orderItemSelect.add(new Option(`${item.name} — ${formatPrice(item.price)}`, item.id));
    }

    if (menuItems.some((item) => item.id === selectedItemId)) {
      orderItemSelect.value = selectedItemId;
    }

    updateOrderTotal();
  }

  function createMenuCard(item) {
    const card = document.createElement("article");
    card.className = "menu-card";

    const image = document.createElement("img");
    image.className = "menu-card-image";
    image.src = supabaseClient.storage.from(photoBucket).getPublicUrl(item.image_path).data.publicUrl;
    image.alt = `${item.name} taomi rasmi`;
    image.loading = "lazy";
    image.decoding = "async";

    const content = document.createElement("div");
    content.className = "menu-card-content";

    const title = document.createElement("h3");
    title.textContent = item.name;

    const description = document.createElement("p");
    description.className = "menu-card-description";
    description.textContent = item.description || "";

    const price = document.createElement("span");
    price.className = "menu-card-price";
    price.textContent = formatPrice(item.price);

    const orderButton = document.createElement("button");
    orderButton.className = "menu-order-button";
    orderButton.type = "button";
    orderButton.dataset.menuItemId = item.id;
    orderButton.textContent = "Buyurtma berish";

    content.append(title, description, price, orderButton);
    card.append(image, content);
    return card;
  }

  function renderMenuCategories() {
    const categories = new Map();
    for (const item of menuItems) {
      const category = String(item.category || "").trim() || "Boshqa taomlar";
      const key = category.toLocaleLowerCase();
      if (!categories.has(key)) {
        categories.set(key, { name: category, items: [] });
      }
      categories.get(key).items.push(item);
    }

    const sections = [...categories.values()].map(({ name, items }, index) => {
      const section = document.createElement("section");
      section.className = "menu-category";

      const toggle = document.createElement("button");
      toggle.className = "menu-category-toggle";
      toggle.type = "button";
      toggle.setAttribute("aria-expanded", "false");
      const panelId = `menu-category-items-${index}`;
      toggle.setAttribute("aria-controls", panelId);
      toggle.append(
        createMenuText("span", "menu-category-name", name),
        createMenuText("span", "menu-category-count", `${items.length} ta taom`),
        createMenuText("span", "menu-category-chevron", "⌄"),
      );

      const panel = document.createElement("div");
      panel.className = "menu-category-items";
      panel.id = panelId;
      panel.hidden = true;
      panel.append(...items.map(createMenuCard));
      toggle.addEventListener("click", () => {
        const isExpanded = toggle.getAttribute("aria-expanded") === "true";
        toggle.setAttribute("aria-expanded", String(!isExpanded));
        panel.hidden = isExpanded;
      });

      section.append(toggle, panel);
      return section;
    });

    menuGrid.replaceChildren(...sections);

    const locationLink = navLinks.querySelector("[data-location-link]");
    const categoryLinks = [...categories.values()].map(({ name }, index) => {
      const link = document.createElement("a");
      link.href = `#menu-category-items-${index}`;
      link.dataset.menuCategoryLink = `menu-category-items-${index}`;
      link.textContent = name;
      return link;
    });

    if (categoryLinks.length > 0) {
      navLinks.replaceChildren(...categoryLinks, ...(locationLink ? [locationLink] : []));
    }
  }

  function createMenuText(tagName, className, value) {
    const element = document.createElement(tagName);
    element.className = className;
    element.textContent = value;
    return element;
  }

  async function loadMenuItems() {
    if (!supabaseClient) {
      orderSubmit.disabled = true;
      showMenuStatus(getBackendError());
      return;
    }

    showMenuStatus("Menyu yuklanmoqda…");

    try {
      let { data, error } = await supabaseClient
        .from("menu_items")
        .select("id, name, category, description, price, image_path")
        .eq("is_available", true)
        .order("created_at", { ascending: false });

      let categorySchemaMissing = false;
      if (error) {
        if (error.code !== "42703" && error.code !== "PGRST204") {
          orderSubmit.disabled = true;
          showMenuStatus(`Menyuni yuklab bo‘lmadi: ${error.message}`);
          return;
        }

        const legacyResult = await supabaseClient
          .from("menu_items")
          .select("id, name, description, price, image_path")
          .eq("is_available", true)
          .order("created_at", { ascending: false });

        if (legacyResult.error) {
          orderSubmit.disabled = true;
          showMenuStatus(`Menyuni yuklab bo‘lmadi: ${legacyResult.error.message}`);
          return;
        }

        data = legacyResult.data.map((item) => ({
          ...item,
          category: "Boshqa taomlar",
        }));
        categorySchemaMissing = true;
      }

      menuItems = data;
      renderMenuCategories();
      populateOrderItems();
      orderSubmit.disabled = menuItems.length === 0;
      showMenuStatus(
        categorySchemaMissing
          ? "Turkumlarni saqlash uchun Supabase SQL Editor’da supabase-setup.sql faylini ishga tushiring."
          : menuItems.length === 0
            ? "Hozircha menyuga taom qo‘shilmagan."
            : "",
      );
    } catch (error) {
      orderSubmit.disabled = true;
      showMenuStatus(`Menyuni yuklab bo‘lmadi: ${error.message}`);
    }
  }

  menuGrid.addEventListener("click", (event) => {
    const orderButton = event.target.closest("[data-menu-item-id]");
    if (!orderButton) {
      return;
    }

    orderItemSelect.value = orderButton.dataset.menuItemId;
    updateOrderTotal();
    orderForm.scrollIntoView({ behavior: "smooth", block: "center" });
    orderItemSelect.focus({ preventScroll: true });
  });

  orderItemSelect.addEventListener("change", updateOrderTotal);
  orderQuantity.addEventListener("input", updateOrderTotal);

  locationButton.addEventListener("click", () => {
    if (!navigator.geolocation) {
      locationButton.textContent = "Joylashuvimni yuborish";
      locationStatus.classList.add("is-error");
      locationStatus.textContent = "Bu qurilmada joylashuvni aniqlash ishlamaydi. Manzilni matn bilan kiriting.";
      return;
    }

    customerLatitude.value = "";
    customerLongitude.value = "";
    updateOrderTotal();
    locationButton.disabled = true;
    locationStatus.classList.remove("is-error");
    locationStatus.textContent = "Joylashuv aniqlanmoqda…";

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        customerLatitude.value = String(coords.latitude);
        customerLongitude.value = String(coords.longitude);
        locationButton.disabled = false;
        locationButton.textContent = "Joylashuvni yangilash";
        updateOrderTotal();
        locationStatus.textContent = "Joylashuv buyurtmaga biriktirildi.";
      },
      (error) => {
        locationButton.disabled = false;
        locationButton.textContent = "Joylashuvimni yuborish";
        locationStatus.classList.add("is-error");
        locationStatus.textContent =
          error.code === error.PERMISSION_DENIED
            ? "Joylashuvga ruxsat berilmadi. Buyurtma uchun manzilni matn bilan kiriting."
            : "Joylashuvni aniqlab bo‘lmadi. Buyurtma uchun manzilni matn bilan kiriting.";
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });

  orderForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    orderFormStatus.textContent = "";

    if (!supabaseClient) {
      orderFormStatus.textContent = getBackendError();
      return;
    }

    const formData = new FormData(orderForm);
    const paymentMethod = String(formData.get("payment_method"));
    if (!["cash", "card_test"].includes(paymentMethod)) {
      orderFormStatus.textContent = "To‘lov usulini tanlang.";
      return;
    }

    const latitudeValue = String(formData.get("customer_latitude")).trim();
    const longitudeValue = String(formData.get("customer_longitude")).trim();
    const hasLatitude = latitudeValue.length > 0;
    const hasLongitude = longitudeValue.length > 0;
    if (hasLatitude !== hasLongitude) {
      orderFormStatus.textContent = "Joylashuv ma’lumoti to‘liq emas. Uni qayta aniqlang yoki maydonni bo‘sh qoldiring.";
      return;
    }

    let location = {};
    if (hasLatitude) {
      const latitude = Number(latitudeValue);
      const longitude = Number(longitudeValue);
      if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
      ) {
        orderFormStatus.textContent = "Joylashuv koordinatalari noto‘g‘ri. Joylashuvni qayta aniqlang.";
        return;
      }
      location = { customer_latitude: latitude, customer_longitude: longitude };
    }

    orderSubmit.disabled = true;

    try {
      const { error } = await supabaseClient.from("orders").insert({
        customer_name: String(formData.get("customer_name")).trim(),
        customer_phone: String(formData.get("customer_phone")).trim(),
        delivery_address: String(formData.get("delivery_address")).trim(),
        menu_item_id: String(formData.get("menu_item_id")),
        quantity: Number(formData.get("quantity")),
        payment_method: paymentMethod,
        ...location,
      });

      if (error) {
        if (error.code === "42703" || error.code === "PGRST204") {
          throw new Error(
            "GPS va to‘lov usullari uchun Supabase SQL Editor’da yangilangan supabase-setup.sql faylini ishga tushiring.",
          );
        }
        throw error;
      }

      orderForm.reset();
      locationButton.textContent = "Joylashuvimni yuborish";
      locationStatus.classList.remove("is-error");
      locationStatus.textContent = "";
      updateOrderTotal();
      orderFormStatus.textContent = paymentMethod === "card_test"
        ? "Sinov rejimi: haqiqiy to‘lov amalga oshmadi. Buyurtma xodimlarga sinov to‘lovi deb yuborildi."
        : "Buyurtmangiz qabul qilindi. Naqd pulni yetkazib berilganda to‘laysiz.";
    } catch (error) {
      orderFormStatus.textContent = `Buyurtmani yuborib bo‘lmadi: ${error.message}`;
    } finally {
      orderSubmit.disabled = menuItems.length === 0;
    }
  });

  loadMenuItems();
}
