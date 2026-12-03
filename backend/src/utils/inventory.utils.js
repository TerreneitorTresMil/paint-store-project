export const VOLUME_MEASUREMENT_LABELS = Object.freeze({
  quarter_gallon: '1/4 gallon',
  one_gallon: '1 gallon',
  two_gallons: '2 gallons',
  four_gallons: '4 gallons',
});

const VOLUME_MEASUREMENT_ALIASES = Object.freeze({
  quarter_gallon: 'quarter_gallon',
  '1/4 gallon': 'quarter_gallon',
  '1/4gallon': 'quarter_gallon',
  '0.25 gallon': 'quarter_gallon',
  one_gallon: 'one_gallon',
  '1 gallon': 'one_gallon',
  '1gallon': 'one_gallon',
  '1 gallons': 'one_gallon',
  two_gallons: 'two_gallons',
  '2 gallons': 'two_gallons',
  '2 gallon': 'two_gallons',
  '2gallons': 'two_gallons',
  four_gallons: 'four_gallons',
  '4 gallons': 'four_gallons',
  '4 gallon': 'four_gallons',
  '4gallons': 'four_gallons',
});

export const VALID_VOLUME_MEASUREMENTS = Object.freeze(
  Object.keys(VOLUME_MEASUREMENT_LABELS)
);

/**
 * Normalizes human-readable or Prisma-key volume measurement strings into the
 * Prisma `volume_measurement` enum key. Returns `undefined` when unmapped.
 */
export const normalizeVolumeMeasurement = (value) => {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value !== 'string') {
    return undefined;
  }

  const normalized = value.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) {
    return null;
  }

  return VOLUME_MEASUREMENT_ALIASES[normalized];
};

export const getVolumeMeasurementLabel = (measurement) => {
  if (!measurement) {
    return null;
  }
  return VOLUME_MEASUREMENT_LABELS[measurement] ?? null;
};

export const roundCurrency = (amount) =>
  Math.round((Number(amount) + Number.EPSILON) * 100) / 100;

export const calculatePurchaseTotal = (items) => {
  const sum = items.reduce(
    (acc, item) => acc + Number(item.unitary_price) * Number(item.product_intake),
    0
  );
  return roundCurrency(sum);
};

export const groupIntakeByProduct = (items) => {
  const intakeByProduct = new Map();

  for (const item of items) {
    const current = intakeByProduct.get(item.product_id) ?? 0;
    intakeByProduct.set(item.product_id, current + item.product_intake);
  }

  return intakeByProduct;
};
