<?php
/**
 * Plugin Name: Unified Checkout for WooCommerce
 * Plugin URI: https://checkout.tools4noobs.shop
 * Description: Adds Unified Checkout as a payment gateway — accept Stripe, PayPal, Crypto, SEPA, Sellup, Email-link, and Credits.
 * Version: 1.0.0
 * Author: Unified Checkout
 * License: GPL v2 or later
 * Text Domain: unified-checkout-woo
 * Domain Path: /languages
 * Requires Plugins: woocommerce
 * WC requires at least: 6.0
 * WC tested up to: 9.0
 */

defined('ABSPATH') || exit;

define('UC_WOO_VERSION', '1.0.0');
define('UC_WOO_PLUGIN_DIR', plugin_dir_path(__FILE__));

// Hook into WooCommerce
add_action('plugins_loaded', 'uc_woo_init_gateway');

function uc_woo_init_gateway() {
    if (!class_exists('WC_Payment_Gateway')) return;

    class WC_Unified_Checkout_Gateway extends WC_Payment_Gateway {
        public function __construct() {
            $this->id = 'unified_checkout';
            $this->icon = apply_filters('uc_woo_icon', plugin_dir_url(__FILE__) . 'assets/icon.png');
            $this->has_fields = true;
            $this->method_title = __('Unified Checkout', 'unified-checkout-woo');
            $this->method_description = __('Accept payments via Stripe, PayPal, Crypto (USDT/BTC), SEPA, Sellup, Email-link, and Store Credits.', 'unified-checkout-woo');
            $this->supports = ['products', 'refunds'];

            $this->init_form_fields();
            $this->init_settings();

            $this->title = $this->get_option('title', __('Unified Checkout', 'unified-checkout-woo'));
            $this->description = $this->get_option('description', __('Pay via credit card, PayPal, crypto, or bank transfer.', 'unified-checkout-woo'));
            $this->api_url = $this->get_option('api_url');
            $this->api_secret = $this->get_option('api_secret');
            $this->enabled = $this->get_option('enabled');

            add_action('woocommerce_update_options_payment_gateways_' . $this->id, [$this, 'process_admin_options']);
            add_action('woocommerce_api_uc_woo_webhook', [$this, 'handle_webhook']);
        }

        public function init_form_fields() {
            $this->form_fields = [
                'enabled' => [
                    'title' => __('Enable/Disable', 'unified-checkout-woo'),
                    'type' => 'checkbox',
                    'label' => __('Enable Unified Checkout', 'unified-checkout-woo'),
                    'default' => 'no',
                ],
                'title' => [
                    'title' => __('Title', 'unified-checkout-woo'),
                    'type' => 'text',
                    'description' => __('Payment method title shown at checkout.', 'unified-checkout-woo'),
                    'default' => __('Unified Checkout', 'unified-checkout-woo'),
                ],
                'description' => [
                    'title' => __('Description', 'unified-checkout-woo'),
                    'type' => 'textarea',
                    'description' => __('Payment method description shown at checkout.', 'unified-checkout-woo'),
                    'default' => __('Pay via credit card, PayPal, crypto, or bank transfer.', 'unified-checkout-woo'),
                ],
                'api_url' => [
                    'title' => __('API URL', 'unified-checkout-woo'),
                    'type' => 'text',
                    'description' => __('Your hosted Unified Checkout instance URL (e.g., https://checkout.yourdomain.com).', 'unified-checkout-woo'),
                    'default' => '',
                    'desc_tip' => true,
                ],
                'api_secret' => [
                    'title' => __('API Secret', 'unified-checkout-woo'),
                    'type' => 'password',
                    'description' => __('Your Unified Checkout API secret key.', 'unified-checkout-woo'),
                    'default' => '',
                    'desc_tip' => true,
                ],
            ];
        }

        public function process_payment($order_id) {
            $order = wc_get_order($order_id);
            $amount = $order->get_total();
            $currency = $order->get_currency();
            $return_url = $this->get_return_url($order);
            $cancel_url = $order->get_cancel_order_url();
            $webhook_url = home_url('/wc-api/uc_woo_webhook');

            $response = wp_remote_post(trailingslashit($this->api_url) . 'api/checkout', [
                'headers' => [
                    'Content-Type' => 'application/json',
                    'X-API-Secret' => $this->api_secret,
                ],
                'body' => json_encode([
                    'method' => 'stripe',
                    'amount' => (float) $amount,
                    'currency' => $currency,
                    'customer_email' => $order->get_billing_email(),
                    'customer_name' => $order->get_billing_first_name() . ' ' . $order->get_billing_last_name(),
                    'product_name' => 'Order #' . $order_id,
                    'order_id' => (string) $order_id,
                    'success_url' => $return_url,
                    'cancel_url' => $cancel_url,
                    'webhook_url' => $webhook_url,
                    'metadata' => ['source' => 'woocommerce', 'order_id' => $order_id],
                ]),
                'timeout' => 30,
            ]);

            if (is_wp_error($response)) {
                wc_add_notice(__('Payment error: Unable to connect to payment gateway.', 'unified-checkout-woo'), 'error');
                return ['result' => 'failure'];
            }

            $body = json_decode(wp_remote_retrieve_body($response), true);
            if (!$body || !empty($body['error'])) {
                wc_add_notice(__('Payment error: ' . ($body['error'] ?? 'Unknown error'), 'unified-checkout-woo'), 'error');
                return ['result' => 'failure'];
            }

            $order->update_meta_data('_uc_transaction_id', $body['transaction_id']);
            $order->update_meta_data('_uc_payment_intent', $body['id'] ?? '');
            $order->save();

            if (!empty($body['clientSecret'])) {
                // Stripe: use Payment Element on frontend
                $order->update_meta_data('_uc_client_secret', $body['clientSecret']);
                $order->save();
                return [
                    'result' => 'success',
                    'redirect' => '#uc-stripe-payment',
                ];
            }

            if (!empty($body['approvalUrl'])) {
                return [
                    'result' => 'success',
                    'redirect' => $body['approvalUrl'],
                ];
            }

            if (!empty($body['checkoutUrl'])) {
                return [
                    'result' => 'success',
                    'redirect' => $body['checkoutUrl'],
                ];
            }

            // Default: redirect to order received
            $order->payment_complete($body['transaction_id']);
            return [
                'result' => 'success',
                'redirect' => $this->get_return_url($order),
            ];
        }

        public function handle_webhook() {
            $body = json_decode(file_get_contents('php://input'), true);
            if (!$body || empty($body['transaction_id'])) {
                status_header(400);
                exit;
            }

            $order_id = $body['order_id'] ?? '';
            $status = $body['status'] ?? '';

            if ($order_id && $status === 'completed') {
                $order = wc_get_order($order_id);
                if ($order) {
                    $order->payment_complete($body['transaction_id']);
                    $order->add_order_note(sprintf(
                        __('Unified Checkout payment completed. Transaction: %s', 'unified-checkout-woo'),
                        $body['transaction_id']
                    ));
                }
            }

            status_header(200);
            echo json_encode(['received' => true]);
            exit;
        }

        public function can_refund_order($order) {
            return $order && $order->get_meta('_uc_payment_intent');
        }

        public function process_refund($order_id, $amount = null, $reason = '') {
            $order = wc_get_order($order_id);
            $txId = $order->get_meta('_uc_transaction_id');
            if (!$txId) return false;

            $response = wp_remote_post(trailingslashit($this->api_url) . 'api/refund/stripe', [
                'headers' => [
                    'Content-Type' => 'application/json',
                    'X-API-Secret' => $this->api_secret,
                ],
                'body' => json_encode([
                    'transaction_id' => $txId,
                    'amount' => $amount ? (float) $amount : null,
                ]),
                'timeout' => 30,
            ]);

            if (is_wp_error($response)) return false;
            $body = json_decode(wp_remote_retrieve_body($response), true);
            if (!$body || !empty($body['error'])) return false;

            $order->add_order_note(sprintf(
                __('Unified Checkout refund processed. Amount: %s. Refund ID: %s', 'unified-checkout-woo'),
                $amount ? wc_price($amount) : 'full',
                $body['id'] ?? 'N/A'
            ));
            return true;
        }
    }
}

