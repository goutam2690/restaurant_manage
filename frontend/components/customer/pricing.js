/** Client-side price preview for the item sheet. The API recalculates authoritatively. */
export const basePrice = (item) => Number(item.discountedPrice ?? item.price);

export const defaultSelections = (item) => {
  const options = {};
  for (const g of item.customizationGroups || []) {
    if (g.selectionType === 'SINGLE') {
      const def = g.options.find((o) => o.isDefault) || (g.isRequired ? g.options[0] : null);
      options[g.id] = def ? [def.id] : [];
    } else {
      options[g.id] = g.options.filter((o) => o.isDefault).map((o) => o.id);
    }
  }
  return options;
};

export const describeSelections = (item, selected, addonIds) => {
  const labels = [];
  let extras = 0;
  for (const g of item.customizationGroups || []) {
    for (const o of g.options) {
      if (selected[g.id]?.includes(o.id)) {
        extras += Number(o.priceDelta);
        labels.push(g.selectionType === 'SINGLE' ? `${g.name}: ${o.name}` : o.name);
      }
    }
  }
  for (const a of item.addons || []) {
    if (addonIds.includes(a.id)) {
      extras += Number(a.price);
      labels.push(a.name);
    }
  }
  return { labels, unitPrice: basePrice(item) + extras };
};

export const hasChoices = (item) => (item.customizationGroups?.length || 0) + (item.addons?.length || 0) > 0;
