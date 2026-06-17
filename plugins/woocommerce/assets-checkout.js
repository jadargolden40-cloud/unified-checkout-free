/**
 * Unified Checkout for WooCommerce — Checkout Frontend
 * Handles Stripe Payment Element flow.
 */
jQuery(function($) {
  if ($('#uc-stripe-payment').length) {
    const clientSecret = $('#uc-stripe-payment').data('client-secret');
    const orderId = $('#uc-stripe-payment').data('order-id');

    $.ajax({
      url: ucWoo.ajaxUrl,
      method: 'POST',
      data: {
        action: 'uc_woo_stripe_elements',
        nonce: ucWoo.nonce,
        order_id: orderId,
        client_secret: clientSecret
      },
      success: function(resp) {
        if (resp.success && resp.data.redirect) {
          window.location.href = resp.data.redirect;
        }
      }
    });
  }

  // Fallback: poll for payment confirmation
  $(document.body).on('checkout_error', function() {
    console.log('Unified Checkout: checkout error');
  });
});
