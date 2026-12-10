const scooterModels = {
  'metro-one': {
    name: 'Metro One', price: '$499',
    image: '../imagens/metro-one.png',
    caption: 'A little less traffic. A lot more freedom.',
    description: 'Make the everyday a little more electric. Light enough to carry upstairs, ready for coffee runs, and built to make your daily commute feel like the best part of your day.',
    range: '25 mi', speed: '20 mph', weight: '29 lb', colour: 'Charcoal',
    motor: '350 W', charge: '4–5 hours', rider: '220 lb', foldable: 'Yes'
  },
  'metro-plus': {
    name: 'Metro Plus', price: '$749',
    image: '../imagens/metro-plus.png',
    caption: 'Go further. Feel every bit less.',
    description: 'More range for longer days. A comfortable, dependable ride designed to make everyday journeys feel effortless.',
    range: '40 mi', speed: '20 mph', weight: '36 lb', colour: 'Charcoal',
    motor: '—', charge: '—', rider: '—', foldable: '—'
  },
  'metro-max': {
    name: 'Metro Max', price: '$999',
    image: '../imagens/metro-max.png',
    caption: 'More power for whatever’s next.',
    description: 'Extra range and power for riders who want to go further. Built for confident everyday commuting.',
    range: '55 mi', speed: '20 mph', weight: '44 lb', colour: 'Charcoal',
    motor: '—', charge: '—', rider: '—', foldable: '—'
  }
};

const params = new URLSearchParams(window.location.search);
const modelKey = params.get('model') || 'metro-one';
const scooter = scooterModels[modelKey] || scooterModels['metro-one'];

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

setText('product-name', scooter.name);
setText('product-price', scooter.price);
setText('product-caption', scooter.caption);
setText('product-description', scooter.description);
setText('spec-range', scooter.range);
setText('spec-speed', scooter.speed);
setText('spec-weight', scooter.weight);
setText('spec-colour', scooter.colour);
setText('technical-motor', scooter.motor);
setText('technical-charge', scooter.charge);
setText('technical-rider', scooter.rider);
setText('technical-foldable', scooter.foldable);

document.title = `Scoot3D — ${scooter.name}`;
document.getElementById('product-image').src = scooter.image;
document.getElementById('product-image').alt = `${scooter.name} electric scooter`;
