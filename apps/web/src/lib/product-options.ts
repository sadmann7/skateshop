export interface OptionValueDraft {
  key: string;
  id?: string;
  value: string;
  names: Partial<Record<string, string>>;
}

export interface OptionDraft {
  key: string;
  id?: string;
  name: string;
  names: Partial<Record<string, string>>;
  values: OptionValueDraft[];
}

export interface OptionVariant {
  key: string;
  name: string;
  isOrdered: boolean;
  /** The key of the variant's value in each option, by option key. */
  optionValues: Partial<Record<string, string>>;
}

function getCombinations(options: OptionDraft[]) {
  return options.reduce<string[][]>(
    (combinations, option) =>
      combinations.flatMap((combination) =>
        option.values.map((value) => [...combination, value.key]),
      ),
    [[]],
  );
}

function getActiveOptions(options: OptionDraft[]) {
  return options.filter((option) => option.values.length > 0);
}

/** Counts the variants the options make, one for each combination of their values. */
export function countOptionVariants(options: OptionDraft[]) {
  const active = getActiveOptions(options);
  if (active.length === 0) return 0;
  return active.reduce((total, option) => total * option.values.length, 1);
}

/** Names a variant after its values in each option, such as "52mm / 99A". */
export function getVariantLabel(
  options: OptionDraft[],
  optionValues: OptionVariant["optionValues"],
  locale?: string,
) {
  return getActiveOptions(options)
    .map((option) => {
      const value = option.values.find(
        (item) => item.key === optionValues[option.key],
      );
      return (locale && value?.names[locale]) || value?.value || "";
    })
    .join(" / ");
}

/** Finds the variants that would go if this value were removed, so ordered ones can block it. */
export function getVariantsWithValue<V extends OptionVariant>(
  variants: V[],
  optionKey: string,
  valueKey: string,
) {
  return variants.filter(
    (variant) => variant.optionValues[optionKey] === valueKey,
  );
}

/** Turns plain variants into the values of a first option, so each keeps its ID, price and stock. */
export function toFirstOption<V extends OptionVariant>(
  variants: V[],
  makeKey: () => string,
): { option: OptionDraft; variants: V[] } {
  const optionKey = makeKey();
  const values: OptionValueDraft[] = [];
  const mapped = variants.map((variant) => {
    const name = variant.name.trim();
    let value = values.find(
      (item) => item.value.toLowerCase() === name.toLowerCase(),
    );
    if (!value && name) {
      value = { key: makeKey(), value: name, names: {} };
      values.push(value);
    }
    return {
      ...variant,
      optionValues: value ? { [optionKey]: value.key } : {},
    };
  });
  return {
    option: { key: optionKey, name: "", names: {}, values },
    variants: syncOptionVariants(
      [{ key: optionKey, name: "", names: {}, values }],
      mapped,
      () => {
        throw new Error("Every variant already has a value.");
      },
    ),
  };
}

/**
 * Makes one variant for each combination of the options' values, in option order.
 * A variant keeps its row while its values remain, takes the first value of an option it had none in, and goes when one of its values is removed.
 * Options without values are skipped until they get one.
 */
export function syncOptionVariants<V extends OptionVariant>(
  options: OptionDraft[],
  variants: V[],
  createVariant: (optionValues: OptionVariant["optionValues"]) => V,
) {
  const active = getActiveOptions(options);
  if (active.length === 0) {
    return variants.map((variant) => ({ ...variant, optionValues: {} }));
  }

  const placed = variants.flatMap((variant) => {
    const optionValues: OptionVariant["optionValues"] = {};
    for (const option of active) {
      const current = variant.optionValues[option.key];
      if (current === undefined) {
        optionValues[option.key] = option.values[0]?.key;
      } else if (option.values.some((value) => value.key === current)) {
        optionValues[option.key] = current;
      } else {
        return [];
      }
    }
    return [{ ...variant, optionValues }];
  });

  return getCombinations(active).map((combination) => {
    const optionValues = Object.fromEntries(
      active.map((option, index) => [option.key, combination[index]]),
    );
    return (
      placed.find((variant) =>
        active.every(
          (option) =>
            variant.optionValues[option.key] === optionValues[option.key],
        ),
      ) ?? createVariant(optionValues)
    );
  });
}
