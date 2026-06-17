(function () {
  "use strict";

  var BASE_URL = "https://checkout.tools4noobs.shop";

  // ─── Helpers ───

  function loadScript(url) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = url;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function createModalHTML(title, amount, currency) {
    return (
      '<div id="uc-overlay" style="position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .25s">' +
      '<div id="uc-modal" style="background:#fff;border-radius:16px;max-width:480px;width:90%;padding:32px;box-shadow:0 20px 60px rgba(0,0,0,.3);font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:24px">' +
      "<h2 style='margin:0;font-size:20px;font-weight:600'>" + title + "</h2>" +
      '<button id="uc-close" style="background:none;border:none;font-size:24px;cursor:pointer;color:#999">&times;</button>' +
      "</div>" +
      '<div style="text-align:center;margin-bottom:24px">' +
      '<div style="font-size:32px;font-weight:700">' + amount + " " + currency + "</div>" +
      "</div>" +
      '<div id="uc-methods" style="display:grid;gap:8px;margin-bottom:24px">' +
      '<button data-method="stripe" class="uc-method" style="display:flex;align-items:center;gap:12px;width:100%;padding:14px 16px;border:1px solid #e5e7eb;border-radius:12px;background:#fff;cursor:pointer;font-size:15px;transition:border-color .15s">' +
      '<span style="font-size:20px">💳</span> Credit Card (Stripe)</button>' +
      '<button data-method="paypal" class="uc-method" style="display:flex;align-items:center;gap:12px;width:100%;padding:14px 16px;border:1px solid #e5e7eb;border-radius:12px;background:#fff;cursor:pointer;font-size:15px;transition:border-color .15s">' +
      '<span style="font-size:20px">🅿️</span> PayPal</button>' +
      '<button data-method="crypto" class="uc-method" style="display:flex;align-items:center;gap:12px;width:100%;padding:14px 16px;border:1px solid #e5e7eb;border-radius:12px;background:#fff;cursor:pointer;font-size:15px;transition:border-color .15s">' +
      '<span style="font-size:20px">₿</span> Crypto (USDT/BTC/ETH)</button>' +
      '<button data-method="sepa" class="uc-method" style="display:flex;align-items:center;gap:12px;width:100%;padding:14px 16px;border:1px solid #e5e7eb;border-radius:12px;background:#fff;cursor:pointer;font-size:15px;transition:border-color .15s">' +
      '<span style="font-size:20px">🏦</span> SEPA Bank Transfer</button>' +
      "</div>" +
      '<div id="uc-status" style="text-align:center;font-size:14px;color:#666;min-height:24px"></div>' +
      "</div>" +
      "</div>"
    );
  }

  function ucFetch(path, body) {
    return fetch(BASE_URL + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(function (r) { return r.json(); });
  }

  // ─── Main ───

  var state = {};

  function open(config) {
    config = config || {};
    var container = document.createElement("div");
    container.innerHTML = createModalHTML(
      config.title || "Complete Payment",
      config.amount || "0.00",
      config.currency || "USD"
    );
    document.body.appendChild(container);
    requestAnimationFrame(function () {
      document.getElementById("uc-overlay").style.opacity = "1";
    });

    var overlay = document.getElementById("uc-overlay");
    var modal = document.getElementById("uc-modal");
    var statusEl = document.getElementById("uc-status");
    var closeBtn = document.getElementById("uc-close");

    state = {
      config: config,
      overlay: overlay,
      statusEl: statusEl,
      methods: document.querySelectorAll(".uc-method"),
    };

    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close();
    });

    document.querySelectorAll(".uc-method").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var method = btn.getAttribute("data-method");
        startPayment(method);
      });
    });

    // Emit event
    emit("open", {});
  }

  function close() {
    var overlay = state.overlay;
    if (!overlay) return;
    overlay.style.opacity = "0";
    setTimeout(function () {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }, 250);
    emit("close", {});
    state = {};
  }

  function startPayment(method) {
    var config = state.config;
    var statusEl = state.statusEl;
    statusEl.textContent = "Processing...";

    if (method === "crypto") {
      ucFetch("/api/checkout", {
        method: "crypto",
        amount: parseFloat(config.amount),
        currency: config.currency || "USD",
        customer_email: config.email || "",
        customer_name: config.name || "",
        product_name: config.title || "Order",
        order_id: config.orderId || "order_" + Date.now(),
        success_url: config.successUrl || window.location.href,
        cancel_url: config.cancelUrl || window.location.href,
        webhook_url: config.webhookUrl || "",
        metadata: config.metadata || {},
      }).then(function (data) {
        if (data.error) {
          statusEl.textContent = "Error: " + data.error;
          return;
        }
        if (data.approvalUrl) {
          emit("redirect", { url: data.approvalUrl });
          window.location.href = data.approvalUrl;
          return;
        }
        if (data.checkoutUrl) {
          emit("redirect", { url: data.checkoutUrl });
          window.location.href = data.checkoutUrl;
          return;
        }
        statusEl.innerHTML = data.html || data.qrCode || "Crypto address: <code>" + data.address + "</code>";
        emit("payment_ready", data);
      }).catch(function (err) {
        statusEl.textContent = "Connection error";
        emit("error", { error: err });
      });
    } else if (method === "paypal") {
      ucFetch("/api/checkout", {
        method: "paypal",
        amount: parseFloat(config.amount),
        currency: config.currency || "USD",
        customer_email: config.email || "",
        order_id: config.orderId || "order_" + Date.now(),
        success_url: config.successUrl || window.location.href,
        cancel_url: config.cancelUrl || window.location.href,
        metadata: config.metadata || {},
      }).then(function (data) {
        if (data.error) {
          statusEl.textContent = "Error: " + data.error;
          return;
        }
        if (data.approvalUrl) {
          emit("redirect", { url: data.approvalUrl });
          window.location.href = data.approvalUrl;
        }
      }).catch(function (err) {
        statusEl.textContent = "Connection error";
        emit("error", { error: err });
      });
    } else if (method === "sepa") {
      ucFetch("/api/checkout", {
        method: "sepa",
        amount: parseFloat(config.amount),
        currency: config.currency || "EUR",
        customer_email: config.email || "",
        customer_name: config.name || "",
        order_id: config.orderId || "order_" + Date.now(),
        success_url: config.successUrl || window.location.href,
        metadata: config.metadata || {},
      }).then(function (data) {
        if (data.error) {
          statusEl.textContent = "Error: " + data.error;
          return;
        }
        statusEl.innerHTML = data.html || data.ibanInfo || "SEPA mandate information displayed.";
        emit("payment_ready", data);
      }).catch(function (err) {
        statusEl.textContent = "Connection error";
        emit("error", { error: err });
      });
    } else {
      // Stripe (default) — redirect to hosted checkout
      ucFetch("/api/checkout", {
        method: "stripe",
        amount: parseFloat(config.amount),
        currency: config.currency || "USD",
        customer_email: config.email || config.customer_email || "",
        customer_name: config.name || config.customer_name || "",
        product_name: config.title || "Order",
        order_id: config.orderId || "order_" + Date.now(),
        success_url: config.successUrl || window.location.href,
        cancel_url: config.cancelUrl || window.location.href,
        webhook_url: config.webhookUrl || "",
        metadata: config.metadata || {},
      }).then(function (data) {
        if (data.error) {
          statusEl.textContent = "Error: " + data.error;
          emit("error", { error: data.error });
          return;
        }
        if (data.checkoutUrl) {
          emit("redirect", { url: data.checkoutUrl });
          window.location.href = data.checkoutUrl;
          return;
        }
        if (data.clientSecret) {
          emit("stripe_ready", { clientSecret: data.clientSecret });
          statusEl.innerHTML =
            '<div id="uc-stripe-element"></div>' +
            '<button id="uc-pay-now" style="margin-top:12px;width:100%;padding:14px;background:#000;color:#fff;border:none;border-radius:12px;font-size:16px;cursor:pointer">Pay Now</button>';

          if (typeof Stripe !== "undefined") {
            var stripe = Stripe(data.publishableKey || "");
            var elements = stripe.elements({ clientSecret: data.clientSecret });
            var paymentElement = elements.create("payment");
            paymentElement.mount("#uc-stripe-element");

            document.getElementById("uc-pay-now").addEventListener("click", function () {
              stripe.confirmPayment({
                elements: elements,
                confirmParams: { return_url: config.successUrl || window.location.href },
              });
            });
          }
          return;
        }
        statusEl.textContent = "Transaction initiated: " + data.transaction_id;
        emit("payment_initiated", data);
      }).catch(function (err) {
        statusEl.textContent = "Connection error";
        emit("error", { error: err });
      });
    }
  }

  function emit(eventName, data) {
    if (state.config && typeof state.config.on === "function") {
      state.config.on(eventName, data);
    }
  }

  // ─── Expose globally ───
  window.UnifiedCheckout = { open: open, close: close };
})();
