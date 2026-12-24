// Do not infer stock, currency or a price from an empty field, range or marketing copy.
export function productOffer(raw?: string, link?: string) {
  const match = raw?.trim().match(/^(\$|USD|INR|₹|€|EUR|GBP|£)\s*(\d+(?:,\d{2,3})*(?:\.\d{1,2})?)$/i);
  if (!match || !link || !/^https?:\/\//i.test(link)) return undefined;
  const currencies: Record<string,string> = { '$':'USD', '₹':'INR', '€':'EUR', '£':'GBP' };
  return { '@type':'Offer', priceCurrency: currencies[match[1]] || match[1].toUpperCase(),
    price: match[2].replace(/,/g, ''), url: link };
}
