// node tests/blocks-js.test.mjs
// Loads assets/pwv-blocks.js with a fake wc.blocksCheckout and checks the block cart/checkout
// subtotal format against the same display model as the PHP side (ttrp_pwv_suffix_parts()).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const dir = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(dir, '..', 'assets/pwv-blocks.js'), 'utf8');
const NS = 'ttrp-price-without-vat';
let failures = 0;
let count = 0;

/** Runs the script with these settings and returns its subtotalPriceFormat filter. */
function filterFor(settings) {
	let filters = null;
	const window = {
		ttrpPwvBlocks: settings,
		wc: { blocksCheckout: { registerCheckoutFilters: (ns, f) => { if (ns === NS) filters = f; } } },
	};
	vm.runInNewContext(src, { window });
	return filters && filters.subtotalPriceFormat;
}

function check(label, expected, actual) {
	count++;
	if (expected !== actual) {
		failures++;
		console.log(`FAIL: ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
	}
}

const base = {
	displayMode: 'incl', showCart: true, showCheckout: true, showIncl: true, showExcl: true,
	labelIncl: 'incl. VAT', labelExcl: 'excl. VAT',
};
const line = { [NS]: { incl: '€12.40', excl: '€10.00' } };
const cart = { context: 'cart' };
const summary = { context: 'summary' };

check('registers the filter', 'function', typeof filterFor(base));
check('incl display: suffix + excl line', '<price/> incl. VAT / €10.00 excl. VAT', filterFor(base)('<price/>', line, cart));
check('excl display: suffix + incl line', '<price/> excl. VAT / €12.40 incl. VAT', filterFor({ ...base, displayMode: 'excl' })('<price/>', line, cart));
check('incl hidden: no suffix', '<price/> / €10.00 excl. VAT', filterFor({ ...base, showIncl: false })('<price/>', line, cart));
check('excl hidden: no complementary line', '<price/> incl. VAT', filterFor({ ...base, showExcl: false })('<price/>', line, cart));
check('empty label: no suffix, no double space', '<price/> / €10.00 excl. VAT', filterFor({ ...base, labelIncl: '' })('<price/>', line, cart));
check('checkout off: untouched in the summary', '<price/>', filterFor({ ...base, showCheckout: false })('<price/>', line, summary));
check('checkout off: cart still formatted', '<price/> incl. VAT / €10.00 excl. VAT', filterFor({ ...base, showCheckout: false })('<price/>', line, cart));
check('cart off: untouched in the cart', '<price/>', filterFor({ ...base, showCart: false })('<price/>', line, cart));
check('both off, unknown context: untouched', '<price/>', filterFor({ ...base, showCart: false, showCheckout: false })('<price/>', line, {}));
check('no data for the line (not taxable / audience): untouched', '<price/>', filterFor(base)('<price/>', {}, cart));
check('empty prices: untouched', '<price/>', filterFor(base)('<price/>', { [NS]: { incl: '', excl: '' } }, cart));
check('no blocks API: nothing registered', undefined, (() => { const window = { wc: {} }; vm.runInNewContext(src, { window }); return window.registered; })());

console.log(`${count} tests, ${failures} failures`);
process.exit(failures ? 1 : 0);
