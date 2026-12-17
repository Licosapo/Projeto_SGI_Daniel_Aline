const scooterModels = {
  'metro-one': {
    name: 'Metro One',
    price: '€249.50',
    originalPrice: '€499',
    discount: '50% OFF',
    image: '../imagens/metro-one.png',
    caption: 'Small footprint. Big freedom.',
    description:
      'Make the everyday a little more electric. Light enough to carry upstairs, ready for coffee runs, and built to make your daily commute feel like the best part of your day.',
    range: '25 km',
    speed: '20 km/h',
    weight: '6 kg',
    colour: 'Original (Arctic & Charcoal)',
    motor: '250 W',
    charge: '3-4 hours',
    rider: '100 kg',
    foldable: 'Yes',
    techTitle: 'Light on your feet.',
    techIntro:
      'An ultra-compact folding frame and nimble city tuning make the last mile feel effortless.'
  },
  'metro-plus': {
    name: 'Metro Plus',
    price: '€749',
    image: '../imagens/metro-plus.png',
    caption: 'Go further. Feel every bit less.',
    description:
      'More range and dual suspension for longer days. A comfortable, dependable ride designed to smooth out rough city streets.',
    range: '60 km',
    speed: '30 km/h',
    weight: '16 kg',
    colour: 'Original (Sunset Amber)',
    motor: '500 W',
    charge: '5-6 hours',
    rider: '120 kg',
    foldable: 'Yes',
    techTitle: 'Built for the long commute.',
    techIntro:
      'Dual rear suspension, ventilated disc brakes and a reinforced deck keep every kilometre steady.'
  },
  'metro-max': {
    name: 'Metro Max',
    price: '€999',
    image: '../imagens/metro-max.png',
    caption: 'More power for whatever\'s next.',
    description:
      'Extra range, steep-climb torque and all-day battery capacity for riders who want maximum performance without compromise.',
    range: '90 km',
    speed: '30 km/h',
    weight: '20 kg',
    colour: 'Original (Charcoal & Crimson)',
    motor: '750 W',
    charge: '7-8 hours',
    rider: '130 kg',
    foldable: 'Yes',
    techTitle: 'Maximum range and climb power.',
    techIntro:
      'High-output 750 W brushless motor paired with an extended-capacity deck battery and hydraulic-feel braking.'
  }
};

const params = new URLSearchParams(window.location.search);
const modelKey = params.get('model') || 'metro-one';
const scooter = scooterModels[modelKey] || scooterModels['metro-one'];

let selectedColourLabel = scooter.colour;

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

setText('product-name', scooter.name);

const priceElement = document.getElementById('product-price');
if (priceElement) {
  priceElement.textContent = scooter.price;

  if (scooter.originalPrice) {
    priceElement.classList.add('discounted-price');

    const oldPrice = document.createElement('small');
    oldPrice.className = 'original-price';
    oldPrice.textContent = scooter.originalPrice;
    priceElement.append(' ', oldPrice);
  } else {
    priceElement.classList.remove('discounted-price');
  }

  if (scooter.discount) {
    const badge = document.createElement('small');
    badge.className = 'discount-percentage';
    badge.textContent = scooter.discount;
    priceElement.append(' ', badge);
  }
}

setText('product-caption', scooter.caption);
setText('product-description', scooter.description);
setText('spec-range', scooter.range);
setText('spec-speed', scooter.speed);
setText('spec-weight', scooter.weight);
setText('spec-colour', scooter.colour);
setText('technical-title', scooter.techTitle);
setText('technical-intro', scooter.techIntro);
setText('technical-motor', scooter.motor);
setText('technical-charge', scooter.charge);
setText('technical-rider', scooter.rider);
setText('technical-foldable', scooter.foldable);

document.title = `Scoot3D — ${scooter.name}`;
const productImage = document.getElementById('product-image');
if (productImage) {
  productImage.src = scooter.image;
  productImage.alt = `${scooter.name} electric scooter`;
}

// Listen for 3D colour updates from viewer3ds.js
window.addEventListener('scoot3d:colour-updated', function (event) {
  const label = event.detail && event.detail.label ? event.detail.label : scooter.colour;
  selectedColourLabel = label === 'Original' ? scooter.colour : label;
  setText('spec-colour', selectedColourLabel);
});

// Order / Reservation Modal
const buyNowButton = document.getElementById('buy-now-button');
const orderModal = document.getElementById('order-modal');
const orderCloseButtons = document.querySelectorAll('[data-close-order-modal]');
const orderConfirmBtn = document.getElementById('order-confirm-btn');
const orderFeedback = document.getElementById('order-feedback');

function openOrderModal() {
  if (!orderModal) return;
  setText('order-summary-model', scooter.name);
  setText('order-summary-colour', selectedColourLabel);
  setText('order-summary-price', scooter.price);
  if (orderFeedback) {
    orderFeedback.hidden = true;
  }
  if (orderConfirmBtn) {
    orderConfirmBtn.disabled = false;
    orderConfirmBtn.textContent = 'Confirm order';
  }
  orderModal.hidden = false;
  orderModal.setAttribute('aria-hidden', 'false');
}

function closeOrderModal() {
  if (!orderModal) return;
  orderModal.hidden = true;
  orderModal.setAttribute('aria-hidden', 'true');
}

if (buyNowButton) {
  buyNowButton.addEventListener('click', openOrderModal);
}

orderCloseButtons.forEach(function (btn) {
  btn.addEventListener('click', closeOrderModal);
});

if (orderModal) {
  orderModal.addEventListener('click', function (event) {
    if (event.target === orderModal) {
      closeOrderModal();
    }
  });
}

document.addEventListener('keydown', function (event) {
  if (event.key === 'Escape' && orderModal && !orderModal.hidden) {
    closeOrderModal();
  }
});

if (orderConfirmBtn) {
  orderConfirmBtn.addEventListener('click', function () {
    orderConfirmBtn.disabled = true;
    orderConfirmBtn.textContent = 'Order confirmed';
    if (orderFeedback) {
      orderFeedback.hidden = false;
      orderFeedback.textContent = `Reservation confirmed for ${scooter.name} (${selectedColourLabel}). Free 48h delivery included.`;
    }
  });
}

window.scoot3dProduct = {
  modelKey,
  scooter
};