add_filter('woocommerce_payment_gateways', 'uc_woo_add_gateway');
function uc_woo_add_gateway($gateways) {
    $gateways[] = 'WC_Unified_Checkout_Gateway';
    return $gateways;
}

// Frontend script for Stripe Payment Element
add_action('wp_enqueue_scripts', 'uc_woo_frontend_scripts');
function uc_woo_frontend_scripts() {
    if (!is_checkout()) return;
    wp_enqueue_script('uc-woo-checkout', plugin_dir_url(__FILE__) . 'assets/checkout.js', ['jquery'], UC_WOO_VERSION, true);
    wp_localize_script('uc-woo-checkout', 'ucWoo', [
        'ajaxUrl' => admin_url('admin-ajax.php'),
        'nonce' => wp_create_nonce('uc_woo_nonce'),
    ]);
}

// AJAX handler for Stripe confirmation
add_action('wp_ajax_uc_woo_confirm_payment', 'uc_woo_ajax_confirm');
add_action('wp_ajax_nopriv_uc_woo_confirm_payment', 'uc_woo_ajax_confirm');
function uc_woo_ajax_confirm() {
    check_ajax_referer('uc_woo_nonce', 'nonce');
    $order_id = intval($_POST['order_id'] ?? 0);
    $payment_intent_id = sanitize_text_field($_POST['payment_intent_id'] ?? '');
    if (!$order_id || !$payment_intent_id) wp_send_json_error(['message' => 'Missing data']);

    $gateway = new WC_Unified_Checkout_Gateway();
    $response = wp_remote_post(trailingslashit($gateway->api_url) . 'api/confirm/stripe', [
        'headers' => ['Content-Type' => 'application/json'],
        'body' => json_encode(['payment_intent_id' => $payment_intent_id]),
        'timeout' => 15,
    ]);
    if (is_wp_error($response)) wp_send_json_error(['message' => 'Connection failed']);

    $body = json_decode(wp_remote_retrieve_body($response), true);
    if ($body && ($body['status'] === 'succeeded' || $body['paid'])) {
        $order = wc_get_order($order_id);
        if ($order) {
            $order->payment_complete($body['id']);
            wp_send_json_success(['redirect' => $gateway->get_return_url($order)]);
        }
    }
    wp_send_json_error(['message' => 'Payment not confirmed']);
}
